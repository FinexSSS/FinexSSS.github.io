/**
 * The street's sound. Under everything, two real recordings of Dhaka (a bus stand by Bahadur Shah
 * Park for the street, Bangla Bazar for the voices at the busy shops; see credits.ts), fetched only
 * once the ride starts. Over them, sounds made in code (sounds.ts) and placed in the street: each
 * engine, horn, bell and voice comes from where it is, louder near, quieter far, to the left or
 * right as you turn (HRTF on computers), pitched up coming and down going, with the echo of the
 * buildings. If the recordings cannot be played, the street is made in code alone.
 */

import { isPhone } from "./quality";
import * as S from "./sounds";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
/** Everything goes into `mix`; placed sounds also into `send`, the street's echo. */
let mix: GainNode | null = null;
let send: GainNode | null = null;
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
    // A gentle limiter: Dhaka is loud, but many horns at once must not clip.
    const limit = ctx.createDynamicsCompressor();
    limit.threshold.value = -16;
    limit.ratio.value = 4;
    limit.attack.value = 0.004;
    limit.release.value = 0.2;
    limit.connect(master);
    mix = ctx.createGain();
    mix.connect(limit);
    const echo = ctx.createConvolver();
    echo.buffer = S.streetEcho(ctx);
    const wet = ctx.createGain();
    wet.gain.value = 0.32;
    send = ctx.createGain();
    send.connect(echo).connect(wet).connect(limit);
  }
  void ctx.resume();
  prepareSounds();
}

/** The recordings: not asked for yet, coming, here (in `buffers` as rec-street and rec-crowd), or
 * not playable here (then the street is made in code alone). */
let recordings: "none" | "loading" | "ready" | "failed" = "none";

/** Where each recording's loop starts and ends, in seconds (see seamless). */
const loopPoints = new Map<AudioBuffer, [number, number]>();

/**
 * A recording made into a loop that never clicks, in place (no second copy in memory): after the
 * encoder's silent first moments, its first two seconds become a fade from its last two (equal
 * power), and it loops from there to just before those last two.
 */
function seamless(b: AudioBuffer) {
  const skip = Math.round(b.sampleRate * 0.06);
  const fade = Math.round(b.sampleRate * 2);
  const len = b.length - skip * 2 - fade;
  for (let ch = 0; ch < b.numberOfChannels; ch++) {
    const x = b.getChannelData(ch);
    for (let i = 0; i < fade; i++) {
      const k = (i / fade) * (Math.PI / 2);
      x[skip + i] = x[skip + i] * Math.sin(k) + x[skip + len + i] * Math.cos(k);
    }
  }
  loopPoints.set(b, [skip / b.sampleRate, (skip + len) / b.sampleRate]);
  return b;
}

/** A looping player for a recording, between its loop points, starting at `at` (0 to 1) of the way in. */
function loopSource(c: AudioContext, b: AudioBuffer, at = 0) {
  const src = c.createBufferSource();
  src.buffer = b;
  src.loop = true;
  const [start, end] = loopPoints.get(b) ?? [0, b.duration];
  src.loopStart = start;
  src.loopEnd = end;
  src.start(0, start + at * (end - start));
  return src;
}

function loadRecordings() {
  if (recordings !== "none" || !ctx) return;
  recordings = "loading";
  const c = ctx;
  const get = (name: string) =>
    fetch(`/sounds/${name}.aac`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => c.decodeAudioData(data))
      .then((b) => buffers.set(`rec-${name}`, seamless(b)));
  Promise.all([get("street"), get("crowd")]).then(
    () => {
      recordings = "ready";
      // Under way already: bring the street in now.
      if (cityOn) setCitySound(true);
    },
    () => {
      recordings = "failed";
    },
  );
}

