'use strict';

// Star Rangers Online — a small authoritative multiplayer space sandbox.
// WebSocket transport uses the maintained `ws` implementation.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
const { monitorEventLoopDelay } = require('perf_hooks');
const { WebSocketServer, WebSocket } = require('ws');
const SHIP_TYPES = require('./ships.js');
const GAME_RULES = require('./game-rules.js');
const SIEGE_RULES = require('./siege-rules.js');
const BLITZ_RULES = require('./blitz-rules.js');

const ROOT = __dirname;
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || '0.0.0.0';
const ALLOWED_ORIGINS = new Set(String(process.env.ALLOWED_ORIGINS || '').split(',').map(origin => origin.trim()).filter(Boolean));
const WORLD = { width: 3200, height: 2400 };
const MAX_PLAYERS = 8;
const MAX_ROOMS = Math.max(1, Number.parseInt(process.env.MAX_ROOMS || '32', 10) || 32);
const MAX_ROOM_BULLETS = Math.max(128, Number.parseInt(process.env.MAX_ROOM_BULLETS || '384', 10) || 384);
const MAX_BODY_BYTES = 8 * 1024;
const MAX_WS_MESSAGE_BYTES = 8 * 1024;
const WS_STATE_INTERVAL_MS = 80; // 12.5 Hz authoritative snapshots; inputs are coalesced at the same cadence.
const WS_HELLO_TIMEOUT_MS = 8000;
const WS_MAX_BUFFERED_BYTES = 512 * 1024;
const WS_STATE_SKIP_BUFFERED_BYTES = 96 * 1024;
const PLAYER_IDLE_MS = 45000;
const EMPTY_ROOM_TTL_MS = 120000;
const SAFE_ZONE = { x: 1600, y: 1200, radius: 520, baseRadius: 260 };
const TICK_MS = 1000 / 30;
const rooms = new Map();
const eventLoopMonitor = monitorEventLoopDelay({ resolution: 20 });
eventLoopMonitor.enable();
const wsClients = new Set();
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.ogg': 'audio/ogg',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

const STATION_SEEDS = [
  { id: 'helios', name: 'БАЗА ГЕЛИОС', x: 1600, y: 1200, color: '#70d7ff', base: true },
  { id: 'nadir', name: 'НАДИР', x: 2780, y: 520, color: '#9cf0bd' },
  { id: 'vesta', name: 'ВЕСТА', x: 520, y: 1900, color: '#e5b7ff' }
];

const rand = (min, max) => min + Math.random() * (max - min);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const cleanText = (s, max) => String(s || '').replace(/[<>\u0000-\u001f]/g, '').trim().slice(0, max);
// 128-bit random IDs; player IDs are bearer session credentials during a game.
const makeId = () => crypto.randomBytes(16).toString('hex');
const defaultSettings = () => ({ mobDamage: 0, mobHp: 0, reward: 0 });
const sanitizeSettings = (value = {}) => ({
  mobDamage: Math.round(clamp(Number(value.mobDamage) || 0, -50, 50)),
  mobHp: Math.round(clamp(Number(value.mobHp) || 0, -50, 50)),
  reward: Math.round(clamp(Number(value.reward) || 0, -50, 50))
});
const isInsideSafeZone = (point, room) => !['siege', 'blitz'].includes(room?.mode) && dist2(point, SAFE_ZONE) <= SAFE_ZONE.radius * SAFE_ZONE.radius;
function keepOutsideSafeZone(point, margin = 30, room = null) {
  if (room?.mode === 'siege' || room?.mode === 'blitz') return point;
  const dx = point.x - SAFE_ZONE.x, dy = point.y - SAFE_ZONE.y;
  const d = Math.hypot(dx, dy) || 1;
  if (d < SAFE_ZONE.radius + margin) {
    const scale = (SAFE_ZONE.radius + margin) / d;
    point.x = clamp(SAFE_ZONE.x + dx * scale, 35, WORLD.width - 35);
    point.y = clamp(SAFE_ZONE.y + dy * scale, 35, WORLD.height - 35);
  }
  return point;
}
const roomCode = () => {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 5 }, () => alphabet[crypto.randomInt(alphabet.length)]).join('');
};

function setNotice(player, message, metadata = null) {
  if (!player) return;
  player.notice = String(message || '');
  player.noticeType = metadata?.type === 'ore-sale' ? 'ore-sale' : '';
  player.noticeData = player.noticeType === 'ore-sale' ? {
    oreSold: Math.max(0, Math.round(Number(metadata.oreSold) || 0)),
    creditsEarned: Math.max(0, Math.round(Number(metadata.creditsEarned) || 0))
  } : null;
  player.noticeSeq = (Number(player.noticeSeq) || 0) + 1;
}

function addChat(room, message) {
  room.chat.push(message);
  if (room.chat.length > 40) room.chat.shift();
  room.chatVersion++;
}

function addBullet(room, bullet) {
  // Hard cap prevents pathological fire/input rates from growing room memory.
  if (room.bullets.length >= MAX_ROOM_BULLETS) return false;
  room.bullets.push(bullet);
  return true;
}

function asteroidRadiusForOre(ore) { return 13 + Math.max(1, Math.min(10, Math.round(ore))) * 4.3; }
function createAsteroids(count = 56, existing = []) {
  const out = [];
  for (let i = 0; i < count; i++) {
    let asteroid = null;
    for (let attempt = 0; attempt < 300; attempt++) {
      const ore = Math.floor(rand(1, 11));
      const r = asteroidRadiusForOre(ore);
      const candidate = { id: makeId(), x: rand(r + 35, WORLD.width - r - 35), y: rand(r + 35, WORLD.height - r - 35), r, hp: 3, maxHp: 3, ore, red: Math.random() < 0.12, spin: rand(-0.7, 0.7), seed: rand(0, 1000) };
      const clearsStations = STATION_SEEDS.every(station => {
        const keepout = (station.base ? SAFE_ZONE.radius : 200) + r + 24;
        return dist2(candidate, station) >= keepout * keepout;
      });
      const clearsAsteroids = [...existing, ...out].every(other => {
        const minDistance = candidate.r + other.r + 20;
        return dist2(candidate, other) >= minDistance * minDistance;
      });
      if (clearsStations && clearsAsteroids) { asteroid = candidate; break; }
    }
    if (asteroid) out.push(asteroid);
  }
  return out;
}

function createRoom(code, mode = 'coop', settings = defaultSettings()) {
  const stations = STATION_SEEDS.map(s => ({ ...s }));
  const solo = mode === 'solo';
  const siege = mode === 'siege';
  const blitz = mode === 'blitz';
  const now = Date.now();
  const room = {
    code,
    mode: ['solo', 'siege', 'blitz'].includes(mode) ? mode : 'coop',
    privateLobby: settings?.privateLobby === true,
    asteroidVersion: 1,
    settings: sanitizeSettings(settings),
    // Siege and Blitz disable the safe zone to keep the objective playable.
    safeZone: siege || blitz ? null : { ...SAFE_ZONE },
    maxPlayers: solo ? 1 : MAX_PLAYERS,
    started: false,
    createdAt: now,
    players: new Map(),
    enemies: [],
    asteroids: createAsteroids(),
    bullets: [],
    stations,
    chat: [],
    chatVersion: 0,
    snapshotCache: null,
    snapshotCacheAt: -1,
    nextEnemyAt: now + 1800,
    nextWaveAt: now + 5000,
    lastSnapshotAt: 0,
    worldTime: 0,
    wave: siege ? 0 : 1,
    blitz: blitz ? { startedAt: null, endAt: null, durationMs: BLITZ_RULES.BLITZ_DURATION_MS, wave: 1, outcome: null, winnerId: null, winnerName: null } : null,
    siege: siege ? {
      wave: 0, totalWaves: SIEGE_RULES.TOTAL_SIEGE_WAVES,
      phase: 'countdown', nextPhaseAt: now + 5000,
      spawnRemaining: 0, spawnTotal: 0, spawned: 0, nextSpawnAt: now + 1000,
      baseHp: 3200, baseMaxHp: 3200, bossId: null, bossHp: 0, bossMaxHp: 0,
      outcome: null
    } : null
  };
  return room;
}

