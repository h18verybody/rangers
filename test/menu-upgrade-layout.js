'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'game.js'), 'utf8');

// The requested compact station panel contains exactly four purchase tiles.
const panel = html.match(/<section id="station-panel"[\s\S]*?<\/section>/)?.[0];
assert.ok(panel, 'Station panel must exist');
const actions = [...panel.matchAll(/<button[^>]*data-action="(sell|repair|weapon|engine)"[\s\S]*?<\/button>/g)];
assert.equal(actions.length, 4, 'Station panel must contain exactly four purchase tiles');
for (const action of ['sell', 'repair', 'weapon', 'engine']) {
  const tile = actions.find((match) => match[1] === action)?.[0];
  assert.ok(tile, `Missing ${action} tile`);
  assert.match(tile, /<img\b[^>]*src=/, `${action} tile must retain its icon`);
  assert.match(tile, /<b>[\s\S]*?<\/b>/, `${action} tile must retain its title`);
  assert.match(tile, /class="upgrade-description"/, `${action} tile must retain effect/description`);
  assert.match(tile, /class="upgrade-price"/, `${action} tile must retain its price/level`);
}
assert.doesNotMatch(panel, /station-head|weapon-tier-legend|station-hint/, 'No additional station panels/legend should be visible');

// Ship-origin lore card must be gone from the main menu and not be accessed by JS.
assert.doesNotMatch(html, /id="ship-detail"/, 'ship-detail must be removed from HTML');
assert.doesNotMatch(js, /\$\(['"]ship-detail['"]\)/, 'game.js must not reference the removed ship-detail element');

// Flight controls and station purchases are separate visible groups and update from keybinds.
assert.match(html, /id="menu-flight-summary"/);
assert.match(html, /id="menu-purchase-summary"/);
assert.match(html, /ПОЛЁТ И БОЙ/);
assert.match(html, /ПОКУПКИ У СТАНЦИИ/);
assert.match(js, /\$\('menu-flight-summary'\)/);
assert.match(js, /\$\('menu-purchase-summary'\)/);
assert.match(js, /key\('accelerate'\)/);
assert.match(js, /key\('sell'\)/);

// Compact menu remains responsive without touching ship sprite files.
assert.match(css, /\.station-actions\s*\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/s);
for (const width of [1120, 820, 520, 360]) {
  assert.ok(css.includes(`max-width:${width}px`) || css.includes(`max-width: ${width}px`), `Missing responsive width ${width}px`);
}
assert.match(css, /\.menu-control-guide/);
assert.match(css, /\.visually-hidden/);
console.log('PASS: compact four-tile upgrade panel, removed ship lore, split dynamic controls and responsive layout');