/** Every sound the street uses, made in quiet moments, one at a time (once). */
let preparing = false;
function prepareSounds() {
  if (preparing) return;
  preparing = true;
  const queue: [string, (c: BaseAudioContext) => AudioBuffer][] = [
    ["engine-cng", S.cngEngineBuffer],
    ["engine-car", S.carEngineBuffer],
    ["engine-diesel", S.dieselEngineBuffer],
    ["engine-bike", S.bikeEngineBuffer],
    ["bell", (c) => S.bellBuffer(c, 2300, 1)],
    ["horn-bulb-0", (c) => S.bulbHornBuffer(c)],
    ["horn-car-0", (c) => S.carHornBuffer(c, false)],
    ["horn-car-1", (c) => S.carHornBuffer(c, true)],
    ["horn-bike-0", (c) => S.bikeHornBuffer(c)],
    ["horn-bus-0", (c) => S.airHornBuffer(c, false)],
    ["horn-truck-0", (c) => S.airHornBuffer(c, true)],
    ["babble", S.babbleBuffer],
    ["step-0", (c) => S.stepBuffer(c, 8)],
    ["step-1", (c) => S.stepBuffer(c, 9)],
    ["step-2", (c) => S.stepBuffer(c, 10)],
    ["rattle-0", (c) => S.rattleBuffer(c, 6)],
    ["voice-man-0-0", (c) => S.voiceBuffer(c, 118, false, 31, 2.2)],
    ["voice-woman-1-0", (c) => S.voiceBuffer(c, 225 * 1.25, true, 34, 2.2)],
    ["giggle-0", (c) => S.giggleBuffer(c, 2)],
  ];
  const idle = (fn: () => void) => ("requestIdleCallback" in window ? window.requestIdleCallback(fn, { timeout: 800 }) : setTimeout(fn, 60));
  const step = () => {
    const next = queue.shift();
    if (!next) return;
    buf(next[0], next[1]);
    idle(step);
  };
  idle(step);
}

function out() {
  return ctx && mix && send && !muted && ctx.state === "running" ? { ctx, mix, send } : null;
}

const buffers = new Map<string, AudioBuffer>();
/** A synthesised sound, made the first time it is needed. */
function buf(name: string, make: (c: BaseAudioContext) => AudioBuffer) {
  let b = buffers.get(name);
  if (!b && ctx) {
    b = make(ctx);
    buffers.set(name, b);
  }
  return b;
}

// ---------------------------------------------------------------------------------------------
// Where the listener is, and putting sounds in the street

const ear = { x: 0, z: 0 };

/** The listener is the camera: where it is and which way it looks. Every frame. */
export function setListener(px: number, py: number, pz: number, fx: number, fy: number, fz: number) {
  ear.x = px;
  ear.z = pz;
  if (!ctx) return;
  const l = ctx.listener;
  if (l.positionX) {
    l.positionX.value = px;
    l.positionY.value = py;
    l.positionZ.value = pz;
    l.forwardX.value = fx;
    l.forwardY.value = fy;
    l.forwardZ.value = fz;
    l.upX.value = 0;
    l.upY.value = 1;
    l.upZ.value = 0;
  } else {
    l.setPosition(px, py, pz);
    l.setOrientation(fx, fy, fz, 0, 1, 0);
  }
}

function panner(c: AudioContext, ref: number) {
  const p = c.createPanner();
  p.panningModel = isPhone() ? "equalpower" : "HRTF";
  p.distanceModel = "inverse";
  p.refDistance = ref;
  p.rolloffFactor = 1.1;
  p.maxDistance = 400;
  return p;
}

function setPos(p: PannerNode, x: number, y: number, z: number, at?: number) {
  if (p.positionX && at !== undefined) {
    p.positionX.setTargetAtTime(x, at, 0.04);
    p.positionY.setTargetAtTime(y, at, 0.04);
    p.positionZ.setTargetAtTime(z, at, 0.04);
  } else if (p.positionX) {
    p.positionX.value = x;
    p.positionY.value = y;
    p.positionZ.value = z;
  } else p.setPosition(x, y, z);
}