function spawnEnemy(room, requestedType = null) {
  const target = Array.from(room.players.values()).filter(p => p.hp > 0 && !isInsideSafeZone(p, room));
  let x = rand(160, WORLD.width - 160), y = rand(160, WORLD.height - 160);
  if (target.length) {
    const p = target[Math.floor(Math.random() * target.length)];
    const a = rand(0, Math.PI * 2), d = rand(650, 950);
    x = clamp(p.x + Math.cos(a) * d, 80, WORLD.width - 80);
    y = clamp(p.y + Math.sin(a) * d, 80, WORLD.height - 80);
  }
  const point = keepOutsideSafeZone({ x, y }, 250, room);
  x = point.x; y = point.y;
  const solo = room.mode === 'solo';
  const siege = room.mode === 'siege';
  const blitz = room.mode === 'blitz';
  const type = requestedType || (Math.random() < (blitz ? 0.32 : (solo ? 0.16 : 0.24)) ? 'raider' : 'scout');
  let hp, speed, radius;
  if (siege && type === 'boss') {
    ({ hp, speed, radius } = SIEGE_RULES.bossStats(room.players.size, room.settings.mobHp));
  } else if (siege) {
    ({ hp, speed, radius } = SIEGE_RULES.normalEnemyStats(room.siege.wave, type, room.settings.mobHp));
  } else if (blitz) {
    ({ hp, speed, radius } = BLITZ_RULES.enemyStats(room.blitz?.wave || 1, type, room.settings.mobHp));
  } else {
    const baseHp = type === 'raider' ? (solo ? 4 : 5) : 3;
    hp = Math.max(1, baseHp * (1 + room.settings.mobHp / 100));
    speed = type === 'raider' ? (solo ? 90 : 105) : (solo ? 125 : 145);
    radius = type === 'raider' ? 24 : 18;
  }
  const enemy = {
    id: makeId(), type, x, y, vx: 0, vy: 0, angle: rand(0, Math.PI * 2),
    hp, maxHp: hp, speed, fireAt: Date.now() + rand(700, 2200), radius,
    targetBase: siege && (type === 'boss' || Math.random() < 0.28),
    baseAttackAt: 0
  };
  room.enemies.push(enemy);
  if (siege && type === 'boss') {
    room.siege.bossId = enemy.id;
    room.siege.bossHp = hp;
    room.siege.bossMaxHp = hp;
  }
  return enemy;
}

function startSiegeWave(room, now = Date.now()) {
  if (!room.siege || room.siege.outcome) return;
  const nextWave = room.siege.wave + 1;
  if (nextWave > SIEGE_RULES.TOTAL_SIEGE_WAVES) {
    room.siege.phase = 'boss';
    const boss = spawnEnemy(room, 'boss');
    room.siege.bossId = boss.id;
    addChat(room, { id: makeId(), name: 'СИСТЕМА', text: 'ВНИМАНИЕ: БОСС «ПОЖИРАТЕЛЬ ГЕЛИОСА» ВЫШЕЛ К БАЗЕ!', ts: now, system: true });
    return;
  }
  room.siege.wave = nextWave;
  room.wave = nextWave;
  room.siege.phase = 'wave';
  room.siege.spawnTotal = SIEGE_RULES.waveSpawnCount(nextWave);
  room.siege.spawnRemaining = room.siege.spawnTotal;
  room.siege.spawned = 0;
  room.siege.nextSpawnAt = now + 700;
  addChat(room, { id: makeId(), name: 'СИСТЕМА', text: `ОСАДА ГЕЛИОСА: ВОЛНА ${nextWave}/15. Враги приближаются!`, ts: now, system: true });
}

function updateSiegeRoom(room, now) {
  const siege = room.siege;
  if (!siege || siege.outcome) return;
  if (siege.baseHp <= 0) {
    siege.baseHp = 0;
    siege.phase = 'defeat';
    siege.outcome = 'defeat';
    addChat(room, { id: makeId(), name: 'СИСТЕМА', text: 'БАЗА ГЕЛИОС УНИЧТОЖЕНА. ОБОРОНА ПРОВАЛЕНА.', ts: now, system: true });
    return;
  }
  if ((siege.phase === 'countdown' || siege.phase === 'intermission') && now >= siege.nextPhaseAt) {
    startSiegeWave(room, now);
  }
  if (siege.phase === 'wave') {
    const activeCap = SIEGE_RULES.maxActiveEnemies(room.players.size);
    if (siege.spawnRemaining > 0 && room.enemies.length < activeCap && now >= siege.nextSpawnAt) {
      spawnEnemy(room);
      siege.spawnRemaining--;
      siege.spawned++;
      siege.nextSpawnAt = now + SIEGE_RULES.waveSpawnIntervalMs(siege.wave);
    }
    if (siege.spawnRemaining === 0 && room.enemies.length === 0) {
      if (siege.wave >= SIEGE_RULES.TOTAL_SIEGE_WAVES) {
        siege.phase = 'boss-countdown';
        siege.nextPhaseAt = now + 4500;
        addChat(room, { id: makeId(), name: 'СИСТЕМА', text: '15 ВОЛН ОТБИТЫ. ГОТОВЬТЕСЬ: К БАЗЕ ИДЁТ БОСС!', ts: now, system: true });
      } else {
        siege.phase = 'intermission';
        siege.nextPhaseAt = now + 6500;
        addChat(room, { id: makeId(), name: 'СИСТЕМА', text: `ВОЛНА ${siege.wave} ОТБИТА. Следующая атака через 6,5 секунд.`, ts: now, system: true });
      }
    }
  } else if (siege.phase === 'boss-countdown' && now >= siege.nextPhaseAt) {
    startSiegeWave(room, now);
  } else if (siege.phase === 'boss' && siege.bossId && !room.enemies.some(e => e.id === siege.bossId)) {
    // Safety net if a boss is removed by a future damage mechanic.
    siege.bossHp = 0;
    siege.phase = 'victory';
    siege.outcome = 'victory';
  }
}

function spawnPlayer(room, name, hullId = 'fast') {
  const hull = SHIP_TYPES[hullId] ? SHIP_TYPES[hullId] : SHIP_TYPES.fast;
  const station = room.stations.find(s => s.base) || room.stations[0];
  const id = makeId();
  const a = rand(0, Math.PI * 2);
  const spawnRadius = rand(90, 190);
  const player = {
    id, name, hullId: hull.id, x: station.x + Math.cos(a) * spawnRadius, y: station.y + Math.sin(a) * spawnRadius,
    vx: 0, vy: 0, angle: a, turnVelocity: 0, hp: 100, maxHp: 100, shield: hull.stats.maxShield, maxShield: hull.stats.maxShield,
    lastDamageAt: 0, boost: 100, ore: 0,
    credits: 120, kills: 0, mined: 0, deaths: 0, weaponLevel: 1, engineLevel: 1, repairLevel: 0, shipChanges: 0, boosting: false,
    color: hull.color,
    input: { up: false, down: false, turnLeft: false, turnRight: false, boost: false, stop: false, moveActive: false, moveAngle: a, moveMagnitude: 0, shoot: false, fireAlongHeading: false, aimAngle: a },
    reverseTargetAngle: null, reverseInputWasDown: false,
    lastSeen: Date.now(), fireAt: 0, respawnAt: 0, dockedAt: null, socket: null,
    notice: room.mode === 'solo' ? 'Одиночный сектор открыт. Уничтожайте пиратов, добывайте руду и улучшайте корабль.' : 'Добро пожаловать в сектор. Держитесь вместе!',
    noticeSeq: 1,
    score: 0
  };
  room.players.set(id, player);
  if (!room.started) {
    if (room.mode === 'siege') {
      room.siege.phase = 'countdown';
      room.siege.nextPhaseAt = Date.now() + 5000;
      addChat(room, { id: makeId(), name: 'СИСТЕМА', text: 'ОСАДА ГЕЛИОСА: первая волна через 5 секунд. Подготовьте корабли!', ts: Date.now(), system: true });
    } else if (room.mode === 'blitz') {
      const startedAt = Date.now();
      room.blitz.startedAt = startedAt;
      room.blitz.endAt = startedAt + BLITZ_RULES.BLITZ_DURATION_MS;
      room.blitz.wave = 1;
      room.wave = 1;
      room.nextEnemyAt = startedAt + 650;
      for (let i = 0; i < 8; i++) spawnEnemy(room);
      addChat(room, { id: makeId(), name: 'СИСТЕМА', text: 'БЛИЦ: охота за головами началась. У вас 4 минуты — побеждает пилот с наибольшим числом уничтоженных пиратов!', ts: startedAt, system: true });
    } else {
      const initialEnemies = room.mode === 'solo' ? 4 : 9;
      for (let i = 0; i < initialEnemies; i++) spawnEnemy(room);
    }
    room.started = true;
  }
  addChat(room, { id: makeId(), name: 'СИСТЕМА', text: `${name} подключился к сектору.`, ts: Date.now(), system: true });
  return player;
}

