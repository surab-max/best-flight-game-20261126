# Kestrel Air Mail — build report

## What the game is

**Kestrel Air Mail** is an original bush-pilot mail run across three islands
(Tawiri → Moa → Kestrel Cay). The pilot flies a little red mail plane in
chase view over a pseudo-3D island chain: rolling terrain with sea channels,
snow-capped peaks, drifting hot-air balloons, and a runway at each end. Each
leg has six glowing rings on the mail route; flying through a ring scores
150, a gentle touchdown scores a landing bonus plus a time bonus, and fuel
burns with the throttle, so a sortie is a decision. Three lives; a crash
respawns at the last ring (or the final-approach fix, once all rings are
flown), with a short grace period. Stall, low fuel, missed rings, overshoot
and missed approach are all modelled.

## How to play

Serve `game/` with any static server (`node serve.ts` → http://localhost:8080)
and open `game/index.html` in desktop Chrome. No network request, no build.

- **Arrows / WASD** — pitch and bank (bank turns the nose)
- **Shift / Ctrl** — throttle up / down
- **Mouse** — hold to steer toward the cursor
- **P** — pause, **M** — mute, **R** — fly again

HUD: airspeed (knots), altitude (feet), heading on a compass tape, vertical
speed, throttle and fuel bars, artificial horizon, score, leg, rings, lives,
and next-ring distance. `?shot=start|play|approach|end&seed=1` renders the
four deterministic screenshot scenes (see `game/src/shots.js`).

## Files

- `game/src/config.js` — tuning numbers and palette
- `game/src/random.js` — seeded generator (mulberry32)
- `game/src/terrain.js` — island chain: terrain, rings, balloons, peaks, runways
- `game/src/physics.js` — flight model: throttle, stall, fuel, rings, landings, crashes
- `game/src/render.js` — chase view: sky, terrain mesh, runway, rings, the Kestrel, HUD
- `game/src/audio.js` — synthesised engine, wind, ring chime, touchdown (WebAudio, no files)
- `game/src/input.js` — keyboard and mouse
- `game/src/shots.js` — deterministic screenshot scenes with an autopilot
- `game/src/main.js` — the loop and the screens
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `vendor/makefun-game.ts` — kit copy, unchanged (sha256 dc67187521b24025ff952f8c231485a6eb92d6d71d29edd2a08154ffb4376129)
- `shots.json` — the four screenshot scenes; `screenshots/` — real renders of this code
- `.makefun/owner.json` — wallet `EwWLhW3nYnhZJuMxv14gY3CwaWYsiEfNdvQoWHCG2PAV`

## Checks run

- `node --check` on every `game/src/*.js` — all parse.
- Headless Chrome (Puppeteer) screenshot run: all four `?shot=` scenes render,
  `window.__shotReady` fires, **zero console errors, zero network requests**
  (40 requests, all local).
- Node autopilot simulation of all three legs (seeds as played): leg 1
  6/6 rings, touchdown z=5221, score 1761, 3 lives; leg 2 5/6 rings (one
  dodged around a balloon), score 1615, 3 lives; leg 3 6/6 rings, score
  1765, 3 lives. Fuel 68 on each landing.
- Interactive browser play-test: takeoff, climb to 283 m, dive, pause/resume —
  no errors. Keyboard-only driver completed leg 1 end to end in the real
  loop (score 1977, 3 lives), then Enter → leg 2 briefing (score carried,
  fuel refilled) → Enter → flying leg 2.
- `main.ts` run twice (`MAKEFUN_OUTPUT_DIR=/tmp/out1` and `/tmp/out2`) —
  **byte-identical output** (dossier 501,559 bytes, under the 1.5 MiB cap).
- Screenshots: 4 JPEGs, 1280×720, 73–90 KiB each (cap 256 KiB).
- No `http:`/`https:` references anywhere under `game/`; every file the game
  loads is under `game/` or a `data:` URI (favicon).

## Bugs found and fixed during testing

- Missing `RUNWAY_LENGTH` import in `physics.js` (only the play/approach/end
  scenes step the sim, so the start scene hid it).
- Bank term sign error: lateral velocity pushed against the turn; the
  autopilot fought itself into the corridor edge.
- Peaks could sit on the route centreline and rings/balloons below terrain;
  peaks moved off-corridor, rings/balloons placed above the ground they fly over.
- Autopilot bank controller oscillated and missed rings; replaced with a
  heading loop. Rings flown past are now marked missed instead of targeted forever.
- Flare target sat above the touchdown height, so the plane floated past the
  runway; flare now targets below touchdown height, and the far runway has a
  60 m flat overrun that counts for landing.
- Approach corridor graded to runway level for the last 300 m (was 6 m while
  the strip is 2 m — touchdowns landed 100 m short).
- Balloon dodge added after leg 2's balloon sat 40 m past ring 5 on the line;
  plus a 2.5 s post-respawn grace.
- Compass-tape cardinal labels never rendered at headings other than 0°
  (label condition required an exact multiple of 45°); labels are now placed
  by computed offset. Title panel hid the plane; title layout restructured.

## Deploy key

Public key (`.pub` line):

```
ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIIruGr7mRJas+wkOCL6YPZSJE0yiscyBckfDEMzWXyu9 makefun-flight26
```

Fingerprint: `SHA256:7f4fZ6Y/UnQ86euexh8uCxuqbqLPxNC35OOUvOJv+3c` (ED25519 256).
Private key at `~/.ssh/id_ed25519_flight26` (never printed, never committed).
Push via the proxy wrapper (direct SSH port 22 is blocked on this VM):

```
GIT_SSH_COMMAND="ssh -i ~/.ssh/id_ed25519_flight26 -o StrictHostKeyChecking=accept-new -o ProxyCommand='/home/hatch/workspace/makefun/ssh-github-proxy.sh %h %p'"
```

Remote: `ssh://git@ssh.github.com:443/surab-max/best-flight-game-20261126.git`

## Commit

- Game: `2d31701432d60b4579bc2c01ebfee2bd26c2c539`
- This report added: `7fa97895ed3deae30a94878aff9fe2f5c6b01a20`
- Submit the repo HEAD at push time (see the handoff for the exact hash).

## Status

Build complete, validated, committed locally. Waiting for the parent to
create the repo and add the deploy key (REPO_READY), then push, then
ABOUT_READY, then bundle transcripts and submit.
