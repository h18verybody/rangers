'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const game = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');

assert.match(game, /gameplayShipScale\s*=\s*isMobileUiProfile\(\)\s*\?\s*0\.5\s*:\s*1/,
  'Only the mobile UI profile should use half-size gameplay ship models');
const drawShipStart = game.indexOf('function drawShip(');
const drawShipEnd = game.indexOf('const bulletSpriteCache', drawShipStart);
assert.ok(drawShipStart >= 0 && drawShipEnd > drawShipStart, 'drawShip must remain available');
const drawShip = game.slice(drawShipStart, drawShipEnd);
assert.match(drawShip, /\) \* gameplayShipScale/, 'Ship body dimensions must use the profile scale');
assert.match(drawShip, /flameLength[\s\S]*gameplayShipScale/, 'Engine plume dimensions must follow the ship scale');
assert.match(css, /\.game-screen #toast\s*\{[^}]*transform:\s*scale\(\.5\)/s,
  'Ordinary toast must be rendered at half scale on phone layouts');
assert.match(css, /\.game-screen \.hud-left\s*\{[^}]*top:\s*calc\(5px \+ var\(--safe-top\)\)[^}]*left:\s*calc\(6px \+ var\(--safe-left\)\)/s,
  'Landscape phone ship status card must be anchored to the top-left safe area');
assert.match(game, /UI_MOBILE_PLAYER_ANCHOR_MIGRATION_KEY[\s\S]*delete mobilePlayer\.x;[\s\S]*delete mobilePlayer\.y;/,
  'Old saved mobile coordinates must not override the new top-left default');
assert.match(game, /gameplayShipScale = isMobileUiProfile\(\) \? 0\.5 : 1/,
  'Desktop ship model scale must remain 1.0');
console.log('PASS: half-size phone ships, half-size ordinary toast, mobile top-left ship panel and desktop scale preservation');
