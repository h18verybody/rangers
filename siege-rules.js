'use strict';

const TOTAL_SIEGE_WAVES = 15;

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function waveSpawnCount(wave) {
  const w = clamp(Math.floor(Number(wave) || 1), 1, TOTAL_SIEGE_WAVES);
  return 8 + w * 2;
}

function waveSpawnIntervalMs(wave) {
  const w = clamp(Math.floor(Number(wave) || 1), 1, TOTAL_SIEGE_WAVES);
  return Math.max(520, 1150 - (w - 1) * 38);
}

function maxActiveEnemies(playerCount) {
  const players = clamp(Math.floor(Number(playerCount) || 1), 1, 8);
  return Math.min(20, 6 + players * 2);
}

function normalEnemyStats(wave, type, mobHpPercent = 0) {
  const w = clamp(Math.floor(Number(wave) || 1), 1, TOTAL_SIEGE_WAVES);
  const isRaider = type === 'raider';
  const baseHp = isRaider ? 12 : 7;
  const hpMultiplier = (1 + (w - 1) * 0.105) * (1 + clamp(Number(mobHpPercent) || 0, -50, 50) / 100);
  return {
    hp: Math.max(1, Math.round(baseHp * hpMultiplier)),
    speed: Math.min(205, (isRaider ? 88 : 116) + (w - 1) * 3.2),
    radius: isRaider ? 25 : 19
  };
}

function bossStats(playerCount, mobHpPercent = 0) {
  const players = clamp(Math.floor(Number(playerCount) || 1), 1, 8);
  const hpMultiplier = 1 + clamp(Number(mobHpPercent) || 0, -50, 50) / 100;
  const hp = Math.round((720 + (players - 1) * 310) * hpMultiplier);
  return { hp: Math.max(1, hp), speed: 76 + Math.min(24, players * 2), radius: 62 };
}

function baseDamage(type, wave) {
  const w = clamp(Math.floor(Number(wave) || 1), 1, TOTAL_SIEGE_WAVES);
  return type === 'boss' ? 55 : Math.round((type === 'raider' ? 32 : 20) * (1 + (w - 1) * 0.045));
}

module.exports = {
  TOTAL_SIEGE_WAVES,
  waveSpawnCount,
  waveSpawnIntervalMs,
  maxActiveEnemies,
  normalEnemyStats,
  bossStats,
  baseDamage
};
