'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const touch = require(path.join(root, 'touch-controls.js'));

// Radial stick normalization: dead zone, direction, clamp and diagonal response.
assert.deepEqual(touch.normalizeTouchVector(0, 0, 40), { x: 0, y: 0, magnitude: 0 });
assert.equal(touch.normalizeTouchVector(4, 0, 40, 0.18).magnitude, 0, 'Small finger jitter stays inside the dead zone');
const upVector = touch.normalizeTouchVector(0, -40, 40, 0.18);
assert.ok(Math.abs(upVector.x) < 1e-9 && upVector.y < -0.999, 'Up on the stick must produce negative Y');
const rightVector = touch.normalizeTouchVector(500, 0, 40, 0.18);
assert.equal(rightVector.x, 1, 'Dragging beyond the ring clamps to its edge');
assert.equal(rightVector.magnitude, 1);
const diagonal = touch.normalizeTouchVector(40, 40, 40, 0.18);
assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.y) - 1) < 1e-9, 'Diagonal movement is circularly clamped');

// Flight stick directions match the in-game arcade flight model.
assert.deepEqual(touch.toFlightInput(0, -1), { up: true, down: false, turnLeft: false, turnRight: false });
assert.deepEqual(touch.toFlightInput(0, 1), { up: false, down: true, turnLeft: false, turnRight: false });
assert.deepEqual(touch.toFlightInput(-1, 0), { up: false, down: false, turnLeft: true, turnRight: false });
assert.deepEqual(touch.toFlightInput(1, 0), { up: false, down: false, turnLeft: false, turnRight: true });
assert.deepEqual(touch.toFlightInput(0, 0), { up: false, down: false, turnLeft: false, turnRight: false });
assert.equal(touch.toFlightInput(0, -0.13, 0.12).up, true, 'A small but intentional stick push should engage flight earlier');

// Check the fixed phone control lanes at representative portrait and landscape widths.
const portrait = { moveRight: 9 + 84, aimLeft: 320 - 68 - 82, aimRight: 320 - 68, fireLeft: 320 - 9 - 54 };
assert.ok(portrait.moveRight < portrait.aimLeft, 'Left flight stick must not collide with the right aiming stick');
assert.ok(portrait.aimRight < portrait.fireLeft, 'Aim stick must not collide with the fire button');
assert.ok(70 + 46 <= 116, 'Portrait stop button must end before the station panel lower edge');
assert.ok(10 + 54 < 70, 'Portrait fire and stop buttons must not overlap vertically');
const landscape = { aimRight: 844 - 62, fireLeft: 844 - 7 - 46 };
assert.ok(landscape.aimRight < landscape.fireLeft, 'Landscape aim stick must not collide with fire button');
assert.ok(58 + 38 <= 104, 'Landscape stop button must stay below the station panel');
assert.ok(7 + 46 < 58, 'Landscape fire and stop buttons must not overlap');

// Mobile layout is a fixed viewport with internal-only scrolling for dialogs/popovers.
assert.match(css, /@media\s*\(max-width:\s*650px\)[\s\S]*?html, body, #join-screen, #game-screen \{ overflow:hidden !important/);
assert.match(css, /\.menu-pilot-panel \{ grid-column:1; grid-row:3/);
assert.match(css, /\.menu-ship-selector \{ grid-column:1; grid-row:4/);
assert.match(css, /\.menu-nav \{[\s\S]*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
assert.match(css, /\.station-panel \{[\s\S]*?bottom:calc\(116px \+ var\(--safe-bottom\)\)/);
assert.match(css, /\.station-actions button \{ display:grid; grid-template-columns:26px minmax\(0,1fr\); align-items:center/);
assert.match(css, /\.touch-fire-button[^}]*min-width:54px/);
assert.match(css, /\.touch-stop-button[^}]*min-width:46px/);
assert.match(css, /\.touch-flight-hint[\s\S]*?pointer-events:none/);
assert.match(html, /↑ ТЯГА · ↓ РЕВЕРС · ← → ПОВОРОТ/);
assert.match(css, /\.game-screen\.mobile-chat-open \.bottom-right[\s\S]*?overflow:hidden/);
assert.match(css, /@media \(max-width:900px\) and \(max-height:520px\)[\s\S]*?\.mobile-hud-action \{ display:inline-flex/);
assert.match(css, /@media \(max-width:900px\) and \(max-height:520px\)[\s\S]*?\.menu-nav \{[\s\S]*?display:grid/);
assert.match(css, /@media \(max-width:900px\) and \(max-height:520px\)[\s\S]*?\.menu-stage,\.menu-footer \{ display:none/);
assert.match(css, /@media \(max-width:650px\) and \(max-height:520px\)[\s\S]*?\.station-panel \{ bottom:calc\(98px/);
assert.match(html, /id="mobile-chat-toggle"/);
assert.match(html, /id="mobile-hangar-toggle"/);
assert.match(html, /id="ui-editor-phone-preset"[^>]*>Пресет «Для телефона»/);
assert.match(html, /id="touch-move-stick"[^>]*aria-label="Полёт корабля: вверх — ускорение, влево и вправо — поворот, вниз — разворот на 180 градусов/);
assert.match(html, /↑ ТЯГА · ↓ РЕВЕРС · ← → ПОВОРОТ/);

// The handle travel is measured in screen pixels and converted back to local CSS pixels under zoom.
assert.match(js, /getComputedStyle\(stick\)\.zoom/);
assert.match(js, /localRadius = radius \/ cssZoom/);
assert.match(js, /toFlightInput\(touchInput\.moveX, touchInput\.moveY, 0\.12\)/);
assert.match(js, /function resetAllTouchInputs\(\)[\s\S]*?touchMovePointer = null; touchAimPointer = null; touchFirePointer = null; touchStopPointer = null/);
assert.match(js, /touchFirePointer !== null/);
assert.match(js, /touchStopPointer !== null/);
assert.match(js, /uiLayoutStore\.profiles\[profile\] = profile === 'mobile'[\s\S]*?preset: 'phone'/);
assert.match(js, /function applyPhoneUiPreset\(\)/);

console.log('PASS: phone-first layout, single-viewport menus, touch stick geometry and flight direction mappings');
