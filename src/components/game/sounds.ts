/**
 * Dhaka's sounds, synthesised once into short buffers (nothing is downloaded): the thumb bell of a
 * rickshaw, horns (a CNG's squeeze bulb, a car's two-tone beep, a motorbike's meep, a bus's air
 * horn, the musical hydraulic horns of trucks and buses), engines to loop (a CNG's two-stroke, a
 * diesel's clatter, a car's hum, a motorbike's single cylinder), a crowd talking, a spoon stirring
 * tea in a glass, and a dog barking somewhere down the road.
 */

type Rand = () => number;

function rng(seed: number): Rand {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

/** A biquad filter (RBJ cookbook), run sample by sample. */
function biquad(type: "lowpass" | "highpass" | "bandpass", freq: number, q: number, sr: number) {
  const w = (2 * Math.PI * freq) / sr;
  const alpha = Math.sin(w) / (2 * q);
  const cos = Math.cos(w);
  let b0: number;
  let b1: number;
  let b2: number;
  if (type === "lowpass") {
    b0 = (1 - cos) / 2;
    b1 = 1 - cos;
    b2 = (1 - cos) / 2;
  } else if (type === "highpass") {
    b0 = (1 + cos) / 2;
    b1 = -(1 + cos);
    b2 = (1 + cos) / 2;
  } else {
    b0 = alpha;
    b1 = 0;
    b2 = -alpha;
  }
  const a0 = 1 + alpha;
  const a1 = -2 * cos;
  const a2 = 1 - alpha;
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;
  return (x: number) => {
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1;
    x1 = x;
    y2 = y1;
    y1 = y;
    return y;
  };
}

/** Scale a buffer's samples so the loudest is `peak`. */
function normalise(d: Float32Array, peak = 0.9) {
  let m = 0;
  for (let i = 0; i < d.length; i++) m = Math.max(m, Math.abs(d[i]));
  if (m > 0) for (let i = 0; i < d.length; i++) d[i] *= peak / m;
  return d;
}

function make(c: BaseAudioContext, seconds: number, fill: (d: Float32Array, sr: number) => void) {
  const b = c.createBuffer(1, Math.round(c.sampleRate * seconds), c.sampleRate);
  fill(b.getChannelData(0), c.sampleRate);
  return b;
}

const saw = (phase: number) => 2 * (phase - Math.floor(phase + 0.5));
const square = (phase: number) => (phase % 1 < 0.5 ? 1 : -1);

// ---------------------------------------------------------------------------------------------
// Bells and horns

/**
 * A rickshaw's thumb bell: the striker rattling against the dome, about eighteen times a second,
 * twice ("kring-kring"); each strike rings the dome's partials, which are not in tune with each
 * other, as a bell's are not.
 */
export function bellBuffer(c: BaseAudioContext, pitch = 2300, seed = 1) {
  return make(c, 1.7, (d, sr) => {
    const rand = rng(seed);
    const partials = [
      [1, 1, 5],
      [2.32, 0.55, 8],
      [3.96, 0.3, 12],
      [5.4, 0.16, 18],
    ];
    const strikes: number[] = [];
    for (const start of [0, 0.42]) for (let t = start; t < start + 0.3; t += 1 / (16 + rand() * 4)) strikes.push(t);
    for (const t0 of strikes) {
      const s0 = Math.round(t0 * sr);
      const hit = 0.6 + rand() * 0.4;
      for (const [ratio, amp, decay] of partials) {
        const f = pitch * ratio * (1 + (rand() - 0.5) * 0.004);
        const len = Math.min(d.length - s0, Math.round((5 / decay) * sr));
        for (let i = 0; i < len; i++) d[s0 + i] += Math.sin((2 * Math.PI * f * i) / sr) * amp * hit * Math.exp((-decay * i) / sr);
      }
      // The tick of the striker, under the ring.
      for (let i = 0; i < sr * 0.0012 && s0 + i < d.length; i++) d[s0 + i] += (rand() * 2 - 1) * 0.12 * hit;
    }
    normalise(d, 0.8);
  });
}

/** A CNG's squeeze-bulb horn, twice: a reedy note that starts sharp and sags, through a nasal band. */
export function bulbHornBuffer(c: BaseAudioContext) {
  return make(c, 0.5, (d, sr) => {
    const band = biquad("bandpass", 1250, 2.2, sr);
    let phase = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const k = t < 0.22 ? t : t - 0.24;
      const on = (t < 0.2 || (t > 0.24 && t < 0.44)) && k >= 0;
      const f = k < 0.05 ? 520 - k * 1000 : 470 * Math.exp(-(k - 0.05) * 1.4);
      phase += f / sr;
      const env = on ? Math.min(1, k / 0.015) * Math.min(1, (0.19 - k) / 0.04) : 0;
      d[i] = band(saw(phase) * Math.max(0, env) + (Math.random() - 0.5) * 0.05 * Math.max(0, env));
    }
    normalise(d, 0.8);
  });
}

