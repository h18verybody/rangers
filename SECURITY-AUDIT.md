# PREDEL Space Rangers — security review

**Reviewed build:** 0.5.4 (source-level review, 2026-12-16)  
**Scope:** `server.js`, `game.js`, `index.html`, static-file handling, HTTP join flow, WebSocket transport, package/runtime configuration.

This is a focused source-code review, not a penetration test, infrastructure audit, or guarantee that no vulnerabilities exist. Reverse-proxy, host firewall, Docker daemon, DNS and provider-level controls must be reviewed separately.

## Findings in the previous 0.5.2 HTTP-polling build

| Finding | Severity | Status in 0.5.4 |
|---|---|---|
| Malformed percent-encoding in a static URL could throw from `decodeURIComponent` outside a local handler and potentially terminate the Node process under unhandled-rejection behavior. | High availability risk | Fixed: malformed paths return HTTP 400. |
| Join endpoint accepted JSON-looking request bodies without requiring `Content-Type: application/json`, making unwanted cross-origin room creation easier to attempt through browser-compatible requests. | Medium | Fixed: join requires `application/json`, valid JSON object, and an 8 KiB body limit. There is still no rate limit. |
| Static pages lacked a Content-Security-Policy and clickjacking/referrer-related response headers. | Medium | Partially fixed: CSP, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `nosniff` and CORP headers are now sent. Inline styles remain allowed for the current UI. |
| Player IDs were shorter bearer credentials (64 bits in the reviewed implementation). | Medium | Improved: IDs are now 128-bit cryptographically random values. They remain bearer session credentials, not account authentication. |
| Game state and player session IDs were transported over plain HTTP when the server was exposed directly. | High on untrusted networks | Not solved by the application itself: use HTTPS/WSS at a reverse proxy. |
| HTTP polling exposed multiple state/action endpoints and repeated full room-state requests. | Security/performance exposure | Replaced: gameplay uses authenticated WebSocket messages; only `/api/join` and `/api/health` remain as HTTP API routes. |

## Current residual risks (deliberately deferred)

### 1. No TLS when exposed directly — High

A direct deployment at `http://PUBLIC_IP:8080` sends the join response and WebSocket traffic without transport encryption. A network attacker may observe or alter game traffic and steal a player's 128-bit bearer session ID. Deploy behind HTTPS and ensure the WebSocket is upgraded to WSS. Do not expose the container's plain HTTP port publicly when a TLS reverse proxy is available.

### 2. No rate limits for room creation, connections or messages — High availability risk

`POST /api/join` has a global active-room cap, and each room/player/bullet count is bounded, but there is no per-IP or per-session rate limit. WebSocket connections and valid message rates are also not capped per IP/session. A hostile client may occupy room slots, create many handshakes, or flood chat/input/action processing. This is an intentional deferral requested for this release.

### 3. Player ID is a bearer token — Medium

The 128-bit token is random and not placed in the WebSocket URL; the browser sends it in the first `hello` message. Anyone who obtains it while the game is running can impersonate that pilot until the room/player session ends. There are no user accounts, passwords, refresh tokens, or durable identity records. TLS and same-origin policy reduce exposure but do not replace account/session management.

### 4. Short room code is an invitation — Low/Medium

A five-character room code is designed to be shared with friends. Anyone who learns or guesses it can attempt to join while a slot is free. Rate limiting and optional invite controls are not implemented yet.

### 5. No durable saves — By design

Room state, credits, ship upgrades and progress are stored in server RAM. A restart loses active rooms. Database persistence and account ownership were explicitly deferred.

### 6. Public health endpoint — Low

`GET /api/health` returns the number of active rooms and WebSocket clients for container health monitoring. This reveals limited operational information but no player names, room codes or game state.

## Checks performed

- Client chat is rendered as text rather than injected HTML; player names used in generated menu markup are HTML-escaped.
- Server validates hull IDs against a fixed table, clamps settings and aim angle, allow-lists station actions, limits chat length, validates JSON types and rejects binary WebSocket messages.
- Server remains authoritative for movement, hits, health, rewards, credits, upgrades and room simulation. The client sends input intent only.
- Static path resolution is constrained to the project root; malformed percent-encoding is caught.
- WebSocket rejects missing/foreign Origins, requires a `hello` with an existing room/player pair, has an 8-second authentication timeout, an 8 KiB payload cap, disabled per-message compression, heartbeat, and a slow-consumer buffer cutoff.
- No obvious SQL injection, command injection, dynamic `eval`/`Function`, server-side file upload, or unauthenticated direct state mutation route was found in the reviewed source.

## WebSocket protocol in 0.5.4

- HTTP `POST /api/join`: creates a room/pilot and returns a random session ID.
- WebSocket `/ws`: browser connects from the same origin and sends `{ type: "hello", room, player }`.
- Client-to-server messages: `input`, `action`, `chat`, `leave`.
- Server-to-client messages: `state`, `action_result`, `chat_sent`, `error`, `left`.
- Server simulation: 30 Hz; state broadcast: about 12.5 Hz.
- Old HTTP polling routes such as `/api/sync` and `/api/state` are removed. Client and server must be deployed from the same build.

## Recommended next security phase (not included in this release)

1. HTTPS/WSS reverse proxy and strict trusted-proxy configuration.
2. Rate limits for `/api/join`, WebSocket handshakes, chat and message types.
3. Global connection/room quotas and abuse monitoring.
4. Account-backed sessions with expiry/revocation if persistent player identities are introduced.
5. Automated dependency scanning, lockfile-based installs, external DAST and a controlled penetration test.
