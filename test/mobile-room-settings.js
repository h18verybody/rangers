'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const modalStart = html.indexOf('id="settings-modal"');
const modalEnd = html.indexOf('id="controls-modal"', modalStart);
const modal = html.slice(modalStart, modalEnd);
assert.ok(modal.includes('id="apply-settings"'), 'room settings must retain Save button');
assert.ok(modal.includes('id="reset-settings"'), 'room settings must retain Reset button');
assert.ok(modal.indexOf('id="apply-settings"') < modal.indexOf('id="settings-saved"'), 'status must follow the action footer');
assert.match(css, /#settings-modal \.settings-card \{[\s\S]*?zoom: 1 !important;[\s\S]*?max-height: calc\(100dvh/,
  'room settings modal must fit the actual phone viewport without 1.25 zoom');
assert.match(css, /#settings-modal \.settings-actions \{[\s\S]*?position: sticky;[\s\S]*?bottom: -12px/,
  'Save and Reset controls must stay reachable while the settings body scrolls');
assert.match(css, /#settings-modal \.settings-actions button \{[\s\S]*?min-width: 0;[\s\S]*?flex: 1 1 0/,
  'buttons must fit narrow phone widths');
console.log('PASS: room settings Save/Reset controls remain reachable on phone screens');
