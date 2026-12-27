'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
const game = fs.readFileSync(require.resolve('../game.js'), 'utf8');
const css = fs.readFileSync(require.resolve('../style.css'), 'utf8');
for (const id of ['private-lobby', 'open-lobbies', 'lobbies-modal', 'lobbies-list', 'refresh-lobbies', 'ping-display']) {
  assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
}
assert.match(game, /fetch\((?:'\/api\/lobbies'|`\$\{API_BASE_URL\}\/api\/lobbies`)/);
assert.match(game, /button\.dataset\.mode/);
assert.match(css, /url\('space-nebula\.jpg'\)/);
assert.match(css, /\.toast\.show/);
assert.match(css, /pointer-events:none/);
console.log('PASS: lobby browser, private-room control, RTT label and game-art notification styling');
