'use strict';

const MAX_REPAIR_LEVEL = 50;
const REPAIR_BASE_COST = 100;
const REPAIR_COST_STEP = 40;
const REPAIR_PER_LEVEL = 0.5;

function clampRepairLevel(value) {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(MAX_REPAIR_LEVEL, Math.floor(n))) : 0;
}

function repairUpgradeCost(currentLevel) {
  const level = clampRepairLevel(currentLevel);
  return level >= MAX_REPAIR_LEVEL ? null : REPAIR_BASE_COST + level * REPAIR_COST_STEP;
}

function repairRate(player, hull) {
  const level = clampRepairLevel(player && player.repairLevel);
  const hullBonus = Number(hull && hull.stats && hull.stats.repairRate) || 0;
  return Math.max(0, hullBonus + level * REPAIR_PER_LEVEL);
}

function smoothTurnVelocity(currentVelocity, direction, dt) {
  const turnDirection = Math.max(-1, Math.min(1, Number(direction) || 0));
  const delta = Math.max(0, Math.min(0.1, Number(dt) || 0));
  const target = turnDirection * 2.9;
  const blend = 1 - Math.exp(-8.5 * delta);
  return (Number(currentVelocity) || 0) + (target - (Number(currentVelocity) || 0)) * blend;
}

module.exports = {
  MAX_REPAIR_LEVEL, REPAIR_PER_LEVEL,
  clampRepairLevel, repairUpgradeCost, repairRate, smoothTurnVelocity
};
