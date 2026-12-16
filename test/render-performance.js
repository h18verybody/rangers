'use strict';
const fs = require('node:fs');
const path = require('node:path');
const game = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');
function body(name, nextName) {
  const start = game.indexOf(`function ${name}(`);
  if (start < 0) throw new Error(`Missing ${name}`);
  const end = nextName ? game.indexOf(`function ${nextName}(`, start) : game.length;
  if (end < 0) throw new Error(`Missing next function ${nextName}`);
  return game.slice(start, end);
}
const stripComments = (value) => value.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
const boundary = stripComments(body('drawWorldBoundary', 'drawShip'));
for (const expensive of ['shadowBlur', 'createRadialGradient', 'bezierCurveTo', 'setLineDash']) {
  if (boundary.includes(expensive)) throw new Error(`World boundary still uses expensive per-frame operation: ${expensive}`);
}
const safeZone = stripComments(body('drawSafeZone', 'drawStation'));
if (safeZone.includes('createRadialGradient')) throw new Error('Safe zone still creates a full-frame radial gradient');
const bullets = stripComments(body('drawBullet', 'drawRadar'));
if (bullets.includes('createRadialGradient') || bullets.includes('createLinearGradient')) {
  throw new Error('Bullet renderer still creates gradients per bullet per frame');
}
if (!game.includes('ship-fast-058.webp') || game.includes('maxSide = 512')) {
  throw new Error('Full-resolution 0.5.8 ship art is not enabled');
}
console.log('PASS: cached world boundary, lightweight safe zone, cached bullet sprites and full-HD ship sources');
