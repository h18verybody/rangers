'use strict';

const MAX_REPAIR_LEVEL = 50;
const REPAIR_BASE_COST = 100;
const REPAIR_COST_STEP = 40;
const REPAIR_PER_LEVEL = 0.5;
const SHIP_SWITCH_BASE_CREDITS = 10000;
const SHIP_SWITCH_STEP_CREDITS = 10000;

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

/**
 * Ship replacement gets progressively more expensive in credits: 10,000 for
 * the first change, then 20,000, 30,000, and so on. The count is server-owned.
 */
function shipSwitchCost(shipChanges) {
  const completed = Number.isFinite(Number(shipChanges)) ? Math.max(0, Math.floor(Number(shipChanges))) : 0;
  return SHIP_SWITCH_BASE_CREDITS + completed * SHIP_SWITCH_STEP_CREDITS;
}

function shipFireDelayMultiplier(hull, currentSpeed, maxSpeed) {
  const stats = hull?.stats || {};
  const threshold = Number(stats.movingFireThreshold);
  const multiplier = Number(stats.movingFireDelay);
  if (!Number.isFinite(threshold) || !Number.isFinite(multiplier) || !(maxSpeed > 0)) return 1;
  return currentSpeed >= maxSpeed * Math.max(0, Math.min(1, threshold))
    ? Math.max(0.5, Math.min(1, multiplier)) : 1;
}

function incomingProjectileDamage(player, hull, damage) {
  const amount = Math.max(0, Number(damage) || 0);
  const stats = hull?.stats || {};
  const multiplier = Number(stats.shieldDamageMultiplier);
  if (!(Number(player?.shield) > 0) || !Number.isFinite(multiplier)) return amount;
  return amount * Math.max(0.5, Math.min(1, multiplier));
}

function plasmaChainDamage(hull, weaponLevel, damage) {
  const multiplier = Number(hull?.stats?.chainDamageMultiplier) || 0;
  if (Number(weaponLevel) < 3 || multiplier <= 0) return 0;
  return Math.max(0, Number(damage) || 0) * Math.min(0.75, multiplier);
}

/** Apply an authoritative, station-gated hull replacement to a player. */
function switchPlayerShip(player, targetHullId, shipTypes) {
  if (!player || !shipTypes || typeof shipTypes !== 'object') {
    return { ok: false, message: 'Не удалось определить корабль.' };
  }
  const target = shipTypes[targetHullId];
  if (!target || target.id !== targetHullId) {
    return { ok: false, message: 'Неизвестный тип корабля.' };
  }
  if (player.hullId === targetHullId) {
    return { ok: false, message: 'Этот корабль уже выбран.' };
  }

  const changes = Number.isFinite(Number(player.shipChanges)) ? Math.max(0, Math.floor(Number(player.shipChanges))) : 0;
  const cost = shipSwitchCost(changes);
  const credits = Math.max(0, Number(player.credits) || 0);
  if (credits < cost) {
    return { ok: false, message: `Смена корабля стоит ${cost.toLocaleString('ru-RU')} кр. Недостаточно кредитов.`, cost };
  }

  const previousMaxShield = Math.max(1, Number(player.maxShield) || 1);
  const shieldRatio = Math.max(0, Math.min(1, (Number(player.shield) || 0) / previousMaxShield));
  player.credits = credits - cost;
  player.hullId = targetHullId;
  player.color = target.color;
  player.maxShield = Math.max(1, Number(target.stats?.maxShield) || 30);
  player.shield = Math.round(player.maxShield * shieldRatio * 100) / 100;

  // Every station upgrade is removed by a hull replacement.
  player.weaponLevel = 1;
  player.engineLevel = 1;
  player.repairLevel = 0;
  player.shipChanges = changes + 1;

  return { ok: true, cost, shipChanges: player.shipChanges, hull: target };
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

  // Touch navigation is a target-heading control, not a pair of turn keys.
  // The stick supplies one absolute direction and a throttle magnitude. The
  // hull turns toward that heading once, then travels along it; holding left
  // therefore cannot keep the ship rotating in circles.
  if (input.moveActive === true && Number.isFinite(input.moveAngle)) {
    const magnitude = Math.max(0, Math.min(1, Number(input.moveMagnitude) || 0));
    if (magnitude > 0.001) {
      player.reverseTargetAngle = null;
      player.reverseInputWasDown = false;
      const targetAngle = wrapAngle(input.moveAngle);
      const difference = wrapAngle(targetAngle - player.angle);
      const turnRate = Math.max(1, Number(options.directionTurnRate) || 6.4);
      const turnStep = Math.max(-turnRate * delta, Math.min(turnRate * delta, difference));
      player.angle = wrapAngle(player.angle + turnStep);
      player.turnVelocity = delta > 0 ? turnStep / delta : 0;

      const remainingDifference = wrapAngle(targetAngle - player.angle);
      const alignment = Math.max(0, Math.cos(remainingDifference));
      const previousSpeed = Math.hypot(Number(player.vx) || 0, Number(player.vy) || 0);
      const boosting = input.boost === true && magnitude > 0.9 && options.boostAvailable !== false;
      const thrust = Math.max(0, Number(options.thrust) || 0);
      const acceleration = thrust * magnitude * (boosting ? 1.75 : 1) * Math.max(0.15, alignment);
      const drag = Math.pow(acceleration > 0 ? 0.991 : 0.982, delta * 30);
      const maxSpeed = Math.max(0, Number(options.maxSpeed) || 0);
      const speed = Math.max(0, Math.min(maxSpeed, previousSpeed * drag + acceleration * delta));

      // Keep velocity aligned with the nose while steering toward the target.
      player.vx = Math.cos(player.angle) * speed;
      player.vy = Math.sin(player.angle) * speed;
      player.boosting = Boolean(boosting);
      return { speed, stopped: false, movingByVector: true, moveAngle: targetAngle, magnitude, boosting: Boolean(boosting) };
    }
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
  SHIP_SWITCH_BASE_CREDITS, SHIP_SWITCH_STEP_CREDITS,
  clampRepairLevel, repairUpgradeCost, repairRate, shipSwitchCost, switchPlayerShip,
  shipFireDelayMultiplier, incomingProjectileDamage, plasmaChainDamage,
  smoothTurnVelocity, wrapAngle, updateArcadeFlight
};
