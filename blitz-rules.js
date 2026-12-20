'use strict';

const BLITZ_DURATION_MS = 4 * 60 * 1000;
const BLITZ_WAVE_INTERVAL_MS = 45 * 1000;
const BLITZ_MAX_WAVE = 5;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function waveAt(startedAt, now = Date.now()) {
  const start = Number(startedAt);
  if (!Number.isFinite(start) || start <= 0) return 1;
  return clamp(Math.floor(Math.max(0, now - start) / BLITZ_WAVE_INTERVAL_MS) + 1, 1, BLITZ_MAX_WAVE);
}

function remainingMs(blitz, now = Date.now()) {
  if (!blitz || !Number.isFinite(Number(blitz.endAt))) return BLITZ_DURATION_MS;
  if (blitz.outcome) return 0;
  return clamp(Number(blitz.endAt) - now, 0, BLITZ_DURATION_MS);
}

function enemyStats(wave, type, mobHpPercent = 0) {
  const stage = clamp(Math.floor(Number(wave) || 1), 1, BLITZ_MAX_WAVE);
  const raider = type === 'raider';
  const baseHp = raider ? 6 : 3.5;
  const difficulty = 1 + (stage - 1) * 0.16;
  const hpMultiplier = 1 + clamp(Number(mobHpPercent) || 0, -50, 50) / 100;
  return {
    hp: Math.max(1, Math.round(baseHp * difficulty * hpMultiplier * 10) / 10),
    speed: Math.min(190, (raider ? 100 : 132) + (stage - 1) * 7),
    radius: raider ? 24 : 18
  };
}

function maxActiveEnemies(playerCount, wave) {
  const pilots = clamp(Math.floor(Number(playerCount) || 1), 1, 8);
  const stage = clamp(Math.floor(Number(wave) || 1), 1, BLITZ_MAX_WAVE);
  return Math.min(24, 7 + pilots * 2 + stage * 2);
}

function spawnIntervalMs(wave) {
  const stage = clamp(Math.floor(Number(wave) || 1), 1, BLITZ_MAX_WAVE);
  return Math.max(420, 1050 - (stage - 1) * 125);
}

function chooseWinner(players) {
  const rows = Array.from(players || []).map(player => ({
    id: String(player.id || ''),
    name: String(player.name || 'Пилот'),
    kills: Math.max(0, Math.floor(Number(player.kills) || 0)),
    score: Math.max(0, Math.floor(Number(player.score) || 0))
  }));
  rows.sort((a, b) => b.kills - a.kills || b.score - a.score || a.name.localeCompare(b.name, 'ru'));
  return rows[0] || null;
}

module.exports = {
  BLITZ_DURATION_MS,
  BLITZ_WAVE_INTERVAL_MS,
  BLITZ_MAX_WAVE,
  waveAt,
  remainingMs,
  enemyStats,
  maxActiveEnemies,
  spawnIntervalMs,
  chooseWinner
};