/** A car's electric horn: two buzzy tones a minor third apart, through the horn's resonance;
 * one long beep, or two short ones. */
export function carHornBuffer(c: BaseAudioContext, double = false) {
  return make(c, double ? 0.62 : 0.55, (d, sr) => {
    const res = biquad("bandpass", 2100, 1.4, sr);
    const low = biquad("lowpass", 4200, 0.7, sr);
    let p1 = 0;
    let p2 = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const on = double ? t < 0.2 || (t > 0.3 && t < 0.52) : t < 0.45;
      const k = double && t > 0.3 ? t - 0.3 : t;
      const len = double ? 0.21 : 0.45;
      const env = on ? Math.min(1, k / 0.012) * Math.min(1, Math.max(0, len - k) / 0.03) : 0;
      p1 += 415 / sr;
      p2 += 498 / sr;
      const x = (square(p1) + square(p2) * 0.8) * env;
      d[i] = low(res(x) + x * 0.15);
    }
    normalise(d, 0.85);
  });
}

/** A motorbike's horn: a thin "meep meep". */
export function bikeHornBuffer(c: BaseAudioContext) {
  return make(c, 0.4, (d, sr) => {
    const res = biquad("bandpass", 2600, 2, sr);
    let p = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const k = t < 0.15 ? t : t - 0.2;
      const on = t < 0.13 || (t > 0.2 && t < 0.33);
      const env = on ? Math.min(1, k / 0.008) * Math.min(1, Math.max(0, 0.13 - k) / 0.02) : 0;
      p += 640 / sr;
      d[i] = res(square(p) * env) + square(p) * env * 0.1;
    }
    normalise(d, 0.8);
  });
}

/**
 * An air horn, as on buses and lorries: two low, raspy notes that swell as the air comes through,
 * blaring, then cut off. `low` for a lorry, otherwise a bus.
 */
export function airHornBuffer(c: BaseAudioContext, low = false) {
  const [f1, f2] = low ? [185, 233] : [290, 352];
  return make(c, 1.0, (d, sr) => {
    const res = biquad("bandpass", low ? 700 : 1100, 0.9, sr);
    let p1 = 0;
    let p2 = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const env = Math.min(1, t / 0.07) * Math.min(1, Math.max(0, 0.85 - t) / 0.06);
      const bend = 1 - 0.06 * Math.exp(-t * 18);
      p1 += (f1 * bend) / sr;
      p2 += (f2 * bend) / sr;
      // Overdriven: the rasp of a horn pushed hard.
      const x = Math.tanh((saw(p1) + saw(p2)) * 1.8) * env;
      d[i] = res(x) * 0.8 + x * 0.35;
    }
    normalise(d, 0.9);
  });
}

/** The musical "hydraulic" horn of Dhaka's trucks and buses: a quick run of notes, up and back. */
export function musicalHornBuffer(c: BaseAudioContext, seed = 3) {
  const tunes = [
    [0, 4, 7, 12, 7, 12],
    [0, 7, 12, 16, 12],
    [12, 7, 4, 0, 4, 7],
  ];
  const tune = tunes[seed % tunes.length];
  const note = 0.13;
  return make(c, tune.length * note + 0.15, (d, sr) => {
    const res = biquad("bandpass", 1600, 1.2, sr);
    let p = 0;
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      const n = Math.min(tune.length - 1, Math.floor(t / note));
      const k = t - n * note;
      const last = n === tune.length - 1;
      const len = last ? note + 0.12 : note;
      const env = t < tune.length * note + 0.12 ? Math.min(1, k / 0.01) * Math.min(1, Math.max(0, len - k) / 0.02) : 0;
      p += (523 * 2 ** (tune[n] / 12)) / sr;
      const x = (saw(p) * 0.6 + square(p) * 0.4) * env;
      d[i] = res(x) + x * 0.2;
    }
    normalise(d, 0.85);
  });
}

// ---------------------------------------------------------------------------------------------
// Engines: one second each, looping seamlessly (a whole number of firings).

