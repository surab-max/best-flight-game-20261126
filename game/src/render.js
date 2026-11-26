// Everything Kestrel Air Mail draws: a chase view over the island chain, the
// plane in frame, the runway and the glowing rings ahead, and a full HUD with
// altitude, speed, heading, throttle and fuel. The world is drawn in a
// pseudo-3D projection: the camera sits behind the plane and the terrain is
// a grid of projected quads, far rows first.
import { FIELD, LEG_LENGTH, PALETTE, VIEW_DISTANCE } from './config.js';
import { clamp, lerp, smoothstep } from './random.js';
import { RUNWAY_HALF, RUNWAY_LENGTH, nextRing, onRunway, ringsPassed, terrainHeightAt } from './terrain.js';

const FOCAL = FIELD.height * 0.62;
const HORIZON_Y = FIELD.height * 0.42;
const COLS = 26;
const ROWS = 34;
const GRID_HALF = 300;

function terrainColour(height, x, z, distance) {
  let base;
  if (height < 0.5) base = '#2f7fa8';
  else if (height < 4) base = PALETTE.sand;
  else if (height < 48) base = ((Math.floor(x / 25) + Math.floor(z / 28)) % 2 === 0) ? PALETTE.grass : PALETTE.grassDark;
  else if (height < 95) base = PALETTE.forest;
  else if (height < 145) base = PALETTE.rock;
  else base = PALETTE.snow;
  // Haze swallows the far ground into the sky.
  const fog = smoothstep(VIEW_DISTANCE * 0.35, VIEW_DISTANCE, distance);
  return mixColour(base, '#a8c4d8', fog * 0.75);
}

