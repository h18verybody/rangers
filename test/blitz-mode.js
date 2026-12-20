'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const rules = require('../blitz-rules.js');
const server = fs.readFileSync(require.resolve('../server.js'), 'utf8');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
const game = fs.readFileSync(require.resolve('../game.js'), 'utf8');
assert.equal(rules.BLITZ_DURATION_MS, 240000, 'implemented fun mode has exactly four minutes of gameplay');
assert.ok(rules.BLITZ_DURATION_MS <= 300000, 'fun mode must never exceed five minutes');
assert.equal(rules.waveAt(1000, 1000), 1);
assert.equal(rules.waveAt(1000, 46000), 2);
assert.equal(rules.waveAt(1000, 1000 + 999999), rules.BLITZ_MAX_WAVE);
assert.equal(rules.remainingMs({ endAt: 241000 }, 1000), 240000);
assert.equal(rules.remainingMs({ endAt: 241000 }, 250000), 0);
assert.equal(rules.maxActiveEnemies(1, 1), 11);
assert.equal(rules.maxActiveEnemies(8, 5), 24);
assert.ok(rules.enemyStats(5, 'raider').hp > rules.enemyStats(1, 'raider').hp);
assert.ok(rules.spawnIntervalMs(5) < rules.spawnIntervalMs(1));
const winner = rules.chooseWinner([
  { id:'a', name:'Alpha', kills:5, score:900 },
  { id:'b', name:'Beta', kills:5, score:1200 },
  { id:'c', name:'Gamma', kills:4, score:5000 }
]);
assert.equal(winner.id, 'b', 'score breaks a tie in kills');
assert.match(server, /'solo', 'siege', 'blitz'/, 'server accepts the Blitz mode');
assert.match(server, /const BLITZ_RULES = require\('\.\/blitz-rules\.js'\)/, 'server must import the rules used by the Blitz lifecycle');
assert.match(server, /room\.blitz\.endAt = startedAt \+ BLITZ_RULES\.BLITZ_DURATION_MS/, 'server owns the end timer');
assert.match(server, /BLITZ_RULES\.chooseWinner/, 'server chooses the match winner authoritatively');
assert.match(html, /БЛИЦ: ОХОТА ЗА ГОЛОВАМИ/);
assert.match(game, /enterGame\('blitz'\)/);
console.log('PASS: Blitz is server-timed, progressively harder, ranked, and limited to four minutes');