/** A CNG's two-stroke at idle: an uneven train of thumps with a rattle of tin on top. */
export function cngEngineBuffer(c: BaseAudioContext) {
  return make(c, 1, (d, sr) => {
    const rand = rng(7);
    const rattle = biquad("bandpass", 2300, 1.5, sr);
    const firings = 34;
    for (let n = 0; n < firings; n++) {
      const s0 = Math.round(((n + (rand() - 0.5) * 0.25) / firings) * d.length);
      const hard = 0.6 + rand() * 0.4;
      for (let i = 0; i < sr / firings; i++) {
        const k = i / sr;
        const env = Math.exp(-k * 60) * hard;
        d[(s0 + i + d.length) % d.length] += (Math.sin(2 * Math.PI * 85 * k) * 0.8 + (rand() * 2 - 1) * 0.55) * env;
      }
    }
    for (let i = 0; i < d.length; i++) d[i] += rattle((rand() * 2 - 1) * Math.abs(d[i])) * 0.35;
    normalise(d, 0.8);
  });
}

/** A diesel (bus, lorry) idling: low thumps and the hard tick of each injection. */
export function dieselEngineBuffer(c: BaseAudioContext) {
  return make(c, 1, (d, sr) => {
    const rand = rng(11);
    const tick = biquad("bandpass", 1800, 1.2, sr);
    const firings = 32;
    for (let n = 0; n < firings; n++) {
      const s0 = Math.round((n / firings) * d.length);
      const hard = 0.75 + rand() * 0.25;
      for (let i = 0; i < sr / firings * 1.5; i++) {
        const k = i / sr;
        d[(s0 + i) % d.length] += Math.sin(2 * Math.PI * 46 * k) * Math.exp(-k * 28) * hard;
        if (i < sr * 0.006) d[(s0 + i) % d.length] += tick((rand() * 2 - 1) * Math.exp(-k * 600)) * 2.2 * hard;
      }
    }
    const low = biquad("lowpass", 220, 0.7, sr);
    for (let i = 0; i < d.length; i++) d[i] += low((rand() * 2 - 1) * 0.6);
    normalise(d, 0.8);
  });
}

/** A petrol car: a smooth low hum of the firing note and its harmonics, and its tyres on the road. */
export function carEngineBuffer(c: BaseAudioContext) {
  return make(c, 1, (d, sr) => {
    const rand = rng(13);
    const base = 28;
    const tyres = biquad("bandpass", 500, 0.7, sr);
    const soft = biquad("lowpass", 1100, 0.7, sr);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      let x = 0;
      for (let h = 1; h <= 6; h++) x += Math.sin(2 * Math.PI * base * h * t + h * 1.3) / (h * 1.2);
      d[i] = x * 0.6 + soft(tyres(rand() * 2 - 1)) * 0.45;
    }
    normalise(d, 0.7);
  });
}

/** A 150 cc motorbike: a single cylinder's putt-putt, with the bark of its exhaust. */
export function bikeEngineBuffer(c: BaseAudioContext) {
  return make(c, 1, (d, sr) => {
    const rand = rng(17);
    const bark = biquad("bandpass", 420, 1.4, sr);
    const firings = 14;
    for (let n = 0; n < firings; n++) {
      const s0 = Math.round((n / firings) * d.length);
      for (let i = 0; i < sr / firings; i++) {
        const k = i / sr;
        const env = Math.exp(-k * 38);
        d[(s0 + i) % d.length] += (Math.sin(2 * Math.PI * 70 * k) + bark(rand() * 2 - 1) * 1.6) * env;
      }
    }
    normalise(d, 0.8);
  });
}

// ---------------------------------------------------------------------------------------------
// People and the rest

/**
 * Four seconds of a crowd talking, to loop: six voices, each a train of glottal pulses (its own
 * pitch, rising and falling) through two formant filters that move from vowel to vowel, syllable
 * by syllable, with pauses; heard from a few metres off, so dulled.
 */
