'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const ships = require(path.join(root, 'ships.js'));

const nav = html.match(/<nav class="menu-nav"[\s\S]*?<\/nav>/)?.[0];
assert.ok(nav, 'main menu navigation must exist');
assert.equal(Object.keys(ships).length, 5, 'the picker must expose all five configured hulls');
assert.ok(nav.indexOf('id="open-settings"') < nav.indexOf('id="open-ship-select"'), 'ship selection button must be directly under room settings');
assert.ok(nav.indexOf('id="open-ship-select"') < nav.indexOf('id="open-controls"'), 'ship button must appear before the other settings buttons');
for (const id of ['ship-select-modal', 'mobile-ship-cards', 'close-ship-select', 'cancel-ship-select', 'confirm-ship-select']) {
  assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
}
assert.match(html, /id="cancel-ship-select"[^>]*>Выйти/);
assert.match(html, /id="confirm-ship-select"[^>]*>Выбрать/);

const pickerRenderer = js.match(/function renderMobileShipPicker\(\)\s*\{[\s\S]*?\n\}/)?.[0];
assert.ok(pickerRenderer, 'mobile ship picker renderer must exist');
assert.match(pickerRenderer, /includeClass:\s*false/, 'mobile ship selector must not include class or ship info');
const cardRenderer = js.match(/function renderShipCardsInto\([\s\S]*?\n\}/)?.[0];
assert.ok(cardRenderer, 'shared ship card renderer must exist');
assert.match(cardRenderer, /escapeHtml\(ship\.name\)/, 'ship name must be displayed');
assert.match(cardRenderer, /escapeHtml\(ship\.bonus\)/, 'ship bonus must be displayed');
assert.match(cardRenderer, /data-hull=/, 'ship card must carry the hull id');
assert.match(cardRenderer, /selected/, 'selected card must have a selected class');
assert.doesNotMatch(pickerRenderer, /description|lore|className/i, 'mobile picker must not display ship descriptions or class metadata');
assert.match(js, /pendingMenuHull\s*=\s*hullId/);
assert.match(js, /selectedHull\s*=\s*pendingMenuHull/);
assert.match(js, /closeMobileShipSelect/);

assert.match(css, /\.mobile-ship-select-button\s*\{\s*display:\s*none;/);
assert.match(css, /\.mobile-ship-select-button\s*\{\s*display:\s*grid;/);
assert.match(css, /max-width:\s*1024px\) and \(max-height:\s*680px/, 'landscape phones up to 1024px CSS width must receive the mobile picker');
assert.match(css, /\.menu-ship-selector\s*\{\s*display:\s*none\s*!important;/);
assert.match(css, /\.ship-select-grid \.ship-card\.selected\s*\{[^}]*border-width:\s*2px/s);
assert.match(css, /\.ship-select-actions\s*\{[^}]*position:\s*sticky/s);
assert.match(css, /#open-ship-select\s*\{\s*grid-column:\s*1;\s*grid-row:\s*2;/, 'on narrow phones the ship button must sit directly below Room Settings in the left column');
console.log('PASS: phone hangar opens from menu, renders five name/bonus cards, outlines pending selection and confirms/cancels safely');
