'use strict';

const $ = (id) => document.getElementById(id);
const canvas = $('game-canvas');
const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
const radar = $('radar');
const rctx = radar.getContext('2d', { alpha: false });
const joinScreen = $('join-screen');
const gameScreen = $('game-screen');
const SHIPS = window.SHIP_TYPES;

let session = null;
let state = null;
let uiEditorPreview = false;
let uiEditMode = false;
let uiEditorPanelHidden = false;
const menuMusic = $('menu-music');
const battleMusic = null; // Gameplay soundtrack intentionally disabled; only menu ambience is used.
const menuMusicToggle = $('menu-music-toggle');
const menuMusicLabel = $('menu-music-label');
const menuMusicVolume = $('menu-music-volume');
const menuMusicVolumeValue = $('menu-music-volume-value');
const MENU_MUSIC_PREF_KEY = 'predel-menu-music-enabled';
const MENU_MUSIC_VOLUME_KEY = 'predel-menu-music-volume';
let menuMusicEnabled = localStorage.getItem(MENU_MUSIC_PREF_KEY) !== '0';
let musicVolume = Math.max(0, Math.min(1, (Number(localStorage.getItem(MENU_MUSIC_VOLUME_KEY)) || 28) / 100));
if (menuMusic) { menuMusic.loop = true; menuMusic.preload = 'none'; }
if (battleMusic) { battleMusic.loop = true; battleMusic.preload = 'none'; }
function applyMusicVolume() {
  if (menuMusic) menuMusic.volume = musicVolume;
  if (battleMusic) battleMusic.volume = musicVolume;
  if (menuMusicVolume) menuMusicVolume.value = String(Math.round(musicVolume * 100));
  if (menuMusicVolumeValue) menuMusicVolumeValue.textContent = `${Math.round(musicVolume * 100)}%`;
}
function refreshMenuMusicButton() {
  if (!menuMusicToggle) return;
  if (menuMusicLabel) menuMusicLabel.textContent = menuMusicEnabled ? '♫ МУЗЫКА ВКЛ.' : '♫ МУЗЫКА ВЫКЛ.';
  else menuMusicToggle.textContent = menuMusicEnabled ? '♫ МУЗЫКА ВКЛ.' : '♫ МУЗЫКА ВЫКЛ.';
  menuMusicToggle.setAttribute('aria-pressed', String(menuMusicEnabled));
  menuMusicToggle.title = menuMusicEnabled ? 'Отключить музыку' : 'Включить музыку';
  applyMusicVolume();
}
function stopMenuMusic() {
  if (menuMusic && !menuMusic.paused) menuMusic.pause();
}
function stopBattleMusic() { /* No gameplay music. */ }
function startMenuMusic() {
  stopBattleMusic();
  if (!menuMusic || !menuMusicEnabled || joinScreen.classList.contains('hidden')) return;
  const playback = menuMusic.play();
  if (playback && typeof playback.catch === 'function') playback.catch(() => {});
}

// Main-menu background gallery: keep the original supplied PNGs at full quality.
// A different random image is selected every 20 seconds, with a soft cross-fade.
const MENU_BACKGROUND_IMAGES = [
  'menu-backgrounds/menu-space-01.png',
  'menu-backgrounds/menu-space-02.png',
  'menu-backgrounds/menu-space-03.png'
];
let menuBackgroundActiveLayer = 0;
let menuBackgroundLastIndex = -1;
let menuBackgroundTimer = null;
function chooseMenuBackgroundIndex() {
  if (MENU_BACKGROUND_IMAGES.length <= 1) return 0;
  let next = Math.floor(Math.random() * MENU_BACKGROUND_IMAGES.length);
  if (next === menuBackgroundLastIndex) next = (next + 1 + Math.floor(Math.random() * (MENU_BACKGROUND_IMAGES.length - 1))) % MENU_BACKGROUND_IMAGES.length;
  return next;
}
function rotateMenuBackground(initial = false) {
  const layers = [$('menu-background-a'), $('menu-background-b')];
  if (!layers[0] || !layers[1]) return;
  const nextIndex = chooseMenuBackgroundIndex();
  const nextLayerIndex = initial ? 0 : 1 - menuBackgroundActiveLayer;
  const nextLayer = layers[nextLayerIndex];
  const oldLayer = layers[menuBackgroundActiveLayer];
  nextLayer.style.backgroundImage = `url("${MENU_BACKGROUND_IMAGES[nextIndex]}")`;
  nextLayer.style.backgroundPosition = 'center center';
  if (initial) {
    nextLayer.classList.add('is-visible');
    layers[1].classList.remove('is-visible');
  } else {
    requestAnimationFrame(() => nextLayer.classList.add('is-visible'));
    oldLayer.classList.remove('is-visible');
  }
  menuBackgroundActiveLayer = nextLayerIndex;
  menuBackgroundLastIndex = nextIndex;
}
function startMenuBackgroundRotation() {
  rotateMenuBackground(true);
  if (menuBackgroundTimer) clearInterval(menuBackgroundTimer);
  menuBackgroundTimer = setInterval(() => {
    if (!document.hidden && !joinScreen.classList.contains('hidden')) rotateMenuBackground(false);
  }, 20000);
}
startMenuBackgroundRotation();
function startBattleMusic() {
  // Deliberately keep game modes silent; the menu soundtrack stops at launch.
  stopMenuMusic();
}
if (menuMusicToggle) {
  refreshMenuMusicButton();
  menuMusicToggle.addEventListener('click', () => {
    menuMusicEnabled = !menuMusicEnabled;
    localStorage.setItem(MENU_MUSIC_PREF_KEY, menuMusicEnabled ? '1' : '0');
    refreshMenuMusicButton();
    if (menuMusicEnabled && !joinScreen.classList.contains('hidden')) startMenuMusic();
    else { stopMenuMusic(); stopBattleMusic(); }
  });
}
if (menuMusicVolume) {
  musicVolume = Math.max(0, Math.min(1, (Number(menuMusicVolume.value) || 28) / 100));
  try { const saved = localStorage.getItem(MENU_MUSIC_VOLUME_KEY); if (saved !== null) musicVolume = Math.max(0, Math.min(1, Number(saved) / 100)); } catch {}
  menuMusicVolume.addEventListener('input', () => {
    musicVolume = Math.max(0, Math.min(1, Number(menuMusicVolume.value) / 100));
    try { localStorage.setItem(MENU_MUSIC_VOLUME_KEY, String(Math.round(musicVolume * 100))); } catch {}
    applyMusicVolume();
  });
}
applyMusicVolume();
document.addEventListener('pointerdown', () => {
  if (!joinScreen.classList.contains('hidden')) startMenuMusic();
}, { passive: true });
document.addEventListener('keydown', () => {
  if (!joinScreen.classList.contains('hidden')) startMenuMusic();
});
let lastState = null;
let stateReceivedAt = 0;
let mouse = { x: innerWidth / 2, y: innerHeight / 2, down: false };
let keys = Object.create(null);
const touchInput = { moveX: 0, moveY: 0, moveAngle: 0, moveMagnitude: 0, moveActive: false, aimAngle: 0, aimActive: false, fire: false, stop: false };
const MOBILE_CONTROLS_KEY = 'predel-mobile-controls-v1';
const DEFAULT_MOBILE_CONTROLS = Object.freeze({ stickSize: 100, moveSensitivity: 100, aimSensitivity: 100, deadzone: 12, opacity: 72, fov: 100 });
const MOBILE_CONTROL_LIMITS = {
  stickSize: [70, 140], moveSensitivity: [50, 150], aimSensitivity: [40, 160],
  deadzone: [4, 25], opacity: [25, 100], fov: [65, 100]
};
function clampMobileControl(key, value) {
  const [min, max] = MOBILE_CONTROL_LIMITS[key] || [0, 100];
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : DEFAULT_MOBILE_CONTROLS[key];
}
function loadMobileControls() {
  try {
    const saved = JSON.parse(localStorage.getItem(MOBILE_CONTROLS_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return { ...DEFAULT_MOBILE_CONTROLS };
    return Object.fromEntries(Object.keys(DEFAULT_MOBILE_CONTROLS).map(key => [key, clampMobileControl(key, saved[key] ?? DEFAULT_MOBILE_CONTROLS[key])]));
  } catch { return { ...DEFAULT_MOBILE_CONTROLS }; }
}
let mobileControls = loadMobileControls();
function getMobileWorldZoom() {
  if (!(window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0)) return 1;
  return clampMobileControl('fov', mobileControls.fov) / 100;
}
function applyMobileControlSettings() {
  const root = document.documentElement;
  root.style.setProperty('--touch-stick-scale', String(mobileControls.stickSize / 100));
  root.style.setProperty('--touch-stick-opacity', String(mobileControls.opacity / 100));
  root.style.setProperty('--touch-fire-scale', String(.85 + (mobileControls.stickSize / 100) * .15));
}
function saveMobileControls() {
  try { localStorage.setItem(MOBILE_CONTROLS_KEY, JSON.stringify(mobileControls)); } catch {}
  applyMobileControlSettings();
}
applyMobileControlSettings();
let touchMovePointer = null, touchAimPointer = null, touchFirePointer = null, touchStopPointer = null, lastUpInput = false;
let wDownAt = 0;
const DEFAULT_BALANCE_SETTINGS = { mobDamage: 0, mobHp: 0, reward: 0 };
let balanceSettings = loadBalanceSettings();
let lastChatIds = new Set();
let lastNotice = '';
let lastNoticeSeq = 0;
let toastTimer = null;
let systemNoticeTimer = null;
let pingTimer = null;
let pingStartedAt = 0;
let latestPingMs = null;
const explosionEffects = [];
const asteroidShatterEffects = [];
const asteroidBlastEffects = [];
let netErrorAt = 0;
let lastInputSentAt = 0;
let realtimeSocket = null;
let intentionalDisconnect = false;
let chatFocused = false;
let selectedHull = 'fast';
let pendingShipHullId = null;
let canvasW = innerWidth, canvasH = innerHeight;
let deviceScale = 1;
let gameplayShipScale = 1;
// Keep desktop canvas backing at no more than 1x. The previous 1.25x recovery
// path multiplied the full-screen drawing buffer by 56% without improving the
// gameplay model sizes; slow machines can still step down to 0.65x.
let qualityScale = Math.min(window.devicePixelRatio || 1, 1.0);
const MAX_QUALITY_SCALE = 1.0;
const MIN_QUALITY_SCALE = 0.65;
// Bound full-screen Canvas work on GPUs that otherwise render at the monitor's
// maximum refresh rate. A deadline accumulator preserves the requested average
// cadence on 60/72/120/144 Hz displays instead of blindly skipping every Nth frame.
const TARGET_RENDER_FPS = 50;
const RENDER_INTERVAL_MS = 1000 / TARGET_RENDER_FPS;
let nextRenderAt = 0;
let lastFrameAt = 0;
let frameMsAverage = 16.7;
let fpsFrames = 0;
let fpsWindowAt = 0;
let slowWindowFrames = 0;
let goodWindowFrames = 0;
let lastRadarDraw = 0;
const shipSpriteCache = new Map();
const shipGameplayCache = new Map();
const enginePlumeCache = new Map();
const previousEntityCache = new Map();
const ENGINE_TIER_COLORS = { 1: '#ff9a45', 2: '#ffcf58', 3: '#55dfff', 4: '#ff684d', 5: '#b66cff' };
const engineNozzleLayout = {
  // Normalized nozzle positions for nose-up top-down artwork. Plumes extend
  // toward +Y (behind the ship); rotation in drawShip aligns the nose to heading.
  fast: [[0,.40]],
  aegis: [[-.14,.24],[0,.46],[.14,.24]],
  repair: [[-.36,.16],[-.17,.38],[0,.45],[.17,.38],[.36,.16]],
  myoplasma: [[-.18,.40],[.18,.40]],
  pigamar: [[-.15,.42],[.15,.42]]
};
const asteroidSpriteCache = new Map();
const asteroidExplosionFrames = { normal: [], red: [] };
for (const variant of Object.keys(asteroidExplosionFrames)) {
  for (let frame = 1; frame <= 6; frame++) {
    const image = new Image();
    image.decoding = 'async';
    image.src = `asteroid-explosions/${variant}-${String(frame).padStart(2, '0')}.webp`;
    asteroidExplosionFrames[variant].push(image);
  }
}
const asteroidTexture = new Image();
asteroidTexture.decoding = 'async';
asteroidTexture.src = 'asteroid-lava.png';
asteroidTexture.onload = () => disposeAsteroidSpriteCache();
const shipImageCache = Object.create(null);
const SHIP_ASSETS = { fast: 'ship-fast-058.webp', aegis: 'ship-aegis-058.webp', repair: 'ship-repair-058.webp', myoplasma: 'ship-combat-058.webp', pigamar: 'ship-pigamar-058.webp' };
for (const [hullId, src] of Object.entries(SHIP_ASSETS)) {
  const image = new Image();
  image.onload = () => {
    shipSpriteCache.delete(hullId);
    buildShipGameplayTexture(hullId, image);
    // Avoid rebuilding all five selector canvases once per image during startup.
    if (Object.values(shipImageCache).every((loaded) => loaded.complete && loaded.naturalWidth > 0)) {
      renderShipSelector();
    }
  };
  image.src = src;
  shipImageCache[hullId] = image;
}
let backgroundLayer = null;
const spaceBackground = new Image();
spaceBackground.decoding = 'async';
spaceBackground.onload = () => rebuildBackgroundLayer();
spaceBackground.src = 'space-nebula.jpg';

const MAX_GAMEPLAY_SHIP_TEXTURE_SIDE = 256;
function buildShipGameplayTexture(hullId, image) {
  if (!image || !image.naturalWidth || !image.naturalHeight) return;
  // In-flight ships are drawn at <=150 CSS px on desktop. A 256px cached
  // gameplay bitmap keeps enough sampling detail while limiting renderer
  // memory; the full originals remain available for menu and hangar previews.
  const sourceMax = Math.max(image.naturalWidth, image.naturalHeight);
  const scale = Math.min(1, MAX_GAMEPLAY_SHIP_TEXTURE_SIDE / sourceMax);
  const texture = document.createElement('canvas');
  texture.width = Math.max(1, Math.round(image.naturalWidth * scale));
  texture.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const textureCtx = texture.getContext('2d');
  textureCtx.imageSmoothingEnabled = true;
  textureCtx.imageSmoothingQuality = 'high';
  textureCtx.drawImage(image, 0, 0, texture.width, texture.height);
  const previous = shipGameplayCache.get(hullId);
  if (previous && previous instanceof HTMLCanvasElement) { previous.width = 1; previous.height = 1; }
  shipGameplayCache.set(hullId, texture);
}

const stationNames = { helios: 'ГЕЛИОС', nadir: 'НАДИР', vesta: 'ВЕСТА' };

function loadBalanceSettings() {
  try {
    const stored = JSON.parse(localStorage.getItem('predel-balance-settings') || '{}');
    const clampSetting = (v) => Math.max(-50, Math.min(50, Math.round(Number(v) || 0)));
    return { mobDamage: clampSetting(stored.mobDamage), mobHp: clampSetting(stored.mobHp), reward: clampSetting(stored.reward) };
  } catch { return { ...DEFAULT_BALANCE_SETTINGS }; }
}

function formatPercent(value) { return `${value > 0 ? '+' : ''}${value}%`; }

function syncSettingsControls() {
  const links = [
    ['mobDamage', 'setting-mob-damage'], ['mobHp', 'setting-mob-hp'], ['reward', 'setting-reward']
  ];
  for (const [key, id] of links) {
    const input = $(id);
    if (!input) continue;
    input.value = String(balanceSettings[key]);
    $(`${id}-value`).textContent = formatPercent(balanceSettings[key]);
  }
}

function readSettingsControls() {
  return {
    mobDamage: Number($('setting-mob-damage').value),
    mobHp: Number($('setting-mob-hp').value),
    reward: Number($('setting-reward').value)
  };
}

function isMobileUiProfile() {
  const coarse = window.matchMedia('(pointer:coarse)').matches;
  const shortSide = Math.min(window.innerWidth, window.innerHeight);
  return window.innerWidth <= 650 || (coarse && shortSide <= 600);
}
function resize() {
  canvasW = window.innerWidth;
  canvasH = window.innerHeight;
  gameplayShipScale = isMobileUiProfile() ? 0.5 : 1;
  deviceScale = Math.min(window.devicePixelRatio || 1, qualityScale, MAX_QUALITY_SCALE);
  canvas.width = Math.max(1, Math.floor(canvasW * deviceScale));
  canvas.height = Math.max(1, Math.floor(canvasH * deviceScale));
  canvas.style.width = `${canvasW}px`;
  canvas.style.height = `${canvasH}px`;
  ctx.setTransform(deviceScale, 0, 0, deviceScale, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  rebuildBackgroundLayer();
}

function rebuildBackgroundLayer() {
  // Composite the static nebula, dark overlay and vignette once per resize.
  // The live frame renderer then performs one fullscreen bitmap blit rather
  // than several full-canvas fills and image composites on every frame.
  if (backgroundLayer) { backgroundLayer.width = 1; backgroundLayer.height = 1; }
  if (!canvasW || !canvasH) { backgroundLayer = null; return; }
  const layerScale = Math.min(1, 1600 / Math.max(canvasW, canvasH));
  const layerW = Math.max(1, Math.ceil(canvasW * layerScale));
  const layerH = Math.max(1, Math.ceil(canvasH * layerScale));
  const layer = document.createElement('canvas');
  layer.width = layerW;
  layer.height = layerH;
  const g = layer.getContext('2d', { alpha: false });
  g.fillStyle = '#030914';
  g.fillRect(0, 0, layerW, layerH);
  if (spaceBackground.complete && spaceBackground.naturalWidth) {
    const scale = Math.max(layerW / spaceBackground.naturalWidth, layerH / spaceBackground.naturalHeight);
    const width = spaceBackground.naturalWidth * scale * 1.12;
    const height = spaceBackground.naturalHeight * scale * 1.12;
    g.globalAlpha = 0.94;
    g.drawImage(spaceBackground, (layerW - width) / 2, (layerH - height) / 2, width, height);
    g.globalAlpha = 1;
  }
  g.fillStyle = 'rgba(2,8,18,.27)';
  g.fillRect(0, 0, layerW, layerH);
  const vignette = g.createRadialGradient(layerW / 2, layerH / 2, Math.min(layerW, layerH) * .18, layerW / 2, layerH / 2, Math.max(layerW, layerH) * .76);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(0,3,10,.4)');
  g.fillStyle = vignette;
  g.fillRect(0, 0, layerW, layerH);
  backgroundLayer = layer;
}
window.addEventListener('resize', resize);
resize();

async function api(url, data, method = 'POST') {
  const options = data === undefined ? { method: 'GET', cache: 'no-store' } : {
    method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data), cache: 'no-store'
  };
  const response = await fetch(url, options);
  let result;
  try { result = await response.json(); } catch { result = {}; }
  if (!response.ok) throw new Error(result.error || `Ошибка сети: ${response.status}`);
  return result;
}

function sendRealtime(payload) {
  if (!realtimeSocket || realtimeSocket.readyState !== WebSocket.OPEN) return false;
  // Avoid allowing a slow network to build an unbounded browser-side send queue.
  if (realtimeSocket.bufferedAmount > 64 * 1024) return false;
  try { realtimeSocket.send(JSON.stringify(payload)); return true; }
  catch { return false; }
}

function flashUpgrade(action) {
  const selectors = {
    weapon: '[data-action="weapon"]',
    engine: '[data-action="engine"]',
    repair: '[data-action="repair"]'
  };
  const button = selectors[action] ? document.querySelector(selectors[action]) : null;
  if (!button) return;
  const me = selfPlayer();
  const colors = { weapon: weaponTierColor(Math.min(5, (me?.weaponLevel || 1) + 1)), engine: ENGINE_TIER_COLORS[Math.min(5, (me?.engineLevel || 1) + 1)], repair: '#81e9bd' };
  button.style.setProperty('--tier-color', colors[action] || '#70dfff');
  button.classList.remove('upgrade-flash');
  // Restart only the purchased module's animation, never the weapon card by default.
  void button.offsetWidth;
  button.classList.add('upgrade-flash');
}

function applyRealtimeState(fresh) {
  if (!fresh || !Array.isArray(fresh.players)) return;
  const previous = state;
  lastState = state;
  previousEntityCache.clear();
  if (previous) {
    for (const group of ['players', 'enemies', 'bullets', 'asteroids']) {
      for (const entity of (previous[group] || [])) previousEntityCache.set(entity.id, entity);
    }
    const nextEnemyIds = new Set((fresh.enemies || []).map(entity => entity.id));
    for (const enemy of (previous.enemies || [])) {
      if (!nextEnemyIds.has(enemy.id)) createExplosion(enemy.x, enemy.y, enemy.type === 'boss' ? 2.4 : 1, '#ff9a72');
    }
    // Asteroid removals are sent as a versioned field update. Create a distinct
    // rock-shard effect locally; fragments are visual-only and never enter WS traffic.
    if (Array.isArray(fresh.asteroids)) {
      const nextAsteroidIds = new Set(fresh.asteroids.map(asteroid => asteroid.id));
      for (const asteroid of (previous.asteroids || [])) {
        if (!nextAsteroidIds.has(asteroid.id)) createAsteroidShatter(asteroid);
      }
    }
    const nextPlayers = new Map((fresh.players || []).map(player => [player.id, player]));
    for (const player of (previous.players || [])) {
      const current = nextPlayers.get(player.id);
      if (current && player.hp > 0 && current.hp <= 0) createExplosion(player.x, player.y, 1.25, player.color || '#70dfff');
    }
  }
  state = { ...fresh, asteroids: Array.isArray(fresh.asteroids) ? fresh.asteroids : (previous?.asteroids || []) };
  if (Array.isArray(fresh.asteroids)) pruneAsteroidSpriteCache(fresh.asteroids);
  stateReceivedAt = performance.now();
  if (state.me?.notice) {
    const incomingNoticeSeq = Number(state.me.noticeSeq) || 0;
    if (incomingNoticeSeq > lastNoticeSeq || (!incomingNoticeSeq && state.me.notice !== lastNotice)) {
      lastNoticeSeq = Math.max(lastNoticeSeq, incomingNoticeSeq);
      lastNotice = state.me.notice;
      if (state.me.noticeType === 'ore-sale' && state.me.noticeData) {
        showOreSaleToast(state.me.noticeData.oreSold, state.me.noticeData.creditsEarned);
      } else if (isMobileUiProfile()) {
        // Restore the compact system feed on phones only. Desktop keeps the
        // sale-only toast policy requested earlier.
        showSystemNotice(state.me.notice, 2100);
      }
    }
  }
  renderHud();
  if (Array.isArray(state.chat)) renderChat(state.chat);
}

function connectRealtime() {
  return new Promise((resolve, reject) => {
    const scheme = location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${scheme}//${location.host}/ws`);
    realtimeSocket = ws;
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      ws.close();
      reject(new Error('Таймаут подключения к игровому серверу.'));
    }, 9000);

    ws.addEventListener('open', () => {
      ws.send(JSON.stringify({ type: 'hello', room: session.room, player: session.player }));
      if (pingTimer) clearInterval(pingTimer);
      pingTimer = setInterval(() => {
        if (ws.readyState !== WebSocket.OPEN || pingStartedAt) return;
        pingStartedAt = performance.now();
        ws.send(JSON.stringify({ type: 'ping', nonce: pingStartedAt }));
      }, 5000);
    });
    ws.addEventListener('message', (event) => {
      let message;
      try { message = JSON.parse(event.data); }
      catch { ws.close(1007, 'Invalid server message'); return; }

      if (message.type === 'state') {
        applyRealtimeState(message.state);
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          resolve();
        }
      } else if (message.type === 'pong') {
        if (message.nonce === pingStartedAt && pingStartedAt) {
          latestPingMs = Math.max(0, performance.now() - pingStartedAt);
          const pingLabel = $('ping-display');
          if (pingLabel) pingLabel.textContent = `${Math.round(latestPingMs)} MS`;
          pingStartedAt = 0;
        }
      } else if (message.type === 'action_result') {
        if (message.ok) {
          lastNotice = message.message || '';
          const incomingNoticeSeq = Number(message.noticeSeq) || 0;
          const isNewNotice = incomingNoticeSeq > lastNoticeSeq;
          lastNoticeSeq = Math.max(lastNoticeSeq, incomingNoticeSeq);
          if (message.action === 'sell' && isNewNotice) {
            showOreSaleToast(message.oreSold, message.creditsEarned);
          }
          if (['weapon', 'repair', 'engine'].includes(message.action)) flashUpgrade(message.action);
          if (message.action === 'switch-ship') closeShipChangePicker();
        } else {
          if (message.action === 'switch-ship') $('ship-change-confirm').disabled = false;
          showPurchaseError(message.message || 'Покупка не выполнена.');
        }
      } else if (message.type === 'error') {
        if (!settled) {
          settled = true;
          clearTimeout(timeout);
          reject(new Error(message.message || 'Ошибка подключения.'));
        } else showSystemNotice(message.message || 'Ошибка соединения.');
      }
    });
    ws.addEventListener('error', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(new Error('Не удалось подключиться по WebSocket. Проверь сервер и прокси.'));
      }
    });
    ws.addEventListener('close', () => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        reject(new Error('Сервер закрыл соединение до входа в сектор.'));
      } else if (!intentionalDisconnect && session) {
        showSystemNotice('Потеряно соединение с сервером. Перезагрузите страницу для повторного входа.', 4200);
      }
      if (pingTimer) { clearInterval(pingTimer); pingTimer = null; }
    });
  });
}