function nearestStation(room, player) {
  let best = null, bestD = Infinity;
  for (const s of room.stations) {
    const d = dist2(s, player);
    if (d < bestD) { bestD = d; best = s; }
  }
  const reach = best?.base ? 270 : 170;
  return best && bestD <= reach * reach ? best : null;
}

function performAction(room, player, action, payload = {}) {
  const station = nearestStation(room, player);
  if (!station) return { ok: false, message: 'Подлетите ближе к станции (170 м), чтобы использовать сервисы.' };
  if (action === 'switch-ship') {
    if (player.hp <= 0) return { ok: false, message: 'Нельзя менять корабль до восстановления корпуса.' };
    const switched = GAME_RULES.switchPlayerShip(player, payload.hullId, SHIP_TYPES);
    if (!switched.ok) return switched;
    const hull = switched.hull;
    setNotice(player, `Корабль сменён: ${hull.className}. Потрачено ${switched.cost.toLocaleString('ru-RU')} кр. Все улучшения сброшены.`);
    return { ok: true, message: player.notice, cost: switched.cost, shipChanges: switched.shipChanges, hullId: hull.id };
  }
  if (action === 'sell') {
    if (!player.ore) return { ok: false, message: 'В трюме пока нет руды.' };
    const amount = player.ore;
    const payment = amount * 12;
    player.ore = 0;
    player.credits += payment;
    player.score += payment;
    setNotice(player, `Сдано ${amount} ед. руды: +${payment} кр.`, { type: 'ore-sale', oreSold: amount, creditsEarned: payment });
    return { ok: true, message: player.notice, noticeType: 'ore-sale', oreSold: amount, creditsEarned: payment };
  }
  if (action === 'repair') {
    const level = Math.max(0, Number(player.repairLevel) || 0);
    if (level >= 50) return { ok: false, message: 'Регенерация достигла максимального 50 уровня.' };
    const cost = GAME_RULES.repairUpgradeCost(level);
    if (player.credits < cost) return { ok: false, message: `Улучшение регенерации стоит ${cost} кр. Не хватает средств.` };
    player.credits -= cost;
    player.repairLevel = level + 1;
    const hull = SHIP_TYPES[player.hullId] || SHIP_TYPES.fast;
    const totalRate = GAME_RULES.repairRate(player, hull);
    setNotice(player, `Регенерация корпуса: уровень ${player.repairLevel}/50 · ${totalRate.toFixed(2)} HP/с. Восстановление начинается через 2,6 сек. после попадания.`);
    return { ok: true, message: player.notice };
  }
  if (action === 'weapon' || action === 'engine') {
    const levelKey = action === 'weapon' ? 'weaponLevel' : 'engineLevel';
    if (player[levelKey] >= 5) return { ok: false, message: 'Достигнут максимальный уровень улучшения.' };
    const cost = (action === 'weapon' ? 180 : 150) * player[levelKey];
    if (player.credits < cost) return { ok: false, message: `Улучшение стоит ${cost} кр. Не хватает средств.` };
    player.credits -= cost;
    player[levelKey]++;
    const label = action === 'weapon' ? 'Орудийная система' : 'Двигатель';
    setNotice(player, action === 'weapon' && player.hullId === 'pigamar' && player.weaponLevel === 5
      ? 'Орудийная система: уровень 5. Запущен звёздный залп из 5 красных ракет!'
      : `${label}: уровень ${player[levelKey]}.`);
    return { ok: true, message: player.notice };
  }
  return { ok: false, message: 'Неизвестная команда.' };
}

function awardEnemyDefeat(room, enemy, owner, now) {
  if (owner) {
    const baseReward = enemy.type === 'raider' ? 55 : 35;
    const reward = Math.max(1, Math.round(baseReward * (1 + room.settings.reward / 100)));
    owner.kills++; owner.credits += reward;
    owner.score += Math.round((enemy.type === 'raider' ? 90 : 55) * (1 + room.settings.reward / 100));
    setNotice(owner, enemy.type === 'boss' ? 'Босс уничтожен! База Гелиос спасена.' : `Пират уничтожен: +${reward} кр.`);
  }
  if (room.mode === 'siege' && enemy.type === 'boss' && room.siege?.phase === 'boss') {
    room.siege.bossHp = 0;
    room.siege.phase = 'victory';
    room.siege.outcome = 'victory';
    const bossReward = Math.max(1, Math.round(1800 * (1 + room.settings.reward / 100)));
    for (const pilot of room.players.values()) {
      pilot.credits += bossReward;
      pilot.score += 3000;
      setNotice(pilot, `ПОБЕДА! «ПОЖИРАТЕЛЬ ГЕЛИОСА» уничтожен. Награда: ${bossReward} кр.`);
    }
    addChat(room, { id: makeId(), name: 'СИСТЕМА', text: 'ПОБЕДА! БОСС УНИЧТОЖЕН. ГЕЛИОС СОХРАНЁН!', ts: now, system: true });
  }
}

