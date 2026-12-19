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


const TAU = Math.PI * 2;
function wrapAngle(angle) {
  let value = Number(angle) || 0;
  value = ((value + Math.PI) % TAU + TAU) % TAU - Math.PI;
  return value;
}

/**
 * Arcade flight model: velocity is always aligned with the ship nose, so the
 * hull never drifts sideways. Holding reverse smoothly turns the nose through
 * 180 degrees while preserving current speed, then applies forward thrust in
 * the new direction. This lets a fast ship reverse without first coasting to 0.
 */
function updateArcadeFlight(player, input, dt, options = {}) {
  if (!player || !input) return { speed: 0, stopped: false };
  const delta = Math.max(0, Math.min(0.1, Number(dt) || 0));
  if (input.stop === true) {
    player.vx = 0;
    player.vy = 0;
    player.turnVelocity = 0;
    player.reverseTargetAngle = null;
    player.reverseInputWasDown = false;
    player.boosting = false;
    return { speed: 0, stopped: true };
  }

  const turnDirection = (input.turnRight ? 1 : 0) - (input.turnLeft ? 1 : 0);
  player.turnVelocity = smoothTurnVelocity(player.turnVelocity, turnDirection, delta);
  const manualTurn = player.turnVelocity * delta;

  if (input.down && !player.reverseInputWasDown) {
    player.reverseTargetAngle = wrapAngle(player.angle + Math.PI);
  }
  if (!input.down) player.reverseTargetAngle = null;
  player.reverseInputWasDown = Boolean(input.down);

  if (input.down && Number.isFinite(player.reverseTargetAngle)) {
    // Manual steering shifts the target while the automatic 180-degree turn runs.
    player.reverseTargetAngle = wrapAngle(player.reverseTargetAngle + manualTurn);
    const difference = wrapAngle(player.reverseTargetAngle - player.angle);
    const reverseTurnRate = Number(options.reverseTurnRate) || 5.2;
    const turnStep = Math.max(-reverseTurnRate * delta, Math.min(reverseTurnRate * delta, difference));
    player.angle = wrapAngle(player.angle + turnStep);
    if (Math.abs(difference - turnStep) < 0.02) player.angle = player.reverseTargetAngle;
  } else {
    player.angle = wrapAngle(player.angle + manualTurn);
  }

  const previousSpeed = Math.hypot(Number(player.vx) || 0, Number(player.vy) || 0);
  const accelerating = input.up === true && input.down !== true;
  const reversing = input.down === true;
  const boosting = input.boost === true && accelerating;
  const thrust = Math.max(0, Number(options.thrust) || 0);
  const acceleration = accelerating ? thrust * (boosting ? 1.75 : 1) : (reversing ? thrust * 0.9 : 0);
  const drag = Math.pow(acceleration > 0 ? 0.991 : 0.982, delta * 30);
  const maxSpeed = Math.max(0, Number(options.maxSpeed) || 0);
  const speed = Math.max(0, Math.min(maxSpeed, previousSpeed * drag + acceleration * delta));

  // Rebuild the velocity vector from the nose direction every tick. Turning
  // rotates the travel vector with the hull instead of producing lateral drift.
  player.vx = Math.cos(player.angle) * speed;
  player.vy = Math.sin(player.angle) * speed;
  player.boosting = Boolean(boosting);
  return { speed, stopped: false, reversing: Boolean(reversing), boosting: Boolean(boosting) };
}

module.exports = {
  MAX_REPAIR_LEVEL, REPAIR_PER_LEVEL,
  clampRepairLevel, repairUpgradeCost, repairRate, smoothTurnVelocity, wrapAngle, updateArcadeFlight
};