/** Play a buffer once from (x, y, z). */
function playAt(b: AudioBuffer | undefined, x: number, y: number, z: number, gain: number, opts: { rate?: number; ref?: number; echo?: number } = {}) {
  const a = out();
  if (!a || !b) return;
  // Far away and quiet: not worth the nodes.
  if (Math.hypot(x - ear.x, z - ear.z) > 220) return;
  const src = a.ctx.createBufferSource();
  src.buffer = b;
  src.playbackRate.value = opts.rate ?? 1;
  const g = a.ctx.createGain();
  g.gain.value = gain;
  const p = panner(a.ctx, opts.ref ?? 5);
  setPos(p, x, y, z);
  const e = a.ctx.createGain();
  e.gain.value = opts.echo ?? 0.3;
  src.connect(g).connect(p);
  p.connect(a.mix);
  p.connect(e).connect(a.send);
  src.onended = () => {
    src.disconnect();
    p.disconnect();
    e.disconnect();
  };
  src.start();
}

/** Play a buffer as your own (no place: the rickshaw's bell, its knocks). */
function play(b: AudioBuffer | undefined, gain: number, rate = 1) {
  const a = out();
  if (!a || !b) return;
  const src = a.ctx.createBufferSource();
  src.buffer = b;
  src.playbackRate.value = rate;
  const g = a.ctx.createGain();
  g.gain.value = gain;
  src.connect(g).connect(a.mix);
  const e = a.ctx.createGain();
  e.gain.value = 0.18;
  g.connect(e).connect(a.send);
  src.onended = () => {
    src.disconnect();
    e.disconnect();
  };
  src.start();
}

// ---------------------------------------------------------------------------------------------
// Little sounds for the game itself

function tone(freq: number, start: number, length: number, gain: number, type: OscillatorType = "sine", cutoff = 0) {
  const a = out();
  if (!a) return;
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
  node.connect(g).connect(a.mix);
  o.start(t);
  o.stop(t + length + 0.05);
}

/** The rickshaw's own bell: kring-kring. */
export function bell() {
  play(buf("bell", (c) => S.bellBuffer(c, 2300, 1)), 0.32);
}

/** Riding into something (or over a kerb): a dull knock, louder the harder, and a creak. */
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

// ---------------------------------------------------------------------------------------------
// The street's sounds, each from where it happens

export type HornKind = "bulb" | "car" | "bike" | "bus" | "truck" | "musical";

const HORNS: Record<HornKind, { make: (c: BaseAudioContext, v: number) => AudioBuffer; variants: number; gain: number; ref: number }> = {
  bulb: { make: (c) => S.bulbHornBuffer(c), variants: 1, gain: 0.5, ref: 5 },
  car: { make: (c, v) => S.carHornBuffer(c, v === 1), variants: 2, gain: 0.42, ref: 6 },
  bike: { make: (c) => S.bikeHornBuffer(c), variants: 1, gain: 0.34, ref: 5 },
  bus: { make: (c) => S.airHornBuffer(c, false), variants: 1, gain: 0.62, ref: 9 },
  truck: { make: (c) => S.airHornBuffer(c, true), variants: 1, gain: 0.66, ref: 9 },
  musical: { make: (c, v) => S.musicalHornBuffer(c, v), variants: 3, gain: 0.48, ref: 8 },
};

/** A horn, from (x, z). */
export function hornAt(kind: HornKind, x: number, z: number, gain = 1) {
  const h = HORNS[kind];
  const v = Math.floor(Math.random() * h.variants);
  playAt(buf(`horn-${kind}-${v}`, (c) => h.make(c, v)), x, 1.1, z, h.gain * gain, { ref: h.ref, rate: 0.97 + Math.random() * 0.06 });
}