function updateRoom(room, dt) {
  const now = Date.now();
  room.worldTime += dt;

  // Remove abandoned pilots.
  for (const [id, p] of room.players) {
    if (now - p.lastSeen > PLAYER_IDLE_MS) {
      room.players.delete(id);
      if (p.socket && p.socket.readyState === WebSocket.OPEN) p.socket.close(4001, 'Idle timeout');
      p.socket = null;
      addChat(room, { id: makeId(), name: 'СИСТЕМА', text: `${p.name} потерял связь.`, ts: now, system: true });
    }
  }
  if (!room.players.size) return;

  if (room.mode === 'siege') {
    updateSiegeRoom(room, now);
    if (room.siege?.outcome) {
      room.enemies.length = 0;
      room.bullets.length = 0;
    }
  } else if (room.mode === 'blitz') {
    const blitz = room.blitz;
    if (blitz && !blitz.outcome && blitz.endAt && now >= blitz.endAt) {
      const winner = BLITZ_RULES.chooseWinner(room.players.values());
      blitz.outcome = 'finished';
      blitz.winnerId = winner?.id || null;
      blitz.winnerName = winner?.name || 'Нет победителя';
      blitz.endedAt = now;
      room.enemies.length = 0;
      room.bullets.length = 0;
      addChat(room, { id: makeId(), name: 'СИСТЕМА', text: winner ? `БЛИЦ ЗАВЕРШЁН! Победитель: ${winner.name} — ${winner.kills} уничтоженных пиратов.` : 'БЛИЦ ЗАВЕРШЁН. Победитель не определён.', ts: now, system: true });
    }
    if (blitz?.outcome) return;
    if (blitz?.startedAt) {
      blitz.wave = BLITZ_RULES.waveAt(blitz.startedAt, now);
      room.wave = blitz.wave;
      const desiredEnemies = BLITZ_RULES.maxActiveEnemies(room.players.size, blitz.wave);
      if (room.enemies.length < desiredEnemies && now >= room.nextEnemyAt) {
        spawnEnemy(room);
        room.nextEnemyAt = now + BLITZ_RULES.spawnIntervalMs(blitz.wave);
      }
    }
  } else {
    // Keep free sectors lively without overwhelming small groups.
    const desiredEnemies = room.mode === 'solo'
      ? Math.min(7, 4 + Math.floor(room.wave / 2))
      : Math.min(20, 7 + room.players.size * 3 + Math.floor(room.wave / 2));
    if (room.enemies.length < desiredEnemies && now >= room.nextEnemyAt) {
      spawnEnemy(room);
      room.nextEnemyAt = now + rand(900, 1800);
    }
    if (room.enemies.length === 0 && now >= room.nextWaveAt) {
      room.wave = Math.min(12, room.wave + 1);
      room.nextWaveAt = now + 12000;
    }
  }
  if (room.asteroids.length < 48 && Math.random() < 0.012) {
    room.asteroids.push(...createAsteroids(Math.min(2, 48 - room.asteroids.length), room.asteroids));
    room.asteroidVersion++;
  }

  for (const p of room.players.values()) {
    if (p.hp <= 0) {
      if (now >= p.respawnAt) {
        const s = room.stations.find(station => station.base) || room.stations[0];
        p.x = s.x + rand(-150, 150); p.y = s.y + rand(-150, 150);
        p.vx = 0; p.vy = 0; p.hp = p.maxHp; p.shield = p.maxShield; p.lastDamageAt = 0; p.boost = 100;
        p.ore = Math.floor(p.ore * 0.65);
        setNotice(p, 'Корабль восстановлен на станции. Потеряно 35% груза.');
      }
      continue;
    }
    const i = p.input;
    const hull = SHIP_TYPES[p.hullId] || SHIP_TYPES.fast;
    // Arcade flight: no sideways drift. Reverse input turns the hull through
    // 180 degrees while preserving speed; Space (or its remapped key) stops now.
    const boostActive = i.boost && p.boost > 0 && (i.moveActive ? i.moveMagnitude > 0.9 : (i.up && !i.down));
    const thrust = 235 * hull.stats.thrust * (1 + (p.engineLevel - 1) * 0.11);
    const maxSpeed = (boostActive ? 490 : 340) * hull.stats.speed;
    GAME_RULES.updateArcadeFlight(p, i, dt, { thrust, maxSpeed, boostAvailable: p.boost > 0 });
    if (boostActive && !i.stop) p.boost = Math.max(0, p.boost - 32 * dt);
    else p.boost = Math.min(100, p.boost + 13 * dt);
    if (p.shield < p.maxShield && now - p.lastDamageAt > 1800) p.shield = Math.min(p.maxShield, p.shield + 8 * (Number(hull.stats.shieldRegenMultiplier) || 1) * dt);
    const repairRate = GAME_RULES.repairRate(p, hull);
    if (repairRate > 0 && p.hp < p.maxHp && now - p.lastDamageAt > 2600) {
      p.hp = Math.min(p.maxHp, p.hp + repairRate * dt);
    }
    p.x = clamp(p.x + p.vx * dt, 28, WORLD.width - 28);
    p.y = clamp(p.y + p.vy * dt, 28, WORLD.height - 28);

    // Asteroid ramming is authoritative and resolves overlap before the next snapshot.
    for (const rock of room.asteroids) {
      if (rock._dead) continue;
      const dx = p.x - rock.x, dy = p.y - rock.y;
      const distance = Math.hypot(dx, dy) || 0.001;
      const contact = rock.r + 19;
      if (distance >= contact) continue;
      const nx = dx / distance, ny = dy / distance;
      p.x = rock.x + nx * contact; p.y = rock.y + ny * contact;
      const impactSpeed = Math.hypot(p.vx, p.vy);
      const toward = p.vx * nx + p.vy * ny;
      if (toward < 0) { p.vx -= 1.65 * toward * nx; p.vy -= 1.65 * toward * ny; }
      if (now - (p.lastCollisionAt || 0) > 700 && impactSpeed > 55) {
        p.lastCollisionAt = now;
        const hull = SHIP_TYPES[p.hullId] || SHIP_TYPES.fast;
        const incoming = GAME_RULES.incomingProjectileDamage(p, hull, Math.min(18, 5 + impactSpeed * 0.025));
        const absorbed = Math.min(p.shield, incoming);
        p.shield -= absorbed; p.hp -= Math.max(0, incoming - absorbed); p.lastDamageAt = now;
        setNotice(p, 'Столкновение с астероидом!');
        if (p.hp <= 0) { p.hp = 0; p.deaths++; p.respawnAt = now + 4200; setNotice(p, 'Корабль уничтожен при столкновении. Восстановление через 4 секунды.'); }
      }
      break;
    }

    // Weapons and hostile projectiles are disabled inside the protected base perimeter.
    if (i.shoot && !isInsideSafeZone(p, room) && !(room.mode === 'siege' && room.siege?.outcome) && !(room.mode === 'blitz' && room.blitz?.outcome) && now >= p.fireAt) {
      const spread = p.weaponLevel >= 4 ? 0.035 : 0.018;
      const aim = i.fireAlongHeading === true ? p.angle : (Number.isFinite(i.aimAngle) ? i.aimAngle : p.angle);
      const a = aim + rand(-spread, spread);
      const isMissile = hull.stats.missile;
      const shotSpeed = isMissile ? 360 * (1 + 0.25 * (p.weaponLevel - 1)) : 690;
      // Regular guns gain damage progressively by tier. The fifth tier keeps
      // the previous total three-shot volley budget; Pigamar's missile damage
      // and five-warhead tier remain unchanged.
      const regularMainDamage = [0, 1, 1.15, 1.3, 1.55, 2.0][Math.max(1, Math.min(5, p.weaponLevel))];
      const sideTierDamage = [0, 0, 0, 0.30, 0.60, 1.0][Math.max(1, Math.min(5, p.weaponLevel))];
      const damage = (isMissile ? (Number(hull.stats.missileDamage) || 2) : regularMainDamage) * hull.stats.weaponDamage;
      const sideDamage = sideTierDamage * hull.stats.weaponDamage;
      const chainDamage = isMissile ? 0 : GAME_RULES.plasmaChainDamage(hull, p.weaponLevel, damage);
      const isShotgun = hull.stats.weaponStyle === 'shotgun';
      if (isShotgun) {
        const pelletCounts = [0, 5, 6, 7, 8, 9];
        const pelletCount = pelletCounts[Math.max(1, Math.min(5, p.weaponLevel))];
        const damageBudget = (regularMainDamage + (p.weaponLevel >= 3 ? sideTierDamage * 2 : 0)) * hull.stats.weaponDamage;
        const halfArc = 0.30 + (p.weaponLevel - 1) * 0.035;
        const pelletSpeed = 620;
        for (let pellet = 0; pellet < pelletCount; pellet++) {
          const centered = pellet - (pelletCount - 1) / 2;
          const aa = a + centered * (halfArc * 2 / Math.max(1, pelletCount - 1)) + rand(-0.012, 0.012);
          addBullet(room, { id: makeId(), owner: p.id, team: 'player', kind: 'pellet', weaponLevel: p.weaponLevel,
            x: p.x + Math.cos(aa) * 25, y: p.y + Math.sin(aa) * 25,
            vx: p.vx * 0.2 + Math.cos(aa) * pelletSpeed, vy: p.vy * 0.2 + Math.sin(aa) * pelletSpeed,
            life: 0.66, damage: damageBudget / pelletCount, radius: 3, angle: aa });
        }
      } else {
        // Pigamar: levels 1-4 add one missile each; tier 5 fires five star-shaped warheads.
        const missileCount = isMissile ? p.weaponLevel : 1;
        const missileKind = isMissile && p.weaponLevel >= 5 ? 'star-missile' : 'missile';
        for (let missileIndex = 0; missileIndex < missileCount; missileIndex++) {
          const centered = missileIndex - (missileCount - 1) / 2;
          const offset = missileCount === 1 ? 0 : centered * (p.weaponLevel >= 5 ? 0.19 : 0.12);
          const aa = a + offset;
          const sideOffset = missileCount === 1 ? 0 : centered * 8;
          const perpendicularX = -Math.sin(aa), perpendicularY = Math.cos(aa);
          addBullet(room, { id: makeId(), owner: p.id, team: 'player', kind: isMissile ? missileKind : (p.hullId === 'myoplasma' ? 'plasma' : 'bolt'),
            weaponLevel: p.weaponLevel, speed: shotSpeed, homingRange: Number(hull.stats.missileRange) || 780,
            homingTurnRate: Number(hull.stats.missileTurnRate) || 2.7, chainDamage: missileIndex === 0 ? chainDamage : 0,
            chainRadius: Number(hull.stats.chainRadius) || 0,
            x: p.x + Math.cos(aa) * 28 + perpendicularX * sideOffset, y: p.y + Math.sin(aa) * 28 + perpendicularY * sideOffset,
            vx: p.vx * 0.25 + Math.cos(aa) * shotSpeed, vy: p.vy * 0.25 + Math.sin(aa) * shotSpeed,
            life: isMissile ? 2.25 : 1.05, damage, radius: isMissile ? (p.weaponLevel >= 5 ? 8 : 6) : 4, angle: aa });
        }
        if (p.weaponLevel >= 3 && !isMissile) {
          const side = 0.11;
          for (const sign of [-1, 1]) {
            const aa = a + sign * side;
            addBullet(room, { id: makeId(), owner: p.id, team: 'player', kind: 'bolt', weaponLevel: p.weaponLevel, x: p.x + Math.cos(aa) * 23, y: p.y + Math.sin(aa) * 23,
              vx: p.vx * 0.25 + Math.cos(aa) * 650, vy: p.vy * 0.25 + Math.sin(aa) * 650,
              life: 0.9, damage: sideDamage, radius: 3, angle: aa });
          }
        }
      }
      const baseDelay = Math.max(100, 255 - p.weaponLevel * 22);
      const currentSpeed = Math.hypot(p.vx, p.vy);
      const movingFire = GAME_RULES.shipFireDelayMultiplier(hull, currentSpeed, maxSpeed);
      p.fireAt = now + Math.max(isShotgun ? 285 : 100, baseDelay * hull.stats.fireDelay * movingFire);
    }
  }

  // Repair frigates support nearby allies. The strongest nearby repair field
  // is used per target, so overlapping engineers do not stack infinitely.
  const supportedRepairRates = new Map();
  for (const source of room.players.values()) {
    if (source.hp <= 0) continue;
    const sourceHull = SHIP_TYPES[source.hullId] || SHIP_TYPES.fast;
    const supportRate = Number(sourceHull.stats.allyRepairRate) || 0;
    const supportRadius = Number(sourceHull.stats.allyRepairRadius) || 0;
    if (supportRate <= 0 || supportRadius <= 0) continue;
    const radiusSquared = supportRadius * supportRadius;
    for (const ally of room.players.values()) {
      if (ally === source || ally.hp <= 0 || dist2(source, ally) > radiusSquared) continue;
      supportedRepairRates.set(ally.id, Math.max(supportedRepairRates.get(ally.id) || 0, supportRate));
    }
  }
  for (const [playerId, rate] of supportedRepairRates) {
    const ally = room.players.get(playerId);
    if (ally && ally.hp > 0 && ally.hp < ally.maxHp) ally.hp = Math.min(ally.maxHp, ally.hp + rate * dt);
  }

  // Enemy steering and fire. In Siege, a share of the attackers targets the
  // Helios core while the rest pressure pilots; the boss always threatens base.
  const livePlayers = Array.from(room.players.values()).filter(p => p.hp > 0 && !isInsideSafeZone(p, room));
  const helios = room.stations.find(s => s.base) || room.stations[0];
  for (const e of room.enemies) {
    if (isInsideSafeZone(e, room)) keepOutsideSafeZone(e, 18, room);
    let playerTarget = null;
    if (livePlayers.length) {
      playerTarget = livePlayers[0];
      let bestPlayerDistance = dist2(e, playerTarget);
      for (const candidate of livePlayers.slice(1)) {
        const d = dist2(e, candidate);
        if (d < bestPlayerDistance) { bestPlayerDistance = d; playerTarget = candidate; }
      }
    }
    const baseTarget = room.mode === 'siege' && e.targetBase ? helios : null;
    const steeringTarget = baseTarget || playerTarget;
    if (!steeringTarget) { e.vx *= 0.96; e.vy *= 0.96; continue; }

    const a = Math.atan2(steeringTarget.y - e.y, steeringTarget.x - e.x);
    e.angle = a;
    const d = Math.sqrt(dist2(e, steeringTarget));
    const move = d > (baseTarget ? 205 : 260) ? 1 : d < 170 ? -0.5 : 0.1;
    e.vx = (e.vx + Math.cos(a) * e.speed * move * dt) * 0.985;
    e.vy = (e.vy + Math.sin(a) * e.speed * move * dt) * 0.985;
    const ev = Math.hypot(e.vx, e.vy);
    if (ev > e.speed) { e.vx = e.vx / ev * e.speed; e.vy = e.vy / ev * e.speed; }
    e.x = clamp(e.x + e.vx * dt, 40, WORLD.width - 40);
    e.y = clamp(e.y + e.vy * dt, 40, WORLD.height - 40);

    if (room.mode === 'siege' && e.targetBase && dist2(e, helios) < 238 * 238 && now >= (e.baseAttackAt || 0)) {
      room.siege.baseHp = Math.max(0, room.siege.baseHp - SIEGE_RULES.baseDamage(e.type, room.siege.wave));
      e.baseAttackAt = now + (e.type === 'boss' ? 1000 : 2300);
      e.vx *= 0.55; e.vy *= 0.55;
    }

    // Aim at pilots even if this enemy is currently steering toward the core.
    if (playerTarget) {
      const playerAngle = Math.atan2(playerTarget.y - e.y, playerTarget.x - e.x);
      const playerDistance = Math.hypot(playerTarget.x - e.x, playerTarget.y - e.y);
      if (playerDistance < 720 && now >= e.fireAt && !isInsideSafeZone(playerTarget, room)) {
        if (e.type === 'boss') {
          for (let n = -2; n <= 2; n++) {
            const aa = playerAngle + n * 0.19;
            addBullet(room, { id: makeId(), owner: e.id, team: 'enemy', kind: 'boss-plasma',
              x: e.x + Math.cos(aa) * 62, y: e.y + Math.sin(aa) * 62,
              vx: Math.cos(aa) * 390, vy: Math.sin(aa) * 390,
              life: 2.4, damage: 11 * (1 + room.settings.mobDamage / 100), radius: 8 });
          }
          e.fireAt = now + 1450;
        } else {
          const spread = rand(-0.07, 0.07), aa = playerAngle + spread;
          let baseDamage = room.mode === 'solo' ? (e.type === 'raider' ? 9 : 6) : (e.type === 'raider' ? 13 : 9);
          if (room.mode === 'siege') baseDamage = (e.type === 'raider' ? 8 : 5) * (1 + (room.siege.wave - 1) * 0.055);
          if (room.mode === 'blitz') baseDamage = (e.type === 'raider' ? 11 : 7) * (1 + ((room.blitz?.wave || 1) - 1) * 0.06);
          const damage = Math.max(0.5, baseDamage * (1 + room.settings.mobDamage / 100));
          addBullet(room, { id: makeId(), owner: e.id, team: 'enemy', x: e.x + Math.cos(aa) * 23, y: e.y + Math.sin(aa) * 23,
            vx: Math.cos(aa) * 420, vy: Math.sin(aa) * 420, life: 1.9, damage, radius: 5 });
          e.fireAt = now + (e.type === 'raider' ? 1350 : 1750);
        }
      }
    }
  }
  if (room.mode === 'siege' && room.siege?.phase === 'boss' && room.siege.bossId) {
    const boss = room.enemies.find(e => e.id === room.siege.bossId);
    room.siege.bossHp = boss ? Math.max(0, boss.hp) : 0;
  }

  // Ships ram each other after enemy movement; separate both bodies to prevent sticking.
  for (const enemy of room.enemies) {
    for (const p of room.players.values()) {
      if (p.hp <= 0 || isInsideSafeZone(p, room)) continue;
      const dx = p.x - enemy.x, dy = p.y - enemy.y;
      const distance = Math.hypot(dx, dy) || 0.001;
      const contact = enemy.radius + 19;
      if (distance >= contact) continue;
      const nx = dx / distance, ny = dy / distance;
      p.x = enemy.x + nx * contact; p.y = enemy.y + ny * contact;
      const relative = (p.vx - enemy.vx) * nx + (p.vy - enemy.vy) * ny;
      if (relative < 0) { p.vx -= 1.45 * relative * nx; p.vy -= 1.45 * relative * ny; enemy.vx += .45 * relative * nx; enemy.vy += .45 * relative * ny; }
      if (now - (p.lastCollisionAt || 0) > 700 && Math.abs(relative) > 60) {
        p.lastCollisionAt = now;
        const hull = SHIP_TYPES[p.hullId] || SHIP_TYPES.fast;
        const incoming = GAME_RULES.incomingProjectileDamage(p, hull, Math.min(22, 7 + Math.abs(relative) * 0.03));
        const absorbed = Math.min(p.shield, incoming);
        p.shield -= absorbed; p.hp -= Math.max(0, incoming - absorbed); p.lastDamageAt = now;
        enemy.hp = Math.max(0, enemy.hp - Math.min(2, Math.abs(relative) * 0.004));
        setNotice(p, 'Столкновение с вражеским кораблём!');
        if (p.hp <= 0) { p.hp = 0; p.deaths++; p.respawnAt = now + 4200; }
        if (enemy.hp <= 0) awardEnemyDefeat(room, enemy, p, now);
      }
    }
  }

  // Projectile movement and collisions.
  const aliveBullets = [];
  for (const b of room.bullets) {
    if ((b.kind === 'missile' || b.kind === 'star-missile') && room.enemies.length) {
      const homingRange = Number(b.homingRange) || 780;
      let target = null, best = homingRange * homingRange;
      for (const e of room.enemies) { const d = dist2(b, e); if (e.hp > 0 && d < best) { best = d; target = e; } }
      if (target) {
        const desired = Math.atan2(target.y - b.y, target.x - b.x);
        const current = Math.atan2(b.vy, b.vx);
        const delta = Math.atan2(Math.sin(desired - current), Math.cos(desired - current));
        const turnRate = Number(b.homingTurnRate) || 2.7;
        const turn = clamp(delta, -turnRate * dt, turnRate * dt);
        const nextAngle = current + turn;
        const homingSpeed = b.speed || Math.hypot(b.vx, b.vy);
        b.vx = Math.cos(nextAngle) * homingSpeed; b.vy = Math.sin(nextAngle) * homingSpeed; b.angle = nextAngle;
      }
    }
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0 || b.x < 0 || b.y < 0 || b.x > WORLD.width || b.y > WORLD.height) continue;
    if (b.team === 'enemy' && isInsideSafeZone(b, room)) continue;
    let hit = false;
    if (b.team === 'player') {
      for (const e of room.enemies) {
        if (e.hp <= 0) continue;
        const rr = e.radius + b.radius;
        if (dist2(b, e) < rr * rr) {
          e.hp = Math.max(0, e.hp - b.damage);
          hit = true;
          if (e.hp <= 0) awardEnemyDefeat(room, e, room.players.get(b.owner), now);

          // Myoplasma's main plasma bolt arcs once to one nearby secondary foe.
          if (b.chainDamage > 0 && b.chainRadius > 0) {
            let chainTarget = null;
            let chainDistance = b.chainRadius * b.chainRadius;
            for (const candidate of room.enemies) {
              if (candidate === e || candidate.hp <= 0) continue;
              const distance = dist2(e, candidate);
              if (distance < chainDistance) { chainDistance = distance; chainTarget = candidate; }
            }
            if (chainTarget) {
              chainTarget.hp = Math.max(0, chainTarget.hp - b.chainDamage);
              if (chainTarget.hp <= 0) awardEnemyDefeat(room, chainTarget, room.players.get(b.owner), now);
            }
          }
          break;
        }
      }
      if (!hit) {
        for (const rock of room.asteroids) {
          if (rock._dead) continue;
          const rr = rock.r + b.radius;
          if (dist2(b, rock) < rr * rr) {
            rock.hp -= b.damage;
            hit = true;
            if (rock.hp <= 0) {
              const owner = room.players.get(b.owner);
              if (owner) { owner.ore += rock.ore; owner.mined += rock.ore; setNotice(owner, `Добыто ${rock.ore} ед. руды.`); }
              rock._dead = true;
            }
            break;
          }
        }
      }
    } else {
      for (const p of room.players.values()) {
        if (p.hp <= 0 || isInsideSafeZone(p, room)) continue;
        const rr = 19 + b.radius;
        if (dist2(b, p) < rr * rr) {
          p.lastDamageAt = now;
          const playerHull = SHIP_TYPES[p.hullId] || SHIP_TYPES.fast;
          const incoming = GAME_RULES.incomingProjectileDamage(p, playerHull, b.damage);
          const absorbed = Math.min(p.shield, incoming);
          p.shield -= absorbed;
          p.hp -= Math.max(0, incoming - absorbed);
          setNotice(p, absorbed >= b.damage ? 'Щит поглотил попадание.' : `Попадание! Корпус: ${Math.max(0, Math.ceil(p.hp))}%`);
          hit = true;
          if (p.hp <= 0) { p.hp = 0; p.deaths++; p.respawnAt = now + 4200; setNotice(p, 'Корабль уничтожен. Автоматическое восстановление через 4 секунды.'); }
          break;
        }
      }
    }
    if (!hit) aliveBullets.push(b);
  }
  room.bullets = aliveBullets;
  room.enemies = room.enemies.filter(e => e.hp > 0);
  const asteroidCountBefore = room.asteroids.length;
  room.asteroids = room.asteroids.filter(a => !a._dead);
  if (room.asteroids.length !== asteroidCountBefore) room.asteroidVersion++;
  if (room.mode === 'siege' && room.siege && room.siege.baseHp <= 0 && !room.siege.outcome) {
    room.siege.baseHp = 0;
    room.siege.phase = 'defeat';
    room.siege.outcome = 'defeat';
    addChat(room, { id: makeId(), name: 'СИСТЕМА', text: 'БАЗА ГЕЛИОС УНИЧТОЖЕНА. ОБОРОНА ПРОВАЛЕНА.', ts: now, system: true });
  }
}

