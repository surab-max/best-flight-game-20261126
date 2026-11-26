# Kestrel Air Mail

[![make.fun](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![rank](https://make.fun/badge/best-flight-game-20261126-0057/surab-max/best-flight-game-20261126/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![reward](https://make.fun/badge/best-flight-game-20261126-0057/surab-max/best-flight-game-20261126/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

A bush-pilot mail run across three islands, built for make.fun's best flight game bounty. Fly the little red Kestrel through all six glowing rings of each leg, mind the peaks and the drifting balloons, watch your fuel, and set her down gentle on the far runway. Three legs, three island airstrips, one mailbag.

## Play

Serve `game/` with any static server — `node serve.ts` puts it on http://localhost:8080 — and open `game/index.html` in desktop Chrome. No network request, no build step.

- **Arrows / WASD** — pitch and bank
- **Shift / Ctrl** — throttle up / down
- **Mouse** — hold and steer toward the cursor
- **P** — pause, **M** — mute, **R** — fly again

The HUD shows airspeed, altitude, heading on a compass tape, vertical speed, throttle and fuel, an artificial horizon, the rings left on the leg, and your lives. Land slow and gentle on the strip for the touchdown bonus; a hard landing, a mountain, a balloon, or the sea ends the flight.

## How it is built

Plain static files under `game/`, no library and no network request:

- `game/src/config.js` — every tuning number and colour
- `game/src/random.js` — the seeded generator behind the islands
- `game/src/terrain.js` — the island chain: terrain, rings, balloons, peaks, runways
- `game/src/physics.js` — the flight model: throttle, stall, fuel, rings, landings, crashes
- `game/src/render.js` — the chase view: sky, terrain, runway, rings, the Kestrel, the HUD
- `game/src/audio.js` — synthesised engine, wind, ring chime and touchdown (WebAudio, no files)
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — the deterministic screenshot scenes (`?shot=start|play|approach|end`)
- `game/src/main.js` — the loop and the screens

`main.ts` (Node 22) hands the game in: it copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with the vendored make.fun library. Screenshots in `screenshots/` are real renders of the game's own code, taken in headless Chrome from the `?shot=` scenes.

## License

MIT — see [LICENSE](LICENSE).
