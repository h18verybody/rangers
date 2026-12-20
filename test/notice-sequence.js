'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const server = fs.readFileSync(require.resolve('../server.js'), 'utf8');
const client = fs.readFileSync(require.resolve('../game.js'), 'utf8');
const css = fs.readFileSync(require.resolve('../style.css'), 'utf8');
assert.match(server, /function setNotice\(player, message, metadata = null\)[\s\S]*?player\.noticeType = metadata\?\.type === 'ore-sale'/,
  'notice metadata must explicitly mark ore-sale events');
assert.match(server, /noticeType: me\.noticeType \|\| ''[\s\S]*?noticeData: me\.noticeData \|\| null/,
  'state snapshots must carry structured sale metadata');
assert.match(server, /type: 'ore-sale', oreSold: amount, creditsEarned: payment/,
  'sale action must provide ore amount and credit payment');
assert.match(client, /function showOreSaleToast\(oreSold, creditsEarned\)/,
  'only structured ore-sale events should have a toast renderer');
assert.match(client, /showOreSaleToast\(state\.me\.noticeData\.oreSold, state\.me\.noticeData\.creditsEarned\)/,
  'state notices should display only structured ore-sale events');
assert.match(client, /message\.action === 'sell' && isNewNotice/,
  'action result should show a sale once without duplicating the state notification');
assert.match(css, /white-space:\s*pre-line/,
  'ore-sale amount and payment should render on separate readable lines');
console.log('PASS: structured ore-sale notifications are sequenced and de-duplicated');
