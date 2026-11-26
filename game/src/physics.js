// The flight model and the rules of the mail run: throttle, pitch and bank,
// stall, fuel, rings, balloons, peaks, and what counts as a landing instead
// of a crash. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react without the world knowing about screens
// or sound. Nothing here allocates after createFlight returns.
import { FUEL, LEG_LENGTH, LIVES, PLANE, RING, SCORE, STEP } from './config.js';
import { clamp, lerp } from './random.js';
import { nextRing, onRunway, ringsPassed, RUNWAY_LENGTH, runwayAt, terrainHeightAt } from './terrain.js';

export const EVENT_RING = 1;
export const EVENT_LANDED = 2;
export const EVENT_CRASH = 4;
export const EVENT_STALL = 8;
export const EVENT_FUEL_LOW = 16;
export const EVENT_LEG_DONE = 32;
export const EVENT_OUT_OF_FUEL = 64;

function respawnPoint(flight) {
  const passed = flight.leg.rings.filter((r) => r.passed);
  if (passed.length === flight.leg.rings.length) {
    // All rings flown: retry from the final approach fix, lined up and level.
    return { x: 0, y: 70, z: LEG_LENGTH - 1100 };
  }
  if (passed.length > 0) {
    const last = passed[passed.length - 1];
    return { x: last.x, y: last.y, z: last.z - 60 };
  }
  return { x: 0, y: 6, z: 0 };
}

