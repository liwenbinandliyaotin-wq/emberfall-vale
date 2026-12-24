// All sound is synthesized with WebAudio: no samples, no network.
// A soft plucked-lute arpeggio under the journey, plus small one-shots.
let ctx = null, master = null, muted = false, musicTimer = 0, noteIndex = 0;
const SCALE = [261.6, 293.7, 329.6, 392.0, 440.0, 523.3, 587.3, 659.3]; // C major pentatonic-ish
const MELODY = [0, 2, 4, 5, 4, 2, 1, 2, 0, 2, 4, 7, 5, 4, 2, 1];

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
  } catch { ctx = null; }
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}
export const isMuted = () => muted;

function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = type; osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(vol, t0 + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain); gain.connect(master);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}
function noise(dur, vol, filterFreq) {
  if (!ctx || muted) return;
  const n = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < n; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const src = ctx.createBufferSource(); src.buffer = buffer;
  const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = filterFreq;
  const gain = ctx.createGain(); gain.gain.value = vol;
  src.connect(filter); filter.connect(gain); gain.connect(master);
  src.start();
}

export const sfx = {
  shard() { tone(1318, 0.35, 'sine', 0.14); tone(1975, 0.45, 'sine', 0.1, null, 0.07); },
  swing() { noise(0.16, 0.16, 1800); },
  hit() { noise(0.12, 0.2, 500); tone(160, 0.15, 'triangle', 0.14, 90); },
  hurt() { tone(220, 0.22, 'sawtooth', 0.08, 140); },
  talk() { tone(660, 0.09, 'triangle', 0.08); },
  mount() { tone(392, 0.18, 'triangle', 0.12); tone(523, 0.24, 'triangle', 0.12, null, 0.1); },
  quest() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.13, null, i * 0.13)); },
  beacon() { [392, 523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.9, 'sine', 0.14, null, i * 0.16)); },
  step() { noise(0.05, 0.035, 700); },
  hoof() { noise(0.05, 0.06, 420); },
};

/** Call every frame; plucks the next melody note every ~0.85 s while playing. */
export function musicTick(dt, active) {
  if (!ctx || muted || !active) return;
  musicTimer -= dt;
  if (musicTimer <= 0) {
    musicTimer = 0.85;
    const idx = MELODY[noteIndex % MELODY.length];
    noteIndex++;
    tone(SCALE[idx], 1.1, 'triangle', 0.055);
    if (noteIndex % 4 === 0) tone(SCALE[idx] / 2, 1.8, 'sine', 0.045);
  }
}
