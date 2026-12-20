'use strict';
const assert = require('node:assert/strict');
const rules = require('../game-rules.js');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const client = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');
const server = fs.readFileSync(path.join(__dirname, '..', 'server.js'), 'utf8');
const css = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8');

const dt = 1 / 30;
const ship = { angle: 0, vx: 340, vy: 0, turnVelocity: 0, reverseTargetAngle: null, reverseInputWasDown: false, boosting: false };
const reverseInput = { up: false, down: true, turnLeft: false, turnRight: false, boost: false, stop: false };
let minimumSpeedWhileTurning = Infinity;
for (let frame = 0; frame < 42; frame++) {
  const result = rules.updateArcadeFlight(ship, reverseInput, dt, { thrust: 235, maxSpeed: 340 });
  minimumSpeedWhileTurning = Math.min(minimumSpeedWhileTurning, result.speed);
  const cross = ship.vx * Math.sin(ship.angle) - ship.vy * Math.cos(ship.angle);
  assert.ok(Math.abs(cross) < 1e-7, 'velocity must remain aligned with the ship nose (no sideways drift)');
}
assert.ok(minimumSpeedWhileTurning > 300, `reverse turn must preserve momentum; minimum speed was ${minimumSpeedWhileTurning}`);
assert.ok(Math.abs(Math.abs(rules.wrapAngle(ship.angle)) - Math.PI) < 0.06, 'holding reverse should smoothly rotate the nose by 180 degrees');
assert.ok(ship.vx < -300, 'after the reverse turn the ship must travel backwards without coasting to a stop');

const stopResult = rules.updateArcadeFlight(ship, { up: true, down: false, stop: true }, dt, { thrust: 235, maxSpeed: 340 });
assert.equal(stopResult.stopped, true);
assert.equal(ship.vx, 0, 'emergency stop instantly clears horizontal velocity');
assert.equal(ship.vy, 0, 'emergency stop instantly clears vertical velocity');
assert.equal(ship.turnVelocity, 0, 'emergency stop clears residual turning');

rules.updateArcadeFlight(ship, { up: true, down: false, stop: false }, dt, { thrust: 235, maxSpeed: 340 });
assert.ok(Math.hypot(ship.vx, ship.vy) > 0, 'ship can accelerate again after emergency stop');
assert.match(client, /stop:'Space'/, 'emergency stop must default to Space');
assert.match(client, /\['stop','Экстренная остановка'\]/, 'emergency stop must be configurable in controls settings');
assert.match(client, /stop:\s*Boolean\(keys\.stop\s*\|\|\s*\(touchInput\.stop\s*&&\s*!\(keys\.w\s*\|\|\s*keys\.s\s*\|\|\s*keys\.a\s*\|\|\s*keys\.d\)\)\)/, 'client must transmit keyboard and touch stop while allowing keyboard movement on touch-capable devices');
assert.match(server, /stop:\s*input\.stop\s*===\s*true/, 'server must receive the stop input');
assert.match(html, /id="touch-stop"/, 'mobile interface must include an emergency stop button');
assert.match(client, /touchInput\.stop\s*=\s*true/, 'mobile emergency stop button must send stop input');
assert.match(css, /\.touch-stop-button\s*\{/, 'mobile stop button must be styled');
console.log('PASS: arcade reverse preserves speed while turning 180°, no sideways drift, configurable instant stop on desktop and mobile');
