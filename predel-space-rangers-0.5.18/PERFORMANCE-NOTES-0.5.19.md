# Performance notes — 0.5.19

- Static asteroid coordinates are delta-sent per WebSocket session, keyed by `asteroidVersion`; clients retain the previous array until it changes.
- World-state snapshots are skipped while a socket send buffer exceeds 96 KiB, avoiding a backlog of obsolete positions. The existing 512 KiB hard slow-client limit remains.
- The 30 Hz simulation, 12.5 Hz state cadence and 12.5 Hz input cadence are intentionally preserved to avoid trading away control responsiveness.
- Application RTT is sampled every 5 seconds and shown as `MS` in the top bar.
- `/api/health` exposes `eventLoopP95Ms` and `eventLoopMeanMs` for server-side event-loop diagnostics. These values help distinguish server stalls from network path latency.
- Explosions are client-side cosmetic particles, capped at 24 active effects and 760 ms lifetime; no explosion particle data is sent over the network.

The new static-world delta and queue guard reduce repeated payload and stale queued state. Real-world ping still depends on host CPU, geographic routing, reverse-proxy/WebSocket buffering and client connectivity; measure the displayed RTT and health endpoint under real player load before drawing conclusions.