function renderShipCardsInto(container, selectedId, onSelect, options = {}) {
  if (!container) return;
  const previewWidth = options.previewWidth || 360;
  const previewHeight = options.previewHeight || 168;
  const includeClass = options.includeClass === true;
  container.innerHTML = Object.values(SHIPS).map((ship) => `
    <button class="ship-card${ship.id === selectedId ? ' selected' : ''}" type="button" data-hull="${ship.id}" style="--ship-accent:${ship.color}" aria-pressed="${ship.id === selectedId}">
      <canvas width="${previewWidth}" height="${previewHeight}" data-ship-preview="${ship.id}" aria-hidden="true"></canvas>
      <strong>${escapeHtml(ship.name)}</strong>
      <small title="${escapeHtml(`${ship.bonus} · ${ship.skillName}: ${ship.skillDescription}`)}">${escapeHtml(ship.bonus)}</small>
      ${includeClass ? `<em>${escapeHtml(ship.className.toUpperCase())}</em>` : ''}
    </button>`).join('');

  for (const preview of container.querySelectorAll('[data-ship-preview]')) {
    const sprite = getShipSprite(preview.dataset.shipPreview);
    const pctx = preview.getContext('2d');
    pctx.clearRect(0, 0, preview.width, preview.height);
    const sw = sprite.naturalWidth || sprite.width, sh = sprite.naturalHeight || sprite.height;
    const insetX = Math.max(12, preview.width * .08);
    const insetY = Math.max(8, preview.height * .08);
    // Keep the existing desktop hangar preview geometry pixel-identical.
    const scale = Math.min((preview.width - insetX * 2) / sw, (preview.height - insetY * 2) / sh);
    pctx.drawImage(sprite, (preview.width - sw * scale) / 2, (preview.height - sh * scale) / 2, sw * scale, sh * scale);
  }
  container.querySelectorAll('[data-hull]').forEach((button) => {
    button.addEventListener('click', () => onSelect(button.dataset.hull));
  });
}

let pendingMenuHull = null;
function syncMobileShipPickerSelection() {
  const selectedId = pendingMenuHull || selectedHull;
  $('mobile-ship-cards')?.querySelectorAll('[data-hull]').forEach((card) => {
    const active = card.dataset.hull === selectedId;
    card.classList.toggle('selected', active);
    card.setAttribute('aria-pressed', String(active));
  });
}

function renderMobileShipPicker() {
  renderShipCardsInto($('mobile-ship-cards'), pendingMenuHull || selectedHull, (hullId) => {
    pendingMenuHull = hullId;
    syncMobileShipPickerSelection();
  }, { previewWidth: 240, previewHeight: 112, includeClass: false });
}

function renderShipSelector() {
  renderShipCardsInto($('ship-cards'), selectedHull, (hullId) => {
    selectedHull = hullId;
    updateSelectedHull();
  }, { previewWidth: 180, previewHeight: 154, includeClass: true });
  if (!$('ship-select-modal').classList.contains('hidden')) renderMobileShipPicker();
  updateSelectedHull();
}

function updateSelectedHull() {
  const imageSrc = SHIP_ASSETS[selectedHull] || SHIP_ASSETS.fast;
  $('menu-ship-preview').src = imageSrc;
  $('ship-cards')?.querySelectorAll('.ship-card').forEach((card) => {
    const active = card.dataset.hull === selectedHull;
    card.classList.toggle('selected', active);
    card.setAttribute('aria-pressed', String(active));
  });
  if (!$('ship-select-modal').classList.contains('hidden')) syncMobileShipPickerSelection();
}

renderShipSelector();
const shipSelectModal = $('ship-select-modal');
function closeMobileShipSelect() {
  shipSelectModal.classList.add('hidden');
  pendingMenuHull = null;
}
$('open-ship-select').addEventListener('click', () => {
  pendingMenuHull = selectedHull;
  renderMobileShipPicker();
  shipSelectModal.classList.remove('hidden');
});
$('close-ship-select').addEventListener('click', closeMobileShipSelect);
$('cancel-ship-select').addEventListener('click', closeMobileShipSelect);
shipSelectModal.addEventListener('click', (event) => {
  if (event.target.matches('[data-close-ship-select]')) closeMobileShipSelect();
});
$('confirm-ship-select').addEventListener('click', () => {
  if (pendingMenuHull && SHIPS[pendingMenuHull]) selectedHull = pendingMenuHull;
  updateSelectedHull();
  closeMobileShipSelect();
});
syncSettingsControls();
$('open-settings').addEventListener('click', () => { $('settings-saved').textContent = ''; $('settings-modal').classList.remove('hidden'); syncSettingsControls(); });
$('close-settings').addEventListener('click', () => $('settings-modal').classList.add('hidden'));
document.querySelectorAll('[data-close-settings]').forEach(el => el.addEventListener('click', () => $('settings-modal').classList.add('hidden')));
for (const id of ['setting-mob-damage', 'setting-mob-hp', 'setting-reward']) {
  $(id).addEventListener('input', () => { $(`${id}-value`).textContent = formatPercent(Number($(id).value)); });
}
$('reset-settings').addEventListener('click', () => { balanceSettings = { ...DEFAULT_BALANCE_SETTINGS }; syncSettingsControls(); });
$('apply-settings').addEventListener('click', () => {
  balanceSettings = readSettingsControls();
  try { localStorage.setItem('predel-balance-settings', JSON.stringify(balanceSettings)); } catch {}
  $('settings-saved').textContent = 'Сохранено. Настройки применятся при создании следующего сектора.';
  setTimeout(() => $('settings-modal').classList.add('hidden'), 850);
});


const DEFAULT_KEYBINDS = { accelerate:'KeyW', brake:'KeyS', left:'KeyA', right:'KeyD', stop:'Space', fire:'Mouse0', sell:'Digit1', repair:'Digit2', weapon:'Digit3', engine:'Digit4', fireAlongHeading:false };
let keybinds = { ...DEFAULT_KEYBINDS };
try {
  const saved = JSON.parse(localStorage.getItem('predel-keybinds') || 'null');
  if (saved && typeof saved === 'object') keybinds = { ...DEFAULT_KEYBINDS, ...saved, fireAlongHeading: saved.fireAlongHeading === true };
} catch {}
$('game-screen')?.classList.toggle('fire-heading-mode', keybinds.fireAlongHeading === true);
const BINDING_LABELS = [
  ['accelerate','Ускорение'],['brake','Реверс / назад'],['left','Поворот влево'],['right','Поворот вправо'],['stop','Экстренная остановка'],
  ['fire','Огонь'],['sell','Продать руду'],['repair','Ремонт корпуса'],['weapon','Закупка оружия'],['engine','Улучшение двигателя']
];
let listeningBinding = null;
const keyName = (code) => code === 'Mouse0' ? 'ЛКМ' : code === 'Space' ? 'ПРОБЕЛ' : code.replace(/^Key/,'').replace(/^Digit/,'').replace(/^Numpad/,'Num ');
function renderKeybinds() {
  $('control-bindings').innerHTML = BINDING_LABELS.map(([id,label]) => `<div class="control-binding"><span>${label}</span><kbd>${keyName(keybinds[id])}</kbd><button type="button" data-bind="${id}">Изменить</button></div>`).join('');
  $('control-bindings').querySelectorAll('[data-bind]').forEach(button => button.addEventListener('click', () => {
    listeningBinding = button.dataset.bind;
    button.textContent = 'Нажми клавишу…';
    button.classList.add('listening');
    $('controls-saved').textContent = 'Ожидаю нажатие клавиши или кнопки мыши…';
  }));
  const headingToggle = $('fire-heading-mode');
  if (headingToggle) {
    headingToggle.checked = keybinds.fireAlongHeading === true;
    headingToggle.onchange = () => {
      keybinds.fireAlongHeading = headingToggle.checked;
      saveKeybinds();
      $('controls-saved').textContent = headingToggle.checked
        ? 'Сохранено: огонь направлен по носу корабля.'
        : 'Сохранено: огонь направлен по курсору.';
    };
  }
  $('game-screen')?.classList.toggle('fire-heading-mode', keybinds.fireAlongHeading === true);
}
function renderControlSummaries() {
  const key = (id) => keyName(keybinds[id] || DEFAULT_KEYBINDS[id]);
  const movementMenu = `<kbd>${key('accelerate')}</kbd> ускорение<br><kbd>${key('brake')}</kbd> реверс / назад<br><kbd>${key('left')}</kbd> поворот влево<br><kbd>${key('right')}</kbd> поворот вправо<br><kbd>${key('stop')}</kbd> экстренная остановка<br><kbd>${key('fire')}</kbd> огонь`;
  const movementGame = `<kbd>${key('accelerate')}</kbd> ускорение · <kbd>${key('brake')}</kbd> реверс · <kbd>${key('left')}</kbd>/<kbd>${key('right')}</kbd> поворот · <kbd>${key('stop')}</kbd> стоп · <kbd>${key('fire')}</kbd> огонь`;
  const actions = `<kbd>${key('sell')}</kbd> продажа руды<br><kbd>${key('repair')}</kbd> регенерация корпуса<br><kbd>${key('weapon')}</kbd> улучшение орудий<br><kbd>${key('engine')}</kbd> улучшение двигателя`;
  const flightSummary = $('menu-flight-summary');
  if (flightSummary) flightSummary.innerHTML = movementMenu;
  const purchaseSummary = $('menu-purchase-summary');
  if (purchaseSummary) purchaseSummary.innerHTML = actions;
  const gameSummary = $('game-control-summary');
  if (gameSummary) gameSummary.innerHTML = movementGame;
  const stationSummary = $('station-controls-hint');
  if (stationSummary) stationSummary.innerHTML = `У станции: ${actions}. В сейф-зоне оружие отключено.`;
}
function saveKeybinds() {
  try { localStorage.setItem('predel-keybinds', JSON.stringify(keybinds)); } catch {}
  renderKeybinds();
  renderControlSummaries();
  $('controls-saved').textContent = 'Раскладка управления сохранена.';
}
renderControlSummaries();
const MOBILE_CONTROL_RANGES = [
  ['phone-stick-size', 'stickSize'],
  ['phone-move-sensitivity', 'moveSensitivity'],
  ['phone-aim-sensitivity', 'aimSensitivity'],
  ['phone-deadzone', 'deadzone'],
  ['phone-stick-opacity', 'opacity'],
  ['phone-fov', 'fov']
];
function renderMobileControlSettings() {
  for (const [id, key] of MOBILE_CONTROL_RANGES) {
    const input = $(id), output = $(`${id}-value`);
    if (!input || !output) continue;
    input.value = String(mobileControls[key]);
    output.textContent = `${mobileControls[key]}%`;
  }
  applyMobileControlSettings();
}
function selectControlsTab(tab) {
  const mobile = tab === 'mobile';
  $('desktop-controls-panel')?.classList.toggle('hidden', mobile);
  $('mobile-controls-panel')?.classList.toggle('hidden', !mobile);
  $('controls-tab-desktop')?.classList.toggle('active', !mobile);
  $('controls-tab-mobile')?.classList.toggle('active', mobile);
  $('controls-tab-desktop')?.setAttribute('aria-selected', String(!mobile));
  $('controls-tab-mobile')?.setAttribute('aria-selected', String(mobile));
}
document.querySelectorAll('[data-controls-tab]').forEach(button => button.addEventListener('click', () => selectControlsTab(button.dataset.controlsTab)));
for (const [id, key] of MOBILE_CONTROL_RANGES) {
  $(id)?.addEventListener('input', () => {
    mobileControls[key] = clampMobileControl(key, $(id).value);
    $(`${id}-value`).textContent = `${mobileControls[key]}%`;
    saveMobileControls();
    $('controls-saved').textContent = 'Настройки телефона сохранены.';
  });
}
$('reset-phone-controls')?.addEventListener('click', () => {
  mobileControls = { ...DEFAULT_MOBILE_CONTROLS };
  saveMobileControls(); renderMobileControlSettings();
  $('controls-saved').textContent = 'Настройки телефона восстановлены.';
});
$('open-controls').addEventListener('click', () => {
  listeningBinding = null;
  $('controls-saved').textContent = '';
  renderKeybinds(); renderMobileControlSettings();
  selectControlsTab(isMobileUiProfile() ? 'mobile' : 'desktop');
  $('controls-modal').classList.remove('hidden');
});
function closeControls() { listeningBinding = null; $('controls-modal').classList.add('hidden'); }
$('close-controls').addEventListener('click', closeControls);
$('close-controls-done').addEventListener('click', closeControls);
document.querySelectorAll('[data-close-controls]').forEach(el => el.addEventListener('click', closeControls));
$('reset-controls').addEventListener('click', () => { keybinds = { ...DEFAULT_KEYBINDS }; saveKeybinds(); $('controls-saved').textContent = 'Управление восстановлено по умолчанию.'; });
window.addEventListener('keydown', (e) => {
  if (!listeningBinding) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (e.code === 'Escape') { listeningBinding = null; renderKeybinds(); return; }
  keybinds[listeningBinding] = e.code;
  listeningBinding = null; saveKeybinds();
}, true);
window.addEventListener('mousedown', (e) => {
  if (!listeningBinding || listeningBinding !== 'fire') return;
  e.preventDefault(); keybinds.fire = `Mouse${e.button}`; listeningBinding = null; saveKeybinds();
}, true);

$('room-code').addEventListener('input', (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); });

async function enterGame(mode) {
  const solo = mode === 'solo';
  const siege = mode === 'siege';
  const blitz = mode === 'blitz';
  const button = $(solo ? 'solo-button' : (siege ? 'start-siege-button' : (blitz ? 'start-blitz-button' : 'join-button')));
  const error = siege || blitz ? $('mode-select-error') : $('join-error');
  const otherButtons = ['join-button', 'solo-button', 'start-siege-button', 'start-blitz-button'].map(id => $(id)).filter(Boolean);
  error.textContent = '';
  button.disabled = true;
  otherButtons.forEach(item => { if (item !== button) item.disabled = true; });
  const originalLabel = button.textContent;
  button.textContent = solo ? 'ЗАПУСК СОЛО-СЕКТОРА…' : (siege ? 'ПОДГОТОВКА ОСАДЫ…' : (blitz ? 'ЗАПУСК БЛИЦА…' : 'СВЯЗЬ С СЕКТОРОМ…'));
  try {
    const result = await api('/api/join', {
      name: $('pilot-name').value.trim(),
      room: solo ? '' : $('room-code').value.trim(),
      mode,
      hull: selectedHull,
      settings: balanceSettings,
      privateLobby: !solo && !$('room-code').value.trim() && $('private-lobby').checked
    });
    if (result.mode !== mode) {
      const labels = { coop: 'Свободный сектор', solo: 'Одиночная игра', siege: 'Осада Гелиоса', blitz: 'Блиц: охота за головами' };
      throw new Error(`Комната относится к режиму «${labels[result.mode] || result.mode}». Выберите соответствующий режим.`);
    }
    session = { room: result.room, player: result.playerId, name: result.playerName, mode: result.mode || mode, hull: result.hullId || selectedHull };
    $('room-code-display').textContent = solo ? 'SOLO' : result.room;
    $('sector-name').textContent = blitz ? 'БЛИЦ · 04:00' : (siege ? 'ОСАДА ГЕЛИОСА' : (solo ? 'ОДИНОЧНЫЙ СЕКТОР' : 'СЕКТОР'));
    $('hud-name').textContent = result.playerName;
    $('copy-room').classList.toggle('hidden', solo);
    gameScreen.classList.toggle('solo-mode', solo);
    gameScreen.classList.toggle('siege-mode', siege);
    gameScreen.classList.toggle('blitz-mode', blitz);
    $('crew-label').textContent = blitz ? 'РЕЙТИНГ' : (solo ? 'ПИЛОТ' : (siege ? 'ОБОРОНА' : 'ЭКИПАЖ'));
    joinScreen.classList.add('hidden');
    stopMenuMusic();
    gameScreen.classList.remove('hidden');
    startBattleMusic();
    state = null;
    lastState = null;
    previousEntityCache.clear();
    stateReceivedAt = performance.now();
    lastNotice = '';
    lastNoticeSeq = 0;
    lastChatIds = new Set();
    lastInputSentAt = 0;
    intentionalDisconnect = false;
    await connectRealtime();
    renderChat(state?.chat || []);
    renderHud();
    if (!blitz) showToast(siege ? 'Осада Гелиоса началась. Защитите базу!' : (solo ? 'Одиночный сектор открыт. Удачной охоты!' : `Вы вошли в сектор ${session.room}.`));
    lastFrameAt = 0;
    nextRenderAt = 0;
    fpsWindowAt = performance.now();
    requestAnimationFrame(frame);
  } catch (err) {
    if (realtimeSocket) { intentionalDisconnect = true; realtimeSocket.close(); realtimeSocket = null; }
    session = null;
    state = null;
    lastState = null;
    gameScreen.classList.add('hidden');
    gameScreen.classList.remove('solo-mode', 'siege-mode', 'blitz-mode');
    stopBattleMusic();
    joinScreen.classList.remove('hidden');
    startMenuMusic();
    $('copy-room').classList.remove('hidden');
    error.textContent = err.message;
  } finally {
    otherButtons.forEach(item => { item.disabled = false; });
    button.disabled = false;
    button.textContent = originalLabel;
    $('solo-button').innerHTML = 'Начать одиночную игру <span>↗</span>';
    $('join-button').textContent = 'Создать / подключиться <span>↗</span>';
    if (siege) $('start-siege-button').textContent = 'НАЧАТЬ ОСАДУ ↗';
    if (blitz) $('start-blitz-button').textContent = 'НАЧАТЬ БЛИЦ ↗';
  }
}