export function createFlight(leg, legIndex) {
  const plane = {
    x: 0, y: PLANE.restHeight, z: 0,
    speed: 0, throttle: 0, pitch: 0, bank: 0, heading: 0,
    verticalSpeed: 0, stalled: false, onGround: true,
  };
  const flight = {
    leg, legIndex,
    plane,
    score: 0,
    lives: LIVES,
    fuel: FUEL.start,
    elapsed: 0,
    rings: 0,
    landed: false,
    crashed: false,
    legDone: false,
    fuelLowWarned: false,
    graceUntil: 0,
    message: '',
    messageUntil: 0,
  };

  function resetPlane(point) {
    plane.x = point.x;
    plane.y = point.y;
    plane.z = point.z;
    plane.speed = 42;
    plane.throttle = 0.6;
    plane.pitch = 0;
    plane.bank = 0;
    plane.heading = 0;
    plane.verticalSpeed = 0;
    plane.stalled = false;
    plane.onGround = false;
  }

  function crash(reason) {
    flight.lives -= 1;
    flight.crashed = true;
    flight.message = reason;
    flight.messageUntil = flight.elapsed + 2.4;
    if (flight.lives <= 0) return;
    const point = respawnPoint(flight);
    resetPlane(point);
    flight.crashed = false;
    // A short grace after respawning, so a hazard on the respawn line
    // cannot end the flight a second time before the pilot can react.
    flight.graceUntil = flight.elapsed + 2.5;
  }

  function land(gentle) {
    const bonus = gentle
      ? Math.round(SCORE.landing * clamp(1 - Math.abs(plane.verticalSpeed) / 6, 0.25, 1))
      : 0;
    const timeBonus = Math.max(0, Math.round((SCORE.parSeconds - flight.elapsed) * SCORE.timePerSecond));
    flight.score += bonus + timeBonus;
    flight.landed = true;
    flight.legDone = true;
    plane.onGround = true;
    plane.speed = 0;
    plane.throttle = 0;
    plane.verticalSpeed = 0;
    plane.pitch = 0;
    flight.message = `TOUCHDOWN +${bonus}  TIME +${timeBonus}`;
    flight.messageUntil = flight.elapsed + 3;
    return { bonus, timeBonus };
  }

  function step(input, dt = STEP) {
    if (flight.legDone || flight.lives <= 0) return 0;
    let events = 0;
    flight.elapsed += dt;

    // Throttle chases the pilot's lever; an empty tank forces idle.
    const targetThrottle = flight.fuel <= 0 ? 0 : clamp(input.throttle, 0, 1);
    plane.throttle = lerp(plane.throttle, targetThrottle, 1 - Math.exp(-2.2 * dt));
    const targetSpeed = PLANE.minSpeed + plane.throttle * (PLANE.maxSpeed - PLANE.minSpeed);
    plane.speed = lerp(plane.speed, targetSpeed, 1 - Math.exp(-PLANE.accel * dt));

    // Bank turns the nose; pitch climbs and dives; a stalled wing drops.
    // A wing only stalls in the air: on the runway roll it cannot.
    plane.bank = lerp(plane.bank, clamp(input.bank, -1, 1) * PLANE.maxBank, 1 - Math.exp(-6 * dt));
    plane.heading += -plane.bank * PLANE.turnRate * dt;
    const groundNow = terrainHeightAt(flight.leg, plane.x, plane.z);
    plane.stalled = plane.speed < PLANE.stallSpeed && plane.y - groundNow > 3;
    let pitchTarget = clamp(input.pitch, -1, 1) * PLANE.maxPitch;
    if (plane.stalled) {
      pitchTarget = -0.22;
      events |= EVENT_STALL;
    }
    plane.pitch = lerp(plane.pitch, pitchTarget, 1 - Math.exp(-4 * dt));

    const forward = Math.cos(plane.pitch) * plane.speed;
    plane.verticalSpeed = Math.sin(plane.pitch) * plane.speed;
    plane.z += forward * dt;
    plane.y += plane.verticalSpeed * dt;
    plane.x += (-Math.sin(plane.heading) * forward + plane.bank * plane.speed * 0.55) * dt;
    plane.x = clamp(plane.x, -PLANE.corridor, PLANE.corridor);

    // Rotation speed: below 45 m/s the wheels stay on the runway strip.
    if (plane.onGround && plane.speed < 45 && onRunway(plane.z, plane.x)) {
      plane.y = groundNow + PLANE.restHeight;
      plane.verticalSpeed = 0;
      plane.pitch = 0;
    }

    // Fuel burns with the throttle.
    flight.fuel = Math.max(0, flight.fuel - plane.throttle * FUEL.burn * dt);
    if (flight.fuel <= 0) events |= EVENT_OUT_OF_FUEL;
    if (flight.fuel < FUEL.low && !flight.fuelLowWarned) {
      flight.fuelLowWarned = true;
      events |= EVENT_FUEL_LOW;
      flight.message = 'LOW FUEL — LAND SOON';
      flight.messageUntil = flight.elapsed + 2.4;
    }

    const ground = terrainHeightAt(flight.leg, plane.x, plane.z);
    const aboveGround = plane.y - ground;

    // Flying through the next ring scores and lights it green. A ring flown
    // past without passing is missed: the route goes on without it.
    const ring = nextRing(flight.leg);
    if (ring !== null && plane.z > ring.z + 10) {
      ring.missed = true;
    }
    if (ring !== null && plane.z >= ring.z - 4 && plane.z <= ring.z + 10) {
      const dx = plane.x - ring.x;
      const dy = plane.y - ring.y;
      if (dx * dx + dy * dy < ring.radius * ring.radius) {
        ring.passed = true;
        flight.rings += 1;
        flight.score += RING.points;
        events |= EVENT_RING;
        flight.message = `RING ${flight.rings}/${flight.leg.rings.length}  +${RING.points}`;
        flight.messageUntil = flight.elapsed + 1.6;
      }
    }

    // Balloons and peaks end a flight that touches them, unless the pilot
    // is still inside the grace after a respawn.
    if (flight.elapsed >= flight.graceUntil) {
      for (const balloon of flight.leg.balloons) {
      const bx = balloon.x + Math.sin(flight.elapsed * balloon.drift + balloon.phase) * 6;
      const dx = plane.x - bx;
      const dy = plane.y - balloon.y;
      const dz = plane.z - balloon.z;
      if (dx * dx + dy * dy + dz * dz < (balloon.radius + 3) * (balloon.radius + 3)) {
        crash('BALLOON STRIKE');
        return events | EVENT_CRASH;
      }
    }
    for (const peak of flight.leg.peaks) {
      const dx = plane.x - peak.x;
      const dz = plane.z - peak.z;
      const horizontal = Math.sqrt(dx * dx + dz * dz);
      const peakTop = terrainHeightAt(flight.leg, peak.x, peak.z);
      if (horizontal < peak.radius * 0.55 && plane.y < peakTop + 2) {
        crash('MOUNTAIN STRIKE');
        return events | EVENT_CRASH;
      }
    }
    }

    // Reaching the ground: a gentle touchdown on the far runway ends the leg.
    if (aboveGround <= PLANE.restHeight) {
      const strip = runwayAt(plane.z, plane.x);
      const gentle = plane.verticalSpeed > -6 && plane.speed < 58 && plane.speed > 12;
      if (strip === 'end' && gentle) {
        plane.y = ground + PLANE.restHeight;
        events |= EVENT_LANDED | EVENT_LEG_DONE;
        land(true);
        return events;
      }
      if (strip === 'start' && plane.verticalSpeed > -6) {
        // Still on the home runway: roll along it, wheels down.
        plane.y = ground + PLANE.restHeight;
        plane.onGround = true;
        plane.verticalSpeed = 0;
        if (plane.speed < 30) plane.pitch = 0;
        return events;
      }
      if (plane.onGround && strip === 'start') {
        plane.y = ground + PLANE.restHeight;
        return events;
      }
      crash(plane.z > LEG_LENGTH - 40 ? 'OVERSHOT THE RUNWAY' : 'TERRAIN STRIKE');
      return events | EVENT_CRASH;
    }
    plane.onGround = false;

    // Flying past the far runway without landing is a missed approach.
    if (plane.z > LEG_LENGTH + RUNWAY_LENGTH + 120) {
      crash('MISSED THE AIRFIELD');
      return events | EVENT_CRASH;
    }
    return events;
  }

  function takeOff() {
    plane.onGround = false;
  }

  return { flight, step, crash, land, takeOff, respawnPoint };
}