function getRoomSnapshot(room) {
  // All clients in a room consume the same simulation snapshot. Build these
  // arrays once per 30 Hz world tick instead of once per requesting player.
  if (room.snapshotCache && room.snapshotCacheAt === room.worldTime) return room.snapshotCache;
  room.snapshotCacheAt = room.worldTime;
  room.snapshotCache = {
    room: room.code, mode: room.mode, maxPlayers: room.maxPlayers, world: WORLD,
    serverTime: Date.now(), wave: room.wave, settings: room.settings, safeZone: room.safeZone,
    players: Array.from(room.players.values()).map(p => ({
      id: p.id, name: p.name, hullId: p.hullId, x: p.x, y: p.y, vx: p.vx, vy: p.vy, angle: p.angle,
      hp: p.hp, maxHp: p.maxHp, shield: p.shield, maxShield: p.maxShield, boost: p.boost, ore: p.ore, credits: p.credits,
      kills: p.kills, color: p.color, weaponLevel: p.weaponLevel, engineLevel: p.engineLevel, repairLevel: p.repairLevel || 0, shipChanges: p.shipChanges || 0, boosting: p.boosting === true,
      score: p.score, deaths: p.deaths, respawnIn: p.hp <= 0 ? Math.max(0, p.respawnAt - Date.now()) : 0
    })),
    enemies: room.enemies.map(e => ({ id: e.id, type: e.type, x: e.x, y: e.y, vx: e.vx, vy: e.vy, angle: e.angle, hp: e.hp, maxHp: e.maxHp, radius: e.radius })),
    asteroids: room.asteroids.map(a => ({ id: a.id, x: a.x, y: a.y, r: a.r, hp: a.hp, maxHp: a.maxHp, ore: a.ore, red: a.red === true, seed: a.seed })),
    bullets: room.bullets.map(b => ({ id: b.id, team: b.team, kind: b.kind || 'bolt', weaponLevel: b.weaponLevel || 1, x: b.x, y: b.y, vx: b.vx, vy: b.vy, angle: b.angle, radius: b.radius })),
    stations: room.stations,
    playerCount: room.players.size,
    siege: room.siege ? {
      wave: room.siege.wave, totalWaves: room.siege.totalWaves, phase: room.siege.phase,
      spawnRemaining: room.siege.spawnRemaining, spawnTotal: room.siege.spawnTotal,
      baseHp: room.siege.baseHp, baseMaxHp: room.siege.baseMaxHp,
      bossHp: room.siege.bossHp, bossMaxHp: room.siege.bossMaxHp,
      outcome: room.siege.outcome
    } : null,
    blitz: room.blitz ? {
      durationMs: room.blitz.durationMs,
      startedAt: room.blitz.startedAt,
      endAt: room.blitz.endAt,
      remainingMs: BLITZ_RULES.remainingMs(room.blitz, Date.now()),
      wave: room.blitz.wave,
      outcome: room.blitz.outcome,
      winnerId: room.blitz.winnerId,
      winnerName: room.blitz.winnerName
    } : null
  };
  return room.snapshotCache;
}