/** Another rickshaw's bell, from (x, z): each a little differently tuned. */
export function bellAt(x: number, z: number) {
  const v = Math.floor(Math.random() * 3);
  playAt(buf(`bell-${v}`, (c) => S.bellBuffer(c, [2100, 2450, 2750][v], 5 + v)), x, 1.0, z, 0.3, { ref: 4 });
}

/** A spoon stirring tea, at the stall at (x, z). */
export function clinkAt(x: number, z: number) {
  const v = Math.floor(Math.random() * 3);
  playAt(buf(`clink-${v}`, (c) => S.clinkBuffer(c, 5 + v)), x, 1.0, z, 0.16, { ref: 2, echo: 0.15 });
}

/** A dog barking, at (x, z). */
export function barkAt(x: number, z: number) {
  const v = Math.floor(Math.random() * 3);
  playAt(buf(`bark-${v}`, (c) => S.barkBuffer(c, 9 + v)), x, 0.5, z, 0.42, { ref: 6, echo: 0.5, rate: 0.9 + Math.random() * 0.2 });
}

/** Someone talking (or shouting) at (x, y, z): a man, a woman or a child. */
export function voiceAt(who: "man" | "woman" | "child", excited: boolean, x: number, y: number, z: number, gain = 1) {
  const v = Math.floor(Math.random() * 3);
  const pitch = who === "man" ? [118, 132, 108][v] : who === "woman" ? [225, 250, 270][v] : [320, 350, 300][v];
  const key = `voice-${who}-${excited ? 1 : 0}-${v}`;
  playAt(buf(key, (c) => S.voiceBuffer(c, pitch * (excited ? 1.25 : 1), excited, 31 + v * 7 + (excited ? 3 : 0), who === "child" ? 1.6 : 2.2)), x, y, z, (excited ? 0.5 : 0.3) * gain, { ref: 3, echo: 0.25 });
}

/** A child giggling, or crying, at (x, z). */
export function giggleAt(x: number, z: number) {
  const v = Math.floor(Math.random() * 2);
  playAt(buf(`giggle-${v}`, (c) => S.giggleBuffer(c, 2 + v)), x, 1.0, z, 0.32, { ref: 3 });
}
export function cryAt(x: number, z: number) {
  playAt(buf("cry", (c) => S.cryBuffer(c, 4)), x, 1.0, z, 0.3, { ref: 3 });
}

/** Jhalmuri shaken in its tin, at (x, z). */
export function rattleAt(x: number, z: number) {
  const v = Math.floor(Math.random() * 2);
  playAt(buf(`rattle-${v}`, (c) => S.rattleBuffer(c, 6 + v)), x, 1.0, z, 0.3, { ref: 3, echo: 0.2 });
}

/** A footstep at (x, z): only close by, and quietly. */
export function stepAt(x: number, z: number) {
  if (Math.hypot(x - ear.x, z - ear.z) > 9) return;
  const v = Math.floor(Math.random() * 3);
  playAt(buf(`step-${v}`, (c) => S.stepBuffer(c, 8 + v)), x, 0.05, z, 0.14, { ref: 1.5, echo: 0.1, rate: 0.9 + Math.random() * 0.2 });
}

/** Clapping, hard, at (x, z). */
export function clapAt(x: number, z: number) {
  playAt(buf("clap", (c) => S.clapBuffer(c, 10)), x, 1.2, z, 0.45, { ref: 3, echo: 0.35 });
}

// ---------------------------------------------------------------------------------------------
// Engines: a few voices of each kind, given to the nearest vehicles of that kind

export type EngineKind = "cng" | "car" | "diesel" | "bike";

const ENGINES: Record<EngineKind, { make: (c: BaseAudioContext) => AudioBuffer; gain: number; voices: [number, number] }> = {
  cng: { make: S.cngEngineBuffer, gain: 0.5, voices: [3, 2] },
  car: { make: S.carEngineBuffer, gain: 0.3, voices: [2, 1] },
  diesel: { make: S.dieselEngineBuffer, gain: 0.62, voices: [2, 1] },
  bike: { make: S.bikeEngineBuffer, gain: 0.42, voices: [2, 1] },
};

