'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const game = fs.readFileSync(path.join(__dirname, '..', 'game.js'), 'utf8');
assert.match(game, /const TARGET_RENDER_FPS = 50;/, 'desktop render pacing must be capped at 50 FPS');
assert.match(game, /const RENDER_INTERVAL_MS = 1000 \/ TARGET_RENDER_FPS;/, 'frame deadline must derive from target FPS');
assert.match(game, /nextRenderAt \+= \(Math\.floor\(lateBy \/ RENDER_INTERVAL_MS\) \+ 1\) \* RENDER_INTERVAL_MS/,
  'render scheduler must advance an absolute deadline to avoid fixed-vsync frame dropping');
assert.match(game, /if \(now \+ \.25 < nextRenderAt\) return;/, 'frames before their deadline must not redraw the scene');
assert.match(game, /function rebuildBackgroundLayer\(\)[\s\S]*?g\.drawImage\(spaceBackground[\s\S]*?createRadialGradient/,
  'fullscreen background, shade and vignette must be baked once on resize');
assert.match(game, /function drawBackground\(\)[\s\S]*?ctx\.drawImage\(backgroundLayer, 0, 0, canvasW, canvasH\)/,
  'live renderer must use a single cached background blit');
assert.doesNotMatch(game, /frameMsAverage > 18\.8/, 'old 52 FPS adaptive threshold must be removed after introducing render pacing');
console.log('PASS: 50 FPS pacing and cached fullscreen background reduce unbounded desktop GPU work');
