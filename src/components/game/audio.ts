/** Small sounds made with WebAudio, so nothing has to be downloaded. */

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = false;

export function setMuted(m: boolean) {
  muted = m;
  if (ctx && master) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.05);
}

/** Call from a click or key press: browsers only allow audio after a user gesture. */
export function wakeAudio() {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
  }
  void ctx.resume();
}

function out() {
  return ctx && master ? { ctx, master } : null;
}

function tone(freq: number, start: number, length: number, gain: number, type: OscillatorType = "sine", cutoff = 0) {
  const a = out();
  if (!a || muted || a.ctx.state !== "running") return;
  const o = a.ctx.createOscillator();
  const g = a.ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t = a.ctx.currentTime + start;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.setValueAtTime(gain, t + Math.max(0.01, length - 0.06));
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  let node: AudioNode = o;
  if (cutoff) {
    const f = a.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = cutoff;
    node = o.connect(f);
  }
  node.connect(g).connect(a.master);
  o.start(t);
  o.stop(t + length + 0.05);
}

/** A rickshaw bell: two quick metallic rings. */
export function bell() {
  for (const at of [0, 0.13]) {
    tone(2350, at, 0.5, 0.12);
    tone(3520, at, 0.35, 0.06);
    tone(5270, at, 0.2, 0.025);
  }
}

/** Another rickshaw's bell, further off and softer. */
export function ringFar(volume: number) {
  farBell(volume);
}

function farBell(volume: number) {
  const v = Math.max(0, Math.min(1, volume));
  for (const at of [0, 0.15]) {
    tone(2200 + Math.random() * 300, at, 0.4, 0.05 * v, "sine", 3500);
    tone(3300, at, 0.25, 0.02 * v, "sine", 3500);
  }
}

/** Riding into something: a dull knock, louder the harder the hit. */
export function thud(strength: number) {
  const v = Math.max(0.25, Math.min(1, strength));
  tone(90, 0, 0.22, 0.3 * v, "sine", 300);
  tone(150, 0, 0.09, 0.14 * v, "triangle", 700);
  tone(60, 0.02, 0.25, 0.18 * v, "sine", 200);
}

/** Arriving at a project. */
export function chime() {
  [659, 880, 1175].forEach((f, i) => tone(f, i * 0.09, 0.6, 0.08, "triangle"));
}

/** Catching a firefly. */
export function sparkle() {
  [1568, 2093].forEach((f, i) => tone(f, i * 0.05, 0.25, 0.05));
}

/** An achievement. */
export function fanfare() {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.1, 0.7, 0.07, "triangle"));
}

/** Coins for a delivered passenger. */
export function coins() {
  [1319, 1760, 2637].forEach((f, i) => tone(f, i * 0.07, 0.3, 0.06, "square", 3000));
}

/** A horn, quieter the further away. CNGs pip, cars play two notes, trucks blare low. */
export function horn(kind: "cng" | "car" | "truck", volume = 1) {
  const v = Math.max(0, Math.min(1, volume)) * 0.09;
  if (v < 0.004) return;
  if (kind === "cng") {
    for (const at of [0, 0.22]) bulbHorn(at, v * 1.4);
  } else if (kind === "car") {
    tone(415, 0, 0.42, v, "sawtooth", 1500);
    tone(523, 0, 0.42, v * 0.8, "sawtooth", 1500);
  } else {
    tone(233, 0, 0.75, v * 1.2, "sawtooth", 900);
    tone(294, 0, 0.75, v, "sawtooth", 900);
  }
}

/** A looping buffer of noise, for rain and the city's hum. */
/**
 * A CNG's squeeze-bulb horn: a reedy sawtooth that starts sharp and sags as the bulb empties,
 * through a narrow nasal band, with a breath of air.
 */
function bulbHorn(start: number, gain: number) {
  const a = out();
  if (!a || muted || a.ctx.state !== "running") return;
  const t = a.ctx.currentTime + start;
  const o = a.ctx.createOscillator();
  o.type = "sawtooth";
  o.frequency.setValueAtTime(520, t);
  o.frequency.linearRampToValueAtTime(470, t + 0.05);
  o.frequency.exponentialRampToValueAtTime(380, t + 0.17);
  const band = a.ctx.createBiquadFilter();
  band.type = "bandpass";
  band.frequency.value = 1250;
  band.Q.value = 2.2;
  const g = a.ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
  g.gain.setValueAtTime(gain, t + 0.12);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.19);
  o.connect(band).connect(g).connect(a.master);
  o.start(t);
  o.stop(t + 0.22);
}

