# Skyline Ridge II: Archipelago Courier

[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/Alcyone-9/best-flight-game-20261126-0057-v2/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/Alcyone-9/best-flight-game-20261126-0057-v2/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Competition](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A complete arcade flight game for the make.fun bounty **"Make the best flight game"** (`best-flight-game-20261126-0057`). Fly a courier mail plane across a procedural archipelago — sand beaches, forest, a carved canyon, two outlying islands and one home runway.

## How to play

Serve the game locally (no build step, no network requests at runtime):

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` through any static file server.

**Controls:** W/S throttle · Arrow keys pitch / roll · A/D or Q/E rudder · hold mouse to steer (V toggles mouse steering) · C camera (chase / cockpit) · M mute · P pause · R restart.

## Missions

1. **Ring Run** — 8 rings against the clock; each ring +100 points and +8 seconds. Full throttle the whole way will empty the tank.
2. **Island Hop** — checkpoint rings over the East and West islands, then a smooth landing back on the home runway (landing bonus for low vertical speed and good alignment).
3. **Canyon Run** — thread 5 low gates through the valley below 90 m. Every second above the ceiling costs score; more than 8 seconds fails the mission.
4. **Free Flight** — no timer, no score target. Explore and practise takeoffs and landings.

## Flight model

Arcade model on a fixed 120 Hz timestep: throttle, pitch, roll and rudder with speed-dependent control authority. Stall speed is 24 m/s — below it the nose drops hard, the airframe buffets and the stall alarm sounds, and full up-elevator cannot hold the nose up. Takeoff is only possible above 27 m/s. Fuel is a real constraint (empty tank = glide), damage grows on hard landings and collisions, and 100% damage destroys the aircraft. Landings only count as smooth on the runway; touching down anywhere else says so plainly.

## Presentation

- Procedural archipelago from a single seed: main island with peaks, two small islands, beach, forest with varied trees, river, canyon, animated sea, gradient sky with sun and puffy clouds.
- The plane is assembled from Three.js primitives — fuselage, wings, tail, fin, a spinning propeller, moving ailerons/elevator/rudder, navigation lights — plus a modelled cockpit panel with live 3D gauges.
- HUD (Canvas 2D): speed and altitude tapes, heading strip, artificial horizon with pitch ladder, flight path marker, fuel and hull gauges, G-meter, timer, score, ring counter and an edge arrow pointing at the next ring.
- Game feel: trauma-based camera shake, speed FOV, ring particle bursts, hitstop on ring passes, speed lines, and fully synthesised WebAudio (engine drone, wind rush, stall alarm, chimes). Mute (M) works in every state.

## Tech

Three.js 0.149.0 (vendored under `game/vendor/`, no CDN), vanilla JavaScript, static files only. Simulation (flight model, missions, scoring) is separated from rendering so it can be tested without a browser.

Screenshots are posed with `?shot=cover|cockpit|ring|win` — each pose flies the real rules forward with an autopilot, so every frame (including the win screen's score, time and fuel) comes from the mission rules themselves.

## License

MIT — Copyright (c) 2026 make.fun. See [LICENSE](LICENSE).
