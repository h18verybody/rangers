'use strict';
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const game = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');
const assets = [
  'ship-fast-058.webp',
  'ship-aegis-058.webp',
  'ship-repair-058.webp',
  'ship-combat-058.webp',
  'ship-pigamar-058.webp'
];
for (const name of assets) {
  const file = path.join(__dirname, '..', name);
  if (!fs.existsSync(file)) throw new Error(`Missing ship art: ${name}`);
  const data = fs.readFileSync(file);
  if (data.length < 20 || data.subarray(0, 4).toString('ascii') !== 'RIFF' || data.subarray(8, 12).toString('ascii') !== 'WEBP') {
    throw new Error(`Invalid WebP asset: ${name}`);
  }
  if (data.length > 350 * 1024) throw new Error(`Ship asset is unexpectedly large: ${name} (${data.length} bytes)`);
  if (!game.includes(name)) throw new Error(`game.js does not reference ${name}`);
  console.log(`PASS: ${name} (${Math.round(data.length / 1024)} KiB)`);
}
if (!html.includes('ship-fast-058.webp')) throw new Error('Main menu still references an old ship asset');
if (!game.includes('const MAX_GAMEPLAY_SHIP_TEXTURE_SIDE = 256')) throw new Error('Gameplay ship textures must be cached at a 256px maximum side');
if (!game.includes('buildShipGameplayTexture(hullId, image)')) throw new Error('Gameplay texture cache builder is missing');
console.log('PASS: original ship assets remain available for the hangar; compact 256px copies are used in live gameplay');
