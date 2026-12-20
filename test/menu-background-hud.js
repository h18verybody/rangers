'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'game.js'), 'utf8');

const nav = html.match(/<nav class="menu-nav"[\s\S]*?<\/nav>/)?.[0] || '';
assert.ok(nav, 'Main menu navigation must exist');
assert.equal(/class="menu-section-title"/.test(nav), false, 'Navigation section title must be removed');
assert.equal(html.includes('id="menu-base-preview"'), false, 'Main-menu base preview canvas must be removed');
assert.equal(html.includes('class="menu-shield-ring"'), false, 'Main-menu base shield ring must be removed');
assert.equal(js.includes('renderMenuBasePreview'), false, 'Obsolete base preview rendering must be removed');
for (const asset of ['menu-space-01.png','menu-space-02.png','menu-space-03.png']) {
  assert.ok(fs.existsSync(path.join(root, 'menu-backgrounds', asset)), `Supplied menu background ${asset} must be bundled`);
}
assert.match(html, /id="menu-background-a"/, 'first background transition layer exists');
assert.match(html, /id="menu-background-b"/, 'second background transition layer exists');
assert.match(js, /const MENU_BACKGROUND_IMAGES = \[[\s\S]*?menu-space-01\.png[\s\S]*?menu-space-02\.png[\s\S]*?menu-space-03\.png[\s\S]*?\]/, 'all supplied backgrounds are part of the gallery');
assert.match(js, /setInterval\(\(\) => \{[\s\S]*?rotateMenuBackground\(false\)[\s\S]*?\}, 20000\)/, 'background changes every 20 seconds');
assert.match(css, /\.menu-background-layer\s*\{[^}]*background-size:\s*cover/s, 'original images are cover-cropped without upscaling distortions');

const flight = html.match(/id="menu-flight-summary">([\s\S]*?)<\/p>/)?.[1] || '';
const shop = html.match(/id="menu-purchase-summary">([\s\S]*?)<\/p>/)?.[1] || '';
assert.equal((flight.match(/<br\s*\/?>/gi) || []).length, 4, 'Flight help must put each of five actions on its own line');
assert.equal((shop.match(/<br\s*\/?>/gi) || []).length, 3, 'Station purchases must put each of four actions on its own line');
assert.ok(/<br>/.test(js.match(/const movementMenu = `([\s\S]*?)`;/)?.[1] || ''), 'Dynamic flight summary must preserve line breaks');
assert.ok(/<br>/.test(js.match(/const actions = `([\s\S]*?)`;/)?.[1] || ''), 'Dynamic purchase summary must preserve line breaks');

assert.match(css, /\.hud-left \.pilot-card\s*\{[^}]*transform:\s*scale\(1\.3\)/s, 'Ship status card should be enlarged on desktop');
assert.match(css, /\.hud-right #radar\s*\{[^}]*height:\s*195px/s, 'Radar should be enlarged by 30% on desktop');
assert.match(html, /<canvas id="radar" width="247" height="195">/, 'Radar backing store must match enlarged dimensions');
assert.match(css, /\.menu-pilot-panel \.menu-ship-description\s*\{[^}]*font-size:\s*15\.6px/s, 'Menu ship description should be 20% smaller on desktop');

// Basic stylesheet structural sanity: balanced braces after the new responsive block.
let depth = 0;
for (const ch of css) {
  if (ch === '{') depth++;
  if (ch === '}') depth--;
  assert.ok(depth >= 0, 'CSS has an unexpected closing brace');
}
assert.equal(depth, 0, 'CSS braces must be balanced');
console.log('Menu/background/HUD contract OK.');