function mixColour(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = Math.round(lerp((pa >> 16) & 255, (pb >> 16) & 255, t));
  const g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t));
  const bl = Math.round(lerp(pa & 255, pb & 255, t));
  return `rgb(${r},${g},${bl})`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    offsetX = (canvas.width - FIELD.width * scale) / 2;
    offsetY = (canvas.height - FIELD.height * scale) / 2;
  }

  function fit() {
    ctx.setTransform(scale, 0, 0, scale, offsetX, offsetY);
  }

  /** Project a world point into logical screen space; null behind the camera. */
  function project(camera, x, y, z) {
    const dx = x - camera.x;
    const dy = y - camera.y;
    const dz = z - camera.z;
    if (dz < 4) return null;
    const cos = Math.cos(camera.pitch);
    const sin = Math.sin(camera.pitch);
    const ry = dy * cos - dz * sin;
    const rz = dy * sin + dz * cos;
    if (rz < 4) return null;
    return {
      x: FIELD.width / 2 + (dx / rz) * FOCAL,
      y: HORIZON_Y - (ry / rz) * FOCAL,
      scale: FOCAL / rz,
      depth: rz,
    };
  }

  function drawSky(camera, time) {
    const gradient = ctx.createLinearGradient(0, 0, 0, FIELD.height * 0.62);
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.55, PALETTE.skyMid);
    gradient.addColorStop(1, PALETTE.skyLow);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height * 0.62);
    // Low sun, fixed in the golden-afternoon sky.
    const sunX = FIELD.width * 0.78;
    const sunY = HORIZON_Y - 120;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 150);
    glow.addColorStop(0, PALETTE.sunCore);
    glow.addColorStop(0.35, PALETTE.sun);
    glow.addColorStop(1, 'rgba(255, 243, 196, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 150, sunY - 150, 300, 300);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
    ctx.fill();
    void time;
    void camera;
  }

  function drawClouds(camera, leg) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (const cloud of leg.clouds) {
      const p = project(camera, cloud.x, cloud.y, cloud.z);
      if (p === null || p.y < -40 || p.y > FIELD.height) continue;
      const s = p.scale * cloud.scale;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 52 * s, 15 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x - 34 * s, p.y + 5 * s, 34 * s, 11 * s, 0, 0, Math.PI * 2);
      ctx.ellipse(p.x + 36 * s, p.y + 5 * s, 36 * s, 12 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawTerrain(camera, leg) {
    const zStart = camera.z + 22;
    const zStep = (VIEW_DISTANCE - 22) / ROWS;
    const xStep = (GRID_HALF * 2) / COLS;
    // Far rows first so near ground paints over them.
    for (let row = ROWS - 1; row >= 0; row -= 1) {
      const z0 = zStart + row * zStep;
      const z1 = z0 + zStep;
      for (let col = 0; col < COLS; col += 1) {
        const x0 = -GRID_HALF + col * xStep;
        const x1 = x0 + xStep;
        const h00 = terrainHeightAt(leg, x0, z0);
        const h10 = terrainHeightAt(leg, x1, z0);
        const h01 = terrainHeightAt(leg, x0, z1);
        const h11 = terrainHeightAt(leg, x1, z1);
        const p00 = project(camera, x0, h00, z0);
        const p10 = project(camera, x1, h10, z0);
        const p01 = project(camera, x0, h01, z1);
        const p11 = project(camera, x1, h11, z1);
        if (p00 === null || p10 === null || p01 === null || p11 === null) continue;
        ctx.fillStyle = terrainColour((h00 + h10 + h01 + h11) / 4, (x0 + x1) / 2, (z0 + z1) / 2, z0 - camera.z);
        ctx.beginPath();
        ctx.moveTo(p00.x, p00.y);
        ctx.lineTo(p10.x, p10.y);
        ctx.lineTo(p11.x, p11.y);
        ctx.lineTo(p01.x, p01.y);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawRunway(camera, leg, planeZ) {
    for (const [z0, z1] of [[-40, RUNWAY_LENGTH], [LEG_LENGTH, LEG_LENGTH + RUNWAY_LENGTH]]) {
      if (z1 < camera.z + 10 || z0 > camera.z + VIEW_DISTANCE) continue;
      const step = 40;
      for (let z = Math.max(z0, camera.z + 10); z < z1; z += step) {
        const za = z;
        const zb = Math.min(z + step, z1);
        const a = project(camera, -RUNWAY_HALF, 2.4, za);
        const b = project(camera, RUNWAY_HALF, 2.4, za);
        const c = project(camera, RUNWAY_HALF, 2.4, zb);
        const d = project(camera, -RUNWAY_HALF, 2.4, zb);
        if (a === null || b === null || c === null || d === null) continue;
        ctx.fillStyle = PALETTE.runway;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
        ctx.closePath(); ctx.fill();
        // Centreline dashes and edge lines.
        const dash = Math.floor(z / 40) % 2 === 0;
        if (dash) {
          const m1 = project(camera, -1.2, 2.5, za);
          const m2 = project(camera, 1.2, 2.5, za);
          const m3 = project(camera, 1.2, 2.5, zb);
          const m4 = project(camera, -1.2, 2.5, zb);
          if (m1 && m2 && m3 && m4) {
            ctx.fillStyle = PALETTE.runwayEdge;
            ctx.beginPath();
            ctx.moveTo(m1.x, m1.y); ctx.lineTo(m2.x, m2.y); ctx.lineTo(m3.x, m3.y); ctx.lineTo(m4.x, m4.y);
            ctx.closePath(); ctx.fill();
          }
        }
        void leg; void planeZ;
      }
      // Threshold bars at each end.
      for (const tz of [z0 + 6, z1 - 6]) {
        const a = project(camera, -RUNWAY_HALF + 2, 2.5, tz);
        const b = project(camera, RUNWAY_HALF - 2, 2.5, tz);
        if (a && b && Math.abs(b.x - a.x) > 4) {
          ctx.strokeStyle = PALETTE.runwayEdge;
          ctx.lineWidth = Math.max(1, a.scale * 0.9);
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
    }
  }

  function drawRings(camera, leg) {
    const target = nextRing(leg);
    for (const ring of leg.rings) {
      const p = project(camera, ring.x, ring.y, ring.z);
      if (p === null || p.depth > VIEW_DISTANCE) continue;
      const radius = ring.radius * p.scale;
      if (radius < 2) continue;
      const passed = ring.passed;
      ctx.lineWidth = Math.max(2, radius * 0.16);
      ctx.strokeStyle = passed ? PALETTE.ringPassed : PALETTE.ring;
      ctx.globalAlpha = passed ? 0.45 : 0.95;
      ctx.beginPath();
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      if (ring === target) {
        // A chevron above the next ring so the pilot can find it.
        const bob = Math.sin(performance.now() / 280) * 4;
        ctx.fillStyle = PALETTE.ring;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y - radius - 26 + bob);
        ctx.lineTo(p.x - 10, p.y - radius - 42 + bob);
        ctx.lineTo(p.x + 10, p.y - radius - 42 + bob);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawBalloons(camera, leg, elapsed) {
    for (const balloon of leg.balloons) {
      const bx = balloon.x + Math.sin(elapsed * balloon.drift + balloon.phase) * 6;
      const p = project(camera, bx, balloon.y, balloon.z);
      if (p === null || p.depth > VIEW_DISTANCE) continue;
      const r = balloon.radius * p.scale;
      if (r < 1.5) continue;
      const gradient = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
      gradient.addColorStop(0, `hsl(${balloon.hue}, 75%, 72%)`);
      gradient.addColorStop(1, `hsl(${balloon.hue}, 70%, 42%)`);
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#5a3a22';
      ctx.fillRect(p.x - r * 0.28, p.y + r * 1.05, r * 0.56, r * 0.5);
      ctx.strokeStyle = 'rgba(40,30,20,0.7)';
      ctx.lineWidth = Math.max(1, r * 0.08);
      ctx.beginPath();
      ctx.moveTo(p.x - r * 0.5, p.y + r * 0.7);
      ctx.lineTo(p.x - r * 0.2, p.y + r * 1.05);
      ctx.moveTo(p.x + r * 0.5, p.y + r * 0.7);
      ctx.lineTo(p.x + r * 0.2, p.y + r * 1.05);
      ctx.stroke();
    }
  }

  function drawPlaneShadow(camera, plane, leg) {
    const ground = terrainHeightAt(leg, plane.x, plane.z);
    const p = project(camera, plane.x, ground + 0.6, plane.z);
    if (p === null) return;
    const width = Math.max(4, 90 * p.scale);
    ctx.fillStyle = 'rgba(10, 16, 22, 0.3)';
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, width, width * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  /** The Kestrel herself, drawn in chase view with bank and pitch. */
  function drawPlane(plane, time) {
    const cx = FIELD.width / 2;
    const cy = FIELD.height * 0.62;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.bank * 0.55);
    const pitchLift = -plane.pitch * 60;
    ctx.translate(0, pitchLift);
    // Propeller blur.
    const prop = 0.18 + 0.1 * Math.sin(time / 40);
    ctx.fillStyle = `rgba(220, 228, 235, ${prop})`;
    ctx.beginPath();
    ctx.ellipse(0, -6, 12, 46, 0, 0, Math.PI * 2);
    ctx.fill();
    // Wings.
    ctx.fillStyle = PALETTE.planeRed;
    ctx.beginPath();
    ctx.moveTo(-118, 6); ctx.lineTo(-16, -4); ctx.lineTo(-14, 10); ctx.lineTo(-112, 22); ctx.closePath();
    ctx.moveTo(118, 6); ctx.lineTo(16, -4); ctx.lineTo(14, 10); ctx.lineTo(112, 22); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.planeWhite;
    ctx.beginPath();
    ctx.moveTo(-118, 6); ctx.lineTo(-16, -4); ctx.lineTo(-14, 2); ctx.lineTo(-112, 14); ctx.closePath();
    ctx.moveTo(118, 6); ctx.lineTo(16, -4); ctx.lineTo(14, 2); ctx.lineTo(112, 14); ctx.closePath();
    ctx.fill();
    // Tailplane.
    ctx.fillStyle = PALETTE.planeRed;
    ctx.beginPath();
    ctx.moveTo(-52, -52); ctx.lineTo(-12, -58); ctx.lineTo(-10, -48); ctx.lineTo(-48, -42); ctx.closePath();
    ctx.moveTo(52, -52); ctx.lineTo(12, -58); ctx.lineTo(10, -48); ctx.lineTo(48, -42); ctx.closePath();
    ctx.fill();
    // Fuselage.
    const body = ctx.createLinearGradient(0, -78, 0, 14);
    body.addColorStop(0, '#fbf7ec');
    body.addColorStop(0.55, PALETTE.planeWhite);
    body.addColorStop(1, '#c9c2ae');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -84);
    ctx.bezierCurveTo(13, -72, 17, -40, 15, -6);
    ctx.bezierCurveTo(14, 6, 8, 12, 0, 13);
    ctx.bezierCurveTo(-8, 12, -14, 6, -15, -6);
    ctx.bezierCurveTo(-17, -40, -13, -72, 0, -84);
    ctx.closePath();
    ctx.fill();
    // Red cheatline and tail fin.
    ctx.fillStyle = PALETTE.planeRed;
    ctx.beginPath();
    ctx.moveTo(-15, -58); ctx.lineTo(15, -58); ctx.lineTo(14, -46); ctx.lineTo(-14, -46); ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -118); ctx.lineTo(12, -62); ctx.lineTo(-12, -62); ctx.closePath();
    ctx.fill();
    // Cockpit glass, lit warm.
    ctx.fillStyle = '#bfe3f2';
    ctx.beginPath();
    ctx.ellipse(0, -52, 8, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.ellipse(-2.5, -57, 2.5, 6, -0.3, 0, Math.PI * 2);
    ctx.fill();
    // Navigation lights, blinking.
    const blink = Math.sin(time / 240) > 0;
    ctx.fillStyle = blink ? '#ff5a4e' : '#7a2a26';
    ctx.beginPath(); ctx.arc(-118, 12, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = blink ? '#37d67a' : '#1f5c36';
    ctx.beginPath(); ctx.arc(118, 12, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function panel(x, y, w, h) {
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 8);
    ctx.fill();
    ctx.stroke();
  }

  function text(str, x, y, size, colour, align = 'left', weight = 600) {
    ctx.fillStyle = colour;
    ctx.font = `${weight} ${size}px ${'system-ui, -apple-system, "Segoe UI", sans-serif'}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(str, x, y);
  }

  function headingLabel(degrees) {
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    const index = Math.round((((degrees % 360) + 360) % 360) / 45) % 8;
    return names[index];
  }

  function drawHud(flight, leg, time, screen) {
    const plane = flight.plane;
    const knots = Math.round(plane.speed * 1.944);
    const altitudeFt = Math.round(Math.max(0, plane.y - terrainHeightAt(leg, plane.x, plane.z)) * 3.281 + 12);
    const heading = Math.round(((((-plane.heading * 180) / Math.PI) % 360) + 360) % 360);
    const vsi = Math.round(plane.verticalSpeed * 196.85);

    // Top bar: speed, compass, altitude.
    panel(16, 14, 250, 64);
    text('AIRSPEED', 30, 36, 11, PALETTE.muted);
    text(`${knots}`, 30, 64, 30, PALETTE.hud);
    text('KTS', 108, 64, 13, PALETTE.muted);

    panel(FIELD.width - 266, 14, 250, 64);
    text('ALTITUDE', FIELD.width - 252, 36, 11, PALETTE.muted);
    text(`${altitudeFt}`, FIELD.width - 252, 64, 30, PALETTE.hud);
    text('FT', FIELD.width - 168, 64, 13, PALETTE.muted);

    // Compass tape across the top centre.
    panel(FIELD.width / 2 - 190, 14, 380, 70);
    ctx.save();
    ctx.beginPath();
    ctx.rect(FIELD.width / 2 - 190, 14, 380, 70);
    ctx.clip();
    for (let offset = -180; offset <= 180; offset += 15) {
      const x = FIELD.width / 2 + offset * 1.05;
      ctx.strokeStyle = PALETTE.muted;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, 58);
      ctx.lineTo(x, 48);
      ctx.stroke();
    }
    // One label per cardinal, placed by its own offset from the heading.
    for (let cardinal = 0; cardinal < 360; cardinal += 45) {
      const offset = (((cardinal - heading + 540) % 360) - 180);
      if (Math.abs(offset) > 168) continue;
      const x = FIELD.width / 2 + offset * 1.05;
      text(headingLabel(cardinal), x, 34, 13, PALETTE.hud, 'center');
    }
    ctx.restore();
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.beginPath();
    ctx.moveTo(FIELD.width / 2, 62);
    ctx.lineTo(FIELD.width / 2 - 6, 72);
    ctx.lineTo(FIELD.width / 2 + 6, 72);
    ctx.closePath();
    ctx.fill();
    text(`${String(heading).padStart(3, '0')}°`, FIELD.width / 2, 81, 12, PALETTE.muted, 'center');

    // Left column: throttle, fuel, vertical speed.
    panel(16, 92, 150, 148);
    text('THROTTLE', 30, 114, 11, PALETTE.muted);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(30, 122, 122, 12);
    ctx.fillStyle = plane.throttle > 0.85 ? PALETTE.hudAmber : PALETTE.hudGreen;
    ctx.fillRect(30, 122, 122 * plane.throttle, 12);
    text('FUEL', 30, 158, 11, PALETTE.muted);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(30, 166, 122, 12);
    ctx.fillStyle = flight.fuel < 25 ? PALETTE.hudRed : PALETTE.hudGreen;
    ctx.fillRect(30, 166, 122 * (flight.fuel / 100), 12);
    text(`V/S ${vsi >= 0 ? '+' : ''}${vsi} FPM`, 30, 204, 13, vsi > 600 ? PALETTE.hudAmber : PALETTE.hud);
    text(`FUEL ${Math.round(flight.fuel)}%`, 30, 226, 13, flight.fuel < 25 ? PALETTE.hudRed : PALETTE.hud);

    // Right column: score, leg, rings, lives.
    panel(FIELD.width - 266, 92, 250, 148);
    text(`SCORE ${flight.score}`, FIELD.width - 252, 120, 20, PALETTE.hud);
    text(`LEG ${flight.legIndex + 1}/3  ·  ${leg.from} → ${leg.to}`, FIELD.width - 252, 146, 13, PALETTE.muted);
    text(`RINGS ${ringsPassed(leg)}/${leg.rings.length}`, FIELD.width - 252, 172, 15, PALETTE.hudAmber);
    let livesX = FIELD.width - 252;
    for (let i = 0; i < 3; i += 1) {
      ctx.fillStyle = i < flight.lives ? PALETTE.hudRed : 'rgba(255,255,255,0.18)';
      ctx.beginPath();
      ctx.moveTo(livesX + 8, 196);
      ctx.lineTo(livesX + 16, 188);
      ctx.lineTo(livesX + 24, 196);
      ctx.lineTo(livesX + 8, 196);
      ctx.closePath();
      ctx.fill();
      livesX += 28;
    }
    text('LIVES', livesX + 4, 202, 11, PALETTE.muted);

    // Artificial horizon, bottom left.
    const hx = 92;
    const hy = FIELD.height - 92;
    panel(hx - 62, hy - 62, 124, 124);
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, hy, 48, 0, Math.PI * 2);
    ctx.clip();
    ctx.translate(hx, hy);
    ctx.rotate(-plane.bank);
    ctx.translate(0, plane.pitch * 90);
    ctx.fillStyle = '#7fb2dd';
    ctx.fillRect(-60, -60, 120, 60);
    ctx.fillStyle = '#8a6a45';
    ctx.fillRect(-60, 0, 120, 60);
    ctx.fillStyle = PALETTE.hud;
    ctx.fillRect(-60, -1, 120, 2);
    ctx.restore();
    ctx.strokeStyle = PALETTE.hud;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, hy, 48, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.hudAmber;
    ctx.beginPath();
    ctx.moveTo(hx - 14, hy); ctx.lineTo(hx + 14, hy); ctx.lineTo(hx, hy + 6);
    ctx.closePath();
    ctx.fill();

    // Next-ring distance, bottom centre.
    const target = nextRing(leg);
    if (target !== null && !flight.legDone) {
      const dist = Math.max(0, Math.round(target.z - plane.z));
      text(`NEXT RING ${dist} m`, FIELD.width / 2, FIELD.height - 24, 14, PALETTE.hudAmber, 'center');
    }

    // Warnings.
    if (plane.stalled && !flight.legDone) {
      const flash = Math.sin(time / 120) > 0;
      if (flash) text('STALL — NOSE DOWN, ADD THROTTLE', FIELD.width / 2, 120, 22, PALETTE.hudRed, 'center', 800);
    } else if (flight.fuel < 25 && !flight.legDone) {
      text('LOW FUEL', FIELD.width / 2, 120, 22, PALETTE.hudAmber, 'center', 800);
    }

    // Centre message, only while flying: the panels of the other screens
    // speak for themselves.
    if (flight.message && flight.elapsed < flight.messageUntil && screen === 'play') {
      text(flight.message, FIELD.width / 2, FIELD.height * 0.32, 26, PALETTE.hudAmber, 'center', 800);
    }
  }

  function centrePanel(lines, title) {
    const w = 620;
    const h = 120 + lines.length * 30;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2 - 30;
    panel(x, y, w, h);
    text(title, FIELD.width / 2, y + 52, 34, PALETTE.hud, 'center', 800);
    lines.forEach((line, i) => {
      text(line.text, FIELD.width / 2, y + 96 + i * 30, line.size ?? 16, line.colour ?? PALETTE.text, 'center', line.weight ?? 500);
    });
    return { x, y, w, h };
  }

  function drawWorld(flight, leg, time, screen) {
    const plane = flight.plane;
    const camera = {
      x: plane.x * 0.88,
      y: plane.y + 7.5,
      z: plane.z - 17,
      pitch: plane.pitch * 0.45 + 0.02,
    };
    fit();
    drawSky(camera, time);
    drawClouds(camera, leg);
    drawTerrain(camera, leg);
    drawRunway(camera, leg, plane.z);
    drawRings(camera, leg);
    drawBalloons(camera, leg, flight.elapsed);
    drawPlaneShadow(camera, plane, leg);
    drawPlane(plane, time);
    drawHud(flight, leg, time, screen);
  }

  return {
    resize,
    drawWorld,
    drawScreen(flight, leg, screen, time, best) {
      drawWorld(flight, leg, time, screen);
      if (screen === 'title') {
        // Title at the top, instructions low: the Kestrel stays in frame
        // between them instead of hiding behind a panel.
        ctx.fillStyle = 'rgba(8, 14, 22, 0.35)';
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
        text('KESTREL AIR MAIL', FIELD.width / 2, 150, 64, PALETTE.hud, 'center', 800);
        text('A bush-pilot mail run across three islands — fly the rings, mind the peaks, land her gentle.', FIELD.width / 2, 192, 18, PALETTE.text, 'center');
        panel((FIELD.width - 660) / 2, 500, 660, 156);
        text('ARROWS / WASD — pitch and bank      SHIFT / CTRL — throttle', FIELD.width / 2, 532, 16, PALETTE.text, 'center');
        text('MOUSE — hold to steer toward the cursor      P — pause      M — mute', FIELD.width / 2, 560, 16, PALETTE.text, 'center');
        text('Fly all six rings, then land on the far runway. Fuel is precious.', FIELD.width / 2, 588, 16, PALETTE.text, 'center');
        text('PRESS ENTER OR CLICK TO FLY', FIELD.width / 2, 626, 20, PALETTE.hudAmber, 'center', 800);
        text(best > 0 ? `BEST SCORE ${best}` : 'FIRST FLIGHT — GOOD LUCK, PILOT', FIELD.width / 2, 650, 14, PALETTE.muted, 'center');
      } else if (screen === 'briefing') {
        centrePanel([
          { text: `LEG ${flight.legIndex + 1} OF 3 — ${leg.from} TO ${leg.to}`, size: 20, colour: PALETTE.hudAmber, weight: 800 },
          { text: 'Six rings on the route. Balloons and peaks are not your friends.', size: 16 },
          { text: 'Land on the far runway: slow, gentle, on the strip.', size: 16 },
          { text: 'PRESS ENTER OR CLICK TO TAKE OFF', size: 18, colour: PALETTE.hudAmber, weight: 800 },
        ], 'BRIEFING');
      } else if (screen === 'paused') {
        centrePanel([
          { text: 'The Kestrel waits, engine idling.', size: 16 },
          { text: 'PRESS P TO KEEP FLYING', size: 18, colour: PALETTE.hudAmber, weight: 800 },
        ], 'PAUSED');
      } else if (screen === 'legComplete') {
        centrePanel([
          { text: `LEG ${flight.legIndex + 1} COMPLETE — ${leg.from} → ${leg.to}`, size: 20, colour: PALETTE.hudGreen, weight: 800 },
          { text: `RINGS ${ringsPassed(leg)}/${leg.rings.length}    SCORE ${flight.score}`, size: 18 },
          { text: flight.legIndex + 1 < 3 ? 'PRESS ENTER FOR THE NEXT LEG' : 'PRESS ENTER TO SEE THE TOTALS', size: 18, colour: PALETTE.hudAmber, weight: 800 },
        ], 'TOUCHDOWN');
      } else if (screen === 'crashed') {
        centrePanel([
          { text: flight.message || 'CRASHED', size: 20, colour: PALETTE.hudRed, weight: 800 },
          { text: flight.lives > 0 ? `${flight.lives} ${flight.lives === 1 ? 'LIFE' : 'LIVES'} LEFT — BACK TO THE LAST RING` : 'NO LIVES LEFT', size: 16 },
          { text: 'PRESS R TO FLY AGAIN', size: 18, colour: PALETTE.hudAmber, weight: 800 },
        ], 'DOWN');
      } else if (screen === 'gameOver') {
        centrePanel([
          { text: `FINAL SCORE ${flight.score}`, size: 22, colour: PALETTE.hudAmber, weight: 800 },
          { text: best > 0 ? `BEST ${best}` : '', size: 16, colour: PALETTE.muted },
          { text: 'PRESS R TO FLY THE MAIL RUN AGAIN', size: 18, colour: PALETTE.hudAmber, weight: 800 },
        ], 'MAIL RUN OVER');
      } else if (screen === 'victory') {
        centrePanel([
          { text: 'ALL THREE LEGS FLOWN — THE MAIL IS DELIVERED', size: 20, colour: PALETTE.hudGreen, weight: 800 },
          { text: `FINAL SCORE ${flight.score}`, size: 22, colour: PALETTE.hudAmber, weight: 800 },
          { text: best > 0 ? `BEST ${best}` : '', size: 16, colour: PALETTE.muted },
          { text: 'PRESS R TO FLY IT AGAIN', size: 18, colour: PALETTE.hudAmber, weight: 800 },
        ], 'MAIL DELIVERED');
      }
    },
  };
}
