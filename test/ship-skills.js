 'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const rules = require('../game-rules.js');
const ships = require('../ships.js');
const server = fs.readFileSync(require.resolve('../server.js'), 'utf8');

for (const id of ['fast', 'aegis', 'repair', 'myoplasma', 'pigamar']) {
  assert.ok(ships[id].skillName && ships[id].skillDescription, `${id} must have a named passive skill`);
}
assert.equal(rules.shipFireDelayMultiplier(ships.fast, 220, 340), 1, 'interceptor has no rate buff below its movement threshold');
assert.equal(rules.shipFireDelayMultiplier(ships.fast, 240, 340), 0.9, 'interceptor receives its 10% rapid-fire buff above 65% speed');
assert.equal(rules.incomingProjectileDamage({ shield: 20 }, ships.aegis, 10), 9, 'Aegis mitigates incoming damage while shield is active');
assert.equal(rules.incomingProjectileDamage({ shield: 0 }, ships.aegis, 10), 10, 'Aegis mitigation ends when shield is depleted');
assert.equal(rules.plasmaChainDamage(ships.myoplasma, 2, 2), 0, 'plasma chain is locked below weapon tier 3');
assert.equal(rules.plasmaChainDamage(ships.myoplasma, 3, 2), 0.7, 'plasma chain deals 35% to one secondary enemy');
assert.equal(ships.repair.stats.allyRepairRate, 0.5, 'repair frigate has a bounded non-stacking ally repair rate');
assert.equal(ships.fast.stats.speed, 1.18, 'interceptor retains its 18% speed advantage');
assert.equal(ships.aegis.stats.maxShield, 60, 'Aegis receives a larger shield pool');
assert.equal(ships.repair.stats.repairRate, 0.65, 'repair frigate keeps its self-repair passive');
assert.equal(ships.myoplasma.stats.weaponDamage, 1.25, 'assault hull has a 25% primary weapon bonus');
assert.equal(ships.pigamar.stats.missileDamage, 2, 'Pigamar keeps original missile damage');
assert.equal(ships.pigamar.stats.missileRange, 900, 'Pigamar has improved missile acquisition range');
assert.equal(ships.fast.stats.thrust, 1.12, 'interceptor has the described 12% acceleration bonus');
assert.equal(ships.aegis.stats.speed, 0.91, 'Aegis has the described 9% speed penalty');
assert.equal(ships.aegis.stats.thrust, 0.94, 'Aegis has the described 6% thrust penalty');
assert.equal(ships.repair.stats.speed, 0.98, 'repair frigate has the described 2% speed penalty');
assert.equal(ships.myoplasma.stats.speed, 0.98, 'assault hull has the described 2% speed penalty');
assert.equal(ships.myoplasma.stats.fireDelay, 0.96, 'assault hull has the described 4% faster shot interval');
assert.equal(ships.pigamar.stats.speed, 0.94, 'missile carrier has the described 6% speed penalty');
assert.equal(ships.pigamar.stats.thrust, 0.96, 'missile carrier has the described 4% thrust penalty');
assert.equal(ships.pigamar.stats.fireDelay, 2.25, 'missile carrier has the described longer reload interval');
for (const id of ['fast','aegis','repair','myoplasma','pigamar']) {
  assert.ok(ships[id].bonus.length > 10 && ships[id].skillDescription.length > 30, `${id} must have visible and detailed mechanic descriptions`);
}
assert.match(ships.pigamar.skillDescription, /×2,25/, 'Pigamar description discloses the slow missile reload');
assert.match(ships.fast.skillDescription, /\+12% тяги/, 'interceptor description discloses thrust');
assert.match(ships.aegis.skillDescription, /−9% скорость, −6% тяга/, 'Aegis description discloses mobility trade-offs');
assert.match(ships.repair.skillDescription, /без задержки/, 'repair description distinguishes immediate ally support from delayed self-repair');
assert.match(ships.myoplasma.skillDescription, /×0,96/, 'assault description discloses its fire-delay modifier');
const mainTier = [0, 1, 1.15, 1.3, 1.55, 2.0];
const sideTier = [0, 0, 0, 0.30, 0.60, 1.0];
assert.ok(mainTier[2] < mainTier[3] && mainTier[3] < mainTier[4] && mainTier[4] < mainTier[5], 'regular weapon tiers increase smoothly');
assert.equal(mainTier[5] + sideTier[5] * 2, 4, 'regular weapon tier 5 retains four total damage per volley');
assert.match(server, /const regularMainDamage = \[0, 1, 1\.15, 1\.3, 1\.55, 2\.0\]/, 'server uses the tested main weapon damage progression');
assert.match(server, /const sideTierDamage = \[0, 0, 0, 0\.30, 0\.60, 1\.0\]/, 'server uses the tested side weapon damage progression');
assert.match(server, /const missileCount = isMissile \? p\.weaponLevel : 1/, 'Pigamar adds one missile per weapon tier up to five');
assert.match(server, /const homingRange = Number\(b\.homingRange\) \|\| 780/, 'missiles use their hull-provided acquisition range');
assert.match(server, /supportedRepairRates\.set\(ally\.id, Math\.max/, 'ally repair chooses the strongest nearby support field instead of stacking');
console.log('PASS: all five hulls have defined, server-enforced specializations and bounded damage skills');
