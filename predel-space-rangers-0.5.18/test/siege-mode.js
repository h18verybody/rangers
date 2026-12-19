'use strict';
const assert = require('node:assert/strict');
const S = require('../siege-rules.js');

assert.equal(S.TOTAL_SIEGE_WAVES, 15, 'Осада должна состоять из 15 волн');
assert.equal(S.waveSpawnCount(1), 10);
assert.equal(S.waveSpawnCount(15), 38);
for (let wave = 1; wave <= 15; wave++) {
  assert.ok(S.waveSpawnCount(wave) > 0);
  assert.ok(S.waveSpawnIntervalMs(wave) >= 520);
  assert.ok(S.waveSpawnIntervalMs(wave) <= 1150);
  if (wave > 1) {
    assert.ok(S.waveSpawnCount(wave) > S.waveSpawnCount(wave - 1), 'Число врагов должно расти');
    assert.ok(S.waveSpawnIntervalMs(wave) <= S.waveSpawnIntervalMs(wave - 1), 'Интервал спавна не должен расти');
  }
}
assert.equal(S.maxActiveEnemies(1), 8);
assert.equal(S.maxActiveEnemies(8), 20);
assert.ok(S.normalEnemyStats(15, 'raider', 0).hp > S.normalEnemyStats(1, 'raider', 0).hp);
assert.ok(S.normalEnemyStats(15, 'scout', 0).speed > S.normalEnemyStats(1, 'scout', 0).speed);
assert.ok(S.bossStats(4).hp > S.bossStats(1).hp, 'Босс масштабируется под размер экипажа');
assert.ok(S.bossStats(1, 50).hp > S.bossStats(1, 0).hp, 'Настройка HP мобов действует на босса');
assert.ok(S.baseDamage('boss', 15) > S.baseDamage('scout', 1));
console.log('OK: siege mode rules, 15 waves, scaling, boss and base damage');
