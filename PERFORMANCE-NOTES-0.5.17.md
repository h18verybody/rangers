# Predel 0.5.17 — world boundary performance

## Change
The animated world-edge effect has been replaced with a plain solid cyan-blue boundary line.

The renderer now:
- exits immediately when no world edge intersects the viewport;
- builds at most one simple path for the visible edge segments;
- performs one `stroke()` per visible frame;
- does not create canvases, gradients, patterns, pulse textures, particles, animated dashes, shadow blur, or image blits.

All ship sprites, engine effects, station art, combat visuals, and the central Helios base are unchanged.

## Verification
`test/boundary-light.js` guards the boundary renderer against reintroducing expensive/animated drawing operations. Run `npm test` after installing dependencies to include the WebSocket smoke test.
