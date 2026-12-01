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
    for (const at of [0, 0.19]) tone(640, at, 0.13, v, "square", 1800);
  } else if (kind === "car") {
    tone(415, 0, 0.42, v, "sawtooth", 1500);
    tone(523, 0, 0.42, v * 0.8, "sawtooth", 1500);
  } else {
    tone(233, 0, 0.75, v * 1.2, "sawtooth", 900);
    tone(294, 0, 0.75, v, "sawtooth", 900);
  }
}

/** A looping buffer of noise, for rain and the city's hum. */
function noiseBuffer(c: AudioContext) {
  const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

const loops: Partial<Record<"rain" | "city", GainNode>> = {};

function loop(name: "rain" | "city", on: boolean, level: number, shape: (c: AudioContext, src: AudioNode) => AudioNode) {
  const a = out();
  if (!a) return;
  if (!loops[name]) {
    const src = a.ctx.createBufferSource();
    src.buffer = noiseBuffer(a.ctx);
    src.loop = true;
    const g = a.ctx.createGain();
    g.gain.value = 0;
    shape(a.ctx, src).connect(g).connect(a.master);
    src.start();
    loops[name] = g;
  }
  loops[name]!.gain.setTargetAtTime(on ? level : 0, a.ctx.currentTime, 0.6);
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