type Voice = { src: AudioBufferSourceNode; gain: GainNode; pan: PannerNode; id: number | null; dist: number; at: number };
const pools: Partial<Record<EngineKind, Voice[]>> = {};

/** A vehicle heard this frame: who it is, what it is, where, and how hard it is going (0 to 1). */
export type Heard = { id: number; kind: EngineKind; x: number; z: number; pace: number };

function poolOf(kind: EngineKind, a: { ctx: AudioContext; mix: GainNode; send: GainNode }) {
  let pool = pools[kind];
  if (pool) return pool;
  // Not made yet (they are made in quiet moments): heard from the next time.
  const b = buffers.get(`engine-${kind}`);
  if (!b) return null;
  pool = [];
  const n = ENGINES[kind].voices[isPhone() ? 1 : 0];
  for (let i = 0; i < n; i++) {
    const src = a.ctx.createBufferSource();
    src.buffer = b;
    src.loop = true;
    const gain = a.ctx.createGain();
    gain.gain.value = 0;
    const pan = panner(a.ctx, 3);
    const e = a.ctx.createGain();
    e.gain.value = 0.12;
    src.connect(gain).connect(pan);
    pan.connect(a.mix);
    pan.connect(e).connect(a.send);
    // Each starts at a different point of the loop, so no two sound in step.
    src.start(0, (i * 0.37) % 1);
    pool.push({ src, gain, pan, id: null, dist: 0, at: 0 });
  }
  pools[kind] = pool;
  return pool;
}

/** The engines nearest the listener get the voices; each sounds from its vehicle, faster and
 * louder the harder it goes, its pitch bent as it comes and goes. A few times a second. */
