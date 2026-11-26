// Every tuning number and colour for Kestrel Air Mail, in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** How far ahead the camera can see, in metres. */
export const VIEW_DISTANCE = 950;

/** One leg of the mail run, in metres from its runway threshold. */
export const LEG_LENGTH = 5200;

/** The mail run has three legs, one island hop each. */
export const LEG_COUNT = 3;

export const PLANE = {
  /** Lateral flight corridor, in metres each side of the leg centreline. */
  corridor: 150,
  /** Cruise speed window, metres per second. */
  minSpeed: 18,
  maxSpeed: 96,
  /** Below this speed the wing stops flying and the nose drops. */
  stallSpeed: 24,
  /** How fast the speed chases the throttle's target speed. */
  accel: 0.55,
  /** Strongest climb and dive angle, in radians. */
  maxPitch: 0.38,
  /** Strongest bank angle, in radians. */
  maxBank: 0.7,
  /** How fast bank turns the nose, radians per second at full bank. */
  turnRate: 0.42,
  /** Height of the wheels above the terrain when sitting on it. */
  restHeight: 1.4,
};

export const RING = {
  count: 6,
  radius: 20,
  points: 150,
};

export const FUEL = {
  start: 100,
  /** Burn per second at full throttle. */
  burn: 0.62,
  /** Reserve warning below this. */
  low: 25,
};

export const LIVES = 3;

export const SCORE = {
  ring: 150,
  /** Landing bonus for a gentle touchdown, scaled by vertical speed. */
  landing: 400,
  /** Bonus per second under the leg's par time. */
  timePerSecond: 8,
  /** Par time per leg, in seconds. */
  parSeconds: 150,
};

export const PALETTE = {
  skyTop: '#2e6fb0',
  skyMid: '#7fb2dd',
  skyLow: '#f6cf8e',
  sun: '#fff3c4',
  sunCore: '#fffbe8',
  sea: '#2f7fa8',
  seaDeep: '#1f5d84',
  sand: '#e8d29a',
  grass: '#5da24a',
  grassDark: '#55a047',
  forest: '#2f6b2e',
  rock: '#8a7f74',
  snow: '#f2f5f7',
  runway: '#3c4148',
  runwayEdge: '#f4f6f8',
  ring: '#ffb020',
  ringPassed: '#37d67a',
  planeRed: '#d8443a',
  planeWhite: '#f4f1e8',
  planeDark: '#2b2f36',
  hud: '#eef4f8',
  hudAmber: '#ffb020',
  hudGreen: '#37d67a',
  hudRed: '#ff5a4e',
  panel: 'rgba(10, 18, 28, 0.62)',
  panelEdge: 'rgba(238, 244, 248, 0.35)',
  text: '#eef4f8',
  muted: '#aebfcc',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'kestrel-air-mail.best';