$('join-form').addEventListener('submit', (e) => {
  e.preventDefault();
  enterGame('coop');
});
$('solo-button').addEventListener('click', () => enterGame('solo'));
const modeSelectModal = $('mode-select-modal');
$('open-mode-select').addEventListener('click', () => modeSelectModal.classList.remove('hidden'));
$('close-mode-select').addEventListener('click', () => modeSelectModal.classList.add('hidden'));
$('close-mode-select-footer').addEventListener('click', () => modeSelectModal.classList.add('hidden'));
modeSelectModal.addEventListener('click', (event) => {
  if (event.target.matches('[data-close-modes]')) modeSelectModal.classList.add('hidden');
});
$('start-siege-button').addEventListener('click', async () => {
  await enterGame('siege');
  if (session?.mode === 'siege') modeSelectModal.classList.add('hidden');
});
$('start-blitz-button').addEventListener('click', async () => {
  await enterGame('blitz');
  if (session?.mode === 'blitz') modeSelectModal.classList.add('hidden');
});
const lobbiesModal = $('lobbies-modal');
async function refreshLobbies() {
  const list = $('lobbies-list');
  const count = $('lobbies-count');
  list.innerHTML = '<p class="lobbies-empty">Сканирование доступных секторов…</p>';
  try {
    const response = await fetch('/api/lobbies', { cache: 'no-store' });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Ошибка получения списка.');
    const lobbies = Array.isArray(result.lobbies) ? result.lobbies : [];
    count.textContent = `ДОСТУПНО: ${lobbies.length}`;
    if (!lobbies.length) { list.innerHTML = '<p class="lobbies-empty">Сейчас нет открытых комнат. Создай собственный сектор!</p>'; return; }
    list.innerHTML = lobbies.map(room => {
      const modeLabel = room.mode === 'siege' ? 'ОСАДА ГЕЛИОСА' : (room.mode === 'blitz' ? 'БЛИЦ · 4 МИНУТЫ' : 'СВОБОДНЫЙ СЕКТОР');
      const status = room.started ? 'В ИГРЕ' : 'ОЖИДАЕТ ПИЛОТОВ';
      const wave = room.mode === 'siege' ? `<small>ВОЛНА ${room.wave}/15</small>` : (room.mode === 'blitz' ? `<small>ОСТАЛОСЬ ${Math.ceil((room.remainingMs || 0) / 60000)} МИН.</small>` : '');
      return `<article class="lobby-row"><div class="lobby-row-main"><b>${room.code}</b><span>${modeLabel}</span><small>${room.players}/${room.maxPlayers} ПИЛОТОВ · ${status}</small>${wave}</div><button type="button" class="primary-button lobby-join" data-room="${room.code}" data-mode="${room.mode}">ПОДКЛЮЧИТЬСЯ ↗</button></article>`;
    }).join('');
  } catch (error) {
    count.textContent = 'НЕТ СВЯЗИ';
    list.textContent = error.message || 'Не удалось получить список комнат.';
    list.classList.add('lobbies-empty');
  }
}
document.querySelectorAll('[data-open-lobbies]').forEach(button => button.addEventListener('click', () => { lobbiesModal.classList.remove('hidden'); refreshLobbies(); }));
$('close-lobbies').addEventListener('click', () => lobbiesModal.classList.add('hidden'));
$('refresh-lobbies').addEventListener('click', refreshLobbies);
lobbiesModal.addEventListener('click', event => {
  if (event.target.matches('[data-close-lobbies]')) lobbiesModal.classList.add('hidden');
  const button = event.target.closest('[data-room][data-mode]');
  if (!button) return;
  $('room-code').value = button.dataset.room;
  $('private-lobby').checked = false;
  lobbiesModal.classList.add('hidden');
  enterGame(button.dataset.mode);
});
$('copy-room').addEventListener('click', async () => {
  if (!session) return;
  try { await navigator.clipboard.writeText(session.room); showToast('Код комнаты скопирован.'); }
  catch { showToast(`Код комнаты: ${session.room}`); }
});

function leaveCurrentGame() {
  intentionalDisconnect = true;
  sendRealtime({ type: 'leave' });
  if (realtimeSocket) { realtimeSocket.close(1000, 'Player left'); realtimeSocket = null; }
  session = null; state = null; lastState = null; previousEntityCache.clear(); keys = Object.create(null);
  gameScreen.classList.add('hidden'); gameScreen.classList.remove('solo-mode', 'siege-mode', 'blitz-mode');
  $('blitz-result').classList.add('hidden');
  $('copy-room').classList.remove('hidden');
  joinScreen.classList.remove('hidden');
  stopBattleMusic();
  startMenuMusic();
}
$('leave-button').addEventListener('click', leaveCurrentGame);
$('blitz-return').addEventListener('click', leaveCurrentGame);

$('chat-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const field = $('chat-input');
  const text = field.value.trim();
  if (!session || !text) return;
  if (!sendRealtime({ type: 'chat', text })) { showToast('Нет соединения с игровым сервером.'); return; }
  field.value = '';
});
$('chat-input').addEventListener('focus', () => { chatFocused = true; });
$('chat-input').addEventListener('blur', () => { chatFocused = false; });

function runStationAction(action) {
  if (!session) return;
  if (!sendRealtime({ type: 'action', action })) showPurchaseError('Нет соединения с игровым сервером. Покупка не отправлена.');
}

const SHIP_SWITCH_BASE_CREDITS = 10000;
const SHIP_SWITCH_STEP_CREDITS = 10000;
function clientShipSwitchCost(shipChanges) {
  return SHIP_SWITCH_BASE_CREDITS + Math.max(0, Math.floor(Number(shipChanges) || 0)) * SHIP_SWITCH_STEP_CREDITS;
}
function formatOre(value) { return Math.max(0, Math.floor(Number(value) || 0)).toLocaleString('ru-RU'); }
function formatCredits(value) { return Math.max(0, Math.floor(Number(value) || 0)).toLocaleString('ru-RU'); }
function closeShipChangePicker() {
  $('ship-change-picker').classList.add('hidden');
  $('ship-change-open').setAttribute('aria-expanded', 'false');
  $('ship-change-confirm').disabled = true;
  $('ship-change-mobile-open')?.setAttribute('aria-expanded', 'false');
  pendingShipHullId = null;
  $('ship-change-options').querySelectorAll('[data-switch-hull]').forEach(button => button.classList.remove('selected'));
}
function refreshShipChangePicker() {
  const me = selfPlayer();
  const picker = $('ship-change-picker');
  if (!me || picker.classList.contains('hidden')) return;
  const cost = clientShipSwitchCost(me.shipChanges);
  $('ship-change-picker-cost').textContent = `Стоимость: ${formatCredits(cost)} кр. · у вас ${formatCredits(me.credits)}`;
  const enoughCredits = Number(me.credits) >= cost;
  const targetExists = pendingShipHullId && SHIPS[pendingShipHullId] && pendingShipHullId !== me.hullId;
  $('ship-change-confirm').disabled = !targetExists || !enoughCredits;
}
function renderShipChangeOptions() {
  const me = selfPlayer();
  if (!me) return;
  const container = $('ship-change-options');
  container.innerHTML = Object.values(SHIPS).map(ship => {
    const current = ship.id === me.hullId;
    return `<button type="button" class="ship-switch-option${current ? ' current' : ''}" data-switch-hull="${ship.id}" ${current ? 'disabled' : ''}>
      <span><b>${escapeHtml(ship.className)}</b><strong>${escapeHtml(ship.name)}</strong><small title="${escapeHtml(`${ship.skillName}: ${ship.skillDescription}`)}">${escapeHtml(ship.bonus)}</small></span>
      <em>${current ? 'ТЕКУЩИЙ' : 'ВЫБРАТЬ'}</em>
    </button>`;
  }).join('');
  container.querySelectorAll('[data-switch-hull]').forEach(button => button.addEventListener('click', () => {
    if (button.disabled) return;
    pendingShipHullId = button.dataset.switchHull;
    container.querySelectorAll('[data-switch-hull]').forEach(option => option.classList.toggle('selected', option === button));
    refreshShipChangePicker();
  }));
  refreshShipChangePicker();
}
function openShipChangePicker() {
  const me = selfPlayer();
  if (!session || !me) return;
  if (me.hp <= 0) { showPurchaseError('Сначала дождитесь восстановления корабля.'); return; }
  if (!state?.me?.docked) { showPurchaseError('Для смены корабля подлетите к ближайшей станции.'); return; }
  pendingShipHullId = null;
  renderShipChangeOptions();
  $('ship-change-picker').classList.remove('hidden');
  $('ship-change-open').setAttribute('aria-expanded', 'true');
  $('ship-change-mobile-open')?.setAttribute('aria-expanded', 'true');
}
function updateShipChangePanel(me, dockedStation) {
  const cost = clientShipSwitchCost(me.shipChanges);
  $('ship-change-cost').textContent = `${formatCredits(cost)} КРЕДИТОВ`;
  if (me.hp <= 0) $('ship-change-hint').textContent = 'Недоступно: корабль повреждён';
  else if (!dockedStation) $('ship-change-hint').textContent = 'Подлетите ближе к станции';
  else if (me.credits < cost) $('ship-change-hint').textContent = `Не хватает кредитов · есть ${formatCredits(me.credits)}`;
  else $('ship-change-hint').textContent = 'У станции · улучшения сбросятся';
  $('ship-change-open').disabled = me.hp <= 0;
  refreshShipChangePicker();
}

$('ship-change-open').addEventListener('click', openShipChangePicker);
$('ship-change-mobile-open')?.addEventListener('click', openShipChangePicker);
$('ship-change-close').addEventListener('click', closeShipChangePicker);
$('ship-change-cancel').addEventListener('click', closeShipChangePicker);
$('ship-change-confirm').addEventListener('click', () => {
  if (!session || !pendingShipHullId) return;
  $('ship-change-confirm').disabled = true;
  $('ship-change-picker-cost').textContent = 'Отправляем запрос серверу…';
  if (!sendRealtime({ type: 'action', action: 'switch-ship', hullId: pendingShipHullId })) {
    $('ship-change-confirm').disabled = false;
    showPurchaseError('Нет соединения с игровым сервером. Смена не отправлена.');
  }
});

for (const button of document.querySelectorAll('[data-action]')) {
  button.addEventListener('click', () => runStationAction(button.dataset.action));
}

// Key bindings are configurable in the menu and stored locally.
function isTextEntryTarget(target) {
  if (!target) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName);
}
function bindingForCode(code) {
  return Object.keys(keybinds).find((id) => keybinds[id] === code);
}
window.addEventListener('keydown', (e) => {
  if (uiEditMode) return;
  if (listeningBinding || isTextEntryTarget(e.target) || isTextEntryTarget(document.activeElement)) return;
  if (gameScreen.classList.contains('hidden')) return;
  const action = bindingForCode(e.code);
  if (!action) return;
  if (['sell','repair','weapon','engine'].includes(action) && !$('station-panel').classList.contains('hidden')) {
    e.preventDefault();
    if (!e.repeat) runStationAction(action);
    return;
  }
  const movement = { accelerate:'w', brake:'s', left:'a', right:'d' }[action];
  if (movement) {
    keys[movement] = true; e.preventDefault();
  }
  if (action === 'fire') { keys.fire = true; e.preventDefault(); }
  if (action === 'stop') { keys.stop = true; e.preventDefault(); }
});
window.addEventListener('keyup', (e) => {
  const action = bindingForCode(e.code);
  const movement = { accelerate:'w', brake:'s', left:'a', right:'d' }[action];
  if (movement) keys[movement] = false;
  if (action === 'fire') keys.fire = false;
  if (action === 'stop') keys.stop = false;
});
function releaseAllTouchControls() {
  keys = Object.create(null);
  mouse.down = false;
  touchMovePointer = null;
  touchAimPointer = null;
  touchFirePointer = null;
  touchStopPointer = null;
  touchInput.moveX = 0;
  touchInput.moveY = 0;
  touchInput.moveMagnitude = 0;
  touchInput.moveActive = false;
  touchInput.aimActive = false;
  touchInput.fire = false;
  // A phone losing focus must not leave the server simulating stale thrust.
  touchInput.stop = true;
  wDownAt = 0;
  lastUpInput = false;
  resetTouchKnob('touch-move-stick');
  resetTouchKnob('touch-aim-stick');
  lastInputSentAt = 0;
  syncState(performance.now());
}
window.addEventListener('blur', releaseAllTouchControls);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') releaseAllTouchControls();
});
canvas.addEventListener('mousemove', (e) => { mouse.x = e.clientX; mouse.y = e.clientY; });
canvas.addEventListener('mousedown', (e) => { if (e.button === 0) mouse.down = true; });
window.addEventListener('mouseup', (e) => { if (e.button === 0) mouse.down = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Mobile dual-stick controls: the left stick sets a target flight direction
// and analog thrust, the right stick aims, and the fire button shoots. Pointer
// capture keeps controls stable
// even when a finger drifts outside its visual pad.
function updateTouchStick(stick, event, kind) {
  const rect = stick.getBoundingClientRect();
  const radius = Math.max(24, Math.min(rect.width, rect.height) * 0.38);
  const dx = event.clientX - (rect.left + rect.width / 2);
  const dy = event.clientY - (rect.top + rect.height / 2);
  const length = Math.hypot(dx, dy) || 1;
  const scale = Math.min(1, radius / length);
  const rawNX = (dx * scale) / radius;
  const rawNY = (dy * scale) / radius;
  const knob = stick.querySelector('.touch-stick-knob');
  if (knob) knob.style.transform = `translate(${rawNX * radius}px, ${rawNY * radius}px)`;
  if (kind === 'move') {
    const sensitivity = mobileControls.moveSensitivity / 100;
    const rawMagnitude = Math.min(1, Math.hypot(rawNX, rawNY));
    const adjustedMagnitude = Math.min(1, rawMagnitude * sensitivity);
    const direction = Math.atan2(rawNY, rawNX);
    const nx = Math.cos(direction) * adjustedMagnitude;
    const ny = Math.sin(direction) * adjustedMagnitude;
    const deadzone = mobileControls.deadzone / 100;
    touchInput.moveX = adjustedMagnitude <= deadzone ? 0 : nx;
    touchInput.moveY = adjustedMagnitude <= deadzone ? 0 : ny;
    touchInput.moveActive = adjustedMagnitude > deadzone;
    touchInput.moveMagnitude = touchInput.moveActive ? Math.min(1, (adjustedMagnitude - deadzone) / (1 - deadzone)) : 0;
    if (touchInput.moveActive) {
      touchInput.moveAngle = direction;
      touchInput.stop = false;
    } else {
      // Centering the stick is a neutral command with immediate braking.
      touchInput.stop = true;
    }
  } else {
    const rawMagnitude = Math.hypot(rawNX, rawNY);
    // Higher aim sensitivity lets a smaller stick displacement engage aiming;
    // lower values deliberately require a larger, steadier thumb movement.
    const sensitivity = mobileControls.aimSensitivity / 100;
    const threshold = Math.max(.035, (mobileControls.deadzone / 100) / sensitivity);
    if (rawMagnitude > threshold) {
      touchInput.aimAngle = Math.atan2(rawNY, rawNX);
      touchInput.aimActive = true;
    }
  }
}
function resetTouchKnob(id) {
  const knob = $(`${id}`)?.querySelector('.touch-stick-knob');
  if (knob) knob.style.transform = 'translate(0,0)';
}
function bindTouchStick(id, kind) {
  const stick = $(id);
  if (!stick) return;
  const pointerKey = kind === 'move' ? 'move' : 'aim';
  stick.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    event.preventDefault();
    try { stick.setPointerCapture(event.pointerId); } catch {}
    if (pointerKey === 'move') touchMovePointer = event.pointerId;
    else touchAimPointer = event.pointerId;
    updateTouchStick(stick, event, kind);
  });
  stick.addEventListener('pointermove', (event) => {
    const active = pointerKey === 'move' ? touchMovePointer : touchAimPointer;
    if (active !== event.pointerId) return;
    event.preventDefault(); updateTouchStick(stick, event, kind);
  });
  const finish = (event) => {
    const active = pointerKey === 'move' ? touchMovePointer : touchAimPointer;
    if (active !== event.pointerId) return;
    if (pointerKey === 'move') {
      touchMovePointer = null;
      touchInput.moveX = 0;
      touchInput.moveY = 0;
      touchInput.moveMagnitude = 0;
      touchInput.moveActive = false;
      touchInput.stop = true;
    } else { touchAimPointer = null; /* Keep the last aim direction until the player moves the aim stick again. */ }
    resetTouchKnob(id);
  };
  stick.addEventListener('pointerup', finish);
  stick.addEventListener('pointercancel', finish);
  stick.addEventListener('lostpointercapture', finish);
}
bindTouchStick('touch-move-stick', 'move');
bindTouchStick('touch-aim-stick', 'aim');
const touchFireButton = $('touch-fire');
if (touchFireButton) {
  touchFireButton.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    event.preventDefault(); touchFirePointer = event.pointerId; touchInput.fire = true;
    try { touchFireButton.setPointerCapture(event.pointerId); } catch {}
  });
  const releaseTouchFire = (event) => {
    if (touchFirePointer !== event.pointerId) return;
    touchFirePointer = null; touchInput.fire = false;
  };
  touchFireButton.addEventListener('pointerup', releaseTouchFire);
  touchFireButton.addEventListener('pointercancel', releaseTouchFire);
  touchFireButton.addEventListener('lostpointercapture', releaseTouchFire);
}
const touchStopButton = $('touch-stop');
if (touchStopButton) {
  touchStopButton.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse') return;
    event.preventDefault(); touchStopPointer = event.pointerId; touchInput.stop = true;
    try { touchStopButton.setPointerCapture(event.pointerId); } catch {}
  });
  const releaseTouchStop = (event) => {
    if (touchStopPointer !== event.pointerId) return;
    touchStopPointer = null; touchInput.stop = !touchInput.moveActive;
  };
  touchStopButton.addEventListener('pointerup', releaseTouchStop);
  touchStopButton.addEventListener('pointercancel', releaseTouchStop);
  touchStopButton.addEventListener('lostpointercapture', releaseTouchStop);
}

