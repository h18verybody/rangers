'use strict';
const assert = require('node:assert/strict');
const rules = require('../game-rules.js');

assert.equal(rules.clampRepairLevel(-1), 0);
assert.equal(rules.clampRepairLevel(51), 50);
assert.equal(rules.repairUpgradeCost(0), 100);
assert.equal(rules.repairUpgradeCost(1), 140);
assert.equal(rules.repairUpgradeCost(49), 2060);
assert.equal(rules.repairUpgradeCost(50), null);
assert.equal(rules.repairRate({ repairLevel: 0 }, { stats: { repairRate: 0 } }), 0);
assert.equal(rules.repairRate({ repairLevel: 1 }, { stats: { repairRate: 0 } }), 0.5);
assert.equal(rules.repairRate({ repairLevel: 50 }, { stats: { repairRate: 0 } }), 25);
assert.equal(rules.repairRate({ repairLevel: 50 }, { stats: { repairRate: 0.65 } }), 25.65);

const firstTurnStep = rules.smoothTurnVelocity(0, 1, 1 / 30);
const secondTurnStep = rules.smoothTurnVelocity(firstTurnStep, 1, 1 / 30);
assert.ok(firstTurnStep > 0 && firstTurnStep < 2.9, 'turn speed should accelerate smoothly');
assert.ok(secondTurnStep > firstTurnStep && secondTurnStep < 2.9, 'turn speed should ease toward target');
const easingOut = rules.smoothTurnVelocity(secondTurnStep, 0, 1 / 30);
assert.ok(easingOut < secondTurnStep && easingOut > 0, 'turn speed should ease out when keys are released');
console.log('PASS: repair upgrade costs, 0.5 HP/s per level, maximum level 50, repair-hull bonus and smooth turn easing');