export function setVehicles(list: Heard[]) {
  const a = out();
  if (!a) return;
  const now = a.ctx.currentTime;
  for (const kind of Object.keys(ENGINES) as EngineKind[]) {
    const pool = poolOf(kind, a);
    if (!pool) continue;
    const near = list
      .filter((v) => v.kind === kind)
      .map((v) => ({ v, d: Math.hypot(v.x - ear.x, v.z - ear.z) }))
      .filter((n) => n.d < 60)
      .sort((p, q) => p.d - q.d)
      .slice(0, pool.length);
    for (const voice of pool) if (voice.id !== null && !near.some((n) => n.v.id === voice.id)) voice.id = null;
    for (const n of near) {
      if (pool.some((voice) => voice.id === n.v.id)) continue;
      const free = pool.find((voice) => voice.id === null);
      if (!free) continue;
      free.id = n.v.id;
      free.dist = n.d;
      free.at = now;
      setPos(free.pan, n.v.x, 0.8, n.v.z);
    }
    for (const voice of pool) {
      const n = near.find((m) => m.v.id === voice.id);
      if (!n) {
        voice.gain.gain.setTargetAtTime(0, now, 0.15);
        continue;
      }
      setPos(voice.pan, n.v.x, 0.8, n.v.z, now);
      // Doppler: closing in, a little higher; drawing away, lower.
      const dt = Math.max(0.03, now - voice.at);
      const closing = (voice.dist - n.d) / dt;
      voice.dist = n.d;
      voice.at = now;
      const doppler = Math.min(1.08, Math.max(0.92, 343 / (343 - closing)));
      voice.src.playbackRate.setTargetAtTime((0.82 + n.v.pace * 0.5) * doppler, now, 0.12);
      voice.gain.gain.setTargetAtTime(ENGINES[kind].gain * (0.55 + 0.45 * n.v.pace), now, 0.15);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Loops that are not anywhere in particular: the city's roar, the rain, the rickshaw itself

function noiseBuffer(c: BaseAudioContext) {
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

/** Brown noise: the deep, slow rumble of a city's traffic far away. Its drift is taken out so the
 * end meets the start, and the loop never clicks. */
function brownBuffer(c: BaseAudioContext) {
  const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02;
    d[i] = last * 3.5;
  }
  const drift = d[d.length - 1] - d[0];
  for (let i = 0; i < d.length; i++) d[i] -= (drift * i) / (d.length - 1);
  return b;
}

/** A rickshaw's chain and wheels going round: soft, slightly uneven ticks. */
function chainBuffer(c: BaseAudioContext) {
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

type LoopName = "rain" | "city" | "roar" | "chain" | "road" | "murmur" | "street";
const loops: Partial<Record<LoopName, GainNode>> = {};
const sources: Partial<Record<LoopName, AudioBufferSourceNode>> = {};
let murmurPan: PannerNode | null = null;

function loop(name: LoopName, on: boolean, level: number, shape: (c: AudioContext, src: AudioNode) => AudioNode, buffer: (c: AudioContext) => AudioBuffer = noiseBuffer, ease = 0.6) {
  if (!ctx || !mix) return;
  if (!loops[name]) {
    const src = ctx.createBufferSource();
    src.buffer = buffer(ctx);
    src.loop = true;
    sources[name] = src;
    const g = ctx.createGain();
    g.gain.value = 0;
    shape(ctx, src).connect(g).connect(mix);
    src.start();
    loops[name] = g;
  }
  loops[name]!.gain.setTargetAtTime(on ? level : 0, ctx.currentTime, ease);
}

/** The rickshaw's own chain ticking and its tyres on the road, faster and louder with speed. */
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
  loop("road", k > 0.03, 0.06 * k, (c, src) => {
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 380;
    return src.connect(f);
  }, brownBuffer, 0.25);
}

/** People talking at the busy shop at (x, z), as loud as `level` (0 to 1): from there. */
export function setMurmurAt(x: number, z: number, level: number) {
  if (!ctx || !mix || !send) return;
  if (!loops.murmur) {
    // Real voices from Bangla Bazar; or, where the recording cannot play, voices made in code (four
    // seconds of them take a moment to make: wait until they have been, in a quiet moment).
    const voices = recordings === "ready" ? buffers.get("rec-crowd") : recordings === "failed" ? buffers.get("babble") : undefined;
    if (!voices) return;
    const src = loopPoints.has(voices) ? loopSource(ctx, voices, Math.random()) : ctx.createBufferSource();
    if (!loopPoints.has(voices)) {
      src.buffer = voices;
      src.loop = true;
      src.start();
    }
    const g = ctx.createGain();
    g.gain.value = 0;
    murmurPan = panner(ctx, 4);
    const e = ctx.createGain();
    e.gain.value = 0.25;
    src.connect(g).connect(murmurPan);
    murmurPan.connect(mix);
    murmurPan.connect(e).connect(send);
    loops.murmur = g;
    sources.murmur = src;
  }
  // Fading out, the voices stay where they were.
  if (murmurPan && level > 0) setPos(murmurPan, x, 1.5, z, ctx.currentTime);
  loops.murmur.gain.setTargetAtTime(Math.min(1, level) * (recordings === "ready" ? CROWD_LEVEL : 0.55), ctx.currentTime, 0.5);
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
let dogs: ReturnType<typeof setTimeout> | null = null;

/** Somewhere off in the city, `near` to `far` metres away in any direction. */
function around(near: number, far: number) {
  const a = Math.random() * Math.PI * 2;
  const r = near + Math.random() * (far - near);
  return { x: ear.x + Math.cos(a) * r, z: ear.z + Math.sin(a) * r };
}

/** How loud the recordings play (they are levelled to about -18 dBFS). */
const STREET_LEVEL = 0.28;
const CROWD_LEVEL = 0.45;
let cityOn = false;
/** How close to the road the listener is (1 on it, less in the park), as set by the scene. */
let nearRoad = 1;

/** The street recording, louder on the road than in the park. A few times a second. */
export function setStreetNear(k: number) {
  nearRoad = Math.max(0, Math.min(1, k));
  if (ctx && loops.street && cityOn) loops.street.gain.setTargetAtTime(STREET_LEVEL * (0.55 + 0.45 * nearRoad), ctx.currentTime, 0.8);
}

/** The city all round: a real Dhaka street, and, made here, a low rumble, honking from every side
 * (Dhaka never stops honking), a rickshaw's bell, now and then a dog. */
export function setCitySound(on: boolean) {
  cityOn = on;
  if (on) loadRecordings();
  const real = recordings === "ready" && buffers.get("rec-street");
  if (real && ctx && mix && !loops.street) {
    // Not always from the same moment of the recording.
    const src = loopSource(ctx, real, Math.random());
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(g).connect(mix);
    loops.street = g;
    sources.street = src;
  }
  if (loops.street && ctx) loops.street.gain.setTargetAtTime(on ? STREET_LEVEL * (0.55 + 0.45 * nearRoad) : 0, ctx.currentTime, 1.2);
  loop("city", on, real ? 0.035 : 0.07, (c, src) => {
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 200;
    return src.connect(f);
  }, brownBuffer);
  loop("roar", on && !real, 0.018, (c, src) => {
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 520;
    f.Q.value = 0.6;
    return src.connect(f);
  });
  for (const t of [distant, dogs]) if (t) clearTimeout(t);
  distant = null;
  dogs = null;
  if (!on) return;
  const honks: HornKind[] = ["car", "car", "bulb", "bulb", "bike", "bus", "musical", "truck", "car", "bike"];
  const next = () => {
    const p = around(45, 140);
    if (Math.random() < 0.22) bellAt(p.x, p.z);
    else hornAt(honks[Math.floor(Math.random() * honks.length)], p.x, p.z, 0.8);
    distant = setTimeout(next, recordings === "ready" ? 2500 + Math.random() * 6000 : 900 + Math.random() * 3200);
  };
  distant = setTimeout(next, 1500);
  const dog = () => {
    const p = around(35, 90);
    barkAt(p.x, p.z);
    dogs = setTimeout(dog, 22000 + Math.random() * 40000);
  };
  dogs = setTimeout(dog, 12000 + Math.random() * 15000);
}

/** Leaving the street: every sound stops at once and audio pauses until the next ride. */
export function stopAll() {
  cityOn = false;
  for (const t of [distant, dogs]) if (t) clearTimeout(t);
  distant = null;
  dogs = null;
  if (!ctx) return;
  for (const g of Object.values(loops)) {
    g?.gain.cancelScheduledValues(ctx.currentTime);
    g?.gain.setValueAtTime(0, ctx.currentTime);
  }
  for (const pool of Object.values(pools)) {
    for (const v of pool ?? []) {
      v.id = null;
      v.gain.gain.cancelScheduledValues(ctx.currentTime);
      v.gain.gain.setValueAtTime(0, ctx.currentTime);
    }
  }
  void ctx.suspend();
}

/** A hidden tab is silent; it picks up again when it is shown. */
export function pauseAudio(paused: boolean) {
  if (!ctx) return;
  void (paused ? ctx.suspend() : ctx.resume());
}

/** For test scripts: whether audio is running, the loop levels, and which engines are heard. */
export function audioState() {
  return {
    state: ctx?.state ?? "none",
    loops: Object.fromEntries(Object.entries(loops).map(([k, g]) => [k, g ? Number(g.gain.value.toFixed(3)) : 0])),
    engines: Object.fromEntries(Object.entries(pools).map(([k, pool]) => [k, (pool ?? []).filter((v) => v.id !== null).length])),
    distant: distant !== null,
    buffers: buffers.size,
    recordings,
  };
}