function showOreSaleToast(oreSold, creditsEarned) {
  const sold = Number(oreSold);
  const earned = Number(creditsEarned);
  if (!Number.isFinite(sold) || sold <= 0 || !Number.isFinite(earned) || earned < 0) return;
  const el = $('toast');
  if (!el) return;
  clearTimeout(toastTimer);
  el.textContent = `Продано руды: ${Math.round(sold).toLocaleString('ru-RU')} ед.\nПолучено денег: ${Math.round(earned).toLocaleString('ru-RU')} кр.`;
  el.classList.add('show');
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

// Generic gameplay chatter remains suppressed (successful ore sales retain
// their dedicated two-line toast). System notices are cross-platform so failed
// purchases and other rejected actions always have visible feedback.
function showSystemNotice(message, duration = 2600) {
  const text = String(message || '').trim();
  const el = $('action-notice');
  if (!el || !text || uiEditMode) return false;
  clearTimeout(systemNoticeTimer);
  el.textContent = text;
  el.classList.remove('ui-editor-sample');
  el.classList.add('show');
  el.setAttribute('aria-label', 'Системное уведомление');
  systemNoticeTimer = setTimeout(() => {
    el.classList.remove('show');
    el.removeAttribute('aria-label');
  }, Math.max(1200, Number(duration) || 2600));
  return true;
}
function showToast() { return false; }
function showPurchaseError(message) { return showSystemNotice(message, 3200); }

function selfPlayer() {
  if (!state || !session) return null;
  return state.players.find(p => p.id === session.player) || null;
}

function getAimAngle() {
  const p = selfPlayer();
  if (!p) return 0;
  const cursorAngle = Math.atan2(mouse.y - canvasH / 2, mouse.x - canvasW / 2);
  return window.PREDEL_AIM.resolveAimAngle({
    noseMode: keybinds.fireAlongHeading === true,
    shipAngle: p.angle,
    touchAimActive: touchInput.aimActive,
    touchAimAngle: touchInput.aimAngle,
    coarsePointer: isCoarsePointer(),
    cursorAngle
  });
}

function isCoarsePointer() {
  return window.matchMedia?.('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

function syncState(now) {
  if (!session || !state || now - lastInputSentAt < 80) return;
  if (!realtimeSocket || realtimeSocket.readyState !== WebSocket.OPEN) return;
  lastInputSentAt = now;
  const touchDrive = isCoarsePointer() && touchInput.moveActive;
  const up = Boolean(keys.w || (touchDrive && touchInput.moveMagnitude > 0.28));
  const down = Boolean(keys.s);
  // Touch movement is an absolute vector target (moveAngle), not turn-left/right.
  const turnLeft = Boolean(keys.a);
  const turnRight = Boolean(keys.d);
  if (up && !lastUpInput) wDownAt = now;
  if (!up) wDownAt = 0;
  lastUpInput = up;
  const input = {
    up, down, turnLeft, turnRight,
    moveActive: Boolean(touchDrive),
    moveAngle: touchInput.moveAngle,
    moveMagnitude: touchDrive ? touchInput.moveMagnitude : 0,
    boost: Boolean(up && wDownAt && now - wDownAt > 520),
    shoot: (mouse.down || keys.fire || touchInput.fire) && !chatFocused,
    stop: Boolean(keys.stop || (touchInput.stop && !(keys.w || keys.s || keys.a || keys.d))),
    fireAlongHeading: keybinds.fireAlongHeading === true,
    aimAngle: getAimAngle()
  };
  if (!sendRealtime({ type: 'input', input })) {
    if (Date.now() - netErrorAt > 3000) {
      showSystemNotice('Потеряно соединение с сервером…', 3000);
      netErrorAt = Date.now();
    }
  }
}

const WEAPON_TIER_COLORS = { 1: '#53dfff', 2: '#67f29a', 3: '#c18aff', 4: '#ffb653', 5: '#ff3b4f' };
function weaponTierColor(level) { return WEAPON_TIER_COLORS[Math.max(1, Math.min(5, Number(level) || 1))]; }

function renderHud() {
  const me = selfPlayer();
  if (!me || !state) return;
  const ship = SHIPS[me.hullId] || SHIPS.fast;
  $('hp-value').textContent = `${Math.max(0, Math.ceil(me.hp))}%`;
  $('hp-fill').style.width = `${Math.max(0, me.hp / me.maxHp * 100)}%`;
  $('shield-value').textContent = `${Math.ceil(me.shield)} / ${me.maxShield}`;
  $('shield-fill').style.width = `${Math.max(0, me.shield / Math.max(1, me.maxShield) * 100)}%`;
  $('boost-value').textContent = `${Math.ceil(me.boost)}%`;
  $('boost-fill').style.width = `${me.boost}%`;
  $('ore-value').textContent = me.ore;
  $('credits-value').textContent = me.credits;
  $('kills-value').textContent = me.kills;
  $('ship-level').textContent = ship.className.toUpperCase();
  $('hull-bonus').textContent = `БОНУС: ${ship.bonus.toUpperCase()}`;
  $('hull-bonus').title = `${ship.skillName}: ${ship.skillDescription}`;
  $('player-count').textContent = session.mode === 'solo' ? 'ОДИНОЧНЫЙ РЕЖИМ' : (session.mode === 'blitz' ? `БЛИЦ · ${state.playerCount}/8` : `${state.playerCount} / 8 ПИЛОТОВ`);
  $('crew-total').textContent = String(state.playerCount).padStart(2, '0');
  const siege = state.siege;
  const siegePanel = $('siege-status');
  siegePanel.classList.toggle('hidden', !siege);
  if (siege) {
    const phases = {
      countdown: 'ПОДГОТОВКА К ОБОРОНЕ',
      intermission: 'ПЕРЕДЫШКА МЕЖДУ ВОЛНАМИ',
      wave: `АТАКА · ОСТАЛОСЬ ВРАГОВ: ${siege.spawnRemaining}`,
      'boss-countdown': '15 ВОЛН ОТБИТЫ · ПРИБЛИЖАЕТСЯ БОСС',
      boss: 'БОСС АТАКУЕТ БАЗУ',
      victory: 'ПОБЕДА · ГЕЛИОС СОХРАНЁН',
      defeat: 'ПОРАЖЕНИЕ · БАЗА УНИЧТОЖЕНА'
    };
    $('siege-phase-label').textContent = 'ОСАДА ГЕЛИОСА';
    $('siege-wave-label').textContent = siege.phase === 'boss' || siege.phase === 'victory' ? 'ФИНАЛЬНЫЙ БОСС' : `ВОЛНА ${siege.wave} / ${siege.totalWaves}`;
    $('siege-message').textContent = phases[siege.phase] || 'ЗАЩИТИТЕ ЦЕНТРАЛЬНУЮ БАЗУ';
    $('siege-base-value').textContent = `${Math.ceil(siege.baseHp)} / ${siege.baseMaxHp}`;
    $('siege-base-fill').style.width = `${Math.max(0, siege.baseHp / Math.max(1, siege.baseMaxHp) * 100)}%`;
    $('siege-boss-wrap').classList.toggle('hidden', siege.phase !== 'boss' && siege.phase !== 'victory');
    $('siege-boss-value').textContent = `${Math.ceil(siege.bossHp)} / ${siege.bossMaxHp}`;
    $('siege-boss-fill').style.width = `${Math.max(0, siege.bossHp / Math.max(1, siege.bossMaxHp) * 100)}%`;
  }
  const blitz = state.blitz;
  const blitzPanel = $('blitz-status');
  blitzPanel.classList.toggle('hidden', !blitz || Boolean(blitz.outcome));
  if (blitz) {
    const seconds = Math.max(0, Math.ceil((Number(blitz.remainingMs) || 0) / 1000));
    $('blitz-time-value').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
    $('blitz-wave-value').textContent = `ВОЛНА ${blitz.wave || 1} · ВАШИ УБИЙСТВА: ${me.kills}`;
    const ranking = [...state.players].sort((a, b) => (b.kills - a.kills) || (b.score - a.score)).slice(0, 4);
    $('blitz-leaderboard').innerHTML = ranking.map((pilot, index) => `<span>${index + 1}. ${escapeHtml(pilot.name)} · ${pilot.kills}</span>`).join('');
  }
  const resultOverlay = $('blitz-result');
  resultOverlay.classList.toggle('hidden', !blitz?.outcome);
  if (blitz?.outcome) {
    $('blitz-result-winner').textContent = `Победитель: ${blitz.winnerName || 'не определён'}`;
    const ranking = [...state.players].sort((a, b) => (b.kills - a.kills) || (b.score - a.score));
    $('blitz-result-table').innerHTML = ranking.map((pilot, index) => `<div class="blitz-result-row${index === 0 ? ' winner' : ''}"><b>${index + 1}</b><span>${escapeHtml(pilot.name)}</span><strong>${pilot.kills} фрагов</strong><small>${Math.round(pilot.score)} очков</small></div>`).join('');
  }
  // The old wave-tag HUD badge was removed in the menu/HUD redesign.
  // Do not dereference it here: the live wave remains available in server state.
  const dockedStation = me.hp > 0 ? state.stations.find(s => Math.hypot(s.x - me.x, s.y - me.y) <= (s.base ? 270 : 170)) : null;
  const safe = Boolean(state.safeZone && Math.hypot(state.safeZone.x - me.x, state.safeZone.y - me.y) <= state.safeZone.radius);
  $('station-panel').classList.toggle('hidden', !dockedStation);
  $('safe-zone-status').textContent = state.siege ? 'ОСАДА ГЕЛИОСА · ЗАЩИТИТЕ БАЗУ' : (state.blitz ? 'БЛИЦ · УНИЧТОЖАЙТЕ ПИРАТОВ' : (safe ? 'ЗАЩИТА БАЗЫ АКТИВНА · ОРУЖИЕ ОТКЛЮЧЕНО' : 'ВНЕ СЕЙФ-ЗОНЫ · ОПАСНОСТЬ'));
  $('safe-zone-status').classList.toggle('outside', !safe && !state.siege && !state.blitz);
  $('ship-state').textContent = me.hp <= 0 ? 'ПОВРЕЖДЁН' : state.siege ? 'ОСАДА' : state.blitz ? 'БЛИЦ' : safe ? 'СЕЙФ-ЗОНА' : dockedStation ? 'У СТАНЦИИ' : 'В ПОЛЁТЕ';
  updateShipChangePanel(me, dockedStation);
  if (dockedStation) $('station-title').textContent = dockedStation.name;
  $('station-title').textContent = dockedStation?.base ? 'БАЗА ГЕЛИОС' : (dockedStation?.name || 'СТАНЦИЯ');
  const tierColor = weaponTierColor(me.weaponLevel);
  $('weapon-cost').style.color = tierColor;
  const weaponButton = document.querySelector('[data-action="weapon"]');
  weaponButton?.style.setProperty('--tier-color', tierColor);
  if (me.hullId === 'aegis') {
    const pelletCount = 4 + me.weaponLevel;
    const spreadDegrees = Math.round((.60 + (me.weaponLevel - 1) * .07) * 180 / Math.PI);
    $('weapon-effect').textContent = `Дробовик · ${pelletCount} дробин · веер ${spreadDegrees}°`;
    $('weapon-cost').textContent = me.weaponLevel >= 5
      ? 'МАКС. УРОВЕНЬ · 9 ДРОБИН'
      : `${180 * me.weaponLevel} кр. · следующий ур. ${me.weaponLevel + 1}`;
  } else if (me.hullId === 'pigamar') {
    const missileCount = me.weaponLevel;
    const missileSpeed = Math.round(360 * (1 + .25 * (me.weaponLevel - 1)));
    $('weapon-effect').textContent = me.weaponLevel >= 5
      ? '5 красных звёздных ракет в залпе'
      : `${missileCount} ракет · скорость ${missileSpeed} м/с`;
    $('weapon-cost').textContent = me.weaponLevel >= 5
      ? 'МАКС. УРОВЕНЬ'
      : `${180 * me.weaponLevel} кр. · следующий ур. ${me.weaponLevel + 1}`;
  } else {
    const colorNames = { 1:'ГОЛУБОЙ', 2:'ЗЕЛЁНЫЙ', 3:'ФИОЛЕТОВЫЙ', 4:'ОРАНЖЕВЫЙ', 5:'КРАСНЫЙ' };
    $('weapon-effect').textContent = `Урон оружия · ${colorNames[me.weaponLevel]} залп`;
    $('weapon-cost').textContent = me.weaponLevel >= 5
      ? 'МАКС. УРОВЕНЬ · КРАСНЫЙ ЗАЛП'
      : `${180 * me.weaponLevel} кр. · следующий ур. ${me.weaponLevel + 1}`;
  }
  const repairLevel = Math.max(0, Number(me.repairLevel) || 0);
  const repairBonus = repairLevel * 0.5;
  const hullRepairBonus = Number(ship.stats.repairRate) || 0;
  const totalRepairRate = repairBonus + hullRepairBonus;
  $('repair-rate-value').textContent = `СЕЙЧАС: ${totalRepairRate.toFixed(2)} HP/с`;
  $('repair-cost').textContent = repairLevel >= 50
    ? 'МАКСИМАЛЬНЫЙ УРОВЕНЬ'
    : `${100 + repairLevel * 40} кр. · ур. ${repairLevel + 1}/50 · +0,5 HP/с`;
  $('repair-cost').style.color = repairLevel >= 50 ? '#81e9bd' : '#9fe5c6';
  document.querySelector('[data-action="repair"]')?.style.setProperty('--tier-color', '#81e9bd');
  $('engine-effect').textContent = me.engineLevel >= 5
    ? 'Максимальная скорость и тяга'
    : `+ к скорости и тяге · уровень ${me.engineLevel + 1}/5`;
  $('engine-cost').textContent = me.engineLevel >= 5 ? 'МАКС. УРОВЕНЬ' : `${150 * me.engineLevel} кр. · следующий ур. ${me.engineLevel + 1}`;
  $('death-overlay').classList.toggle('hidden', me.hp > 0);
  if (me.hp <= 0) $('respawn-text').textContent = `Восстановление через ${Math.max(1, Math.ceil(me.respawnIn / 1000))} сек.`;
  const crew = [...state.players].sort((a, b) => b.kills - a.kills || b.ore - a.ore);
  $('crew-list').innerHTML = crew.map(p => `<div class="crew-row"><i class="crew-dot" style="background:${p.color};color:${p.color}"></i><span>${escapeHtml(p.name)}</span><small>${p.kills} ФРАГ.</small></div>`).join('');
  if (typeof reapplySavedUiFont === 'function') reapplySavedUiFont('radar');
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderChat(messages) {
  if (!Array.isArray(messages)) return;
  const box = $('chat-messages');
  const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 28;
  const fresh = messages.filter(m => !lastChatIds.has(m.id));
  if (!fresh.length) return;
  for (const m of fresh) {
    const div = document.createElement('div');
    div.className = `chat-line${m.system ? ' system' : ''}`;
    if (m.system) div.textContent = m.text;
    else {
      const name = document.createElement('b'); name.textContent = `${m.name}: `; if (m.color) name.style.color = m.color;
      div.append(name, document.createTextNode(m.text));
    }
    box.appendChild(div);
    lastChatIds.add(m.id);
  }
  while (box.children.length > 32) box.removeChild(box.firstChild);
  if (nearBottom) box.scrollTop = box.scrollHeight;
  if (typeof reapplySavedUiFont === 'function') reapplySavedUiFont('chat');
}

function worldToScreen(x, y, camera) { return { x: x - camera.x + canvasW / 2, y: y - camera.y + canvasH / 2 }; }
function worldCullMargin(base = 0) {
  const zoom = getMobileWorldZoom();
  return base + Math.max(canvasW, canvasH) * (1 / zoom - 1) / 2;
}

function angleDelta(from, to) {
  let delta = (to - from + Math.PI) % (Math.PI * 2);
  if (delta < 0) delta += Math.PI * 2;
  return delta - Math.PI;
}

function predict(entity, maxSeconds = 0.13) {
  const now = performance.now();
  const previous = previousEntityCache.get(entity.id);
  if (previous && Number.isFinite(previous.x) && Number.isFinite(previous.y)) {
    // Interpolate across server snapshots and wrap angles through the shortest arc.
    const alpha = Math.max(0, Math.min(1, (now - stateReceivedAt) / 80));
    const result = {
      ...entity,
      x: previous.x + (entity.x - previous.x) * alpha,
      y: previous.y + (entity.y - previous.y) * alpha
    };
    if (Number.isFinite(previous.angle) && Number.isFinite(entity.angle)) {
      result.angle = previous.angle + angleDelta(previous.angle, entity.angle) * alpha;
    }
    return result;
  }
  const seconds = Math.min(maxSeconds, Math.max(0, (now - stateReceivedAt) / 1000));
  return { ...entity, x: entity.x + (entity.vx || 0) * seconds, y: entity.y + (entity.vy || 0) * seconds };
}

function drawBackground() {
  if (backgroundLayer) {
    ctx.drawImage(backgroundLayer, 0, 0, canvasW, canvasH);
    return;
  }
  ctx.fillStyle = '#030914';
  ctx.fillRect(0, 0, canvasW, canvasH);
}

let baseSpriteCache = null;
function getFallbackBaseSprite() {
  if (baseSpriteCache) return baseSpriteCache;
  const size = 800, c = size / 2;
  const image = document.createElement('canvas'); image.width = image.height = size;
  const g = image.getContext('2d');
  const metal = g.createLinearGradient(170, 150, 640, 650);
  metal.addColorStop(0, '#d2dbe0'); metal.addColorStop(.18, '#71818c'); metal.addColorStop(.42, '#273947'); metal.addColorStop(.68, '#101e2b'); metal.addColorStop(1, '#667985');
  const steel = g.createLinearGradient(0, 0, size, size);
  steel.addColorStop(0, '#a9bac2'); steel.addColorStop(.3, '#4e606d'); steel.addColorStop(.7, '#182935'); steel.addColorStop(1, '#73838b');
  const roundRect = (x,y,w,h,r,fill,stroke='#0a1620',lw=3) => {
    g.beginPath(); g.roundRect(x,y,w,h,r); g.fillStyle=fill; g.fill(); g.strokeStyle=stroke; g.lineWidth=lw; g.stroke();
  };
  // Main orbital ring with layered armour, cargo bays and illuminated windows.
  g.save(); g.translate(c,c);
  g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = 28;
  g.strokeStyle = '#101e2a'; g.lineWidth = 72; g.beginPath(); g.arc(0,0,292,0,Math.PI*2); g.stroke();
  g.shadowBlur = 0; g.strokeStyle = metal; g.lineWidth = 48; g.beginPath(); g.arc(0,0,292,0,Math.PI*2); g.stroke();
  g.strokeStyle = 'rgba(220,236,241,.55)'; g.lineWidth = 5; g.beginPath(); g.arc(0,0,267,0,Math.PI*2); g.stroke();
  g.strokeStyle = '#091722'; g.lineWidth = 10; g.beginPath(); g.arc(0,0,316,0,Math.PI*2); g.stroke();
  // Segmented outer hull plates.
  for (let i=0;i<36;i++) {
    const a=i/36*Math.PI*2; g.save(); g.rotate(a);
    roundRect(267,-18,57,36,6,i%3===0?'#697e8b':'#293f4c','#0a1720',3);
    g.fillStyle=i%4===0?'#58d8ff':'#8ba0a9'; g.fillRect(304,-3,9,6);
    g.fillStyle='rgba(220,239,244,.34)'; g.fillRect(273,-12,34,2);
    g.restore();
  }
  // Radial docking spurs and cargo gantries.
  for (let i=0;i<10;i++) {
    const a=i/10*Math.PI*2; g.save(); g.rotate(a);
    g.fillStyle='#132532'; g.strokeStyle='#7d9099'; g.lineWidth=4;
    g.beginPath(); g.moveTo(112,-18); g.lineTo(255,-24); g.lineTo(285,-13); g.lineTo(285,13); g.lineTo(255,24); g.lineTo(112,18); g.closePath(); g.fill(); g.stroke();
    roundRect(180,-29,72,58,8,steel,'#0c1822',4);
    roundRect(190,-20,52,40,5,'#182c39','#8198a4',2);
    for (let j=0;j<7;j++) { g.fillStyle=j%2?'#53cfff':'#9feeff'; g.fillRect(194+j*7,-14,3,5); g.fillRect(194+j*7,9,3,5); }
    roundRect(252,-15,43,30,5,'#293c47','#9aabb4',2);
    g.fillStyle='#f0bd74'; g.fillRect(261,-7,7,14); g.fillStyle='#53d5ff'; g.fillRect(278,-5,9,10);
    g.restore();
  }
  // Inner reactor ring.
  g.strokeStyle='#0a1823'; g.lineWidth=38; g.beginPath(); g.arc(0,0,145,0,Math.PI*2); g.stroke();
  g.strokeStyle=metal; g.lineWidth=28; g.beginPath(); g.arc(0,0,145,0,Math.PI*2); g.stroke();
  g.strokeStyle='rgba(91,214,255,.8)'; g.lineWidth=5; g.beginPath(); g.arc(0,0,126,0,Math.PI*2); g.stroke();
  // Core habitat modules arranged around the central command dome.
  for (let i=0;i<8;i++) {
    const a=i/8*Math.PI*2; g.save(); g.rotate(a);
    roundRect(91,-34,86,68,12,steel,'#0a1721',4);
    roundRect(105,-25,54,50,8,'#1a2e3b','#9cabb2',2);
    g.fillStyle='#79dfff'; g.fillRect(111,-16,39,5); g.fillRect(111,11,39,5);
    g.fillStyle='#ffbd73'; g.fillRect(100,-5,6,10);
    g.restore();
  }
  // Central command core and hangar decks.
  const core=g.createRadialGradient(-34,-42,10,0,0,106); core.addColorStop(0,'#9babb4'); core.addColorStop(.25,'#4e6471'); core.addColorStop(.7,'#162a38'); core.addColorStop(1,'#07131d');
  g.fillStyle=core; g.strokeStyle='#a5b8c2'; g.lineWidth=5; g.beginPath(); g.arc(0,0,96,0,Math.PI*2); g.fill(); g.stroke();
  g.fillStyle='#0c1e2c'; g.strokeStyle='#55cfff'; g.lineWidth=4; g.beginPath(); g.arc(0,0,57,0,Math.PI*2); g.fill(); g.stroke();
  const reactor=g.createRadialGradient(-10,-12,1,0,0,39); reactor.addColorStop(0,'#f3ffff'); reactor.addColorStop(.35,'#6be1ff'); reactor.addColorStop(1,'rgba(39,155,216,.08)');
  g.fillStyle=reactor; g.beginPath(); g.arc(0,0,39,0,Math.PI*2); g.fill();
  // Small antennae, radiators, landing lights and service markings.
  for (let i=0;i<60;i++) {
    const a=i/60*Math.PI*2; const r=292 + (i%2?7:-7);
    g.fillStyle=i%5===0?'#ffcd83':'#8fe7ff'; g.beginPath(); g.arc(Math.cos(a)*r,Math.sin(a)*r,i%5===0?3:1.6,0,Math.PI*2); g.fill();
  }
  g.restore();
  // Soft atmospheric shadow and scale cues, baked once into the sprite.
  const shade=g.createRadialGradient(c-85,c-120,80,c,c,405); shade.addColorStop(0,'rgba(255,255,255,.03)'); shade.addColorStop(.72,'rgba(0,0,0,0)'); shade.addColorStop(1,'rgba(0,0,0,.5)');
  g.fillStyle=shade; g.fillRect(0,0,size,size);
  baseSpriteCache=image; return image;
}

function drawSafeZone(camera) {
  if (!state?.safeZone) return;
  const z = state.safeZone, p = worldToScreen(z.x, z.y, camera);
  const r = z.radius;
  const margin = worldCullMargin(r + 24);
  if (p.x < -margin || p.y < -margin || p.x > canvasW + margin || p.y > canvasH + margin) return;
  // Keep the safe-zone boundary visible without repainting a huge translucent
  // radial-gradient disk every frame. The old full-radius fill was expensive
  // on integrated GPUs and high-DPI canvases.
  ctx.save();
  ctx.strokeStyle = 'rgba(77,205,255,.62)';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([12, 12]);
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(153,231,255,.28)';
  ctx.lineWidth = 1.25;
  ctx.beginPath(); ctx.arc(p.x, p.y, z.baseRadius, 0, Math.PI * 2); ctx.stroke();
  if (p.y - r > -34 && p.y - r < canvasH + 22) {
    ctx.fillStyle = 'rgba(180,239,255,.88)';
    ctx.font = 'bold 11px IBM Plex Mono, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('СЕЙФ-ЗОНА · БАЗА ГЕЛИОС', p.x, p.y - r + 20);
  }
  ctx.restore();
}

const heliosBaseImage = new Image();
heliosBaseImage.decoding = 'async';
let heliosBaseGameplayTexture = null;
function buildHeliosBaseTexture() {
  if (!heliosBaseImage.naturalWidth || !heliosBaseImage.naturalHeight) return;
  // The station is drawn at 760 CSS px. Keep a 1024px maximum texture instead
  // of repeatedly sampling the original 1536px source on every frame.
  const scale = Math.min(1, 1024 / Math.max(heliosBaseImage.naturalWidth, heliosBaseImage.naturalHeight));
  const texture = document.createElement('canvas');
  texture.width = Math.max(1, Math.round(heliosBaseImage.naturalWidth * scale));
  texture.height = Math.max(1, Math.round(heliosBaseImage.naturalHeight * scale));
  const textureCtx = texture.getContext('2d');
  textureCtx.imageSmoothingEnabled = true;
  textureCtx.imageSmoothingQuality = 'high';
  textureCtx.drawImage(heliosBaseImage, 0, 0, texture.width, texture.height);
  heliosBaseGameplayTexture = texture;
  if (baseSpriteCache) { baseSpriteCache.width = 1; baseSpriteCache.height = 1; baseSpriteCache = null; }
}
heliosBaseImage.onload = buildHeliosBaseTexture;
heliosBaseImage.src = 'base-helios-059.webp';
function getBaseSprite() {
  if (heliosBaseGameplayTexture) return heliosBaseGameplayTexture;
  if (heliosBaseImage.complete && heliosBaseImage.naturalWidth > 0) {
    buildHeliosBaseTexture();
    if (heliosBaseGameplayTexture) return heliosBaseGameplayTexture;
  }
  return getFallbackBaseSprite();
}

function drawStation(s, camera) {
  const p = worldToScreen(s.x, s.y, camera);
  if (s.base) {
    const margin = worldCullMargin(390);
    if (p.x < -margin || p.y < -margin || p.x > canvasW + margin || p.y > canvasH + margin) return;
    const base = getBaseSprite();
    const baseWidth = 760;
    const baseHeight = baseWidth * ((base.naturalHeight || base.height) / Math.max(1, (base.naturalWidth || base.width)));
    ctx.drawImage(base, p.x - baseWidth / 2, p.y - baseHeight / 2, baseWidth, baseHeight);
    ctx.textAlign = 'center'; ctx.font = 'bold 13px IBM Plex Mono, monospace'; ctx.fillStyle = '#f1d8ff';
    ctx.fillText('БАЗА ГЕЛИОС', p.x, p.y + baseHeight / 2 + 22);
    return;
  }
  const margin = worldCullMargin(140);
  if (p.x < -margin || p.y < -margin || p.x > canvasW + margin || p.y > canvasH + margin) return;
  const t = performance.now() * 0.00006;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.strokeStyle = `${s.color}32`; ctx.lineWidth = 1; ctx.setLineDash([6, 8]);
  ctx.beginPath(); ctx.arc(0, 0, 106, 0, Math.PI * 2); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = `${s.color}92`; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(0, 0, 54, 0, Math.PI * 2); ctx.stroke();
  ctx.rotate(t);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    ctx.fillStyle = '#263d4d'; ctx.strokeStyle = `${s.color}a0`; ctx.lineWidth = 1;
    ctx.fillRect(59, -8, 24, 16); ctx.strokeRect(59, -8, 24, 16);
    ctx.fillStyle = s.color; ctx.fillRect(65, -2, 12, 4);
  }
  ctx.rotate(-t);
  ctx.fillStyle = '#0a1a2a'; ctx.strokeStyle = s.color; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-29, -23); ctx.lineTo(22, -23); ctx.lineTo(38, -7); ctx.lineTo(38, 7); ctx.lineTo(22, 23); ctx.lineTo(-29, 23); ctx.lineTo(-40, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = `${s.color}66`; ctx.fillRect(-20, -8, 40, 16);
  ctx.fillStyle = '#e4faff'; ctx.fillRect(-9, -3, 18, 6);
  ctx.restore();
  ctx.fillStyle = '#b7cbd7'; ctx.font = '9px IBM Plex Mono, monospace'; ctx.textAlign = 'center'; ctx.fillText(stationNames[s.id] || s.name, p.x, p.y + 84);
}



function seededRandom(seed) {
  let value = (Math.floor(seed * 10000) + 1) >>> 0;
  return () => { value = (value * 1664525 + 1013904223) >>> 0; return value / 4294967296; };
}

function disposeAsteroidSpriteCache() {
  for (const sprite of asteroidSpriteCache.values()) { sprite.width = 1; sprite.height = 1; }
  asteroidSpriteCache.clear();
}
function pruneAsteroidSpriteCache(asteroids) {
  const activeIds = new Set((asteroids || []).map(asteroid => asteroid.id));
  for (const [id, sprite] of asteroidSpriteCache) {
    if (activeIds.has(id)) continue;
    sprite.width = 1; sprite.height = 1;
    asteroidSpriteCache.delete(id);
  }
}
function getAsteroidSprite(a) {
  if (asteroidSpriteCache.has(a.id)) return asteroidSpriteCache.get(a.id);
  const r = a.r;
  const pad = 14;
  const size = Math.max(64, Math.ceil((r + pad) * 2));
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = size;
  const g = sprite.getContext('2d');
  const center = size / 2;
  if (asteroidTexture.complete && asteroidTexture.naturalWidth) {
    const scale = size * .96 / Math.max(asteroidTexture.naturalWidth, asteroidTexture.naturalHeight);
    const w = asteroidTexture.naturalWidth * scale;
    const h = asteroidTexture.naturalHeight * scale;
    // Each body is baked once; the live renderer only draws this cached texture.
    g.save();
    g.translate(center, center);
    g.rotate((a.seed || 0) * .013);
    if (a.red) g.filter = 'hue-rotate(330deg) saturate(1.8) brightness(.92)';
    g.drawImage(asteroidTexture, -w / 2, -h / 2, w, h);
    g.restore();
  } else {
    // Lightweight fallback while the realistic texture loads.
    const random = seededRandom(a.seed);
    const points = 13;
    const radii = Array.from({ length: points }, () => r * (0.72 + random() * 0.28));
    g.beginPath();
    for (let i = 0; i < points; i++) {
      const angle = i / points * Math.PI * 2;
      const x = center + Math.cos(angle) * radii[i], y = center + Math.sin(angle) * radii[i];
      if (!i) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath();
    const rock = g.createRadialGradient(center-r*.34,center-r*.38,r*.06,center,center,r*1.12);
    rock.addColorStop(0,'#9aabb1'); rock.addColorStop(.3,'#596c78'); rock.addColorStop(.75,'#2b3945'); rock.addColorStop(1,'#10151b');
    g.fillStyle = rock; g.fill(); g.strokeStyle = 'rgba(173,197,208,.42)'; g.lineWidth = 1.4; g.stroke();
  }
  asteroidSpriteCache.set(a.id, sprite);
  return sprite;
}
function drawAsteroid(a, camera) {
  const p = worldToScreen(a.x, a.y, camera);
  const r = a.r;
  const margin = worldCullMargin(r + 20);
  if (p.x < -margin || p.y < -margin || p.x > canvasW + margin || p.y > canvasH + margin) return;
  const sprite = getAsteroidSprite(a);
  const seed = Number(a.seed) || 0;
  const phase = seed * .017;
  const now = performance.now();
  const spinDirection = seed % 2 ? 1 : -1;
  const spin = spinDirection * now * (.000026 + (Math.abs(seed) % 5) * .000005);
  const bobRate = .00072 + (Math.abs(seed) % 4) * .00009;
  const bob = Math.sin(now * bobRate + phase) * Math.min(4.5, Math.max(1.4, r * .055));
  ctx.save();
  ctx.translate(p.x, p.y + bob);
  ctx.rotate(spin);
  ctx.drawImage(sprite, -sprite.width / 2, -sprite.height / 2);
  ctx.restore();
  if (a.hp < a.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,.62)'; ctx.fillRect(p.x - 19, p.y + bob + r + 6, 38, 3);
    ctx.fillStyle = '#d7b17b'; ctx.fillRect(p.x - 19, p.y + bob + r + 6, 38 * a.hp / a.maxHp, 3);
  }
}

function hullPoints(shape) {
  const shapes = {
    needle: [[116,64],[91,52],[52,47],[18,55],[38,64],[18,73],[52,81],[91,76]],
    bulwark: [[112,64],[88,45],[57,35],[23,42],[10,56],[29,64],[10,72],[23,86],[57,93],[88,83]],
    engineer: [[111,64],[85,48],[55,43],[35,49],[15,48],[26,64],[15,80],[35,79],[55,85],[85,80]],
    plasma: [[117,64],[88,53],[65,34],[53,53],[22,44],[38,64],[22,84],[53,75],[65,94],[88,75]],
    bomber: [[111,64],[87,48],[60,43],[48,34],[35,47],[18,50],[28,64],[18,78],[35,81],[48,94],[60,85],[87,80]]
  };
  return shapes[shape] || shapes.needle;
}

function createShipSprite(hullId, enemy = false, enemyType = 'scout') {
  const spec = SHIPS[hullId] || SHIPS.fast;
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 128;
  const g = sprite.getContext('2d');
  const color = enemy ? (enemyType === 'raider' ? '#ff8b79' : '#f06e88') : spec.color;
  const accent = enemy ? '#ffe4dc' : spec.accent;
  const points = enemy ? hullPoints(enemyType === 'raider' ? 'bomber' : 'needle') : hullPoints(spec.shape);
  const pathPolygon = (arr, inset = 0) => {
    g.beginPath();
    arr.forEach(([x, y], i) => {
      const xx = 64 + (x - 64) * (1 - inset);
      const yy = 64 + (y - 64) * (1 - inset);
      if (i === 0) g.moveTo(xx, yy); else g.lineTo(xx, yy);
    });
    g.closePath();
  };
  // Engine flare and metallic hull are pre-rendered to keep the live frame cheap.
  const flare = g.createRadialGradient(25, 64, 1, 25, 64, 28);
  flare.addColorStop(0, `${color}cc`); flare.addColorStop(.28, `${color}66`); flare.addColorStop(1, `${color}00`);
  g.fillStyle = flare; g.beginPath(); g.ellipse(27, 64, 23, 12, 0, 0, Math.PI * 2); g.fill();
  const hullGradient = g.createLinearGradient(64, 28, 64, 100);
  hullGradient.addColorStop(0, '#b7c6ce'); hullGradient.addColorStop(.13, '#526877'); hullGradient.addColorStop(.44, '#1b3040'); hullGradient.addColorStop(.72, '#0b1928'); hullGradient.addColorStop(1, '#405562');
  pathPolygon(points); g.fillStyle = hullGradient; g.fill();
  g.strokeStyle = color; g.lineWidth = 2.2; g.stroke();
  pathPolygon(points, .14); g.strokeStyle = 'rgba(224,241,247,.34)'; g.lineWidth = 1; g.stroke();
  // Armour plates / ribs.
  g.strokeStyle = 'rgba(205,224,233,.34)'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(40, 56); g.lineTo(73, 48); g.lineTo(96, 59); g.moveTo(40, 72); g.lineTo(73, 80); g.lineTo(96, 69); g.stroke();
  g.strokeStyle = `${color}9c`; g.lineWidth = 1;
  g.beginPath(); g.moveTo(46, 64); g.lineTo(104, 64); g.moveTo(58, 48); g.lineTo(58, 80); g.stroke();
  // Cockpit / sensor glass.
  const glass = g.createLinearGradient(75, 48, 96, 75);
  glass.addColorStop(0, '#e8ffff'); glass.addColorStop(.25, color); glass.addColorStop(.7, '#173d58'); glass.addColorStop(1, '#071523');
  g.fillStyle = glass; g.strokeStyle = accent; g.lineWidth = 1.1;
  g.beginPath(); g.moveTo(77, 55); g.lineTo(98, 60); g.lineTo(98, 68); g.lineTo(77, 73); g.lineTo(70, 64); g.closePath(); g.fill(); g.stroke();
  // Engine nozzles, metallic highlights and small running lights.
  for (const y of [55, 73]) {
    g.fillStyle = '#0a1420'; g.strokeStyle = 'rgba(187,218,230,.58)'; g.lineWidth = 1;
    g.beginPath(); g.ellipse(29, y, 9, 5, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = color; g.beginPath(); g.ellipse(26, y, 4, 2.5, 0, 0, Math.PI * 2); g.fill();
  }
  g.fillStyle = accent;
  for (const y of [43, 85]) { g.beginPath(); g.arc(49, y, 1.5, 0, Math.PI * 2); g.fill(); }
  g.fillStyle = color; g.fillRect(107, 62, 8, 4);
  if (!enemy && hullId === 'pigamar') {
    g.fillStyle = '#c1813e'; g.strokeStyle = accent; g.lineWidth = 1;
    g.fillRect(48, 25, 17, 7); g.strokeRect(48, 25, 17, 7);
    g.fillRect(48, 96, 17, 7); g.strokeRect(48, 96, 17, 7);
  }
  if (!enemy && hullId === 'repair') {
    g.strokeStyle = '#b5ffdf'; g.lineWidth = 1.5;
    g.beginPath(); g.arc(64, 64, 17, 0, Math.PI * 2); g.stroke();
  }
  if (!enemy && hullId === 'aegis') {
    g.strokeStyle = '#c9e2ff'; g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(56, 27); g.lineTo(64, 20); g.lineTo(72, 27); g.stroke();
  }
  return sprite;
}

function getShipSprite(hullId, enemy = false, enemyType = 'scout') {
  if (!enemy) {
    const real = shipImageCache[hullId];
    if (real?.complete && real.naturalWidth > 0) return real;
  }
  const key = `${enemy ? 'enemy-' + enemyType : hullId}`;
  if (!shipSpriteCache.has(key)) shipSpriteCache.set(key, createShipSprite(hullId, enemy, enemyType));
  return shipSpriteCache.get(key);
}

function getGameplayShipSprite(hullId) {
  const cached = shipGameplayCache.get(hullId);
  if (cached) return cached;
  const source = shipImageCache[hullId];
  if (source?.complete && source.naturalWidth > 0) {
    buildShipGameplayTexture(hullId, source);
    return shipGameplayCache.get(hullId) || source;
  }
  return getShipSprite(hullId, false);
}

function nowMs() { return performance.now(); }

function getEnginePlumeSprite(color, edgeColor) {
  const key = `${color}|${edgeColor}`;
  if (enginePlumeCache.has(key)) return enginePlumeCache.get(key);
  const plume = document.createElement('canvas');
  plume.width = 96;
  plume.height = 240;
  const g = plume.getContext('2d');
  const outer = g.createLinearGradient(0, 0, 0, 240);
  outer.addColorStop(0, '#fff8e6');
  outer.addColorStop(.10, color);
  outer.addColorStop(.42, color + 'e8');
  outer.addColorStop(.76, edgeColor + '80');
  outer.addColorStop(1, color + '00');
  g.fillStyle = outer;
  g.beginPath();
  g.moveTo(39, 0);
  g.bezierCurveTo(25, 38, 9, 70, 18, 123);
  g.bezierCurveTo(24, 174, 40, 211, 48, 240);
  g.bezierCurveTo(58, 205, 75, 169, 79, 123);
  g.bezierCurveTo(87, 67, 69, 34, 57, 0);
  g.closePath(); g.fill();
  const core = g.createLinearGradient(0, 0, 0, 190);
  core.addColorStop(0, '#ffffff'); core.addColorStop(.16, '#fff4d8');
  core.addColorStop(.47, color); core.addColorStop(1, color + '00');
  g.fillStyle = core;
  g.beginPath();
  g.moveTo(43, 0); g.bezierCurveTo(35, 44, 32, 90, 48, 190);
  g.bezierCurveTo(62, 92, 60, 42, 53, 0); g.closePath(); g.fill();
  // Small frozen-in texture strands; movement is supplied by scaling/pulsing
  // the cached bitmap rather than rebuilding gradients and paths every frame.
  for (let i = 0; i < 3; i++) {
    g.strokeStyle = i === 1 ? '#fff7df' : edgeColor;
    g.globalAlpha = .45 - i * .08;
    g.lineWidth = i === 1 ? 2 : 1.2;
    g.beginPath();
    g.moveTo(47 + (i - 1) * 5, 6);
    g.bezierCurveTo(36 + i * 4, 58, 62 - i * 5, 112, 47 + (i - 1) * 8, 205);
    g.stroke();
  }
  enginePlumeCache.set(key, plume);
  return plume;
}

function drawEnginePlume(x, y, length, width, color, edgeColor, time, seed = 0, boost = false, intensity = 1, direction = 0) {
  const sprite = getEnginePlumeSprite(color, edgeColor);
  const phase = time * (boost ? .018 : .011) + seed * 1.7;
  const pulse = .9 + Math.sin(phase * 2.1) * .075 + Math.sin(phase * 4.2) * .025;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = intensity * (.82 + .18 * pulse);
  const sway = Math.sin(phase * 1.3) * width * .06;
  ctx.translate(x + sway, y);
  ctx.rotate(direction + Math.sin(phase * .7) * (boost ? .025 : .012));
  const plumeWidth = width * pulse * (boost ? 1.22 : 1);
  const plumeLength = length * pulse * (boost ? 1.38 : 1);
  ctx.drawImage(sprite, -plumeWidth / 2, 0, plumeWidth, plumeLength);
  ctx.restore();
}

function drawWorldBoundary(camera) {
  const world = state?.world;
  if (!world?.width || !world?.height) return;

  // Static perimeter: one path and one stroke only. No particles, gradients,
  // patterns, image blits, dash animation, or per-frame texture generation.
  const left = -camera.x + canvasW / 2;
  const right = world.width - camera.x + canvasW / 2;
  const top = -camera.y + canvasH / 2;
  const bottom = world.height - camera.y + canvasH / 2;
  const x0 = Math.max(0, left);
  const x1 = Math.min(canvasW, right);
  const y0 = Math.max(0, top);
  const y1 = Math.min(canvasH, bottom);

  ctx.beginPath();
  let visible = false;

  if (top >= 0 && top <= canvasH && x1 > x0) {
    ctx.moveTo(x0, top);
    ctx.lineTo(x1, top);
    visible = true;
  }
  if (bottom >= 0 && bottom <= canvasH && x1 > x0) {
    ctx.moveTo(x0, bottom);
    ctx.lineTo(x1, bottom);
    visible = true;
  }
  if (left >= 0 && left <= canvasW && y1 > y0) {
    ctx.moveTo(left, y0);
    ctx.lineTo(left, y1);
    visible = true;
  }
  if (right >= 0 && right <= canvasW && y1 > y0) {
    ctx.moveTo(right, y0);
    ctx.lineTo(right, y1);
    visible = true;
  }

  if (!visible) return;
  ctx.strokeStyle = '#55caff';
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.9;
  ctx.stroke();
  ctx.globalAlpha = 1;
}

function drawShip(entity, camera, enemy = false) {
  const p = worldToScreen(entity.x, entity.y, camera);
  const margin = worldCullMargin(125);
  if (p.x < -margin || p.y < -margin || p.x > canvasW + margin || p.y > canvasH + margin) return;
  const hullId = enemy ? 'fast' : (entity.hullId || 'fast');
  const enemyType = enemy ? entity.type : 'scout';
  const spec = enemy ? null : (SHIPS[hullId] || SHIPS.fast);
  const sprite = enemy ? getShipSprite(hullId, true, enemyType) : getGameplayShipSprite(hullId);
  const realAsset = !enemy && shipGameplayCache.has(hullId);
  const speed = Math.hypot(entity.vx || 0, entity.vy || 0);
  const sw = sprite.width || sprite.naturalWidth || 128;
  const sh = sprite.height || sprite.naturalHeight || 128;
  const scale = (realAsset ? Math.min(150 / sw, 150 / sh) : 94 / Math.max(sw, sh)) * gameplayShipScale;
  const dw = sw * scale, dh = sh * scale;
  const engineLevel = enemy ? 1 : Math.max(1, Math.min(5, Number(entity.engineLevel) || 1));
  const flameColor = enemy ? '#ff7581' : ENGINE_TIER_COLORS[engineLevel];
  const flameEdge = engineLevel >= 5 ? '#e5c4ff' : '#a95b80';
  const layout = enemy ? [[-.28,-.08],[-.28,.08]] : (engineNozzleLayout[hullId] || engineNozzleLayout.fast);
  const normalizedSpeed = Math.min(1, speed / 420);
  const boostFactor = entity.boosting ? 1.65 : 1;
  const flameLength = (18 + normalizedSpeed * 34 + engineLevel * 2.8) * boostFactor * gameplayShipScale;
  const flameWidth = (10 + engineLevel * 1.1 + normalizedSpeed * 5.2) * boostFactor * gameplayShipScale;
  const time = nowMs();

  ctx.save();
  ctx.translate(p.x, p.y);
  // Version 0.5.8 assets are cropped and rotated nose-up. The server heading is measured from +X,
  // so +90 degrees aligns the top-facing art with movement/turn direction.
  // Procedural enemy sprites already point +X and need no offset.
  ctx.rotate((entity.angle || 0) + (realAsset ? Math.PI / 2 : 0));

  // Draw cached plasma behind the hull. Only bitmap scaling is performed per
  // frame; gradients, Bézier paths and filaments are generated once per tier.
  const engineOn = enemy ? speed > 8 : true;
  if (engineOn) {
    const idleIntensity = speed < 10 ? .28 : .78;
    for (let nozzleIndex = 0; nozzleIndex < layout.length; nozzleIndex++) {
      const [xNorm, yNorm] = layout[nozzleIndex];
      const nx = xNorm * dw;
      const ny = yNorm * dh;
      const nozzleWidth = layout.length === 1 ? flameWidth * 1.75 : (layout.length >= 5 ? flameWidth * .78 : flameWidth);
      drawEnginePlume(nx, ny, flameLength, nozzleWidth, flameColor, flameEdge, time, nozzleIndex,
        entity.boosting === true, entity.boosting ? 1 : idleIntensity + normalizedSpeed * .2, enemy ? Math.PI / 2 : 0);
    }
  }

  ctx.drawImage(sprite, -dw / 2, -dh / 2, dw, dh);
  ctx.restore();

  if (entity.name) {
    ctx.textAlign = 'center';
    ctx.font = '10px Manrope, sans-serif';
    ctx.fillStyle = enemy ? '#ff9eaa' : (spec?.color || entity.color || '#9feaff');
    ctx.fillText(entity.name, p.x, p.y - (enemy ? 36 : 78) * gameplayShipScale);
  }
  if (enemy) {
    ctx.fillStyle = 'rgba(0,0,0,.58)'; ctx.fillRect(p.x - 18, p.y - 28, 36, 3);
    ctx.fillStyle = '#ff8997'; ctx.fillRect(p.x - 18, p.y - 28, 36 * Math.max(0, entity.hp / entity.maxHp), 3);
  }
}

const bulletSpriteCache = new Map();
function getBulletSprite(kind, color) {
  const key = `${kind}|${color}`;
  if (bulletSpriteCache.has(key)) return bulletSpriteCache.get(key);
  const missile = kind === 'missile' || kind === 'star-missile';
  const starMissile = kind === 'star-missile';
  const plasma = kind === 'plasma';
  const pellet = kind === 'pellet';
  const c = document.createElement('canvas');
  c.width = 128; c.height = 44;
  const g = c.getContext('2d');
  const ox = 108, oy = 22;
  const trail = g.createLinearGradient(8, oy, ox, oy);
  trail.addColorStop(0, 'rgba(0,0,0,0)');
  trail.addColorStop(.55, `${color}66`);
  trail.addColorStop(1, color);
  g.strokeStyle = trail;
    g.lineWidth = missile ? 5 : pellet ? 1.8 : 3;
  g.beginPath(); g.moveTo(pellet ? 78 : 6, oy); g.lineTo(ox, oy); g.stroke();

  if (starMissile) {
    g.fillStyle = '#ff344d'; g.strokeStyle = '#ffd8d8'; g.lineWidth = 1.1;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + i * Math.PI / 5;
      const radius = i % 2 === 0 ? 9 : 4;
      const x = ox + Math.cos(a) * radius, y = oy + Math.sin(a) * radius;
      if (!i) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff1f1'; g.beginPath(); g.arc(ox, oy, 1.8, 0, Math.PI * 2); g.fill();
  } else if (missile) {
    g.fillStyle = color;
    g.beginPath(); g.moveTo(ox + 10, oy); g.lineTo(ox - 7, oy - 4.6); g.lineTo(ox - 4, oy - 1.2); g.lineTo(ox - 9, oy); g.lineTo(ox - 4, oy + 1.2); g.lineTo(ox - 7, oy + 4.6); g.closePath(); g.fill();
    g.fillStyle = '#d9f7ff'; g.fillRect(ox - 3, oy - 1.1, 7, 2.2);
    g.fillStyle = `${color}bb`;
    g.beginPath(); g.moveTo(ox - 7, oy - 2.5); g.lineTo(ox - 14, oy - 5); g.lineTo(ox - 11, oy); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(ox - 7, oy + 2.5); g.lineTo(ox - 14, oy + 5); g.lineTo(ox - 11, oy); g.closePath(); g.fill();
  } else {
    const radius = plasma ? 4.1 : pellet ? 2.25 : 3.1;
    const glow = g.createRadialGradient(ox, oy, 1, ox, oy, radius * (pellet ? 2.8 : 3.4));
    glow.addColorStop(0, '#ffffff'); glow.addColorStop(.25, color); glow.addColorStop(1, `${color}00`);
    g.fillStyle = glow; g.beginPath(); g.arc(ox, oy, radius * (pellet ? 2.8 : 3.4), 0, Math.PI * 2); g.fill();
    g.fillStyle = '#f4fdff'; g.beginPath(); g.arc(ox, oy, radius * .7, 0, Math.PI * 2); g.fill();
  }
  const result = { canvas: c, ox, oy };
  bulletSpriteCache.set(key, result);
  return result;
}

function drawBullet(b, camera) {
  const p = worldToScreen(b.x, b.y, camera);
  const margin = worldCullMargin(32);
  if (p.x < -margin || p.y < -margin || p.x > canvasW + margin || p.y > canvasH + margin) return;
  const kind = b.kind || 'laser';
  const tier = Number(b.weaponLevel) || 1;
  const color = b.team === 'enemy' ? '#ff778e' : weaponTierColor(tier);
  const angle = Math.atan2(b.vy || 0, b.vx || 0);
  const pulse = .82 + .18 * Math.sin(performance.now() * .018 + (b.x || 0) * .03);
  const sprite = getBulletSprite(kind, color);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(angle);
  ctx.globalAlpha = pulse;
  ctx.drawImage(sprite.canvas, -sprite.ox, -sprite.oy);
  ctx.restore();
}
function drawSiegeBoss(entity, camera) {
  const p = worldToScreen(entity.x, entity.y, camera);
  const margin = worldCullMargin(150);
  if (p.x < -margin || p.y < -margin || p.x > canvasW + margin || p.y > canvasH + margin) return;
  const pulse = .9 + .1 * Math.sin(performance.now() * .004);
  const radius = entity.radius || 62;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(entity.angle || 0);
  ctx.globalAlpha = .9;
  ctx.strokeStyle = `rgba(190,92,255,${.48 * pulse})`; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(0, 0, radius * 1.65, radius * 1.35, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,70,105,.9)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 0, radius * 1.25, radius * .9, 0, .2, Math.PI * 1.8); ctx.stroke();
  ctx.fillStyle = '#24112e'; ctx.strokeStyle = '#d56cff'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(radius * 1.2, 0); ctx.lineTo(radius * .55, -radius * .65); ctx.lineTo(-radius * .65, -radius * .72); ctx.lineTo(-radius * 1.15, 0); ctx.lineTo(-radius * .65, radius * .72); ctx.lineTo(radius * .55, radius * .65); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#631d58'; ctx.strokeStyle = '#ff6a8e'; ctx.lineWidth = 2;
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(side * radius * .45, -radius * .2); ctx.lineTo(side * radius * 1.22, -radius * .42); ctx.lineTo(side * radius * 1.05, radius * .16); ctx.lineTo(side * radius * .35, radius * .28); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff536f'; ctx.beginPath(); ctx.arc(side * radius * .88, 0, 5 + pulse * 2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#631d58';
  }
  ctx.fillStyle = '#e9b9ff'; ctx.shadowColor = '#bf4cff'; ctx.shadowBlur = 18 * pulse;
  ctx.beginPath(); ctx.arc(0, 0, radius * .28, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  ctx.restore();
  // Compact health bar above the boss.
  const width = 110, ratio = Math.max(0, Math.min(1, entity.hp / Math.max(1, entity.maxHp)));
  ctx.fillStyle = 'rgba(8,12,25,.82)'; ctx.fillRect(p.x - width / 2, p.y - radius - 24, width, 7);
  ctx.fillStyle = '#e45d91'; ctx.fillRect(p.x - width / 2, p.y - radius - 24, width * ratio, 7);
  ctx.fillStyle = '#ffe4f2'; ctx.font = 'bold 10px sans-serif'; ctx.textAlign = 'center';
  ctx.fillText('ПОЖИРАТЕЛЬ ГЕЛИОСА', p.x, p.y - radius - 30);
}

function drawRadar(now) {
  if (!state || now - lastRadarDraw < 150) return;
  lastRadarDraw = now;
  const w = radar.width, h = radar.height;
  rctx.clearRect(0, 0, w, h);
  rctx.fillStyle = '#071523'; rctx.fillRect(0, 0, w, h);
  rctx.strokeStyle = 'rgba(110,166,196,.14)';
  for (let i = 1; i < 4; i++) { rctx.beginPath(); rctx.moveTo(i * w / 4, 0); rctx.lineTo(i * w / 4, h); rctx.moveTo(0, i * h / 4); rctx.lineTo(w, i * h / 4); rctx.stroke(); }
  const perimeterPulse = .72 + .22 * Math.sin(now * .0035);
  rctx.save(); rctx.shadowColor = '#258fff'; rctx.shadowBlur = 7;
  rctx.strokeStyle = `rgba(94,190,255,${perimeterPulse})`; rctx.lineWidth = 2;
  rctx.strokeRect(1, 1, w - 2, h - 2); rctx.restore();
  if (state.safeZone) { rctx.strokeStyle = 'rgba(70,197,245,.5)'; rctx.lineWidth = 1; rctx.beginPath(); rctx.arc(state.safeZone.x / state.world.width * w, state.safeZone.y / state.world.height * h, state.safeZone.radius / state.world.width * w, 0, Math.PI * 2); rctx.stroke(); }
  for (const s of state.stations) { const x = s.x / state.world.width * w, y = s.y / state.world.height * h; rctx.fillStyle = s.base ? '#72e2ff' : '#ffca70'; rctx.fillRect(x - (s.base?4:3), y - (s.base?4:3), s.base?8:6, s.base?8:6); }
  for (const e of state.enemies) { const x = e.x / state.world.width * w, y = e.y / state.world.height * h; rctx.fillStyle = '#ff778b'; rctx.beginPath(); rctx.arc(x, y, 2, 0, Math.PI * 2); rctx.fill(); }
  for (const p of state.players) { const x = p.x / state.world.width * w, y = p.y / state.world.height * h; rctx.fillStyle = p.id === session?.player ? '#8aefff' : p.color; rctx.beginPath(); rctx.arc(x, y, p.id === session?.player ? 3.6 : 2.8, 0, Math.PI * 2); rctx.fill(); }
}


function createExplosion(x, y, scale = 1, color = '#ff9a72') {
  if (explosionEffects.length >= 24) explosionEffects.shift();
  const count = Math.round(22 * Math.min(2.4, scale));
  const particles = Array.from({ length: count }, (_, index) => {
    const angle = Math.PI * 2 * index / count + (Math.random() - .5) * .28;
    const speed = (70 + Math.random() * 210) * Math.min(1.7, scale);
    return { angle, speed, size: 1.5 + Math.random() * 3.8, delay: Math.random() * 90 };
  });
  explosionEffects.push({ x, y, bornAt: performance.now(), duration: 760, color, particles, scale });
}
function createAsteroidShatter(asteroid) {
  if (!asteroid || !Number.isFinite(asteroid.x) || !Number.isFinite(asteroid.y)) return;
  if (asteroidShatterEffects.length >= 32) asteroidShatterEffects.shift();
  const baseRadius = Math.max(14, Number(asteroid.r) || 30);
  const count = 8 + Math.floor(Math.random() * 5);
  const shards = Array.from({ length: count }, (_, index) => {
    const angle = Math.PI * 2 * index / count + (Math.random() - .5) * .45;
    const speed = 48 + Math.random() * 190;
    const size = baseRadius * (.12 + Math.random() * .27);
    const sides = 4 + Math.floor(Math.random() * 3);
    const points = Array.from({ length: sides }, (_, pointIndex) => {
      const a = pointIndex / sides * Math.PI * 2;
      const radius = size * (.62 + Math.random() * .42);
      return { x: Math.cos(a) * radius, y: Math.sin(a) * radius };
    });
    return {
      x: 0, y: 0,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      angle: Math.random() * Math.PI * 2,
      spin: (Math.random() - .5) * 7,
      points,
      color: asteroid.red
        ? ['#5b2228', '#8e3037', '#c34a42', '#53252d', '#ed684d'][Math.floor(Math.random() * 5)]
        : ['#59636a', '#73736e', '#8b7662', '#4b5962', '#a16b42'][Math.floor(Math.random() * 5)],
      size
    };
  });
  asteroidShatterEffects.push({ x: asteroid.x, y: asteroid.y, bornAt: performance.now(), duration: 1050, shards, red: asteroid.red === true });
  if (asteroidBlastEffects.length >= 8) asteroidBlastEffects.shift();
  const red = asteroid.red === true;
  const particles = [];
  for (let i = 0; i < 76; i++) {
    const angle = Math.random() * Math.PI * 2;
    const kind = i < 22 ? 'smoke' : i < 48 ? 'debris' : 'spark';
    particles.push({
      kind, angle,
      speed: kind === 'smoke' ? 25 + Math.random() * 105 : kind === 'debris' ? 80 + Math.random() * 260 : 150 + Math.random() * 420,
      delay: kind === 'smoke' ? 90 + Math.random() * 260 : Math.random() * 120,
      size: kind === 'smoke' ? baseRadius * (.38 + Math.random() * .66) : baseRadius * (kind === 'debris' ? (.09 + Math.random() * .2) : (.025 + Math.random() * .07)),
      rotation: Math.random() * Math.PI * 2,
      spin: (Math.random() - .5) * 8,
      colorIndex: Math.floor(Math.random() * 4)
    });
  }
  asteroidBlastEffects.push({ x: asteroid.x, y: asteroid.y, bornAt: performance.now(), duration: red ? 1850 : 1550, radius: baseRadius, red, artIndex: Math.floor(Math.random() * 6), rotation: (Math.random() - .5) * .32, particles });
}

function drawAsteroidBlasts(now, camera) {
  const ordinaryFire = ['#fff1c1', '#ffd16d', '#ff873b', '#a94622'];
  const redFire = ['#fff0e8', '#ff9c91', '#fa3c51', '#7f1734'];
  for (let i = asteroidBlastEffects.length - 1; i >= 0; i--) {
    const effect = asteroidBlastEffects[i];
    const age = now - effect.bornAt;
    if (age >= effect.duration) { asteroidBlastEffects.splice(i, 1); continue; }
    const t = age / effect.duration;
    const origin = worldToScreen(effect.x, effect.y, camera);
    const base = effect.radius;
    const frames = asteroidExplosionFrames[effect.red ? 'red' : 'normal'];
    const image = frames[effect.artIndex];
    const growth = 1 - Math.exp(-t * 5.2);
    const size = base * (2.15 + growth * 5.35);
    const fade = Math.min(1, (1 - t) * 2.15);
    ctx.save();
    // The supplied cinematic burst art carries the fire, smoke and rock detail.
    // Grow it from the asteroid core, then let its transparent edges fade away.
    if (image?.complete && image.naturalWidth > 0) {
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.globalCompositeOperation = 'screen';
      ctx.translate(origin.x, origin.y);
      ctx.rotate(effect.rotation);
      ctx.drawImage(image, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';
    const flash = Math.max(0, 1 - age / 190);
    if (flash > 0) {
      const flashRadius = base * (.2 + flash * .42);
      const flashGradient = ctx.createRadialGradient(origin.x, origin.y, 0, origin.x, origin.y, flashRadius);
      flashGradient.addColorStop(0, `rgba(255,255,231,${flash})`);
      flashGradient.addColorStop(.28, effect.red ? `rgba(255,104,101,${flash * .92})` : `rgba(255,201,101,${flash * .92})`);
      flashGradient.addColorStop(1, 'rgba(255,80,30,0)');
      ctx.globalAlpha = 1; ctx.fillStyle = flashGradient;
      ctx.beginPath(); ctx.arc(origin.x, origin.y, flashRadius, 0, Math.PI * 2); ctx.fill();
    }
    for (const particle of effect.particles) {
      const elapsed = age - particle.delay;
      if (elapsed <= 0) continue;
      const life = Math.min(1, elapsed / (effect.duration - particle.delay));
      const distance = particle.speed * (elapsed / 1000);
      const px = origin.x + Math.cos(particle.angle) * distance;
      const py = origin.y + Math.sin(particle.angle) * distance + elapsed * elapsed * .000018;
      const fade = Math.max(0, 1 - life);
      ctx.globalAlpha = fade * (particle.kind === 'smoke' ? .31 : .95);
      if (particle.kind === 'smoke') {
        ctx.fillStyle = effect.red ? '#6a2935' : '#625047';
        const puff = particle.size * (.34 + life * .9);
        ctx.beginPath(); ctx.ellipse(px, py, puff, puff * .72, particle.rotation + particle.spin * life, 0, Math.PI * 2); ctx.fill();
      } else if (particle.kind === 'debris') {
        const palette = effect.red ? ['#401d27', '#842d39', '#c34a43', '#5b3035'] : ['#39383a', '#5b5048', '#937052', '#443d39'];
        const size = particle.size * (1 - life * .38);
        ctx.save(); ctx.translate(px, py); ctx.rotate(particle.rotation + particle.spin * life);
        ctx.fillStyle = palette[particle.colorIndex]; ctx.strokeStyle = effect.red ? 'rgba(255,103,88,.78)' : 'rgba(255,186,111,.72)';
        ctx.lineWidth = Math.max(.7, size * .08); ctx.beginPath();
        ctx.moveTo(-size, -size * .35); ctx.lineTo(-size * .25, -size); ctx.lineTo(size * .82, -size * .58); ctx.lineTo(size, size * .22); ctx.lineTo(size * .12, size * .83); ctx.lineTo(-size * .7, size * .54); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      } else {
        const palette = effect.red ? redFire : ordinaryFire;
        ctx.strokeStyle = palette[particle.colorIndex]; ctx.lineWidth = Math.max(1, particle.size * (1 - life * .55));
        const tail = Math.min(25, particle.speed * .035);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px - Math.cos(particle.angle) * tail, py - Math.sin(particle.angle) * tail); ctx.stroke();
      }
    }
    ctx.restore();
  }
}

function drawAsteroidShatters(now, camera) {
  for (let i = asteroidShatterEffects.length - 1; i >= 0; i--) {
    const effect = asteroidShatterEffects[i];
    const age = now - effect.bornAt;
    if (age >= effect.duration) { asteroidShatterEffects.splice(i, 1); continue; }
    const t = age / effect.duration;
    const origin = worldToScreen(effect.x, effect.y, camera);
    for (const shard of effect.shards) {
      const drag = 1 - t * .38;
      const sx = origin.x + shard.x + shard.vx * t * .72;
      const sy = origin.y + shard.y + shard.vy * t * .72 + 34 * t * t;
      const margin = worldCullMargin(80);
      if (sx < -margin || sy < -margin || sx > canvasW + margin || sy > canvasH + margin) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(shard.angle + shard.spin * t);
      ctx.globalAlpha = Math.max(0, 1 - t * .92);
      ctx.fillStyle = shard.color;
      ctx.strokeStyle = t < .32 ? (effect.red ? 'rgba(255,72,61,.95)' : 'rgba(255,157,76,.9)') : 'rgba(26,31,35,.85)';
      ctx.lineWidth = Math.max(.7, 1.5 * (1 - t));
      ctx.beginPath();
      shard.points.forEach((point, pointIndex) => {
        const x = point.x * drag, y = point.y * drag;
        if (pointIndex === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // A tiny glowing fracture edge gives the debris a hot, freshly-mined look.
      if (t < .45) {
        ctx.globalAlpha *= (1 - t / .5);
        ctx.strokeStyle = '#ffb46e'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(shard.points[0].x * .35, shard.points[0].y * .35); ctx.lineTo(shard.points[1].x * .55, shard.points[1].y * .55); ctx.stroke();
      }
      ctx.restore();
    }
  }
}

function drawExplosions(now, camera) {
  for (let i = explosionEffects.length - 1; i >= 0; i--) {
    const effect = explosionEffects[i];
    const age = now - effect.bornAt;
    if (age >= effect.duration) { explosionEffects.splice(i, 1); continue; }
    const origin = worldToScreen(effect.x, effect.y, camera);
    const progress = age / effect.duration;
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - progress);
    ctx.strokeStyle = effect.color;
    ctx.lineWidth = Math.max(1, 4 * (1 - progress));
    ctx.beginPath(); ctx.arc(origin.x, origin.y, (8 + progress * 34) * effect.scale, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#fff2d6';
    ctx.beginPath(); ctx.arc(origin.x, origin.y, Math.max(1, 7 * (1 - progress) * effect.scale), 0, Math.PI * 2); ctx.fill();
    for (const particle of effect.particles) {
      const t = Math.max(0, Math.min(1, (age - particle.delay) / (effect.duration - particle.delay)));
      const distance = particle.speed * t;
      ctx.globalAlpha = Math.max(0, 1 - t);
      ctx.fillStyle = t < .35 ? '#fff0bd' : effect.color;
      ctx.beginPath(); ctx.arc(origin.x + Math.cos(particle.angle) * distance, origin.y + Math.sin(particle.angle) * distance, particle.size * (1 - t * .55), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

function draw(now) {
  if (!state || !session) return;
  const me = selfPlayer();
  if (!me) return;
  const visualMe = predict(me);
  const camera = { x: visualMe.x, y: visualMe.y };
  drawBackground();
  // Phone FOV zooms the world out around the ship while keeping HUD, radar,
  // touch controls and the aim reticle at their normal screen size.
  const worldZoom = getMobileWorldZoom();
  ctx.save();
  ctx.translate(canvasW / 2, canvasH / 2);
  ctx.scale(worldZoom, worldZoom);
  ctx.translate(-canvasW / 2, -canvasH / 2);
  drawSafeZone(camera);
  for (const s of state.stations) drawStation(s, camera);
  for (const a of state.asteroids) drawAsteroid(a, camera);
  for (const b of state.bullets) drawBullet(predict(b, .1), camera);
  for (const e of state.enemies) {
    const enemy = predict(e);
    if (enemy.type === 'boss') drawSiegeBoss(enemy, camera);
    else drawShip(enemy, camera, true);
  }
  for (const p of state.players) {
    if (p.hp <= 0) continue;
    drawShip(predict(p), camera, false);
  }
  drawExplosions(now, camera);
  drawAsteroidBlasts(now, camera);
  drawAsteroidShatters(now, camera);
  drawWorldBoundary(camera);
  ctx.restore();
  // Reticle.
  ctx.strokeStyle = 'rgba(177,239,255,.82)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 9, 0, Math.PI * 2); ctx.moveTo(mouse.x - 15, mouse.y); ctx.lineTo(mouse.x - 5, mouse.y); ctx.moveTo(mouse.x + 5, mouse.y); ctx.lineTo(mouse.x + 15, mouse.y); ctx.moveTo(mouse.x, mouse.y - 15); ctx.lineTo(mouse.x, mouse.y - 5); ctx.moveTo(mouse.x, mouse.y + 5); ctx.lineTo(mouse.x, mouse.y + 15); ctx.stroke();
  drawRadar(now);
}

function updatePerformance(now) {
  if (lastFrameAt) {
    const dt = now - lastFrameAt;
    frameMsAverage = frameMsAverage * .9 + dt * .1;
    // Do not mistake the intentional 50 FPS cap for a slow frame. Only step
    // resolution down after sustained overruns beyond the scheduled budget.
    if (dt > RENDER_INTERVAL_MS * 1.55) { slowWindowFrames++; goodWindowFrames = 0; }
    else if (dt < RENDER_INTERVAL_MS * 1.2) { goodWindowFrames++; slowWindowFrames = Math.max(0, slowWindowFrames - 1); }
  }
  lastFrameAt = now;
  fpsFrames++;
  if (!fpsWindowAt) fpsWindowAt = now;
  if (now - fpsWindowAt >= 1000) {
    $('fps-display').textContent = `${Math.round(fpsFrames * 1000 / (now - fpsWindowAt))} FPS`;
    fpsFrames = 0; fpsWindowAt = now;
    const maxScale = Math.min(window.devicePixelRatio || 1, MAX_QUALITY_SCALE);
    if (frameMsAverage > RENDER_INTERVAL_MS * 1.65 && qualityScale > MIN_QUALITY_SCALE) {
      qualityScale = Math.max(MIN_QUALITY_SCALE, qualityScale - .12);
      slowWindowFrames = 0; goodWindowFrames = 0; resize();
    } else if (frameMsAverage > RENDER_INTERVAL_MS * 1.35 && qualityScale > MIN_QUALITY_SCALE) {
      qualityScale = Math.max(MIN_QUALITY_SCALE, qualityScale - .06);
      slowWindowFrames = 0; goodWindowFrames = 0; resize();
    } else if (goodWindowFrames > 240 && frameMsAverage < RENDER_INTERVAL_MS * 1.15 && qualityScale < maxScale) {
      qualityScale = Math.min(maxScale, qualityScale + .025);
      goodWindowFrames = 0; resize();
    }
  }
}

function frame(now) {
  if (!session) { nextRenderAt = 0; return; }
  // Keep the cadence stable on refresh rates that are not integer multiples
  // of 50 Hz (including 60 and 72 Hz) by advancing an absolute deadline.
  requestAnimationFrame(frame);
  if (!nextRenderAt) nextRenderAt = now;
  if (now + .25 < nextRenderAt) return;
  const lateBy = Math.max(0, now - nextRenderAt);
  nextRenderAt += (Math.floor(lateBy / RENDER_INTERVAL_MS) + 1) * RENDER_INTERVAL_MS;
  updatePerformance(now);
  if (!uiEditorPreview && !uiEditMode) syncState(now);
  draw(now);
}


// WoW-style Edit Mode for the game HUD. Layouts are local and separated by
// desktop/tablet/mobile profile; no gameplay or server state is changed.
const UI_EDITOR_CATEGORIES = [
  ['menu', 'ГЛАВНОЕ МЕНЮ', 'Шапка, навигация, витрина корабля и окно идентификации.'],
  ['windows', 'ОКНА И ДИАЛОГИ', 'Настройки комнаты, ангар, выбор корабля, режимы, лобби и управление.'],
  ['hud', 'ОСНОВНОЙ HUD', 'Постоянные панели состояния, карты, станции и смены корабля.'],
  ['controls', 'УПРАВЛЕНИЕ', 'Подсказки клавиш и сенсорные элементы управления.'],
  ['chat', 'ЧАТ', 'Сообщения пилотов и поле отправки сообщений.'],
  ['notifications', 'УВЕДОМЛЕНИЯ', 'Продажа руды и системные сообщения.'],
  ['overlays', 'ИГРОВЫЕ ЭКРАНЫ', 'Окна уничтожения, результаты блица и режимные таймеры.']
];
const UI_EDITOR_ITEMS = [
  ['menu-header', 'Шапка главного меню', 'menu', 'Название игры и статус сервера.'],
  ['menu-version', 'Индикатор версии', 'menu', 'Версия и технические метки в шапке.'],
  ['menu-control-guide', 'Подсказка управления в меню', 'menu', 'Блок быстрых подсказок в боковой навигации.'],
  ['menu-nav', 'Навигация главного меню', 'menu', 'Кнопки разделов и переходов.'],
  ['menu-stage', 'Витрина корабля', 'menu', 'Центральная зона с изображением выбранного корабля.'],
  ['identity-panel', 'Окно идентификации', 'menu', 'Позывной, код комнаты и запуск игры.'],
  ['menu-hangar', 'Ангар главного меню', 'menu', 'Вся панель ангара, включая заголовок и карточки.'],
  ['menu-hangar-grid', 'Карточки выбора корабля', 'menu', 'Сетка карточек корпусов внутри ангара.'],
  ['menu-music-control', 'Музыка и громкость', 'menu', 'Кнопка музыки и ползунок громкости.'],
  ['menu-footer', 'Нижняя панель меню', 'menu', 'Служебная строка внизу главного меню.'],
  ['lobbies-window', 'Окно списка лобби', 'windows', 'Список открытых комнат и подключение.'],
  ['ship-select-window', 'Окно выбора корабля в меню', 'windows', 'Карточки пяти кораблей до входа в игру.'],
  ['ship-select-cards', 'Сетка кораблей в ангаре', 'windows', 'Размер и положение списка корпусов.'],
  ['mode-select-window', 'Окно режимов игры', 'windows', 'Осада Гелиоса и четырёхминутный блиц.'],
  ['menu-mode-options', 'Карточки режимов', 'windows', 'Область с описаниями и выбором игровых сценариев.'],
  ['room-settings-window', 'Окно настроек комнаты', 'windows', 'Настройки сложности и наград сектора.'],
  ['controls-settings-window', 'Окно настройки управления', 'windows', 'Назначение клавиш и настройки стрельбы.'],
  ['ship-change-picker', 'Окно смены корпуса на станции', 'windows', 'Выбор корпуса, бонусы, цена в кредитах и подтверждение.'],
  ['topbar', 'Верхняя панель игры', 'hud', 'Сектор, режим игры, число пилотов и быстрые действия.'],
  ['player', 'Состояние корабля', 'hud', 'Позывной, корпус, щиты, прочность, энергия и ресурсы.'],
  ['radar', 'Радар и экипаж', 'hud', 'Карта ближайших объектов и список пилотов команды.'],
  ['ship-change', 'Смена корабля', 'hud', 'Цена смены корпуса в кредитах; улучшения сбрасываются.'],
  ['hangar-button', 'Кнопка ангара', 'hud', 'Мобильная кнопка открытия окна смены корабля.'],
  ['station', 'Покупка улучшений', 'hud', 'Окно станции с покупкой улучшений корабля.'],
  ['siege', 'Статус осады', 'hud', 'Текущая волна, состояние базы и прогресс обороны Гелиоса.'],
  ['blitz-status', 'Таймер и рейтинг блица', 'overlays', 'Оставшееся время, текущая волна и рейтинг пилотов.'],
  ['death-overlay', 'Окно уничтожения корабля', 'overlays', 'Сообщение о гибели и восстановлении корабля.'],
  ['blitz-result', 'Результаты блица', 'overlays', 'Победитель и таблица результатов матча.'],
  ['controls-hint', 'Подсказка управления', 'controls', 'Краткая шпаргалка по клавишам и действиям на устройстве.'],
  ['touch-move', 'Стик движения', 'controls', 'Сенсорный виртуальный стик для перемещения корабля.'],
  ['touch-aim', 'Стик прицела', 'controls', 'Сенсорный стик для поворота и наведения орудий.'],
  ['touch-fire', 'Кнопка огня', 'controls', 'Сенсорная кнопка стрельбы.'],
  ['touch-stop', 'Кнопка остановки', 'controls', 'Сенсорная кнопка экстренного торможения.'],
  ['chat', 'Чат экипажа', 'chat', 'Лента сообщений и поле отправки сообщения другим пилотам.'],
  ['toast', 'Всплывающие уведомления', 'notifications', 'Количество проданной руды и полученные кредиты.'],
  ['action-notice', 'Системное уведомление', 'notifications', 'Ошибки, отказы и системные сообщения сервера.']
];
const UI_LAYOUT_KEY = 'predel-ui-layout-v1';
const UI_MOBILE_PLAYER_ANCHOR_MIGRATION_KEY = 'predel-mobile-player-anchor-0.5.27';
const UI_MOBILE_SHIP_CHANGE_MIGRATION_KEY = 'predel-mobile-ship-change-visible-0.5.31';
const UI_MOBILE_SYSTEM_NOTICE_MIGRATION_KEY = 'predel-mobile-system-notice-visible-0.5.31';
const uiBaseFontSizes = new WeakMap();
let uiLayoutStore = { version: 1, profiles: {} };
let activeUiProfile = '';
let uiProfileOverride = null;
let selectedUiFrameId = null;
let uiDragState = null;
let uiPanelDragState = null;
let uiEditorScene = 'menu';
let uiEditorPreviewModal = null;

function getUiProfile() {
  if (['desktop', 'tablet', 'mobile'].includes(uiProfileOverride)) return uiProfileOverride;
  const coarse = window.matchMedia('(pointer:coarse)').matches;
  if (isMobileUiProfile()) return 'mobile';
  if (window.innerWidth <= 1100 || coarse) return 'tablet';
  return 'desktop';
}
function readUiLayoutStore() {
  try {
    const stored = JSON.parse(localStorage.getItem(UI_LAYOUT_KEY) || 'null');
    if (stored && stored.version === 1 && stored.profiles && typeof stored.profiles === 'object') uiLayoutStore = stored;
  } catch { uiLayoutStore = { version: 1, profiles: {} }; }

  // One-time mobile-only migration: restore the default top-left anchor for
  // the ship status card without touching any desktop profile or other HUD
  // customizations (scale, font size, visibility, and other element positions).
  try {
    if (localStorage.getItem(UI_MOBILE_PLAYER_ANCHOR_MIGRATION_KEY) !== '1') {
      const mobilePlayer = uiLayoutStore.profiles?.mobile?.elements?.player;
      if (mobilePlayer) {
        delete mobilePlayer.x;
        delete mobilePlayer.y;
        saveUiLayout();
      }
      localStorage.setItem(UI_MOBILE_PLAYER_ANCHOR_MIGRATION_KEY, '1');
    }
    if (localStorage.getItem(UI_MOBILE_SHIP_CHANGE_MIGRATION_KEY) !== '1') {
      const mobileShipChange = uiLayoutStore.profiles?.mobile?.elements?.['ship-change'];
      if (mobileShipChange) {
        mobileShipChange.visible = true;
        delete mobileShipChange.x;
        delete mobileShipChange.y;
        saveUiLayout();
      }
      localStorage.setItem(UI_MOBILE_SHIP_CHANGE_MIGRATION_KEY, '1');
    }
    if (localStorage.getItem(UI_MOBILE_SYSTEM_NOTICE_MIGRATION_KEY) !== '1') {
      const mobileSystemNotice = uiLayoutStore.profiles?.mobile?.elements?.['action-notice'];
      if (mobileSystemNotice) mobileSystemNotice.visible = true;
      if (mobileSystemNotice) saveUiLayout();
      localStorage.setItem(UI_MOBILE_SYSTEM_NOTICE_MIGRATION_KEY, '1');
    }
  } catch {}
}
function uiProfileConfig(profile = activeUiProfile || getUiProfile()) {
  if (!uiLayoutStore.profiles[profile]) uiLayoutStore.profiles[profile] = { elements: {}, grid: true, snap: true, gridSize: 24 };
  const config = uiLayoutStore.profiles[profile];
  if (!config.elements) config.elements = {};
  if (typeof config.grid !== 'boolean') config.grid = true;
  if (typeof config.snap !== 'boolean') config.snap = true;
  if (!Number.isFinite(config.gridSize)) config.gridSize = 24;
  return config;
}
function uiElement(id) { return document.querySelector(`[data-ui-editable="${id}"]`); }
function saveUiLayout() {
  try { localStorage.setItem(UI_LAYOUT_KEY, JSON.stringify(uiLayoutStore)); } catch {}
}
function frameContainer(element) {
  if (element.parentElement?.classList.contains('touch-controls')) return element.parentElement;
  if (element.id === 'ship-change-mobile-open') return element.closest('.top-bar') || gameScreen;
  const modal = element.closest('.settings-modal');
  if (modal) return modal;
  const menuShell = element.closest('.menu-shell');
  if (menuShell) return menuShell;
  return gameScreen;
}
function applyUiFontScale(element, factor) {
  const nodes = [element, ...element.querySelectorAll('*')];
  for (const node of nodes) {
    if (!(node instanceof HTMLElement)) continue;
    if (!uiBaseFontSizes.has(node)) {
      const current = Number.parseFloat(getComputedStyle(node).fontSize);
      if (Number.isFinite(current) && current > 0) uiBaseFontSizes.set(node, current);
    }
    const base = uiBaseFontSizes.get(node);
    if (!base) continue;
    if (Math.abs(factor - 1) < .001) node.style.removeProperty('font-size');
    else node.style.setProperty('font-size', `${Math.round(base * factor * 10) / 10}px`, 'important');
  }
}
function applyUiElementConfig(id) {
  const element = uiElement(id);
  if (!element) return;
  const config = uiProfileConfig().elements[id] || {};
  element.classList.toggle('ui-user-hidden', config.visible === false);
  element.style.setProperty('zoom', String(Number.isFinite(config.scale) ? config.scale : 1), 'important');
  applyUiFontScale(element, Number.isFinite(config.fontScale) ? config.fontScale : 1);
  if (Number.isFinite(config.opacity)) element.style.setProperty('opacity', String(Math.max(.2, Math.min(1, config.opacity))), 'important');
  else element.style.removeProperty('opacity');
  if (Number.isFinite(config.layer)) element.style.setProperty('z-index', String(Math.max(1, Math.min(200, Math.round(config.layer)))), 'important');
  else element.style.removeProperty('z-index');
  if (Number.isFinite(config.x) && Number.isFinite(config.y)) {
    element.style.position = 'absolute';
    element.style.left = `${Math.max(0, Math.min(1, config.x)) * 100}%`;
    element.style.top = `${Math.max(0, Math.min(1, config.y)) * 100}%`;
    element.style.right = 'auto';
    element.style.bottom = 'auto';
    element.style.transform = 'none';
  } else {
    element.style.removeProperty('position');
    element.style.removeProperty('left');
    element.style.removeProperty('top');
    element.style.removeProperty('right');
    element.style.removeProperty('bottom');
    element.style.removeProperty('transform');
  }
}
function applyAllUiLayout() {
  const nextProfile = getUiProfile();
  if (activeUiProfile !== nextProfile) activeUiProfile = nextProfile;
  const config = uiProfileConfig(activeUiProfile);
  for (const [id] of UI_EDITOR_ITEMS) applyUiElementConfig(id);
  const gridSize = `${Math.max(12, Math.min(64, config.gridSize || 24))}px`;
  gameScreen.style.setProperty('--ui-grid-size', gridSize);
  joinScreen.style.setProperty('--ui-grid-size', gridSize);
  gameScreen.classList.toggle('ui-grid-visible', uiEditMode && uiEditorScene === 'game' && config.grid);
  joinScreen.classList.toggle('ui-grid-visible', uiEditMode && uiEditorScene === 'menu' && config.grid);
}
function applyUiEditorPanelPosition() {
  const panel = $('ui-editor-panel');
  const position = uiProfileConfig().editorPosition;
  if (!Number.isFinite(position?.x) || !Number.isFinite(position?.y)) {
    panel.style.removeProperty('left');
    panel.style.removeProperty('top');
    panel.style.removeProperty('right');
    panel.style.removeProperty('bottom');
    return;
  }
  const bounds = gameScreen.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  const maxX = Math.max(0, bounds.width - panelRect.width);
  const maxY = Math.max(0, bounds.height - panelRect.height);
  panel.style.left = `${Math.max(0, Math.min(1, position.x)) * maxX}px`;
  panel.style.top = `${Math.max(0, Math.min(1, position.y)) * maxY}px`;
  panel.style.right = 'auto';
  panel.style.bottom = 'auto';
}
function uiFrameRect(element) {
  const container = frameContainer(element).getBoundingClientRect();
  const rect = element.getBoundingClientRect();
  return { container, rect, x: (rect.left - container.left) / Math.max(1, container.width), y: (rect.top - container.top) / Math.max(1, container.height) };
}
function ensureUiFramePosition(id) {
  const element = uiElement(id);
  if (!element) return null;
  const config = uiProfileConfig().elements[id] ||= {};
  if (!Number.isFinite(config.x) || !Number.isFinite(config.y)) {
    const { x, y } = uiFrameRect(element);
    config.x = Math.max(0, Math.min(1, x));
    config.y = Math.max(0, Math.min(1, y));
    applyUiElementConfig(id);
  }
  return config;
}
function reapplySavedUiFont(id) {
  const element = uiElement(id);
  if (!element) return;
  const factor = uiProfileConfig().elements[id]?.fontScale || 1;
  applyUiFontScale(element, factor);
}
function hideUiEditorPreviewModal() {
  if (!uiEditorPreviewModal) return;
  uiEditorPreviewModal.classList.add('hidden');
  uiEditorPreviewModal.classList.remove('ui-editor-preview-open');
  uiEditorPreviewModal = null;
}
function switchUiEditorScene(scene) {
  const next = scene === 'game' ? 'game' : 'menu';
  const menuIsShown = !joinScreen.classList.contains('hidden');
  if (uiEditorScene === next && menuIsShown === (next === 'menu')) return;
  uiEditorScene = next;
  if (next === 'menu') {
    joinScreen.classList.remove('hidden', 'ui-editor-final-preview');
    joinScreen.classList.add('ui-edit-mode');
    gameScreen.classList.remove('ui-editor-final-preview');
    gameScreen.classList.add('ui-editor-menu-overlay');
    gameScreen.classList.remove('hidden');
    hideUiEditorPreviewModal();
  } else {
    hideUiEditorPreviewModal();
    joinScreen.classList.add('hidden');
    joinScreen.classList.remove('ui-edit-mode', 'ui-grid-visible', 'ui-editor-final-preview');
    gameScreen.classList.remove('ui-editor-menu-overlay', 'ui-editor-final-preview', 'hidden');
    gameScreen.classList.add('ui-edit-mode');
  }
  $('ui-editor-scene').value = next;
  const config = uiProfileConfig();
  gameScreen.classList.toggle('ui-grid-visible', uiEditMode && next === 'game' && Boolean(config.grid));
  joinScreen.classList.toggle('ui-grid-visible', uiEditMode && next === 'menu' && Boolean(config.grid));
}
function selectUiFrame(id) {
  const element = uiElement(id);
  if (!element) return;
  const menuElement = Boolean(element.closest('#join-screen'));
  switchUiEditorScene(menuElement ? 'menu' : 'game');
  const modal = element.closest('.settings-modal');
  if (modal && modal.classList.contains('hidden')) {
    hideUiEditorPreviewModal();
    modal.classList.remove('hidden');
    modal.classList.add('ui-editor-preview-open');
    uiEditorPreviewModal = modal;
  } else if (!modal) hideUiEditorPreviewModal();
  if (selectedUiFrameId) uiElement(selectedUiFrameId)?.classList.remove('ui-edit-selected');
  selectedUiFrameId = id;
  ensureUiFramePosition(id);
  element.classList.add('ui-edit-selected');
  if (element.closest('.menu-ship-selector') || element.closest('.settings-modal')) {
    element.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
  }
  const config = uiProfileConfig().elements[id] || {};
  $('ui-editor-selected-name').textContent = element.dataset.uiLabel || id;
  const item = UI_EDITOR_ITEMS.find(([itemId]) => itemId === id);
  if (item) {
    const category = $('ui-editor-elements').querySelector(`[data-ui-category="${item[2]}"]`);
    if (category) category.open = true;
  }
  for (const id of ['ui-editor-scale', 'ui-editor-font', 'ui-editor-opacity', 'ui-editor-layer', 'ui-editor-x', 'ui-editor-y', 'ui-editor-reset-element']) $(id).disabled = false;
  $('ui-editor-scale').value = String(Math.round((Number.isFinite(config.scale) ? config.scale : 1) * 100));
  $('ui-editor-font').value = String(Math.round((Number.isFinite(config.fontScale) ? config.fontScale : 1) * 100));
  $('ui-editor-opacity').value = String(Math.round((Number.isFinite(config.opacity) ? config.opacity : 1) * 100));
  const currentLayer = Number.isFinite(config.layer) ? config.layer : Number.parseInt(getComputedStyle(element).zIndex, 10);
  $('ui-editor-layer').value = String(Math.max(1, Math.min(200, Number.isFinite(currentLayer) ? currentLayer : 50)));
  $('ui-editor-scale-value').textContent = `${$('ui-editor-scale').value}%`;
  $('ui-editor-font-value').textContent = `${$('ui-editor-font').value}%`;
  $('ui-editor-opacity-value').textContent = `${$('ui-editor-opacity').value}%`;
  $('ui-editor-layer-value').textContent = $('ui-editor-layer').value;
  syncUiPixelInputs();
  document.querySelectorAll('.ui-editor-row').forEach(row => row.classList.toggle('selected', row.dataset.uiRow === id));
}
function syncUiPixelInputs() {
  if (!selectedUiFrameId) return;
  const element = uiElement(selectedUiFrameId);
  if (!element) return;
  const { container, rect } = uiFrameRect(element);
  $('ui-editor-x').value = String(Math.max(0, Math.round(rect.left - container.left)));
  $('ui-editor-y').value = String(Math.max(0, Math.round(rect.top - container.top)));
}
function setSelectedUiPositionPixels(x, y) {
  if (!selectedUiFrameId) return false;
  const element = uiElement(selectedUiFrameId);
  if (!element) return false;
  const { container, rect } = uiFrameRect(element);
  const maxX = Math.max(0, container.width - rect.width);
  const maxY = Math.max(0, container.height - rect.height);
  const targetX = Math.max(0, Math.min(maxX, Math.round(Number(x) || 0)));
  const targetY = Math.max(0, Math.min(maxY, Math.round(Number(y) || 0)));
  const config = uiProfileConfig().elements[selectedUiFrameId] ||= {};
  // CSS zoom scales the element's rendered dimensions, but absolute offsets
  // remain relative to the parent containing block. Keep coordinates in the
  // same CSS-pixel space regardless of the selected element's zoom factor.
  const positionWidth = Math.max(1, container.width);
  const positionHeight = Math.max(1, container.height);
  config.x = Math.max(0, Math.min(1, targetX / positionWidth));
  config.y = Math.max(0, Math.min(1, targetY / positionHeight));
  applyUiElementConfig(selectedUiFrameId);
  // Correct against measured geometry for fractional layout rounding.
  for (let attempt = 0; attempt < 4; attempt++) {
    const measured = uiFrameRect(element);
    const actualX = measured.rect.left - measured.container.left;
    const actualY = measured.rect.top - measured.container.top;
    const errorX = targetX - actualX;
    const errorY = targetY - actualY;
    if (Math.abs(errorX) < 0.25 && Math.abs(errorY) < 0.25) break;
    config.x = Math.max(0, Math.min(1, config.x + errorX / positionWidth));
    config.y = Math.max(0, Math.min(1, config.y + errorY / positionHeight));
    applyUiElementConfig(selectedUiFrameId);
  }
  saveUiLayout();
  syncUiPixelInputs();
  $('ui-editor-status').textContent = `Положение: X ${$('ui-editor-x').value} px · Y ${$('ui-editor-y').value} px.`;
  return true;
}
function nudgeSelectedUiByPixels(dx, dy) {
  if (!selectedUiFrameId) return false;
  const element = uiElement(selectedUiFrameId);
  if (!element) return false;
  const { container, rect } = uiFrameRect(element);
  return setSelectedUiPositionPixels(
    Math.round(rect.left - container.left) + dx,
    Math.round(rect.top - container.top) + dy
  );
}
function renderUiEditorElements() {
  const container = $('ui-editor-elements');
  const config = uiProfileConfig();
  container.innerHTML = UI_EDITOR_CATEGORIES.map(([categoryId, title, description]) => {
    const rows = UI_EDITOR_ITEMS.filter(([id, , category]) => category === categoryId
      && !(id === 'ship-change' && activeUiProfile === 'mobile')
      && !(id === 'hangar-button' && activeUiProfile !== 'mobile')).map(([id, label, , itemDescription]) => {
      const element = uiElement(id);
      if (!element) return '';
      const visible = config.elements[id]?.visible !== false;
      return `<div class="ui-editor-row" data-ui-row="${id}">
        <label class="ui-editor-row-toggle"><input type="checkbox" data-ui-visible="${id}" ${visible ? 'checked' : ''}><span><b>${label}</b><small>${itemDescription}</small></span></label>
        <button type="button" data-ui-select="${id}" aria-label="Настроить: ${label}">ИЗМЕНИТЬ</button>
      </div>`;
    }).join('');
    if (!rows) return '';
    return `<details class="ui-editor-category" data-ui-category="${categoryId}" open>
      <summary><span>${title}</span><small>${description}</small></summary>
      <div class="ui-editor-category-items">${rows}</div>
    </details>`;
  }).join('');
  container.querySelectorAll('[data-ui-visible]').forEach(input => input.addEventListener('change', () => {
    const id = input.dataset.uiVisible;
    const elementConfig = uiProfileConfig().elements[id] ||= {};
    elementConfig.visible = input.checked;
    applyUiElementConfig(id);
    saveUiLayout();
    $('ui-editor-status').textContent = input.checked ? 'Элемент показан.' : 'Элемент скрыт.';
  }));
  container.querySelectorAll('[data-ui-select]').forEach(button => button.addEventListener('click', () => selectUiFrame(button.dataset.uiSelect)));
}
function createUiEditorPreviewState() {
  const hull = selectedHull || 'fast';
  const player = {
    id: 'ui-preview-pilot', name: 'Пилот', hullId: hull, x: 1600, y: 1200, vx: 0, vy: 0, angle: -Math.PI / 2,
    hp: 87, maxHp: 100, shield: 24, maxShield: 30, boost: 72, ore: 18, credits: 1240, kills: 12,
    color: (SHIPS[hull] || SHIPS.fast).color, weaponLevel: 3, engineLevel: 2, repairLevel: 4,
    deaths: 0, respawnIn: 0, score: 1200, boosting: false, shipChanges: 0
  };
  const stations = [
    { id: 'helios', name: 'БАЗА ГЕЛИОС', x: 1600, y: 1200, color: '#70d7ff', base: true },
    { id: 'nadir', name: 'НАДИР', x: 2780, y: 520, color: '#9cf0bd' },
    { id: 'vesta', name: 'ВЕСТА', x: 520, y: 1900, color: '#e5b7ff' }
  ];
  const enemies = Array.from({ length: 5 }, (_, i) => ({
    id: `preview-enemy-${i}`, type: i === 4 ? 'raider' : 'scout',
    x: 1180 + i * 120, y: 790 + (i % 2) * 160, vx: 0, vy: 0, angle: Math.PI / 2,
    hp: i === 4 ? 6 : 3, maxHp: i === 4 ? 6 : 3, radius: i === 4 ? 24 : 18
  }));
  const asteroids = Array.from({ length: 12 }, (_, i) => ({
    id: `preview-asteroid-${i}`, x: 900 + (i % 4) * 430, y: 470 + Math.floor(i / 4) * 420,
    r: 28 + (i % 3) * 8, hp: 3, maxHp: 3, seed: i * 17
  }));
  return {
    room: 'PREVIEW', mode: 'siege', maxPlayers: 8, world: { width: 3200, height: 2400 }, serverTime: Date.now(),
    wave: 7, settings: { mobDamage: 0, mobHp: 0, reward: 0 }, safeZone: null,
    players: [player], me: { id: player.id, docked: true, notice: '', noticeSeq: 0 }, enemies, asteroids, bullets: [], stations, playerCount: 1,
    siege: { wave: 7, totalWaves: 15, phase: 'wave', spawnRemaining: 3, spawnTotal: 12, baseHp: 2470, baseMaxHp: 3200, bossHp: 0, bossMaxHp: 0, outcome: null },
    blitz: { startedAt: Date.now() - 65000, endAt: Date.now() + 175000, remainingMs: 175000, durationMs: 240000, wave: 2, outcome: null, winnerName: null }
  };
}
function beginUiEditorPreview() {
  if (!session) {
    stopMenuMusic();
    stopBattleMusic();
    uiEditorPreview = true;
    session = { room: 'PREVIEW', player: 'ui-preview-pilot', name: 'Пилот', mode: 'siege', hull: selectedHull };
    state = createUiEditorPreviewState();
    uiEditorScene = 'menu';
    joinScreen.classList.remove('hidden');
    joinScreen.classList.add('ui-edit-mode');
    gameScreen.classList.remove('hidden');
    gameScreen.classList.add('ui-editor-preview', 'ui-editor-menu-overlay', 'ui-edit-mode');
    renderHud();
    // Both notification types are rendered as ordinary in-game examples so
    // they can be selected directly on the HUD without using the category list.
    const toast = $('toast');
    toast.textContent = 'Продано руды: 25 ед.\nПолучено денег: 300 кр.';
    toast.classList.add('show', 'ui-editor-sample');
    toast.setAttribute('aria-label', 'Пример всплывающего уведомления. Нажмите, чтобы настроить.');
    const actionNotice = $('action-notice');
    actionNotice.textContent = 'Недостаточно кредитов для покупки.';
    actionNotice.classList.add('show', 'ui-editor-sample');
    actionNotice.setAttribute('aria-label', 'Пример системного уведомления. Нажмите, чтобы настроить.');
    renderChat([
      { id: 'preview-chat-1', name: 'СИСТЕМА', text: 'Осада Гелиоса: волна 7/15. Враги приближаются!', ts: Date.now(), system: true },
      { id: 'preview-chat-2', name: 'Пилот', text: 'Проверка интерфейса — всё готово к вылету.', ts: Date.now(), color: '#80ddff' }
    ]);
    requestAnimationFrame(frame);
  }
}
function openInterfaceEditor() {
  uiProfileOverride = null;
  activeUiProfile = getUiProfile();
  beginUiEditorPreview();
  applyAllUiLayout();
  uiEditMode = true;
  uiEditorPanelHidden = false;
  gameScreen.classList.remove('ui-editor-final-preview');
  $('ui-editor-restore').classList.add('hidden');
  $('ui-editor-preview-toggle').setAttribute('aria-expanded', 'true');
  gameScreen.classList.add('ui-edit-mode');
  joinScreen.classList.add('ui-edit-mode');
  $('ui-editor-panel').classList.remove('hidden');
  const config = uiProfileConfig();
  $('ui-editor-profile').value = activeUiProfile;
  $('ui-editor-scene').value = uiEditorScene;
  $('ui-editor-grid').checked = config.grid;
  $('ui-editor-snap').checked = config.snap;
  renderUiEditorElements();
  applyAllUiLayout();
  applyUiEditorPanelPosition();
  $('ui-editor-status').textContent = `Профиль: ${activeUiProfile === 'mobile' ? 'телефон' : activeUiProfile === 'tablet' ? 'планшет' : 'ПК'}. Все изменения сохраняются автоматически.`;
}
function hideUiEditorPanelForPreview() {
  if (!uiEditMode || uiEditorPanelHidden) return;
  uiEditorPanelHidden = true;
  uiPanelDragState = null;
  uiDragState = null;
  gameScreen.classList.add('ui-editor-final-preview');
  joinScreen.classList.toggle('ui-editor-final-preview', uiEditorScene === 'menu');
  gameScreen.classList.remove('ui-grid-visible');
  joinScreen.classList.remove('ui-grid-visible');
  $('ui-editor-panel').classList.add('hidden');
  $('ui-editor-restore').classList.remove('hidden');
  $('ui-editor-preview-toggle').setAttribute('aria-expanded', 'false');
}
function restoreUiEditorPanel() {
  if (!uiEditMode || !uiEditorPanelHidden) return;
  uiEditorPanelHidden = false;
  gameScreen.classList.remove('ui-editor-final-preview');
  joinScreen.classList.remove('ui-editor-final-preview');
  $('ui-editor-panel').classList.remove('hidden');
  $('ui-editor-restore').classList.add('hidden');
  $('ui-editor-preview-toggle').setAttribute('aria-expanded', 'true');
  const config = uiProfileConfig();
  gameScreen.classList.toggle('ui-grid-visible', uiEditorScene === 'game' && Boolean(config.grid));
  joinScreen.classList.toggle('ui-grid-visible', uiEditorScene === 'menu' && Boolean(config.grid));
  renderUiEditorElements();
  applyUiEditorPanelPosition();
}
function closeInterfaceEditor() {
  hideUiEditorPreviewModal();
  uiEditMode = false;
  uiEditorPanelHidden = false;
  $('ui-editor-restore').classList.add('hidden');
  gameScreen.classList.remove('ui-editor-final-preview');
  uiProfileOverride = null;
  activeUiProfile = getUiProfile();
  applyAllUiLayout();
  gameScreen.classList.remove('ui-edit-mode', 'ui-grid-visible', 'ui-editor-menu-overlay');
  joinScreen.classList.remove('ui-edit-mode', 'ui-grid-visible', 'ui-editor-final-preview');
  $('ui-editor-panel').classList.add('hidden');
  $('action-notice').classList.remove('show', 'ui-editor-sample');
  $('action-notice').removeAttribute('aria-label');
  $('toast').classList.remove('show', 'ui-editor-sample');
  $('toast').removeAttribute('aria-label');
  clearTimeout(toastTimer);
  clearTimeout(systemNoticeTimer);
  if (selectedUiFrameId) uiElement(selectedUiFrameId)?.classList.remove('ui-edit-selected');
  selectedUiFrameId = null;
  uiDragState = null;
  uiPanelDragState = null;
  $('ui-editor-panel').classList.remove('ui-editor-panel-dragging');
  if (uiEditorPreview) {
    uiEditorPreview = false;
    session = null; state = null; lastState = null;
    gameScreen.classList.add('hidden');
    gameScreen.classList.remove('ui-editor-preview', 'ui-edit-mode', 'ui-editor-menu-overlay');
    joinScreen.classList.remove('hidden');
    startMenuMusic();
  }
}
function resetUiLayout() {
  uiLayoutStore = { version: 1, profiles: {} };
  activeUiProfile = getUiProfile();
  for (const [id] of UI_EDITOR_ITEMS) {
    const element = uiElement(id);
    if (!element) continue;
    element.classList.remove('ui-user-hidden', 'ui-edit-selected', 'ui-edit-dragging');
    element.style.removeProperty('position'); element.style.removeProperty('left'); element.style.removeProperty('top');
    element.style.removeProperty('right'); element.style.removeProperty('bottom'); element.style.removeProperty('transform');
    element.style.removeProperty('zoom'); element.style.removeProperty('opacity'); element.style.removeProperty('z-index');
    for (const node of [element, ...element.querySelectorAll('*')]) if (node instanceof HTMLElement) node.style.removeProperty('font-size');
  }
  selectedUiFrameId = null;
  $('ui-editor-panel').style.removeProperty('left'); $('ui-editor-panel').style.removeProperty('top');
  $('ui-editor-panel').style.removeProperty('right'); $('ui-editor-panel').style.removeProperty('bottom');
  $('ui-editor-grid').checked = true; $('ui-editor-snap').checked = true;
  $('ui-editor-selected-name').textContent = 'Выбери панель на экране';
  for (const id of ['ui-editor-scale', 'ui-editor-font', 'ui-editor-opacity', 'ui-editor-layer', 'ui-editor-x', 'ui-editor-y', 'ui-editor-reset-element']) $(id).disabled = true;
  $('ui-editor-scale').value = '100'; $('ui-editor-font').value = '100'; $('ui-editor-opacity').value = '100'; $('ui-editor-layer').value = '50';
  $('ui-editor-x').value = '0'; $('ui-editor-y').value = '0';
  $('ui-editor-scale-value').textContent = '100%'; $('ui-editor-font-value').textContent = '100%'; $('ui-editor-opacity-value').textContent = '100%'; $('ui-editor-layer-value').textContent = '50';
  saveUiLayout();
  renderUiEditorElements();
  applyAllUiLayout();
  $('ui-editor-status').textContent = 'Интерфейс полностью восстановлен.';
}
function resetSelectedUiElement() {
  if (!selectedUiFrameId) return false;
  const id = selectedUiFrameId;
  delete uiProfileConfig().elements[id];
  const element = uiElement(id);
  if (element) {
    element.classList.remove('ui-user-hidden', 'ui-edit-selected', 'ui-edit-dragging');
    for (const property of ['position', 'left', 'top', 'right', 'bottom', 'transform', 'zoom', 'opacity', 'z-index']) element.style.removeProperty(property);
    for (const node of [element, ...element.querySelectorAll('*')]) if (node instanceof HTMLElement) node.style.removeProperty('font-size');
  }
  saveUiLayout();
  renderUiEditorElements();
  selectUiFrame(id);
  $('ui-editor-status').textContent = 'Настройки выбранного элемента сброшены.';
  return true;
}

function clampUiPosition(element, config, xPx, yPx, containerRect) {
  const rect = element.getBoundingClientRect();
  const maxX = Math.max(0, containerRect.width - rect.width);
  const maxY = Math.max(0, containerRect.height - rect.height);
  const profile = uiProfileConfig();
  const grid = Math.max(12, Math.min(64, profile.gridSize || 24));
  if (profile.snap) {
    xPx = Math.round(xPx / grid) * grid;
    yPx = Math.round(yPx / grid) * grid;
    // Snap to other visible UI edges when they are close enough.
    for (const [otherId] of UI_EDITOR_ITEMS) {
      if (otherId === element.dataset.uiEditable) continue;
      const other = uiElement(otherId);
      if (other && frameContainer(other) !== frameContainer(element)) continue;
      if (!other || other.classList.contains('hidden') || other.classList.contains('ui-user-hidden')) continue;
      const otherRect = other.getBoundingClientRect();
      const candidatesX = [otherRect.left - containerRect.left, otherRect.right - containerRect.left, otherRect.left - containerRect.left - rect.width, otherRect.right - containerRect.left - rect.width];
      const candidatesY = [otherRect.top - containerRect.top, otherRect.bottom - containerRect.top, otherRect.top - containerRect.top - rect.height, otherRect.bottom - containerRect.top - rect.height];
      for (const candidate of candidatesX) if (Math.abs(xPx - candidate) < 12) { xPx = candidate; break; }
      for (const candidate of candidatesY) if (Math.abs(yPx - candidate) < 12) { yPx = candidate; break; }
    }
  }
  xPx = Math.round(Math.max(0, Math.min(maxX, xPx)));
  yPx = Math.round(Math.max(0, Math.min(maxY, yPx)));
  config.x = xPx / Math.max(1, containerRect.width);
  config.y = yPx / Math.max(1, containerRect.height);
}
function handleUiEditorPanelPointerDown(event) {
  if (!uiEditMode || uiEditorPanelHidden || event.button !== 0 || event.target.closest('button, input, select, textarea, a')) return;
  const header = event.target.closest('.ui-editor-header');
  if (!header) return;
  event.preventDefault();
  event.stopPropagation();
  const panel = $('ui-editor-panel');
  const panelRect = panel.getBoundingClientRect();
  const containerRect = gameScreen.getBoundingClientRect();
  uiPanelDragState = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    left: panelRect.left - containerRect.left,
    top: panelRect.top - containerRect.top
  };
  panel.classList.add('ui-editor-panel-dragging');
  try { header.setPointerCapture(event.pointerId); } catch {}
}
function moveUiEditorPanel(event) {
  const drag = uiPanelDragState;
  if (!drag || event.pointerId !== drag.pointerId) return false;
  event.preventDefault();
  const panel = $('ui-editor-panel');
  const bounds = gameScreen.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  const maxX = Math.max(0, bounds.width - panelRect.width);
  const maxY = Math.max(0, bounds.height - panelRect.height);
  const left = Math.max(0, Math.min(maxX, drag.left + event.clientX - drag.startX));
  const top = Math.max(0, Math.min(maxY, drag.top + event.clientY - drag.startY));
  panel.style.left = `${left}px`;
  panel.style.top = `${top}px`;
  panel.style.right = 'auto';
  panel.style.bottom = 'auto';
  const profile = uiProfileConfig();
  profile.editorPosition = { x: left / Math.max(1, maxX), y: top / Math.max(1, maxY) };
  saveUiLayout();
  return true;
}
function finishUiEditorPanelDrag(event) {
  if (!uiPanelDragState || (event && event.pointerId !== uiPanelDragState.pointerId)) return false;
  $('ui-editor-panel').classList.remove('ui-editor-panel-dragging');
  uiPanelDragState = null;
  saveUiLayout();
  return true;
}
function handleUiEditorPointerDown(event) {
  if (!uiEditMode || uiEditorPanelHidden || $('ui-editor-panel').contains(event.target)) return;
  const element = event.target.closest?.('[data-ui-editable]');
  if (!element) return;
  event.preventDefault(); event.stopPropagation();
  const id = element.dataset.uiEditable;
  selectUiFrame(id);
  const config = ensureUiFramePosition(id);
  const { container, rect } = uiFrameRect(element);
  uiDragState = { id, element, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, left: rect.left - container.left, top: rect.top - container.top, container };
  element.classList.add('ui-edit-dragging');
  try { element.setPointerCapture(event.pointerId); } catch {}
  void config;
}
function handleUiEditorPointerMove(event) {
  if (moveUiEditorPanel(event)) return;
  if (!uiDragState || event.pointerId !== uiDragState.pointerId) return;
  event.preventDefault();
  const drag = uiDragState;
  const config = uiProfileConfig().elements[drag.id] || (uiProfileConfig().elements[drag.id] = {});
  clampUiPosition(drag.element, config, drag.left + event.clientX - drag.startX, drag.top + event.clientY - drag.startY, drag.container);
  applyUiElementConfig(drag.id);
  if (selectedUiFrameId === drag.id) syncUiPixelInputs();
  saveUiLayout();
}
function finishUiEditorDrag(event) {
  if (finishUiEditorPanelDrag(event)) return;
  if (!uiDragState || (event && event.pointerId !== uiDragState.pointerId)) return;
  uiDragState.element.classList.remove('ui-edit-dragging');
  uiDragState = null;
  saveUiLayout();
}

readUiLayoutStore();
activeUiProfile = getUiProfile();
applyAllUiLayout();
$('open-ui-editor').addEventListener('click', openInterfaceEditor);
$('ui-editor-close').addEventListener('click', closeInterfaceEditor);
$('ui-editor-preview-toggle').addEventListener('click', hideUiEditorPanelForPreview);
$('ui-editor-restore').addEventListener('click', restoreUiEditorPanel);
$('ui-editor-done').addEventListener('click', closeInterfaceEditor);
$('ui-editor-reset').addEventListener('click', resetUiLayout);
$('ui-editor-reset-element').addEventListener('click', resetSelectedUiElement);
$('ui-editor-panel').addEventListener('pointerdown', handleUiEditorPanelPointerDown);
$('ui-editor-profile').addEventListener('change', () => {
  const nextProfile = $('ui-editor-profile').value;
  if (!['desktop', 'tablet', 'mobile'].includes(nextProfile)) return;
  const previousSelection = selectedUiFrameId;
  if (selectedUiFrameId) uiElement(selectedUiFrameId)?.classList.remove('ui-edit-selected');
  uiProfileOverride = nextProfile;
  activeUiProfile = getUiProfile();
  applyAllUiLayout();
  const config = uiProfileConfig();
  $('ui-editor-grid').checked = config.grid;
  $('ui-editor-snap').checked = config.snap;
  renderUiEditorElements();
  const selectionAvailable = previousSelection && $('ui-editor-elements').querySelector(`[data-ui-row="${previousSelection}"]`);
  if (selectionAvailable && uiElement(previousSelection)) selectUiFrame(previousSelection);
  else {
    selectedUiFrameId = null;
    $('ui-editor-selected-name').textContent = 'Выбери панель на экране';
    for (const id of ['ui-editor-scale', 'ui-editor-font', 'ui-editor-opacity', 'ui-editor-layer', 'ui-editor-x', 'ui-editor-y', 'ui-editor-reset-element']) $(id).disabled = true;
  }
  applyUiEditorPanelPosition();
  const profileName = nextProfile === 'mobile' ? 'телефон' : nextProfile === 'tablet' ? 'планшет' : 'ПК';
  $('ui-editor-status').textContent = `Редактируется профиль: ${profileName}. Изменения сохраняются отдельно.`;
});
$('ui-editor-scene').addEventListener('change', () => {
  switchUiEditorScene($('ui-editor-scene').value);
  if (selectedUiFrameId) {
    const selected = uiElement(selectedUiFrameId);
    if (!selected?.closest(uiEditorScene === 'menu' ? '#join-screen' : '#game-screen')) {
      selected?.classList.remove('ui-edit-selected');
      selectedUiFrameId = null;
      $('ui-editor-selected-name').textContent = 'Выбери панель на экране';
      for (const id of ['ui-editor-scale', 'ui-editor-font', 'ui-editor-opacity', 'ui-editor-layer', 'ui-editor-x', 'ui-editor-y', 'ui-editor-reset-element']) $(id).disabled = true;
    }
  }
  renderUiEditorElements();
  $('ui-editor-status').textContent = uiEditorScene === 'menu' ? 'Предпросмотр: главное меню и окна.' : 'Предпросмотр: игровой HUD.';
});
$('ui-editor-grid').addEventListener('change', () => {
  uiProfileConfig().grid = $('ui-editor-grid').checked;
  gameScreen.classList.toggle('ui-grid-visible', uiEditMode && uiEditorScene === 'game' && uiProfileConfig().grid);
  joinScreen.classList.toggle('ui-grid-visible', uiEditMode && uiEditorScene === 'menu' && uiProfileConfig().grid);
  saveUiLayout();
});
$('ui-editor-snap').addEventListener('change', () => {
  uiProfileConfig().snap = $('ui-editor-snap').checked;
  saveUiLayout();
});
$('ui-editor-scale').addEventListener('input', () => {
  if (!selectedUiFrameId) return;
  const value = Number($('ui-editor-scale').value);
  $('ui-editor-scale-value').textContent = `${value}%`;
  const config = uiProfileConfig().elements[selectedUiFrameId] ||= {};
  config.scale = value / 100;
  applyUiElementConfig(selectedUiFrameId); saveUiLayout();
});
$('ui-editor-font').addEventListener('input', () => {
  if (!selectedUiFrameId) return;
  const value = Number($('ui-editor-font').value);
  $('ui-editor-font-value').textContent = `${value}%`;
  const config = uiProfileConfig().elements[selectedUiFrameId] ||= {};
  config.fontScale = value / 100;
  applyUiElementConfig(selectedUiFrameId); saveUiLayout();
});
$('ui-editor-opacity').addEventListener('input', () => {
  if (!selectedUiFrameId) return;
  const value = Number($('ui-editor-opacity').value);
  $('ui-editor-opacity-value').textContent = `${value}%`;
  const config = uiProfileConfig().elements[selectedUiFrameId] ||= {};
  config.opacity = value / 100;
  applyUiElementConfig(selectedUiFrameId); saveUiLayout();
});
$('ui-editor-layer').addEventListener('input', () => {
  if (!selectedUiFrameId) return;
  const value = Number($('ui-editor-layer').value);
  $('ui-editor-layer-value').textContent = String(value);
  const config = uiProfileConfig().elements[selectedUiFrameId] ||= {};
  config.layer = value;
  applyUiElementConfig(selectedUiFrameId); saveUiLayout();
});
for (const axis of ['x', 'y']) {
  $(`ui-editor-${axis}`).addEventListener('change', () => {
    if (!selectedUiFrameId) return;
    const element = uiElement(selectedUiFrameId);
    const { container, rect } = uiFrameRect(element);
    const currentX = Math.round(rect.left - container.left);
    const currentY = Math.round(rect.top - container.top);
    const value = Number($(`ui-editor-${axis}`).value);
    setSelectedUiPositionPixels(axis === 'x' ? value : currentX, axis === 'y' ? value : currentY);
  });
}
document.querySelectorAll('[data-ui-nudge]').forEach(button => button.addEventListener('click', () => {
  const [dx, dy] = button.dataset.uiNudge.split(',').map(Number);
  nudgeSelectedUiByPixels(dx, dy);
}));
document.addEventListener('pointerdown', handleUiEditorPointerDown, true);
document.addEventListener('pointermove', handleUiEditorPointerMove, true);
document.addEventListener('pointerup', finishUiEditorDrag, true);
document.addEventListener('pointercancel', finishUiEditorDrag, true);
window.addEventListener('keydown', (event) => {
  if (uiEditMode && event.code === 'Escape') { event.preventDefault(); closeInterfaceEditor(); }
  if (!uiEditMode || !selectedUiFrameId || isTextEntryTarget(event.target) || isTextEntryTarget(document.activeElement)) return;
  const directions = {
    ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]
  };
  const direction = directions[event.key];
  if (!direction) return;
  event.preventDefault();
  const multiplier = event.shiftKey ? 10 : 1;
  nudgeSelectedUiByPixels(direction[0] * multiplier, direction[1] * multiplier);
});
window.addEventListener('resize', () => {
  if (getUiProfile() !== activeUiProfile) {
    activeUiProfile = getUiProfile();
    if (uiEditMode) renderUiEditorElements();
    applyAllUiLayout();
    applyUiEditorPanelPosition();
  } else if (uiEditMode) {
    applyUiEditorPanelPosition();
  }
});

window.addEventListener('beforeunload', () => {
  if (realtimeSocket && realtimeSocket.readyState === WebSocket.OPEN) {
    intentionalDisconnect = true;
    try { realtimeSocket.send(JSON.stringify({ type: 'leave' })); } catch {}
    realtimeSocket.close(1000, 'Page unloading');
  }
});


