'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const css = fs.readFileSync(require.resolve('../style.css'), 'utf8');
const js = fs.readFileSync(require.resolve('../game.js'), 'utf8');

const editorNoticeRule = css.match(/\.game-screen\.ui-edit-mode #action-notice\s*\{([^}]*)\}/);
assert.ok(editorNoticeRule, 'editor notice visibility rule must exist');
assert.doesNotMatch(editorNoticeRule[1], /transform\s*:/, 'edit mode must not force a transform that conflicts with stored x/y');
assert.match(js, /element\.style\.transform = 'none'/, 'saved element positions must use the same top-left anchor in edit and live mode');
assert.match(css, /\.action-notice\.show\s*\{[^}]*transform:translate\(-50%,-50%\)/, 'the untouched default notice must remain centered before the user moves it');

const referenceLayout = css.slice(css.indexOf('0.5.24 — shared default HUD layout'), css.length);
assert.match(referenceLayout, /\.top-bar\s*\{[^}]*width: min\(955px/);
assert.match(referenceLayout, /\.hud-left\s*\{[^}]*top: calc\(58px/);
assert.match(referenceLayout, /\.hud-right\s*\{[^}]*width: min\(265px/);
assert.match(referenceLayout, /\.station-panel\s*\{[^}]*width: min\(690px/);
assert.match(referenceLayout, /\.bottom-right\s*\{[^}]*width: min\(330px/);

console.log('PASS: system notification retains the same top-left position in editor and live HUD; reference default HUD profile exists');