export function babbleBuffer(c: BaseAudioContext) {
  const VOWELS = [
    [730, 1090],
    [270, 2290],
    [300, 870],
    [530, 1840],
    [570, 840],
    [660, 1720],
  ];
  return make(c, 4, (out, sr) => {
    const fade = Math.round(sr * 0.06);
    const d = new Float32Array(out.length + fade);
    const rand = rng(23);
    for (let v = 0; v < 6; v++) {
      const pitch = v % 2 ? 110 + rand() * 30 : 190 + rand() * 50;
      let phase = 0;
      let syl = 0;
      let next = 0;
      let f1 = biquad("bandpass", 600, 4, sr);
      let f2 = biquad("bandpass", 1500, 6, sr);
      let amp = 0;
      let target = 0;
      for (let i = 0; i < d.length; i++) {
        if (i >= next) {
          syl += 1;
          const pause = rand() < 0.18;
          target = pause ? 0 : 0.5 + rand() * 0.5;
          const [a, b] = VOWELS[Math.floor(rand() * VOWELS.length)];
          f1 = biquad("bandpass", a, 4, sr);
          f2 = biquad("bandpass", b, 6, sr);
          next = i + Math.round((0.09 + rand() * 0.18) * sr * (pause ? 2 : 1));
        }
        amp += (target - amp) * 0.004;
        const t = i / sr;
        const f = pitch * (1 + 0.12 * Math.sin(t * 2.1 + v) + 0.05 * Math.sin(t * 7.3 + syl));
        phase += f / sr;
        // A glottal pulse: a short, sharp burst each period.
        const pulse = phase % 1 < 0.08 ? 1 - (phase % 1) / 0.08 : 0;
        const src = pulse * 2 - 0.16 + (rand() - 0.5) * 0.15;
        d[i] += (f1(src) * 1.2 + f2(src) * 0.6) * amp;
      }
    }
    const low = biquad("lowpass", 2600, 0.7, sr);
    for (let i = 0; i < d.length; i++) d[i] = low(d[i]);
    // Make the loop's ends meet: what runs past the end fades in over the start.
    for (let i = 0; i < out.length; i++) out[i] = d[i];
    for (let i = 0; i < fade; i++) {
      const k = i / fade;
      out[i] = d[i] * k + d[out.length + i] * (1 - k);
    }
    normalise(out, 0.7);
  });
}

/** A spoon stirring tea in a glass: a quick run of bright clinks. */
export function clinkBuffer(c: BaseAudioContext, seed = 5) {
  return make(c, 1.1, (d, sr) => {
    const rand = rng(seed);
    let t = 0.02;
    const n = 5 + Math.floor(rand() * 4);
    for (let k = 0; k < n; k++) {
      const s0 = Math.round(t * sr);
      const hit = 0.5 + rand() * 0.5;
      for (const [f, a, decay] of [
        [3150, 1, 32],
        [4720, 0.6, 40],
        [6900, 0.3, 55],
      ]) {
        const ff = f * (1 + (rand() - 0.5) * 0.02);
        for (let i = 0; i < sr * 0.2 && s0 + i < d.length; i++) d[s0 + i] += Math.sin((2 * Math.PI * ff * i) / sr) * a * hit * Math.exp((-decay * i) / sr);
      }
      t += 0.1 + rand() * 0.05;
    }
    normalise(d, 0.7);
  });
}

/** A street dog, two or three barks: a rough burst, falling in pitch, through the throat's formants. */
export function barkBuffer(c: BaseAudioContext, seed = 9) {
  return make(c, 1.4, (d, sr) => {
    const rand = rng(seed);
    const n = 2 + Math.floor(rand() * 2);
    let t = 0.02;
    for (let k = 0; k < n; k++) {
      const s0 = Math.round(t * sr);
      const len = 0.16 + rand() * 0.06;
      const f1 = biquad("bandpass", 650 + rand() * 150, 3, sr);
      const f2 = biquad("bandpass", 1500 + rand() * 300, 4, sr);
      let phase = 0;
      for (let i = 0; i < len * sr && s0 + i < d.length; i++) {
        const x = i / sr / len;
        const env = Math.min(1, x / 0.04) * (1 - x) ** 1.5;
        phase += (420 - 180 * x) / sr;
        const src = (phase % 1 < 0.3 ? 1 : -0.3) + (rand() * 2 - 1) * 0.7;
        d[s0 + i] += (f1(src) + f2(src) * 0.7) * env;
      }
      t += len + 0.12 + rand() * 0.15;
    }
    normalise(d, 0.8);
  });
}

