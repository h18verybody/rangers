'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'game.js'), 'utf8');

// Four station purchases must retain an icon, a human-readable description and a price/effect line.
for (const action of ['sell', 'repair', 'weapon', 'engine']) {
  const match = html.match(new RegExp(`<button[^>]*data-action="${action}"[\\s\\S]*?<\\/button>`));
  assert.ok(match, `Missing station action ${action}`);
  assert.match(match[0], /<img\b[^>]*src=/, `${action} must keep its icon`);
  assert.match(match[0], /<b>[\s\S]*?<\/b>/, `${action} must keep its title`);
  assert.match(match[0], /<small[\s\S]*?<\/small>/, `${action} must keep descriptive text`);
}
for (const id of ['repair-cost','weapon-cost','engine-cost','weapon-effect','engine-effect']) {
  assert.match(html, new RegExp(`id="${id}"`), `Missing upgrade detail ${id}`);
  assert.ok(js.includes(`$('${id}')`), `game.js must populate ${id}`);
}

// Responsive breakpoints and mobile safe-area-aware sizing are explicit and maintained.
for (const width of [1120, 900, 820, 650]) {
  assert.ok(css.includes(`max-width: ${width}px`), `Missing responsive breakpoint ${width}px`);
}
assert.match(css, /max-height:\s*520px/, 'Missing compact landscape-phone breakpoint');
assert.match(css, /env\(safe-area-inset-bottom/, 'Missing mobile safe-area support');
assert.match(css, /\.station-actions\s*\{[^}]*grid-template-columns:\s*repeat\(2,minmax\(0,1fr\)\)/s,
  'Upgrade panel should use a compact two-column layout');
assert.match(css, /\.station-actions button img\s*\{[^}]*width:\s*37px/s,
  'Desktop upgrade icons should remain compact');
assert.match(css, /min-height:\s*48px/, 'Touch-friendly controls should remain available');

console.log('PASS: responsive breakpoints, safe areas and compact purchase cards');

for (const id of ['touch-move-stick','touch-aim-stick','touch-fire']) assert.ok(html.includes(`id=\"${id}\"`), `Missing phone control ${id}`);
assert.match(css, /@media\s*\(pointer:\s*coarse\)/, 'Missing coarse-pointer control layout');
console.log('PASS: phone dual-stick controls and coarse pointer layout');
