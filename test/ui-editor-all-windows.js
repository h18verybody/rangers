'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
const js = fs.readFileSync(require.resolve('../game.js'), 'utf8');
const css = fs.readFileSync(require.resolve('../style.css'), 'utf8');
const list = js.match(/const UI_EDITOR_ITEMS = \[([\s\S]*?)\n\];/);
assert.ok(list, 'HUD editor registry must exist');
const ids = [...list[1].matchAll(/^\s*\['([^']+)'/gm)].map(match => match[1]);
assert.ok(ids.length >= 35, 'the registry should cover all major game panels and windows');
assert.equal(new Set(ids).size, ids.length, 'every editable item must have a unique ID');
for (const id of ids) {
  assert.match(html, new RegExp(`data-ui-editable="${id}"`), `editable registry item ${id} must exist in the DOM`);
}
for (const id of ['lobbies-window','ship-select-window','mode-select-window','room-settings-window','controls-settings-window','ship-change-picker','blitz-result','death-overlay']) {
  assert.ok(ids.includes(id), `${id} must be selectable from the editor list`);
}
assert.match(css, /\.join-screen\.ui-edit-mode \.menu-ship-selector[\s\S]*?display:flex !important/, 'responsive-hidden hangar must appear while editing');
assert.match(css, /\[data-ui-editable\] \*:not\(\[data-ui-editable\]\)[\s\S]*?pointer-events:none/, 'ordinary descendants should not steal editor pointer selection');
assert.match(css, /\.join-screen\.ui-edit-mode \[data-ui-editable\]\s*\{[^}]*pointer-events:auto/s, 'nested editable windows and panels must remain pointer-selectable');
assert.match(js, /function selectUiFrame\(/, 'list selection must open hidden windows for editing');
assert.match(js, /modal\.classList\.add\('ui-editor-preview-open'\)/, 'hidden modal is opened in editor preview');
console.log(`PASS: ${ids.length} independent editable game surfaces are registered, unique and selectable`);
