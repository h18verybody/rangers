'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const rules = require('../game-rules.js');
const ships = require('../ships.js');
const server = fs.readFileSync(require.resolve('../server.js'), 'utf8');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
const game = fs.readFileSync(require.resolve('../game.js'), 'utf8');
const css = fs.readFileSync(require.resolve('../style.css'), 'utf8');

assert.equal(rules.shipSwitchCost(0), 10000, 'first hull replacement costs 10,000 credits');
assert.equal(rules.shipSwitchCost(1), 20000, 'second replacement costs 20,000 credits');
assert.equal(rules.shipSwitchCost(2), 30000, 'third replacement costs 30,000 credits');
assert.equal(rules.shipSwitchCost(-5), 10000, 'negative replacement count is clamped');

const player = {
  hullId: 'fast', color: ships.fast.color, ore: 700, credits: 50000, shipChanges: 0,
  maxShield: 30, shield: 15, weaponLevel: 5, engineLevel: 4, repairLevel: 20,
  hp: 61, maxHp: 100
};
const first = rules.switchPlayerShip(player, 'pigamar', ships);
assert.equal(first.ok, true);
assert.equal(first.cost, 10000);
assert.equal(player.credits, 40000);
assert.equal(player.ore, 700);
assert.equal(player.hullId, 'pigamar');
assert.equal(player.color, ships.pigamar.color);
assert.equal(player.shipChanges, 1);
assert.equal(player.maxShield, 35);
assert.equal(player.shield, 17.5, 'the current shield percentage is preserved across hull classes');
assert.equal(player.hp, 61, 'current hull damage is not healed by switching');
assert.equal(player.weaponLevel, 1);
assert.equal(player.engineLevel, 1);
assert.equal(player.repairLevel, 0);

const sameShip = rules.switchPlayerShip(player, 'pigamar', ships);
assert.equal(sameShip.ok, false, 'choosing the same ship does not charge credits');
assert.equal(player.credits, 40000);
assert.equal(player.ore, 700);
const invalidShip = rules.switchPlayerShip(player, 'unknown', ships);
assert.equal(invalidShip.ok, false, 'unknown hull ids are rejected');
assert.equal(player.credits, 40000);
assert.equal(player.ore, 700);

const second = rules.switchPlayerShip(player, 'aegis', ships);
assert.equal(second.ok, true);
assert.equal(second.cost, 20000);
assert.equal(player.credits, 20000);
assert.equal(player.ore, 700);
assert.equal(player.shipChanges, 2);
assert.equal(player.maxShield, 60);
assert.equal(player.shield, 30);

const poorPlayer = { ...player, hullId: 'aegis', credits: 29999, ore: 700, shipChanges: 2 };
const rejected = rules.switchPlayerShip(poorPlayer, 'repair', ships);
assert.equal(rejected.ok, false, 'insufficient credits must not switch the hull');
assert.equal(poorPlayer.hullId, 'aegis');
assert.equal(poorPlayer.credits, 29999);
assert.equal(poorPlayer.ore, 700);
assert.equal(poorPlayer.shipChanges, 2);

assert.match(server, /'sell', 'repair', 'weapon', 'engine', 'switch-ship'/, 'the authoritative WebSocket action allowlist includes hull switching');
assert.match(server, /switchPlayerShip\(player, payload\.hullId, SHIP_TYPES\)/, 'the server applies hull changes through shared authoritative rules');
assert.match(server, /shipChanges: p\.shipChanges \|\| 0/, 'the cumulative change counter is included in snapshots');
assert.match(html, /id="ship-change-panel"[^>]*data-ui-editable="ship-change"/, 'the desktop switch panel is a draggable HUD element');
assert.match(html, /id="ship-change-mobile-open"[^>]*mobile-ship-change-open/, 'mobile top bar must expose a reliable hangar entry point');
assert.match(html, /id="ship-change-mobile-open"[^>]*data-ui-editable="hangar-button"/, 'the mobile hangar button must be individually editable in the HUD editor');
assert.match(html, /id="ship-change-picker"[^>]*role="dialog"/, 'the switch picker must be independent from the desktop HUD panel');
assert.match(game, /UI_MOBILE_SHIP_CHANGE_MIGRATION_KEY/, 'mobile profile must migrate an old hidden ship-switch panel to visible');
assert.match(game, /UI_MOBILE_SYSTEM_NOTICE_MIGRATION_KEY/, 'mobile profile must restore system notice visibility after the older hidden-notice build');
assert.match(css, /\.game-screen #ship-change-panel \{ display:none !important; \}/, 'the old floating panel must not cover the mobile HUD');
assert.match(css, /mobile-ship-change-open[\s\S]*?display:inline-flex/, 'mobile hangar action must be visible in the in-game top bar');
assert.match(game, /action: 'switch-ship', hullId: pendingShipHullId/, 'the client sends only the selected hull id to the server');
assert.match(game, /function updateShipChangePanel\(/, 'the live HUD displays the progressive credit cost');
assert.match(game, /SHIP_SWITCH_BASE_CREDITS = 10000/, 'client picker uses 10,000 credit base cost');
assert.match(game, /Number\(me\.credits\) >= cost/, 'client picker checks credits rather than ore');
assert.match(server, /Потрачено \$\{switched\.cost\.toLocaleString\('ru-RU'\)\} кр\./, 'server confirmation reports credit payment');
console.log('PASS: authoritative credit pricing for hull switching, upgrade reset, shield ratio, credit validation and HUD action wiring');
