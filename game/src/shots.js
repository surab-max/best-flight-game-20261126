// The screenshot scenes behind ?shot=start|play|approach|end. Each one plays
// the real rules forward from a fresh leg for a fixed number of steps, steered
// by a simple autopilot (aim for the next ring, ease off near the runway), so
// the frame is what a short game really looks like and the same seed always
// gives the same frame.
import { LEG_LENGTH, STEP } from './config.js';
import { createFlight } from './physics.js';
import { createLeg, nextRing, terrainHeightAt } from './terrain.js';

const SAMPLE = STEP;

/** Steer toward the next ring, or toward the runway centreline near the end. */
function autopilot(flight) {
  const plane = flight.plane;
  const leg = flight.leg;
  const ring = nextRing(leg);
  let targetX = 0;
  let targetY = 70;
  if (ring !== null) {
    targetX = ring.x;
    targetY = ring.y;
    // Never fly into a hillside en route: stay above the ground ahead.
    const groundAhead = terrainHeightAt(leg, plane.x, plane.z + 160);
    targetY = Math.max(targetY, groundAhead + 24);
  } else if (plane.z > LEG_LENGTH - 900) {
    // Final approach: line up on the centreline and ride the glide slope down
    // to the threshold, then flare to the strip itself.
    targetX = 0;
    if (plane.z >= LEG_LENGTH - 30) {
      // Flare to below the touchdown height so the wheels find the strip.
      targetY = 2.0;
    } else {
      const glide = 3.5 + (LEG_LENGTH - plane.z) * 0.02;
      const groundAhead = terrainHeightAt(leg, plane.x, plane.z + 120);
      targetY = Math.min(70, Math.max(glide, groundAhead + 6));
    }
  }
  // Dodge balloons: push the target away from any balloon near the flight line.
  for (const balloon of leg.balloons) {
    const ahead = balloon.z - plane.z;
    if (ahead > 0 && ahead < 220) {
      const balloonX = balloon.x + Math.sin(flight.elapsed * balloon.drift + balloon.phase) * 6;
      const dx = plane.x - balloonX;
      const dy = plane.y - balloon.y;
      if (Math.abs(dx) < 30 && Math.abs(dy) < 26) {
        targetX += dx >= 0 ? 34 : -34;
        targetY += dy >= 0 ? 12 : -12;
      }
    }
  }
  // A dodge never flies the plane into a hillside en route; on final approach
  // the glide slope owns the descent and the floor must not fight the flare.
  if (ring !== null) {
    targetY = Math.max(targetY, terrainHeightAt(leg, plane.x, plane.z + 120) + 16);
  }
  // Steer by heading: aim the nose at the target, then bank to hold that
  // heading. A raw bank command oscillates; a heading loop does not.
  const desiredHeading = Math.max(-0.35, Math.min(0.35, (plane.x - targetX) * 0.004));
  const bank = Math.max(-1, Math.min(1, (plane.heading - desiredHeading) * 4));
  const climb = targetY - plane.y;
  // Never dive steeply: a gentle descent keeps the wheels under the plane.
  const pitch = Math.max(-0.35, Math.min(1, climb * 0.08));
  let throttle = 0.78;
  if (plane.z > LEG_LENGTH - 500) throttle = 0.42;
  if (plane.z > LEG_LENGTH - 120) throttle = 0.2;
  return { pitch, bank, throttle };
}

/** Run the flight forward for `seconds` of simulated time. */
function flyFor(flight, seconds) {
  const steps = Math.round(seconds / SAMPLE);
  for (let i = 0; i < steps; i += 1) {
    if (flight.legDone || flight.lives <= 0) break;
    flight.step(autopilot(flight), SAMPLE);
  }
}

/**
 * Build the state for one screenshot scene. Returns { flight, screen } where
 * screen is the overlay the frame shows.
 */
export function buildShotScene(kind, seed) {
  const leg = createLeg(0, seed);
  const { flight, step } = createFlight(leg, 0);
  flight.step = step;
  if (kind === 'start') {
    flight.plane.throttle = 0.35;
    return { flight, screen: 'title' };
  }
  if (kind === 'play') {
    flyFor(flight, 34);
    return { flight, screen: 'play' };
  }
  if (kind === 'approach') {
    flyFor(flight, 56);
    return { flight, screen: 'play' };
  }
  // end: fly the whole leg and land, then show the touchdown panel.
  flyFor(flight, 160);
  return { flight, screen: flight.legDone ? 'legComplete' : 'play' };
}