/** Two seconds of a street's echo: a few hard reflections off the buildings, then a quick tail. */
export function streetEcho(c: BaseAudioContext) {
  const len = Math.round(c.sampleRate * 1.6);
  const b = c.createBuffer(2, len, c.sampleRate);
  const rand = rng(31);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    for (const [at, g] of [
      [0.023, 0.5],
      [0.041, 0.38],
      [0.067, 0.3],
      [0.093, 0.22],
    ]) {
      const s = Math.round((at + (ch ? 0.004 : 0)) * c.sampleRate);
      d[s] += g * (rand() < 0.5 ? 1 : -1);
    }
    for (let i = 0; i < len; i++) d[i] += (rand() * 2 - 1) * 0.16 * Math.exp((-i / c.sampleRate) * 3.4);
  }
  return b;
}

// ---------------------------------------------------------------------------------------------
// The street's characters

/** One voice speaking (or shouting): glottal pulses at its own pitch through formants that move
 * from vowel to vowel, syllable by syllable, with the little pauses of speech. */
export function voiceBuffer(c: BaseAudioContext, pitch: number, excited: boolean, seed: number, seconds = 2.2) {
  const VOWELS = [
    [730, 1090],
    [270, 2290],
    [300, 870],
    [530, 1840],
    [570, 840],
    [660, 1720],
  ];
  // Women's and children's formants sit higher.
  const lift = pitch > 300 ? 1.25 : pitch > 170 ? 1.15 : 1;
  return make(c, seconds, (d, sr) => {
    const rand = rng(seed);
    let phase = 0;
    let next = 0;
    let f1 = biquad("bandpass", 600, 4, sr);
    let f2 = biquad("bandpass", 1500, 6, sr);
    let amp = 0;
    let target = 0;
    let bend = 1;
    for (let i = 0; i < d.length; i++) {
      if (i >= next) {
        const pause = rand() < (excited ? 0.08 : 0.16);
        target = pause ? 0 : (excited ? 0.75 : 0.5) + rand() * 0.25;
        const [a, b] = VOWELS[Math.floor(rand() * VOWELS.length)];
        f1 = biquad("bandpass", a * lift, 4, sr);
        f2 = biquad("bandpass", b * lift, 6, sr);
        bend = 1 + (rand() - 0.4) * (excited ? 0.35 : 0.15);
        next = i + Math.round(((excited ? 0.08 : 0.11) + rand() * 0.12) * sr * (pause ? 1.6 : 1));
      }
      amp += (target - amp) * 0.005;
      const t = i / sr;
      // Speech falls in pitch through a phrase; shouting stays up and strains.
      const f = pitch * bend * (1 - 0.12 * (t / seconds)) * (1 + 0.03 * Math.sin(t * 31));
      phase += f / sr;
      const pulse = phase % 1 < 0.08 ? 1 - (phase % 1) / 0.08 : 0;
      const src = pulse * 2 - 0.16 + (rand() - 0.5) * (excited ? 0.35 : 0.15);
      d[i] = (f1(src) * 1.2 + f2(src) * 0.7) * amp;
    }
    // In and out softly.
    const edge = Math.round(sr * 0.04);
    for (let i = 0; i < edge; i++) {
      d[i] *= i / edge;
      d[d.length - 1 - i] *= i / edge;
    }
    normalise(d, 0.8);
  });
}

/** A child's giggle: quick bright "hee-hee-hee", each a little lower. */
export function giggleBuffer(c: BaseAudioContext, seed = 2) {
  return make(c, 1.1, (d, sr) => {
    const rand = rng(seed);
    const n = 4 + Math.floor(rand() * 3);
    let t = 0.03;
    for (let k = 0; k < n; k++) {
      const s0 = Math.round(t * sr);
      const len = 0.075 + rand() * 0.03;
      const f1 = biquad("bandpass", 420, 4, sr);
      const f2 = biquad("bandpass", 2900, 6, sr);
      const breath = biquad("highpass", 2000, 0.7, sr);
      let phase = 0;
      const pitch = 520 - k * 18 + rand() * 30;
      for (let i = 0; i < len * sr && s0 + i < d.length; i++) {
        const x = i / sr / len;
        const env = Math.sin(Math.PI * x) ** 0.7;
        phase += pitch / sr;
        const pulse = phase % 1 < 0.1 ? 1 : 0;
        // A breath of "h" before each.
        const h = x < 0.3 ? breath(rand() * 2 - 1) * (0.3 - x) * 2 : 0;
        d[s0 + i] += (f1(pulse) * 0.8 + f2(pulse) * 1.1) * env + h * 0.4;
      }
      t += len + 0.05 + rand() * 0.03;
    }
    normalise(d, 0.75);
  });
}

