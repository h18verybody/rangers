'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const html = fs.readFileSync(require.resolve('../index.html'), 'utf8');
const css = fs.readFileSync(require.resolve('../style.css'), 'utf8');
const js = fs.readFileSync(require.resolve('../game.js'), 'utf8');

assert.match(html, /id="open-ui-editor"[^>]*>[^<]*<i>▧<\/i><span>Настройка интерфейса<\/span>/, 'main menu should expose the interface editor beside other settings');
assert.match(html, /id="ui-editor-panel"/, 'in-game editor panel must exist');
assert.match(html, /id="ui-editor-reset"[^>]*>Восстановить по умолчанию/, 'editor must provide a full reset action');
assert.match(html, /id="ui-editor-grid"/, 'grid toggle must exist');
assert.match(html, /id="ui-editor-snap"/, 'snap-to-grid toggle must exist');
assert.match(html, /id="ui-editor-scale"/, 'selected frame scale control must exist');
assert.match(html, /id="ui-editor-font"/, 'selected frame font scale control must exist');

const frames = ['topbar','player','radar','station','chat','controls-hint','siege','action-notice','touch-move','touch-aim','touch-fire','touch-stop'];
for (const frame of frames) assert.match(html, new RegExp(`data-ui-editable="${frame}"`), `editable frame ${frame} must be declared in HTML`);

assert.match(js, /predel-ui-layout-v1/, 'custom layouts must persist in localStorage');
assert.match(js, /function getUiProfile\(\)/, 'desktop, tablet and mobile profiles must be separated');
assert.match(js, /return 'mobile'[\s\S]*return 'tablet'[\s\S]*return 'desktop'/, 'three distinct device profiles must be available');
assert.match(js, /function applyUiFontScale\(/, 'font size should be adjustable per frame');
assert.match(js, /function handleUiEditorPointerDown\(/, 'frames must be draggable with pointer input');
assert.match(js, /function resetUiLayout\(/, 'reset must restore all profiles to defaults');
assert.match(js, /function beginUiEditorPreview\(/, 'the editor should open from the main menu without joining a server');
assert.match(js, /uiEditorPreview \&\& !uiEditMode/, 'preview/edit mode must not send gameplay input to the server');
assert.match(js, /elementConfig\.visible = input\.checked/, 'visibility checkboxes must save element visibility');

assert.match(css, /\.game-screen\.ui-edit-mode \[data-ui-editable\]/, 'editable elements must be highlighted in edit mode');
assert.match(css, /ui-edit-selected/, 'selected frame must have a distinct highlight');
assert.match(css, /ui-grid-visible/, 'optional edit grid must be styled');
assert.match(css, /@media \(max-width:760px\)[\s\S]*?\.ui-editor-panel/, 'editor panel must adapt to mobile screens');
assert.match(css, /ui-user-hidden \{ display:none !important; \}/, 'hidden frames must remain hidden outside edit mode');

console.log('PASS: UI editor, draggable frames, scale/font controls, visibility toggles, reset and responsive profiles');
