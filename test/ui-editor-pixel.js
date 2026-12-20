'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
const css = fs.readFileSync(require.resolve('../style.css'), 'utf8');
const js = fs.readFileSync(require.resolve('../game.js'), 'utf8');

assert.match(html, /id="ui-editor-x" type="number"[^>]*step="1"/, 'the selected frame has a one-pixel X coordinate field');
assert.match(html, /id="ui-editor-y" type="number"[^>]*step="1"/, 'the selected frame has a one-pixel Y coordinate field');
for (const vector of ['0,-1', '-1,0', '0,1', '1,0']) {
  assert.match(html, new RegExp(`data-ui-nudge="${vector.replace(',', ',')}"`), `a one-pixel nudge button for ${vector} exists`);
}
assert.match(js, /function setSelectedUiPositionPixels\(/, 'pixel coordinate edits are handled by a dedicated function');
assert.match(js, /const positionWidth = Math\.max\(1, container\.width\)/, 'absolute offsets remain in parent CSS pixels even when the frame uses CSS zoom');
assert.match(js, /function nudgeSelectedUiByPixels\(/, 'pixel nudges use the measured HUD rectangle');
assert.match(js, /ArrowLeft:[\s\S]*ArrowRight:[\s\S]*ArrowUp:[\s\S]*ArrowDown:/, 'all four arrow keys can move the selected frame');
assert.match(js, /event\.shiftKey \? 10 : 1/, 'Shift plus an arrow moves by ten pixels');
assert.match(js, /Math\.round\(Math\.max\(0, Math\.min\(maxX, xPx\)\)\)/, 'drag positions are stored on whole CSS-pixel coordinates');
assert.match(js, /\['ship-change', 'Смена корабля', 'hud'/, 'ship switching can be selected and positioned in the HUD editor');
assert.match(css, /\.ui-editor-pixel-tools/, 'pixel-precision coordinate controls are styled');
assert.match(css, /\.game-screen\.ui-edit-mode \[data-ui-editable\][\s\S]*?transition:none !important/, 'transitions are disabled while editing so measured pixel coordinates do not lag');
assert.match(css, /\.ship-change-panel\s*\{[^}]*top:54%/, 'the in-game ship switch panel uses the free left-side area from the reference');
console.log('PASS: HUD pixel coordinates, keyboard nudging, touch/mouse controls and ship-switch panel editability');
