/** Small sounds made with WebAudio, so nothing has to be downloaded. */

let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(m: boolean) {
  muted = m;
}

/** Call from a click or key press: browsers only allow audio after a user gesture. */
export function wakeAudio() {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
  }
  void ctx.resume();
}

function tone(freq: number, start: number, length: number, gain: number, type: OscillatorType = "sine") {
  if (!ctx || muted) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  const t = ctx.currentTime + start;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + length);
  o.connect(g).connect(ctx.destination);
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
