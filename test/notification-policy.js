'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const game = fs.readFileSync(path.join(root, 'game.js'), 'utf8');
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
assert.match(game, /function showToast\(\) \{ return false; \}/, 'generic toast helper must be inert');
assert.match(game, /lastNotice = '';\s*lastNoticeSeq = 0;/, 'notice sequence must reset when a new player session starts');
assert.match(game, /function showPurchaseError\(\) \{ return false; \}/, 'generic operation error popup must be inert');
assert.match(game, /function showOreSaleToast\(oreSold, creditsEarned\)[\s\S]*?Продано руды:[\s\S]*?Получено денег:/,
  'sale notification must show both sold amount and money received');
assert.match(server, /return \{ ok: true, message: player\.notice, noticeType: 'ore-sale', oreSold: amount, creditsEarned: payment \}/,
  'server must return sold ore and paid credits only for sale action');
assert.match(css, /\.game-screen #toast \{[\s\S]*?width: min\(320px/,
  'desktop toast must be compact');
assert.match(css, /@media \(max-width: 650px\), \(max-height: 520px\) and \(pointer: coarse\) \{[\s\S]*?\.game-screen #toast \{[\s\S]*?font-size: 10px/,
  'mobile toast must also be compact and readable');
assert.match(css, /\.game-screen:has\(\.station-panel:not\(\.hidden\)\) #toast \{ display: block !important; \}/,
  'ore sale notice must remain visible while station is open');
console.log('PASS: only ore-sale notifications are visible on desktop and mobile');
