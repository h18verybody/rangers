'use strict';
const fs = require('node:fs');
const path = require('node:path');
const game = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');
const start = game.indexOf('function drawWorldBoundary(');
const end = game.indexOf('\nfunction drawShip(', start);
if (start < 0 || end < 0) throw new Error('World boundary renderer not found');
const body = game.slice(start, end).replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
const forbidden = ['createPattern(', 'createLinearGradient(', 'createRadialGradient(', 'drawImage(', 'shadowBlur', 'setLineDash(', 'Math.sin(', 'requestAnimationFrame', 'for (', 'while ('];
for (const token of forbidden) {
  if (body.includes(token)) throw new Error(`Boundary renderer contains expensive or animated operation: ${token}`);
}
if ((body.match(/ctx\.stroke\(\)/g) || []).length !== 1) throw new Error('Boundary must use exactly one stroke call');
if (!body.includes("ctx.strokeStyle = '#55caff'")) throw new Error('Static blue perimeter color is missing');
if (!game.includes('drawWorldBoundary(camera);')) throw new Error('Static boundary is not called by the render loop');
console.log('PASS: static blue perimeter uses one path/stroke and no animation, gradients, patterns, or image blits');