function publicState(room, playerId, knownChatVersion = -1, knownAsteroidVersion = -1) {
  const me = room.players.get(playerId);
  if (!me) return null;
  const common = getRoomSnapshot(room);
  return {
    ...common,
    me: { id: me.id, name: me.name, notice: me.notice, noticeSeq: me.noticeSeq || 0, noticeType: me.noticeType || '', noticeData: me.noticeData || null, docked: Boolean(nearestStation(room, me)) },
    asteroidVersion: room.asteroidVersion,
    // Static asteroid positions are sent once, then only when the field changes.
    asteroids: knownAsteroidVersion === room.asteroidVersion ? null : common.asteroids,
    chatVersion: room.chatVersion,
    // null means no new chat; the browser keeps its existing transcript.
    chat: knownChatVersion === room.chatVersion ? null : room.chat.slice(-30)
  };
}

function wsSend(ws, payload) {
  if (!ws || ws.readyState !== WebSocket.OPEN) return false;
  // Disconnect slow consumers instead of allowing an unbounded send buffer.
  if (ws.bufferedAmount > WS_MAX_BUFFERED_BYTES) {
    ws.close(1013, 'Slow client');
    return false;
  }
  try {
    ws.send(JSON.stringify(payload), (error) => {
      if (error && ws.readyState === WebSocket.OPEN) ws.terminate();
    });
    return true;
  } catch {
    try { ws.terminate(); } catch {}
    return false;
  }
}

