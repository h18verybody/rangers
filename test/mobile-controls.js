// Regression tests for user-configurable nose-aligned shooting and phone controls.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const aim = require(path.join(root, 'aim-utils.js'));
assert.equal(aim.resolveAimAngle({noseMode:true,shipAngle:1.25,cursorAngle:-1}),1.25, 'Nose mode must ignore cursor angle');
assert.equal(aim.resolveAimAngle({noseMode:false,shipAngle:1.25,cursorAngle:-1}),-1, 'Default mode must follow cursor');
assert.equal(aim.resolveAimAngle({noseMode:false,shipAngle:1.25,touchAimActive:true,touchAimAngle:2.4,cursorAngle:-1}),2.4, 'Mobile aim stick must override fallback cursor');
assert.equal(aim.resolveAimAngle({noseMode:false,shipAngle:1.25,coarsePointer:true,cursorAngle:-1}),1.25, 'Touch devices default to ship heading before moving aim stick');

assert.match(html, /id="fire-heading-mode"[^>]*type="checkbox"|type="checkbox"[^>]*id="fire-heading-mode"/,
  'Controls settings must expose the fire-along-heading checkbox');
assert.match(js, /fireAlongHeading:\s*false/, 'Cursor aiming must remain the default');
assert.match(js, /headingToggle\.onchange[\s\S]*?keybinds\.fireAlongHeading\s*=\s*headingToggle\.checked[\s\S]*?saveKeybinds\(\)/,
  'Checkbox must persist the selection');
assert.match(js, /fireAlongHeading:\s*keybinds\.fireAlongHeading\s*===\s*true/,
  'Client must send the selected fire mode');
assert.match(server, /fireAlongHeading:\s*input\.fireAlongHeading\s*===\s*true/,
  'Server must receive the selected fire mode');
assert.match(server, /i\.fireAlongHeading\s*===\s*true\s*\?\s*p\.angle/,
  'Server must use authoritative ship nose angle when enabled');

for (const id of ['touch-controls','touch-move-stick','touch-aim-stick','touch-fire']) {
  assert.ok(html.includes(`id="${id}"`), `Missing mobile control ${id}`);
}
for (const id of ['touch-move-stick','touch-aim-stick','touch-fire']) {
  assert.ok(js.includes(`$('${id}')`) || js.includes(`'${id}'`), `Missing JS wiring for ${id}`);
}
assert.match(js, /pointerdown[\s\S]*?setPointerCapture/, 'Mobile controls must use pointer capture');
assert.match(js, /touchInput\.moveAngle[\s\S]*?touchInput\.moveMagnitude[\s\S]*?touchInput\.moveActive/, 'Left stick must produce a directional movement vector with analog throttle');
assert.match(js, /touchInput\.fire/, 'Virtual fire button must affect shooting');
assert.match(js, /touchInput\.stop = true/, 'Releasing or centering the movement stick must trigger automatic stop');
assert.match(js, /touchInput\.stop = !touchInput\.moveActive/, 'Releasing the stop button must not cancel the idle-stick stop latch');
assert.match(js, /moveActive:\s*Boolean\(touchDrive\)[\s\S]*?moveAngle:\s*touchInput\.moveAngle[\s\S]*?moveMagnitude:/, 'Client must send the movement vector and analog magnitude');
assert.match(server, /moveActive:\s*input\.moveActive\s*===\s*true[\s\S]*?moveAngle:[\s\S]*?moveMagnitude:/, 'Server must validate the directional movement vector');
assert.match(js, /Keep the last aim direction until the player moves the aim stick again/, 'Touch aim should persist after releasing the aim stick');
assert.match(css, /@media\s*\(pointer:\s*coarse\)/, 'Touch controls should be enabled for coarse pointers');
assert.match(css, /touch-action:\s*none/, 'Touch sticks must prevent page scrolling while controlling');
assert.match(css, /env\(safe-area-inset-bottom/, 'Mobile controls must account for phone safe areas');
assert.match(css, /0\.5\.26 — phone HUD follows the landscape reference/, 'Phone HUD must use the reference-style landscape layout');
assert.match(html, /aim-utils\.js/, 'Aim resolver must load before game.js');
assert.match(css, /fire-heading-mode\s+\.touch-aim-stick/, 'Aim stick should visually dim in nose-fire mode');
assert.match(css, /game-screen:has\(\.station-panel:not\(\.hidden\)\) \.touch-move-stick[\s\S]*?bottom:/, 'Flight joystick must remain visible and move above the station shop while docked');
assert.match(css, /\.bottom-right \{ bottom:calc\(112px \+ var\(--safe-bottom\)\)/, 'Mobile chat should stay above the lower-right aim/fire controls');
assert.doesNotMatch(css, /game-screen:has\(\.station-panel:not\(\.hidden\)\) \.touch-controls \{\s*display:none/, 'Touch controls must not disappear at the starting base');
console.log('PASS: fire mode persistence, server-authoritative nose aiming, vector movement and phone touch layout');
