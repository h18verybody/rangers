'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
const game = fs.readFileSync(require.resolve('../game.js'), 'utf8');
const css = fs.readFileSync(require.resolve('../style.css'), 'utf8');
const controls = [
  ['phone-stick-size', '70', '140'],
  ['phone-move-sensitivity', '50', '150'],
  ['phone-aim-sensitivity', '40', '160'],
  ['phone-deadzone', '4', '25'],
  ['phone-stick-opacity', '25', '100'],
  ['phone-fov', '65', '100']
];
assert.match(html, /data-controls-tab="desktop"/);
assert.match(html, /data-controls-tab="mobile"/);
assert.match(html, /id="desktop-controls-panel"/);
assert.match(html, /id="mobile-controls-panel"/);
for (const [id, min, max] of controls) {
  const re = new RegExp(`<input[^>]*id="${id}"[^>]*min="${min}"[^>]*max="${max}"`);
  assert.match(html, re, `${id} must be present with bounded values`);
}
assert.match(game, /predel-mobile-controls-v1/);
assert.match(game, /localStorage\.setItem\(MOBILE_CONTROLS_KEY/);
assert.match(game, /selectControlsTab\(isMobileUiProfile\(\) \? 'mobile' : 'desktop'\)/);
assert.match(game, /mobileControls\.moveSensitivity/);
assert.match(game, /mobileControls\.aimSensitivity/);
assert.match(game, /mobileControls\.deadzone/);
assert.match(game, /mobileControls\.fov/);
assert.match(game, /ctx\.scale\(worldZoom, worldZoom\)/);
assert.match(game, /function worldCullMargin\(base = 0\)/);
assert.match(css, /--touch-stick-scale/);
assert.match(css, /--touch-stick-opacity/);
assert.match(css, /\.controls-device-tabs/);
console.log('PASS: desktop/mobile control tabs, persistent joystick settings, and world-only phone FOV are configured');
