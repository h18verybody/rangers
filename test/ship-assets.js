'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assets = ['ship-fast-057.webp', 'ship-aegis-057.webp', 'ship-repair-057.webp', 'ship-myoplasma-057.webp', 'ship-pigamar-057.webp'];
for (const name of assets) {
  const file = path.join(__dirname, '..', name);
  if (!fs.existsSync(file)) throw new Error(`Missing ship art: ${name}`);
  const data = fs.readFileSync(file);
  if (data.length < 20 || data.subarray(0, 4).toString('ascii') !== 'RIFF' || data.subarray(8, 12).toString('ascii') !== 'WEBP') {
    throw new Error(`Invalid WebP asset: ${name}`);
  }
  if (data.length > 350 * 1024) throw new Error(`Ship asset is unexpectedly large: ${name} (${data.length} bytes)`);
  console.log(`PASS: ${name} (${Math.round(data.length / 1024)} KiB)`);
}