/** A child crying: long wavering "waaah"s with sobbing breaths between. */
export function cryBuffer(c: BaseAudioContext, seed = 4) {
  return make(c, 3, (d, sr) => {
    const rand = rng(seed);
    let t = 0.05;
    while (t < 2.8) {
      const s0 = Math.round(t * sr);
      const len = 0.7 + rand() * 0.5;
      const f1 = biquad("bandpass", 900, 3, sr);
      const f2 = biquad("bandpass", 1500, 4, sr);
      let phase = 0;
      for (let i = 0; i < len * sr && s0 + i < d.length; i++) {
        const x = i / sr / len;
        const env = Math.min(1, x / 0.1) * Math.min(1, (1 - x) / 0.25);
        // Up to a wail, wavering, and down at the end.
        const pitch = (430 + 120 * Math.sin(Math.PI * Math.min(1, x * 1.4))) * (1 + 0.04 * Math.sin(i / sr * 38));
        phase += pitch / sr;
        const pulse = phase % 1 < 0.12 ? 1 : 0;
        d[s0 + i] += (f1(pulse) + f2(pulse) * 0.8 + (rand() - 0.5) * 0.15) * env;
      }
      t += len;
      // Two quick sobbing breaths.
      const hp = biquad("bandpass", 1800, 1.2, sr);
      for (let b = 0; b < 2; b++) {
        const b0 = Math.round((t + b * 0.13) * sr);
        for (let i = 0; i < 0.08 * sr && b0 + i < d.length; i++) d[b0 + i] += hp(rand() * 2 - 1) * Math.sin((Math.PI * i) / (0.08 * sr)) * 0.5;
      }
      t += 0.32 + rand() * 0.2;
    }
    normalise(d, 0.75);
  });
}

/** Jhalmuri being shaken in its tin: a quick run of bright, tinny rattles, then a pause. */
export function rattleBuffer(c: BaseAudioContext, seed = 6) {
  return make(c, 1.6, (d, sr) => {
    const rand = rng(seed);
    const modes = [2650, 3900, 5400, 7100];
    const shakes = 9 + Math.floor(rand() * 4);
    for (let k = 0; k < shakes; k++) {
      const s0 = Math.round((0.03 + k * (0.105 + rand() * 0.015)) * sr);
      const hit = 0.6 + rand() * 0.4;
      // Puffed rice against tin: a burst of noise ringing the tin's modes.
      for (const f of modes) {
        const ff = f * (1 + (rand() - 0.5) * 0.03);
        for (let i = 0; i < 0.05 * sr && s0 + i < d.length; i++) d[s0 + i] += Math.sin((2 * Math.PI * ff * i) / sr) * hit * Math.exp((-70 * i) / sr) * (0.4 + rand() * 0.6) * 0.5;
      }
      for (let i = 0; i < 0.03 * sr && s0 + i < d.length; i++) d[s0 + i] += (rand() * 2 - 1) * hit * Math.exp((-120 * i) / sr) * 0.6;
    }
    normalise(d, 0.7);
  });
}

/** A footstep in sandals on concrete: the slap of the sole and a little scuff. */
export function stepBuffer(c: BaseAudioContext, seed = 8) {
  return make(c, 0.16, (d, sr) => {
    const rand = rng(seed);
    const slap = biquad("bandpass", 1400 + rand() * 500, 1.3, sr);
    const thump = biquad("lowpass", 180, 0.7, sr);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      d[i] = slap(rand() * 2 - 1) * Math.exp(-t * 90) * 1.2 + thump(rand() * 2 - 1) * Math.exp(-t * 40) * 2 + (rand() * 2 - 1) * 0.06 * Math.exp(-t * 25);
    }
    normalise(d, 0.6);
  });
}

/** Clapping with flat palms, hard and loud, twice and twice again. */
export function clapBuffer(c: BaseAudioContext, seed = 10) {
  return make(c, 1.3, (d, sr) => {
    const rand = rng(seed);
    for (const at of [0.02, 0.24, 0.62, 0.84]) {
      const s0 = Math.round((at + rand() * 0.02) * sr);
      const body = biquad("bandpass", 1050 + rand() * 250, 1.6, sr);
      for (let i = 0; i < 0.09 * sr && s0 + i < d.length; i++) {
        const t = i / sr;
        d[s0 + i] += body(rand() * 2 - 1) * Math.exp(-t * 55) * 1.6 + (rand() * 2 - 1) * Math.exp(-t * 160) * 0.5;
      }
    }
    normalise(d, 0.8);
  });
}