function detachSocketPlayer(ws, announce = true) {
  const room = ws.room;
  const player = ws.player;
  if (!room || !player) return;
  // An older socket may close after a reconnect has already replaced it.
  // It must not remove the player now owned by the newer socket.
  if (player.socket !== ws || room.players.get(player.id) !== player) {
    ws.room = null;
    ws.player = null;
    return;
  }
  room.players.delete(player.id);
  if (player.socket === ws) player.socket = null;
  if (announce) {
    addChat(room, { id: makeId(), name: 'СИСТЕМА', text: `${player.name} покинул сектор.`, ts: Date.now(), system: true });
  }
  ws.room = null;
  ws.player = null;
}

function sendSocketState(ws) {
  // Never queue stale world snapshots behind a slow connection: the next tick
  // will deliver a fresher state once the browser drains its receive buffer.
  if (!ws || ws.bufferedAmount > WS_STATE_SKIP_BUFFERED_BYTES) return;
  if (!ws.room || !ws.player || ws.readyState !== WebSocket.OPEN) return;
  if (ws.room.players.get(ws.player.id) !== ws.player) {
    ws.close(4004, 'Pilot no longer exists');
    return;
  }
  const state = publicState(ws.room, ws.player.id, ws.chatVersion, ws.asteroidVersion);
  if (!state) {
    ws.close(4004, 'Pilot no longer exists');
    return;
  }
  if (wsSend(ws, { type: 'state', state })) {
    ws.chatVersion = state.chatVersion;
    ws.asteroidVersion = state.asteroidVersion;
  }
}

const wss = new WebSocketServer({
  noServer: true,
  clientTracking: true,
  maxPayload: MAX_WS_MESSAGE_BYTES,
  perMessageDeflate: false
});

function validWebSocketOrigin(req) {
  const origin = req.headers.origin;
  const requestHost = req.headers.host;
  if (typeof origin !== 'string' || typeof requestHost !== 'string') return false;
  try {
    const parsed = new URL(origin);
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    const expectedProtocol = forwardedProto === 'https' || req.socket.encrypted ? 'https:' : 'http:';
    const normalizedOrigin = parsed.origin.replace(/\/$/, '');
    const sameOrigin = parsed.protocol === expectedProtocol && parsed.host.toLowerCase() === requestHost.toLowerCase();
    return sameOrigin || (parsed.protocol === expectedProtocol && ALLOWED_ORIGINS.has(normalizedOrigin));
  } catch {
    return false;
  }
}

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.authenticated = false;
  ws.chatVersion = -1;
  ws.asteroidVersion = -1;
  ws.room = null;
  ws.player = null;
  wsClients.add(ws);

  const helloTimer = setTimeout(() => {
    if (!ws.authenticated) ws.close(1008, 'Authentication required');
  }, WS_HELLO_TIMEOUT_MS);
  helloTimer.unref?.();

  ws.on('pong', () => { ws.isAlive = true; });
  ws.on('message', (raw, isBinary) => {
    try {
    if (isBinary) {
      ws.close(1003, 'Text messages only');
      return;
    }
    let message;
    try {
      message = JSON.parse(raw.toString('utf8'));
    } catch {
      ws.close(1007, 'Invalid JSON');
      return;
    }
    if (!message || typeof message !== 'object' || Array.isArray(message)) {
      ws.close(1008, 'Invalid message');
      return;
    }

    if (!ws.authenticated) {
      if (message.type !== 'hello' || typeof message.room !== 'string' || typeof message.player !== 'string' || !/^[a-f0-9]{32}$/.test(message.player)) {
        ws.close(1008, 'Authentication required');
        return;
      }
      const room = rooms.get(message.room.trim().toUpperCase());
      const player = room && room.players.get(message.player);
      if (!room || !player) {
        wsSend(ws, { type: 'error', message: 'Комната или пилот не найдены. Зайдите в игру заново.' });
        ws.close(1008, 'Invalid session');
        return;
      }
      if (player.socket && player.socket !== ws && player.socket.readyState === WebSocket.OPEN) {
        player.socket.close(4002, 'Session connected elsewhere');
      }
      ws.authenticated = true;
      ws.room = room;
      ws.player = player;
      player.socket = ws;
      player.lastSeen = Date.now();
      clearTimeout(helloTimer);
      sendSocketState(ws);
      return;
    }

    const room = ws.room;
    const player = ws.player;
    if (!room || !player || room.players.get(player.id) !== player) {
      ws.close(4004, 'Pilot no longer exists');
      return;
    }
    player.lastSeen = Date.now();

    if (message.type === 'ping') {
      wsSend(ws, { type: 'pong', nonce: Number.isFinite(message.nonce) ? message.nonce : 0, serverTime: Date.now() });
      return;
    }

    if (message.type === 'input') {
      const input = message.input;
      if (!input || typeof input !== 'object' || Array.isArray(input)) return;
      player.input = {
        up: input.up === true,
        down: input.down === true,
        turnLeft: input.turnLeft === true,
        turnRight: input.turnRight === true,
        boost: input.boost === true,
        stop: input.stop === true,
        moveActive: input.moveActive === true,
        moveAngle: typeof input.moveAngle === 'number' && Number.isFinite(input.moveAngle)
          ? clamp(input.moveAngle, -Math.PI * 2, Math.PI * 2) : player.angle,
        moveMagnitude: typeof input.moveMagnitude === 'number' && Number.isFinite(input.moveMagnitude)
          ? clamp(input.moveMagnitude, 0, 1) : 0,
        shoot: input.shoot === true,
        fireAlongHeading: input.fireAlongHeading === true,
        aimAngle: typeof input.aimAngle === 'number' && Number.isFinite(input.aimAngle)
          ? clamp(input.aimAngle, -Math.PI * 2, Math.PI * 2) : player.angle
      };
      return;
    }

    if (message.type === 'action') {
      const action = typeof message.action === 'string' ? message.action : '';
      if (!['sell', 'repair', 'weapon', 'engine', 'switch-ship'].includes(action)) {
        wsSend(ws, { type: 'action_result', action, ok: false, message: 'Неизвестная команда.' });
        return;
      }
      const result = performAction(room, player, action, { hullId: typeof message.hullId === 'string' ? message.hullId : '' });
      wsSend(ws, { type: 'action_result', action, ...result, noticeSeq: player.noticeSeq || 0 });
      return;
    }

    if (message.type === 'chat') {
      if (typeof message.text !== 'string') return;
      const text = cleanText(message.text, 180);
      if (!text) {
        wsSend(ws, { type: 'error', message: 'Пустое сообщение.' });
        return;
      }
      addChat(room, { id: makeId(), name: player.name, text, ts: Date.now(), color: player.color });
      wsSend(ws, { type: 'chat_sent' });
      return;
    }

    if (message.type === 'leave') {
      detachSocketPlayer(ws, true);
      wsSend(ws, { type: 'left' });
      ws.close(1000, 'Player left');
      return;
    }

    wsSend(ws, { type: 'error', message: 'Неизвестный тип сообщения.' });
    } catch (error) {
      console.error('WebSocket message handler failed:', error && error.message ? error.message : 'unknown error');
      wsSend(ws, { type: 'error', message: 'Внутренняя ошибка обработки сообщения.' });
      if (ws.readyState === WebSocket.OPEN) ws.close(1011, 'Internal server error');
    }
  });

  ws.on('close', () => {
    clearTimeout(helloTimer);
    wsClients.delete(ws);
    detachSocketPlayer(ws, true);
  });
  ws.on('error', () => {
    // The close event performs common player and room cleanup.
  });
});

