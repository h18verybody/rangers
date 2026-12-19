// Regression test: every required game.js DOM id must exist in index.html.
// This catches blank-game failures caused by UI redesigns removing nodes still
// dereferenced by the realtime HUD renderer.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const js = fs.readFileSync(path.join(root, 'game.js'), 'utf8');

const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]);
const idSet = new Set(ids);
const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
assert.deepEqual([...new Set(duplicates)], [], `Duplicate HTML ids: ${[...new Set(duplicates)].join(', ')}`);

// The $ helper is document.getElementById. Scan literal calls and ignore
// optional calls (which intentionally support optional UI nodes).
const requiredRefs = [...js.matchAll(/\$\(["']([^"']+)["']\)(?!\s*\?\.)/g)].map((m) => m[1]);
const missing = [...new Set(requiredRefs.filter((id) => !idSet.has(id)))];
assert.deepEqual(missing, [], `game.js references missing required HTML ids: ${missing.join(', ')}`);

// Specific regression guard for the HUD node removed in the 0.5.10 redesign.
assert.equal(idSet.has('wave-tag'), false, 'wave-tag should remain removed from the HUD');
assert.equal(requiredRefs.includes('wave-tag'), false, 'game.js must not require the removed wave-tag node');

// The HUD still has all nodes required to render the first realtime snapshot.
for (const id of ['game-canvas', 'radar', 'hp-value', 'shield-value', 'boost-value',
  'ore-value', 'credits-value', 'kills-value', 'ship-level', 'hull-bonus',
  'player-count', 'crew-total', 'station-panel', 'safe-zone-status', 'ship-state',
  'station-title', 'weapon-cost', 'weapon-effect', 'repair-rate-value', 'repair-cost', 'engine-cost', 'engine-effect',
  'death-overlay', 'respawn-text', 'crew-list']) {
  assert.ok(idSet.has(id), `Required realtime HUD element missing: ${id}`);
}

console.log(`DOM contract OK: ${requiredRefs.length} required game.js references, ${ids.length} HTML ids.`);
