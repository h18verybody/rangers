// Regression tests for directional phone-stick movement and release-to-stop.
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const rules = require('../game-rules.js');
const root = path.resolve(__dirname, '..');
const client = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

const dt = 1 / 30;
function makeShip(angle = 0, speed = 0) {
  return {
    angle, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
    turnVelocity: 0, reverseTargetAngle: null, reverseInputWasDown: false,
    boosting: false
  };
}
function drive(ship, angle, magnitude = 1, frames = 120) {
  const input = {
    moveActive: true, moveAngle: angle, moveMagnitude: magnitude,
    up: true, down: false, turnLeft: false, turnRight: false,
    boost: false, stop: false
  };
  let result;
  for (let frame = 0; frame < frames; frame++) {
    result = rules.updateArcadeFlight(ship, input, dt, {
      thrust: 235, maxSpeed: 340, directionTurnRate: 6.4
    });
    const cross = ship.vx * Math.sin(ship.angle) - ship.vy * Math.cos(ship.angle);
    assert.ok(Math.abs(cross) < 1e-7, 'velocity must remain aligned with the ship nose');
  }
  return result;
}

// A sustained left command must settle on the left heading, not keep rotating.
const leftShip = makeShip(0);
drive(leftShip, Math.PI, 1, 150);
const leftAngle = leftShip.angle;
drive(leftShip, Math.PI, 1, 90);
assert.ok(Math.abs(rules.wrapAngle(leftShip.angle - Math.PI)) < 0.015,
  `left stick should hold a stable left heading; got ${leftShip.angle}`);
assert.ok(Math.abs(rules.wrapAngle(leftShip.angle - leftAngle)) < 0.015,
  'holding a stationary stick must not produce continuous rotation');
assert.ok(leftShip.vx < -330 && Math.abs(leftShip.vy) < 1,
  'holding left must move left instead of circling');

// Diagonal direction should be reached and retained as a vector heading.
const diagonalShip = makeShip(0);
drive(diagonalShip, -Math.PI / 4, 0.8, 100);
assert.ok(Math.abs(rules.wrapAngle(diagonalShip.angle + Math.PI / 4)) < 0.02,
  'diagonal input should set a 45-degree diagonal heading');
assert.ok(diagonalShip.vx > 0 && diagonalShip.vy < 0,
  'diagonal input should produce diagonal movement');

// Partial stick displacement should proportionally reduce acceleration.
const halfShip = makeShip(0);
drive(halfShip, 0, 0.5, 15);
const fullShip = makeShip(0);
drive(fullShip, 0, 1, 15);
assert.ok(Math.hypot(halfShip.vx, halfShip.vy) < Math.hypot(fullShip.vx, fullShip.vy),
  'analog stick magnitude must affect thrust');

// Release uses the same immediate hard stop as Space.
const stopped = rules.updateArcadeFlight(leftShip, {
  moveActive: false, moveAngle: Math.PI, moveMagnitude: 0,
  up: false, down: false, turnLeft: false, turnRight: false,
  boost: false, stop: true
}, dt, { thrust: 235, maxSpeed: 340 });
assert.equal(stopped.stopped, true);
assert.equal(leftShip.vx, 0);
assert.equal(leftShip.vy, 0);
assert.equal(leftShip.turnVelocity, 0);

assert.match(client, /const direction = Math\.atan2\(rawNY, rawNX\)[\s\S]*?touchInput\.moveAngle = direction/,
  'left stick must preserve its absolute pointer direction while sensitivity changes thrust magnitude');
assert.match(client, /touchInput\.stop = true/,
  'left stick release and neutral position must activate hard stop');
assert.match(server, /moveAngle:[\s\S]*?input\.moveAngle/,
  'server must receive the directional movement angle');
console.log('PASS: stable directional movement, diagonal steering, analog thrust and stop-on-release');
