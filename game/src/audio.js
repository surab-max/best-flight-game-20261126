// Sound for Kestrel Air Mail, all synthesised with WebAudio: an engine hum
// that follows the throttle, wind that rises with speed, a chime for a ring,
// a thud for a touchdown and a crunch for a crash. No audio files are loaded.
export function createAudio() {
  let context = null;
  let engineOsc = null;
  let engineGain = null;
  let windSource = null;
  let windGain = null;
  let windFilter = null;
  let muted = false;

  function ensure() {
    if (context !== null) return context;
    const AudioContext = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioContext) return null;
    context = new AudioContext();
    engineOsc = context.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 55;
    const engineFilter = context.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = context.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter).connect(engineGain).connect(context.destination);
    engineOsc.start();

    const buffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    windSource = context.createBufferSource();
    windSource.buffer = buffer;
    windSource.loop = true;
    windFilter = context.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = context.createGain();
    windGain.gain.value = 0;
    windSource.connect(windFilter).connect(windGain).connect(context.destination);
    windSource.start();
    return context;
  }

  /** Start the engine and wind beds. Call from a user gesture. */
  function unlock() {
    const ctx = ensure();
    if (ctx !== null && ctx.state === 'suspended') void ctx.resume();
  }

  /** Follow the plane: engine pitch with throttle, wind with speed. */
  function update(throttle, speed, flying) {
    if (context === null || muted) return;
    const now = context.currentTime;
    engineOsc.frequency.setTargetAtTime(48 + throttle * 62 + speed * 0.35, now, 0.08);
    engineGain.gain.setTargetAtTime(flying ? 0.045 + throttle * 0.05 : 0.02, now, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.09, speed * 0.0011), now, 0.15);
    windFilter.frequency.setTargetAtTime(400 + speed * 9, now, 0.15);
  }

  function tone(frequency, startAt, duration, type, volume) {
    if (context === null || muted) return;
    const osc = context.createOscillator();
    osc.type = type;
    osc.frequency.value = frequency;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, context.currentTime + startAt);
    gain.gain.linearRampToValueAtTime(volume, context.currentTime + startAt + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + startAt + duration);
    osc.connect(gain).connect(context.destination);
    osc.start(context.currentTime + startAt);
    osc.stop(context.currentTime + startAt + duration + 0.05);
  }

  /** A bright two-note chime when a ring is flown through. */
  function ring() {
    tone(880, 0, 0.28, 'sine', 0.16);
    tone(1318.5, 0.09, 0.4, 'sine', 0.14);
  }

  /** A low thud for a touchdown. */
  function thud() {
    tone(90, 0, 0.22, 'triangle', 0.3);
    tone(55, 0.02, 0.3, 'sine', 0.25);
  }

  /** Noise burst and falling tone for a crash. */
  function crash() {
    if (context === null || muted) return;
    const duration = 0.5;
    const buffer = context.createBuffer(1, context.sampleRate * duration, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const gain = context.createGain();
    gain.gain.value = 0.35;
    source.connect(gain).connect(context.destination);
    source.start();
    tone(220, 0, 0.5, 'sawtooth', 0.12);
    tone(110, 0.08, 0.5, 'sawtooth', 0.12);
  }

  /** A short click for menus and buttons. */
  function click() {
    tone(660, 0, 0.07, 'square', 0.05);
  }

  function toggleMute() {
    muted = !muted;
    if (context !== null) {
      engineGain.gain.value = 0;
      windGain.gain.value = 0;
    }
    return muted;
  }

  return { unlock, update, ring, thud, crash, click, toggleMute, isMuted: () => muted };
}
