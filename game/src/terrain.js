// The island chain a leg flies over: rolling terrain with sea channels between
// islands, a few sharp peaks, hot-air balloons drifting over the valleys, the
// glowing rings of the mail route, and a runway at each end. Everything is
// derived from the leg's seed, so the same seed always builds the same leg.
import { LEG_LENGTH, RING } from './config.js';
import { mulberry32, range, smoothstep } from './random.js';

/** Runway length, in metres. */
export const RUNWAY_LENGTH = 320;
/** Runway half-width, in metres. */
export const RUNWAY_HALF = 18;

const ISLANDS = [
  { name: 'Tawiri', centre: 0, radius: 1150 },
  { name: 'Moa', centre: 2900, radius: 950 },
  { name: 'Kestrel Cay', centre: 5200, radius: 1150 },
];

/** Height of the terrain at (x, z), in metres above sea level. */
export function terrainHeightAt(leg, x, z) {
  const p = leg.phases;
  let hills = 16 * Math.sin(x * 0.011 + p[0]) * Math.sin(z * 0.007 + p[1])
    + 11 * Math.sin(x * 0.023 + p[2]) * Math.sin(z * 0.013 + p[3])
    + 7 * Math.sin(z * 0.0031 + p[4])
    + 5 * Math.sin(x * 0.041 + p[5]);
  // Islands rise out of the sea; between them the ground sinks below zero.
  let mask = -26;
  for (const island of ISLANDS) {
    const d = Math.abs(z - island.centre);
    const local = smoothstep(island.radius, island.radius * 0.45, d);
    mask = Math.max(mask, local * 2 - 0.6);
  }
  let height = hills * Math.max(0, mask) + mask * 14;
  // Sharp peaks punch through the hills. They stand well off the mail route
  // (|x| over 170) so the corridor the rings mark stays flyable.
  for (const peak of leg.peaks) {
    const dx = x - peak.x;
    const dz = z - peak.z;
    const dist2 = dx * dx + dz * dz;
    height += peak.height * Math.exp(-dist2 / (peak.radius * peak.radius));
  }
  // Both runways are graded flat, and the climb-out past the home runway is
  // kept low so a fresh takeoff never meets a hillside.
  if (Math.abs(x) < RUNWAY_HALF + 26) {
    if (z > -RUNWAY_LENGTH - 60 && z < RUNWAY_LENGTH + 40) height = Math.min(height, 2);
    if (z > LEG_LENGTH - 60 && z < LEG_LENGTH + RUNWAY_LENGTH + 60) height = Math.min(height, 2);
  }
  if (Math.abs(x) < 60 && z > -60 && z < 520) height = Math.min(height, 6);
  // The final approach corridor is graded low so the glide slope is clear,
  // and runway-level for the last 300 m so the flare meets the strip, not a
  // hillside short of it.
  if (Math.abs(x) < 60 && z > LEG_LENGTH - 1100 && z < LEG_LENGTH + RUNWAY_LENGTH + 60) height = Math.min(height, 6);
  if (Math.abs(x) < 60 && z > LEG_LENGTH - 300 && z < LEG_LENGTH + RUNWAY_LENGTH + 60) height = Math.min(height, 2);
  return height;
}

/** True when (x, z) is on a runway strip. */
export function onRunway(z, x) {
  if (Math.abs(x) > RUNWAY_HALF) return false;
  return (z >= -40 && z <= RUNWAY_LENGTH) || (z >= LEG_LENGTH - 60 && z <= LEG_LENGTH + RUNWAY_LENGTH);
}

/** Which runway the plane is over, 'start', 'end', or null. */
export function runwayAt(z, x) {
  if (Math.abs(x) > RUNWAY_HALF) return null;
  if (z >= -40 && z <= RUNWAY_LENGTH) return 'start';
  if (z >= LEG_LENGTH - 60 && z <= LEG_LENGTH + RUNWAY_LENGTH) return 'end';
  return null;
}

/** Build one leg of the mail run from its seed. */
export function createLeg(legIndex, seed) {
  const random = mulberry32(seed);
  const phases = [random() * 6.28, random() * 6.28, random() * 6.28,
    random() * 6.28, random() * 6.28, random() * 6.28];
  const leg = {
    index: legIndex,
    seed,
    from: ISLANDS[0].name,
    to: ISLANDS[2].name,
    phases,
    peaks: [],
    balloons: [],
    rings: [],
    clouds: [],
  };
  // Peaks keep clear of the runways and of the ring line.
  for (let i = 0; i < 5; i += 1) {
    const z = range(random, 600, LEG_LENGTH - 500);
    const x = (random() < 0.5 ? -1 : 1) * range(random, 170, 240);
    leg.peaks.push({ x, z, height: range(random, 80, 140), radius: range(random, 70, 110) });
  }
  // Balloons and rings always sit above the ground they fly over.
  for (let i = 0; i < 8; i += 1) {
    const x = range(random, -130, 130);
    const z = range(random, 500, LEG_LENGTH - 400);
    leg.balloons.push({
      x,
      y: terrainHeightAt(leg, x, z) + range(random, 30, 85),
      z,
      radius: range(random, 7, 10),
      hue: Math.floor(range(random, 0, 360)),
      drift: range(random, 0.4, 1.1),
      phase: range(random, 0, 6.28),
    });
  }
  const ringZ = [720, 1520, 2380, 3120, 3920, 4620];
  for (let i = 0; i < RING.count; i += 1) {
    const x = range(random, -85, 85);
    const z = ringZ[i];
    leg.rings.push({
      x,
      y: Math.max(46, terrainHeightAt(leg, x, z) + range(random, 34, 58)),
      z,
      radius: RING.radius,
      passed: false,
    });
  }
  for (let i = 0; i < 14; i += 1) {
    leg.clouds.push({
      x: range(random, -420, 420),
      y: range(random, 130, 210),
      z: range(random, 0, LEG_LENGTH),
      scale: range(random, 0.7, 1.9),
    });
  }
  return leg;
}

/** The next ring the pilot has not flown through yet, or null. */
export function nextRing(leg) {
  for (const ring of leg.rings) if (!ring.passed && !ring.missed) return ring;
  return null;
}

/** How many rings of this leg are already passed. */
export function ringsPassed(leg) {
  let count = 0;
  for (const ring of leg.rings) if (ring.passed) count += 1;
  return count;
}
