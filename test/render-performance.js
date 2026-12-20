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
if (!game.includes('ship-fast-058.webp') || !game.includes('const MAX_GAMEPLAY_SHIP_TEXTURE_SIDE = 256')) {
  throw new Error('Compact gameplay ship texture cache is not enabled');
}
if (!game.includes('const MAX_QUALITY_SCALE = 1.0')) throw new Error('Canvas backing scale must stay capped at 1x');
if (!game.includes('frameMsAverage > 18.8')) throw new Error('Adaptive canvas quality should react to sustained GPU-bound frames near 52 FPS');
if (!game.includes('qualityScale - .04')) throw new Error('Adaptive canvas quality should make a controlled small downscale step');
if (!game.includes('1024 / Math.max(canvasW, canvasH)')) throw new Error('Vignette backing store must be capped at 1024px');
if (!game.includes('pruneAsteroidSpriteCache(fresh.asteroids)')) throw new Error('Asteroid sprite cache must prune removed entities');
console.log('PASS: cached world boundary, lightweight safe zone, compact ship/base textures, 1x canvas cap and bounded asteroid cache');
