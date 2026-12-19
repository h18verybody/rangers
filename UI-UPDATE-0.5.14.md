# ПРЕДЕЛ 0.5.14 — Main menu background and in-flight HUD

## Main menu
- Removed the base preview canvas and shield ring behind the selected ship.
- Added the supplied purple-space image as a dedicated menu background (`menu-purple-space.webp`). The in-game space background is unchanged.
- Removed the navigation section title from the left navigation column.
- Flight controls and station purchases now show one action per line. Labels are generated from saved key bindings, so remapped controls remain reflected in the menu.
- Reduced the selected ship description font size by 20% at desktop, tablet and phone breakpoints.

## In-flight HUD
- Increased the ship status card by 30% on desktop; tablet and phone layouts use smaller responsive scale factors to preserve playable space.
- Increased the radar card and canvas dimensions by 30% on desktop. The radar backing store is now 247×195 instead of 190×150, avoiding simple CSS stretching.

## Tests
- Added `test/menu-background-hud.js` to check menu DOM, background asset, removal of base preview, line-by-line control summaries, menu description sizing, HUD scale and radar backing dimensions.
- `npm run check` and the local non-WebSocket tests pass. Run `npm install` and `npm test` on the build host to include the WebSocket smoke test.
