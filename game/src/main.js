// Kestrel Air Mail: the game loop, the screens, and the wiring between the
// flight model, the renderer, the input and the sound. A fixed-step loop
// advances the simulation at 60 Hz whatever the display's rate, and the
// ?shot= scenes (see shots.js) render one deterministic frame for screenshots.
import { BEST_KEY, FUEL, LEG_COUNT, STEP } from './config.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { createFlight, EVENT_CRASH, EVENT_LANDED, EVENT_RING } from './physics.js';
import { createRenderer } from './render.js';
import { buildShotScene } from './shots.js';
import { createLeg } from './terrain.js';

const canvas = document.getElementById('game');
const statusLine = document.getElementById('status');
const renderer = createRenderer(canvas);
const input = createInput(canvas);
const audio = createAudio();

const params = new URLSearchParams(window.location.search);
const shotKind = params.get('shot');
const shotSeed = Number(params.get('seed') ?? 1) || 1;

let screen = 'title';
let flight = null;
let legIndex = 0;
let totalScore = 0;
let best = 0;
let throttle = 0;
let accumulator = 0;
let lastTime = 0;
let crashFlashUntil = 0;

try {
  best = Number(window.localStorage.getItem(BEST_KEY) ?? 0) || 0;
} catch {
  best = 0;
}

function saveBest() {
  try {
    window.localStorage.setItem(BEST_KEY, String(best));
  } catch {
    // A browser that refuses storage still plays fine.
  }
}

function startLeg(index, keepScore) {
  legIndex = index;
  const leg = createLeg(index, 1000 + index * 77 + shotSeed);
  const created = createFlight(leg, index);
  flight = created.flight;
  flight.step = created.step;
  flight.crash = created.crash;
  flight.land = created.land;
  if (keepScore) flight.score = totalScore;
  throttle = 0;
  screen = index === 0 && totalScore === 0 ? 'title' : 'briefing';
  if (index === 0 && totalScore === 0) screen = 'title';
  return created;
}

function startRun() {
  totalScore = 0;
  startLeg(0, false);
  screen = 'title';
}

function announce(text) {
  statusLine.textContent = text;
}

function handleEvents(events) {
  if (events & EVENT_RING) audio.ring();
  if (events & EVENT_LANDED) audio.thud();
  if (events & EVENT_CRASH) {
    audio.crash();
    crashFlashUntil = performance.now() + 450;
    if (flight.lives <= 0) {
      totalScore = flight.score;
      if (totalScore > best) {
        best = totalScore;
        saveBest();
      }
      screen = 'gameOver';
      announce(`Mail run over. Final score ${totalScore}.`);
    } else {
      screen = 'crashed';
      announce(flight.message);
    }
  }
  if (flight.legDone && screen !== 'legComplete' && screen !== 'victory') {
    totalScore = flight.score;
    if (totalScore > best) {
      best = totalScore;
      saveBest();
    }
    screen = legIndex + 1 < LEG_COUNT ? 'legComplete' : 'victory';
    announce(flight.legDone ? 'Leg complete.' : 'Mail delivered.');
  }
}

function frame(time) {
  requestAnimationFrame(frame);
  const delta = Math.min(0.1, (time - lastTime) / 1000 || 0);
  lastTime = time;

  // One-frame keys.
  if (input.wasPressed('KeyM')) {
    const muted = audio.toggleMute();
    announce(muted ? 'Sound off.' : 'Sound on.');
  }
  const click = input.takeClick();

  if (screen === 'title' || screen === 'briefing') {
    if (input.wasPressed('Enter') || input.wasPressed('Space') || click !== null) {
      audio.unlock();
      audio.click();
      screen = 'play';
      flight.plane.throttle = 0.55;
      throttle = 0.55;
      announce('Flying. Arrows or WASD steer, Shift and Control work the throttle.');
    }
  } else if (screen === 'play') {
    if (input.wasPressed('KeyP') || input.wasPressed('Escape')) {
      screen = 'paused';
      announce('Paused.');
    } else {
      const controls = input.flightControls(throttle);
      throttle = controls.throttle;
      accumulator += delta;
      while (accumulator >= STEP) {
        const events = flight.step(controls, STEP);
        handleEvents(events);
        accumulator -= STEP;
        if (screen !== 'play') break;
      }
      audio.update(flight.plane.throttle, flight.plane.speed, !flight.plane.onGround);
    }
  } else if (screen === 'paused') {
    if (input.wasPressed('KeyP') || input.wasPressed('Escape') || click !== null) {
      screen = 'play';
      announce('Flying.');
    }
  } else if (screen === 'legComplete') {
    if (input.wasPressed('Enter') || input.wasPressed('Space') || click !== null) {
      audio.click();
      startLeg(legIndex + 1, true);
      screen = 'briefing';
    }
  } else if (screen === 'crashed') {
    if (input.wasPressed('KeyR') || input.wasPressed('Enter') || click !== null) {
      audio.click();
      screen = 'play';
      announce('Flying again.');
    }
  } else if (screen === 'gameOver' || screen === 'victory') {
    if (input.wasPressed('KeyR') || input.wasPressed('Enter') || click !== null) {
      audio.click();
      startRun();
    }
  }

  renderer.drawScreen(flight, flight.leg, screen, time, best);
  if (performance.now() < crashFlashUntil) {
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.fillStyle = 'rgba(255, 60, 40, 0.18)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  }
  input.endFrame();
}

function boot() {
  renderer.resize();
  window.addEventListener('resize', () => renderer.resize());
  if (shotKind !== null) {
    // A screenshot scene: render one deterministic frame, then say so.
    const scene = buildShotScene(shotKind, shotSeed);
    flight = scene.flight;
    legIndex = 0;
    totalScore = flight.score;
    screen = scene.screen;
    renderer.drawScreen(flight, flight.leg, screen, 0, best);
    window.__kestrel = {
      flight, screen, legIndex: 0, totalScore,
    };
    window.__shotReady = true;
    announce(`Screenshot scene ${shotKind}.`);
    return;
  }
  startRun();
  announce('Kestrel Air Mail. Press Enter or click to fly.');
  // A read-only handle for play-testing (headless runs and the kit's checks).
  window.__kestrel = {
    get flight() { return flight; },
    get screen() { return screen; },
    get legIndex() { return legIndex; },
    get totalScore() { return totalScore; },
  };
  requestAnimationFrame((time) => {
    lastTime = time;
    requestAnimationFrame(frame);
  });
}

boot();
