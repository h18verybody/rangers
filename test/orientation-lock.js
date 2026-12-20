'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'orientation-lock.js'), 'utf8');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
const server = fs.readFileSync(path.join(root, 'server.js'), 'utf8');

assert.match(html, /rel="manifest" href="manifest\.webmanifest"/);
assert.match(html, /id="orientation-guard"/);
assert.match(html, /id="orientation-lock-button"/);
assert.match(html, /script src="orientation-lock\.js"/);
assert.equal(manifest.orientation, 'landscape');
assert.equal(manifest.display, 'standalone');
assert.ok(fs.statSync(path.join(root, 'pwa-icon-192.png')).size > 0);
assert.ok(fs.statSync(path.join(root, 'pwa-icon-512.png')).size > 0);
assert.match(server, /application\/manifest\+json/);
assert.match(js, /screen\.orientation\.lock\('landscape'\)/);
assert.match(js, /requestFullscreen/);
assert.match(js, /phone-portrait-blocked/);
assert.match(css, /orientation:\s*portrait/);
assert.match(css, /#orientation-guard\s*\{/);
assert.match(css, /body\s*>\s*:\s*not\(#orientation-guard\)/);

console.log('PASS: mobile portrait is blocked, landscape lock is requested, PWA manifest declares landscape');
