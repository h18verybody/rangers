# 0.5.11 — Blank game after entering room

## Root cause

`index.html` no longer contains `id="wave-tag"` after the HUD redesign, but `renderHud()` still executed:

```js
$('wave-tag').textContent = `ВОЛНА ${state.wave}`;
```

`getElementById()` therefore returned `null`; assigning `textContent` threw before the rest of the HUD could finish rendering. The exception occurred on the first WebSocket state update and left the game view blank.

## Fix

Removed the obsolete DOM write. Wave data remains in the server state; only the deleted visual badge was referenced.

## Regression tests

Added `test/dom-contract.js`:
- detects duplicate HTML IDs;
- checks that all required literal DOM IDs referenced by `game.js` exist in `index.html`;
- asserts that the removed `wave-tag` is not a required reference;
- checks critical HUD nodes needed by the first realtime frame.

Run `npm test` and `npm run check`.
