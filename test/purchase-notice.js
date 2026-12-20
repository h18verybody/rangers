'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const html = fs.readFileSync(require('node:path').join(__dirname, '..', 'index.html'), 'utf8');
const js = fs.readFileSync(require('node:path').join(__dirname, '..', 'game.js'), 'utf8');
const server = fs.readFileSync(require('node:path').join(__dirname, '..', 'server.js'), 'utf8');
const css = fs.readFileSync(require('node:path').join(__dirname, '..', 'style.css'), 'utf8');
assert.match(html, /id="action-notice"/, 'legacy editor sample node must remain present');
assert.match(js, /function showPurchaseError\(message\) \{ return showSystemNotice\(message, 3200\); \}/,
  'purchase errors must use the restored mobile system notice');
assert.match(css, /\.game-screen #action-notice\.show \{ display:block; \}/,
  'system notice must be displayable when active during gameplay');
assert.match(css, /\.game-screen\.ui-edit-mode #action-notice\.ui-editor-sample \{ display: block !important; \}/,
  'HUD editor must still be able to preview the legacy notification slot');
const actionFn = server.slice(server.indexOf('function performAction('), server.indexOf('function updateRoom('));
assert.ok(actionFn.length > 0, 'performAction function must exist');
assert.match(actionFn, /if \(action === 'sell'\)[\s\S]*?creditsEarned: payment/,
  'ore sale must return the actual credit payment');
assert.doesNotMatch(actionFn, /addChat\s*\(/, 'purchase failures must not be sent to room chat');
console.log('PASS: phone purchase failures use system notices; sale details remain structured');