function noiseBuffer(c: AudioContext) {
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

type LoopName = "rain" | "city" | "engine" | "chain" | "murmur";
const loops: Partial<Record<LoopName, GainNode>> = {};
const sources: Partial<Record<LoopName, AudioBufferSourceNode>> = {};

function loop(
  name: LoopName,
  on: boolean,
  level: number,
  shape: (c: AudioContext, src: AudioNode) => AudioNode,
  buffer: (c: AudioContext) => AudioBuffer = noiseBuffer,
  ease = 0.6,
) {
  const a = out();
  if (!a) return;
  if (!loops[name]) {
    const src = a.ctx.createBufferSource();
    src.buffer = buffer(a.ctx);
    src.loop = true;
    sources[name] = src;
    const g = a.ctx.createGain();
    g.gain.value = 0;
    shape(a.ctx, src).connect(g).connect(a.master);
    src.start();
    loops[name] = g;
  }
  loops[name]!.gain.setTargetAtTime(on ? level : 0, a.ctx.currentTime, ease);
}

/**
 * A second of a two-stroke engine at idle, as a CNG's: a quick, uneven train of rattly
 * explosions, each a thump with a burst of noise on top.
 */
function engineBuffer(c: AudioContext) {
  const len = c.sampleRate;
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  let t = 0;
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  while (t < len) {
    const period = c.sampleRate / (31 + rand() * 6);
    for (let i = 0; i < period * 0.8 && t + i < len; i++) {
      const k = i / c.sampleRate;
      const env = Math.exp(-k * 60);
      d[t + i] += (Math.sin(2 * Math.PI * 85 * k) * 0.8 + (rand() * 2 - 1) * 0.55) * env;
    }
    t += Math.round(period);
  }
  return b;
}

/** A rickshaw's chain and wheels going round: soft, slightly uneven ticks. */
function chainBuffer(c: AudioContext) {
  const len = c.sampleRate;
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  let seed = 3;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 8; n++) {
    const at = Math.round(((n + rand() * 0.3) / 8) * len);
    for (let i = 0; i < 600 && at + i < len; i++) d[at + i] += (rand() * 2 - 1) * Math.exp(-i / 90) * (n % 2 ? 0.6 : 1);
  }
  return b;
}

/**
 * How loud the nearest CNG engines are (0 to 1) and how hard they are working: set by the
 * traffic every few frames.
 */
export function setEngines(level: number, revs: number) {
  loop("engine", level > 0.01, Math.min(1, level) * 0.11, (c, src) => {
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 1400;
    return src.connect(f);
  }, engineBuffer, 0.25);
  const s = sources.engine;
  if (s && ctx) s.playbackRate.setTargetAtTime(0.85 + Math.min(1, revs) * 0.6, ctx.currentTime, 0.3);
}

/** The rickshaw's own chain ticking, faster and louder with speed (metres a second). */
export function setChain(speed: number) {
  const k = Math.min(1, Math.abs(speed) / 9);
  loop("chain", k > 0.03, 0.05 * Math.sqrt(k), (c, src) => {
    const f = c.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 900;
    return src.connect(f);
  }, chainBuffer, 0.15);
  const s = sources.chain;
  if (s && ctx) s.playbackRate.setTargetAtTime(0.4 + k * 1.6, ctx.currentTime, 0.2);
}

/** Voices near busy shops: a murmur that rises as the rickshaw comes close (0 to 1). */
export function setMurmur(level: number) {
  loop("murmur", level > 0.02, Math.min(1, level) * 0.045, (c, src) => {
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 620;
    f.Q.value = 0.9;
    // Speech comes and goes: a slow wobble on the level.
    const wobble = c.createGain();
    const lfo = c.createOscillator();
    const depth = c.createGain();
    lfo.frequency.value = 2.7;
    depth.gain.value = 0.45;
    lfo.connect(depth).connect(wobble.gain);
    lfo.start();
    return src.connect(f).connect(wobble);
  }, noiseBuffer, 0.5);
}

/** Rain on the street: hiss with a little low patter. */
export function setRainSound(on: boolean) {
  loop("rain", on, 0.07, (c, src) => {
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 2400;
    f.Q.value = 0.5;
    return src.connect(f);
  });
}

let distant: ReturnType<typeof setTimeout> | null = null;

/** The city far off: a low rumble, and now and then a horn somewhere. */
export function setCitySound(on: boolean) {
  loop("city", on, 0.05, (c, src) => {
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 220;
    return src.connect(f);
  });
  if (distant) clearTimeout(distant);
  distant = null;
  if (!on) return;
  const next = () => {
    // Somewhere out of sight: a horn, or another rickshaw's bell.
    if (Math.random() < 0.4) farBell(0.25 + Math.random() * 0.35);
    else {
      const kinds = ["cng", "car", "truck", "cng"] as const;
      horn(kinds[Math.floor(Math.random() * kinds.length)], 0.12 + Math.random() * 0.12);
    }
    distant = setTimeout(next, 3000 + Math.random() * 8000);
  };
  distant = setTimeout(next, 3000);
}

/** Leaving the street: every sound stops at once and audio pauses until the next ride. */
export function stopAll() {
  if (distant) clearTimeout(distant);
  distant = null;
  if (!ctx) return;
  for (const g of Object.values(loops)) {
    g?.gain.cancelScheduledValues(ctx.currentTime);
    g?.gain.setValueAtTime(0, ctx.currentTime);
  }
  void ctx.suspend();
}

/** A hidden tab is silent; it picks up again when it is shown. */
export function pauseAudio(paused: boolean) {
  if (!ctx) return;
  void (paused ? ctx.suspend() : ctx.resume());
}

/** For test scripts: whether audio is running, and the loop levels. */
export function audioState() {
  return { state: ctx?.state ?? "none", loops: Object.fromEntries(Object.entries(loops).map(([k, g]) => [k, g ? Number(g.gain.value.toFixed(3)) : 0])), distant: distant !== null };
}