function sendJson(res, status, data) {
  const body = Buffer.from(JSON.stringify(data));
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Vary': 'Accept-Encoding',
    'X-Content-Type-Options': 'nosniff'
  };
  const acceptEncoding = res.req?.headers?.['accept-encoding'] || '';
  if (body.length >= 512 && /\bgzip\b/.test(acceptEncoding)) {
    headers['Content-Encoding'] = 'gzip';
    res.writeHead(status, headers);
    const gzip = zlib.createGzip({ level: zlib.constants.Z_BEST_SPEED });
    gzip.on('error', () => res.destroy());
    gzip.pipe(res);
    gzip.end(body);
    return;
  }
  headers['Content-Length'] = body.length;
  res.writeHead(status, headers);
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const contentType = String(req.headers['content-type'] || '').split(';', 1)[0].trim().toLowerCase();
    if (contentType !== 'application/json') {
      reject(new Error('Ожидается Content-Type: application/json'));
      return;
    }
    const chunks = [];
    let bytes = 0;
    let rejected = false;
    req.on('data', chunk => {
      if (rejected) return;
      bytes += chunk.length;
      if (bytes > MAX_BODY_BYTES) {
        rejected = true;
        reject(new Error('Слишком большой запрос'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (rejected) return;
      try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); }
      catch { reject(new Error('Некорректный JSON')); }
    });
    req.on('error', err => { if (!rejected) reject(err); });
  });
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Bad request');
  }
  if (url.pathname.startsWith('/api/')) {
    const origin = req.headers.origin;
    if (typeof origin === 'string') {
      let normalizedOrigin = '';
      try { normalizedOrigin = new URL(origin).origin.replace(/\/$/, ''); } catch { /* rejected below */ }
      const requestAllowed = normalizedOrigin && (ALLOWED_ORIGINS.has(normalizedOrigin) || (() => {
        try {
          const parsed = new URL(origin);
          const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
          const expectedProtocol = forwardedProto === 'https' || req.socket.encrypted ? 'https:' : 'http:';
          return parsed.protocol === expectedProtocol && parsed.host.toLowerCase() === String(req.headers.host || '').toLowerCase();
        } catch { return false; }
      })());
      if (!requestAllowed) return sendJson(res, 403, { error: 'Origin не разрешён.' });
      res.setHeader('Access-Control-Allow-Origin', normalizedOrigin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(origin ? 204 : 403);
      return res.end();
    }
    try {
      if (req.method === 'GET' && url.pathname === '/api/health') return sendJson(res, 200, { ok: true, rooms: rooms.size, websocketClients: wsClients.size, eventLoopP95Ms: Number((eventLoopMonitor.percentile(95) / 1e6).toFixed(1)), eventLoopMeanMs: Number((eventLoopMonitor.mean / 1e6).toFixed(1)) });
      if (req.method === 'GET' && url.pathname === '/api/lobbies') {
        const lobbies = [];
        for (const room of rooms.values()) {
          if (room.privateLobby || room.mode === 'solo' || room.players.size >= room.maxPlayers) continue;
          lobbies.push({ code: room.code, mode: room.mode, players: room.players.size, maxPlayers: room.maxPlayers, started: room.started, wave: room.mode === 'siege' ? room.siege?.wave || 0 : (room.mode === 'blitz' ? room.blitz?.wave || 1 : room.wave), remainingMs: room.mode === 'blitz' ? BLITZ_RULES.remainingMs(room.blitz) : null, createdAt: room.createdAt });
        }
        lobbies.sort((a, b) => Number(a.started) - Number(b.started) || b.players - a.players || a.createdAt - b.createdAt);
        return sendJson(res, 200, { lobbies, serverTime: Date.now() });
      }
      if (req.method === 'POST' && url.pathname === '/api/join') {
        const data = await readJson(req);
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          return sendJson(res, 400, { error: 'Некорректный формат запроса.' });
        }
        const wanted = cleanText(data.room, 5).toUpperCase();
        let room;
        if (!wanted) {
          if (rooms.size >= MAX_ROOMS) return sendJson(res, 503, { error: 'Сервер достиг лимита активных комнат. Попробуйте позже.' });
          let code; do { code = roomCode(); } while (rooms.has(code));
          room = createRoom(code, ['solo', 'siege', 'blitz'].includes(data.mode) ? data.mode : 'coop', { ...(data.settings || {}), privateLobby: data.privateLobby === true }); rooms.set(code, room);
        } else {
          room = rooms.get(wanted);
          if (!room) return sendJson(res, 404, { error: 'Комната не найдена. Проверьте код или создайте новую.' });
          const requestedMode = ['solo', 'coop', 'siege', 'blitz'].includes(data.mode) ? data.mode : 'coop';
          if (room.mode !== requestedMode) {
            return sendJson(res, 409, { error: `Эта комната относится к режиму «${room.mode === 'siege' ? 'Осада Гелиоса' : (room.mode === 'blitz' ? 'Блиц: охота за головами' : (room.mode === 'solo' ? 'Одиночная игра' : 'Свободный сектор'))}». Выберите соответствующий режим.` });
          }
        }
        if (room.mode === 'blitz' && room.blitz?.outcome) {
          return sendJson(res, 410, { error: 'Этот блиц уже завершён. Создайте новый матч.' });
        }
        if (room.players.size >= room.maxPlayers) {
          const message = room.mode === 'solo' ? 'Это одиночный сектор: в нём может находиться только один пилот.' : `В комнате уже максимум игроков (${room.maxPlayers}).`;
          return sendJson(res, 409, { error: message });
        }
        const fallback = `Пилот-${Math.floor(100 + Math.random() * 900)}`;
        const requestedHull = cleanText(data.hull, 24);
        const player = spawnPlayer(room, cleanText(data.name, 18) || fallback, requestedHull);
        return sendJson(res, 200, { room: room.code, playerId: player.id, playerName: player.name, mode: room.mode, maxPlayers: room.maxPlayers, hullId: player.hullId, settings: room.settings });
      }
      return sendJson(res, 404, { error: 'API route not found' });
    } catch (err) {
      return sendJson(res, 400, { error: err.message || 'Ошибка запроса' });
    }
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Allow': 'GET, HEAD' });
    return res.end('Method not allowed');
  }
  let requested;
  try {
    requested = url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Bad request');
  }
  const file = path.resolve(ROOT, `.${requested}`);
  if (!file.startsWith(ROOT + path.sep) && file !== path.join(ROOT, 'index.html')) {
    res.writeHead(403); return res.end('Forbidden');
  }
  fs.stat(file, (statError, stats) => {
    if (statError || !stats.isFile()) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Not found'); }
    const ext = path.extname(file).toLowerCase();
    const etag = `\"${stats.size.toString(16)}-${Math.trunc(stats.mtimeMs).toString(16)}\"`;
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, { ETag: etag }); return res.end(); }
    // Revalidate executable assets on every navigation so a freshly deployed
    // game.js cannot be paired with a cached client using the old HTTP API.
    // Large image assets may stay cached for a day; ETag still allows revalidation.
    const cacheControl = ['.png', '.webp', '.jpg', '.jpeg', '.ico'].includes(ext)
      ? 'public, max-age=86400' : 'no-cache';
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': stats.size,
      'Cache-Control': cacheControl,
      'ETag': etag,
      'Last-Modified': stats.mtime.toUTCString(),
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'same-origin',
      'X-Frame-Options': 'DENY',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'"
    });
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file);
    stream.on('error', () => { if (!res.headersSent) res.writeHead(500); res.destroy(); });
    stream.pipe(res);
  });
});

server.on('upgrade', (req, socket, head) => {
  let pathname;
  try { pathname = new URL(req.url, `http://${req.headers.host || 'localhost'}`).pathname; }
  catch { socket.destroy(); return; }
  // A browser connection must originate from the same host serving the game.
  if (pathname !== '/ws' || !validWebSocketOrigin(req)) {
    socket.write('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    socket.destroy();
    return;
  }
  try {
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  } catch {
    socket.destroy();
  }
});

server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
server.requestTimeout = 15000;

const tickTimer = setInterval(() => {
  const dt = TICK_MS / 1000;
  const now = Date.now();
  for (const [code, room] of rooms) {
    if (!room.players.size && now - room.createdAt > EMPTY_ROOM_TTL_MS) { rooms.delete(code); continue; }
    updateRoom(room, dt);
  }
}, TICK_MS);

// Push room state to connected players at the previous polling cadence.
const wsStateTimer = setInterval(() => {
  for (const ws of wsClients) sendSocketState(ws);
}, WS_STATE_INTERVAL_MS);

const wsHeartbeatTimer = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) { ws.terminate(); continue; }
    ws.isAlive = false;
    if (ws.readyState === WebSocket.OPEN) ws.ping();
  }
}, 30000);

server.listen(PORT, HOST, () => {
  console.log(`\n🚀 Star Rangers Online запущена: http://localhost:${PORT}`);
  console.log(`Слушает ${HOST}:${PORT}. Активных комнат: до ${MAX_ROOMS}; лимит снарядов на комнату: ${MAX_ROOM_BULLETS}.\n`);
});

function shutdown(signal) {
  console.log(`\nПолучен ${signal}, завершаю сервер...`);
  clearInterval(tickTimer);
  clearInterval(wsStateTimer);
  clearInterval(wsHeartbeatTimer);
  eventLoopMonitor.disable();
  for (const ws of wss.clients) ws.close(1001, 'Server shutting down');
  server.close(() => process.exit(0));
  server.closeIdleConnections?.();
  setTimeout(() => process.exit(0), 8000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
