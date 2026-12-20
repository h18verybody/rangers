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

const frames = ['topbar','player','radar','station','chat','controls-hint','siege','action-notice','toast','ship-change','touch-move','touch-aim','touch-fire','touch-stop'];
for (const frame of frames) assert.match(html, new RegExp(`data-ui-editable="${frame}"`), `editable frame ${frame} must be declared in HTML`);

assert.match(js, /predel-ui-layout-v1/, 'custom layouts must persist in localStorage');
assert.match(js, /function getUiProfile\(\)/, 'desktop, tablet and mobile profiles must be separated');
assert.match(js, /return 'mobile'[\s\S]*return 'tablet'[\s\S]*return 'desktop'/, 'three distinct device profiles must be available');
assert.match(js, /function applyUiFontScale\(/, 'font size should be adjustable per frame');
assert.match(js, /function handleUiEditorPointerDown\(/, 'frames must be draggable with pointer input');
assert.match(js, /const UI_EDITOR_CATEGORIES = \[/, 'HUD elements must be organized into separate categories');
assert.match(js, /'chat', 'ЧАТ'/, 'chat must have a dedicated editor category');
assert.match(js, /'notifications', 'УВЕДОМЛЕНИЯ'/, 'notifications must have a dedicated editor category');
assert.match(js, /'toast', 'Всплывающие уведомления', 'notifications'/, 'toast notifications must be independently editable');
assert.match(js, /itemDescription/, 'each editable item should expose a human-readable description');
assert.match(js, /function handleUiEditorPanelPointerDown\(/, 'the editor window must be draggable by its header');
assert.match(js, /function moveUiEditorPanel\(/, 'editor window dragging must update its position');
assert.match(js, /profile\.editorPosition = \{ x:/, 'editor window position must be persisted per device profile');
assert.match(js, /function setSelectedUiPositionPixels\(/, 'the editor must support exact pixel-level positioning');
assert.match(html, /id="ui-editor-x"/, 'the editor must expose an X position input');
assert.match(html, /id="ui-editor-y"/, 'the editor must expose a Y position input');
assert.match(js, /function resetUiLayout\(/, 'reset must restore all profiles to defaults');
assert.match(js, /function beginUiEditorPreview\(/, 'the editor should open from the main menu without joining a server');
assert.match(js, /uiEditorPreview \&\& !uiEditMode/, 'preview/edit mode must not send gameplay input to the server');
assert.match(js, /elementConfig\.visible = input\.checked/, 'visibility checkboxes must save element visibility');

assert.match(css, /\.game-screen\.ui-edit-mode \[data-ui-editable\]/, 'editable elements must be highlighted in edit mode');
assert.match(css, /#toast\.ui-editor-sample[^}]*visibility:visible !important/, 'toast sample must remain visible during direct HUD editing');
assert.match(css, /#action-notice\.ui-editor-sample[^}]*visibility:visible !important/, 'system notice sample must remain visible during direct HUD editing');
assert.match(css, /#toast\.ui-editor-sample[^}]*z-index:110 !important/, 'toast sample must stay above the editor panel so it can be clicked');
assert.match(css, /#action-notice\.ui-editor-sample[^}]*z-index:110 !important/, 'system notice sample must stay above the editor panel so it can be clicked');
assert.doesNotMatch(css, /\.game-screen\.ui-edit-mode #action-notice\s*\{[^}]*transform:[^}]*!important/, 'editor CSS must not override the saved system-notice position');
assert.match(html, /Нажми прямо на любое уведомление в игровом окне/, 'editor instructions should explain direct notification selection');
assert.match(css, /ui-edit-selected/, 'selected frame must have a distinct highlight');
assert.match(css, /ui-grid-visible/, 'optional edit grid must be styled');
assert.match(css, /@media \(max-width:760px\)[\s\S]*?\.ui-editor-panel/, 'editor panel must adapt to mobile screens');
assert.match(css, /ui-user-hidden \{ display:none !important; \}/, 'hidden frames must remain hidden outside edit mode');
assert.match(css, /ui-editor-header[^}]*cursor:grab[^}]*touch-action:none/, 'editor header must advertise mouse and touch dragging');
assert.match(css, /\.ui-editor-category/, 'category groups must have dedicated editor styling');

assert.match(css, /0\.5\.24 — shared default HUD layout aligned with the supplied in-game reference/, 'all users should receive the screenshot-matched default HUD layout');
assert.match(css, /\.station-panel\s*\{[^}]*width: min\(690px/, 'desktop shop should use the compact centered width from the reference layout');
assert.match(css, /\.hud-left \{[^}]*top: calc\(58px/, 'desktop ship panel should align with the upper reference position');
console.log('PASS: categorized HUD editor, clickable notification samples, saved notification position consistency, screenshot-matched default HUD and responsive profiles');
