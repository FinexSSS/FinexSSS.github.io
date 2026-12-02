/**
 * Textures drawn on a canvas: shop signs, lit windows, rickshaw art. Text goes through the
 * browser's own shaping, so Bangla conjuncts render correctly.
 */

import * as THREE from "three";

let families = { sans: "sans-serif", mono: "monospace", bangla: "sans-serif" };

/** Read the page's font families (set by next/font as CSS variables) once fonts are loaded. */
export async function prepareFonts() {
  const css = getComputedStyle(document.documentElement);
  const pick = (v: string, fallback: string) => css.getPropertyValue(v).trim() || fallback;
  families = {
    sans: pick("--font-inter", "sans-serif"),
    mono: pick("--font-mono-face", "monospace"),
    bangla: pick("--font-bangla-face", "sans-serif"),
  };
  try {
    await Promise.all([
      document.fonts.load(`600 64px ${families.sans}`),
      document.fonts.load(`600 64px ${families.bangla}`, "অআকখক্ষ"),
      document.fonts.load(`500 32px ${families.mono}`),
    ]);
  } catch {
    // Signs fall back to system fonts.
  }
}

/** The font families signs are drawn in (read by prepareFonts). */
export const fontFamilies = () => families;

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  return { c, ctx };
}

function finish(c: HTMLCanvasElement, repeat?: [number, number]) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(...repeat);
  }
  return t;
}

const hasBangla = (s: string) => /[ঀ-৿]/.test(s);

/** A neon shop sign. */
export function signTexture(text: string, colour: string, width = 1024, height = 192) {
  const { c, ctx } = canvas(width, height);
  ctx.fillStyle = "#0b0d12";
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 6;
  ctx.globalAlpha = 0.5;
  ctx.strokeRect(10, 10, width - 20, height - 20);
  ctx.globalAlpha = 1;
  let size = height * 0.5;
  const font = () => `600 ${size}px ${hasBangla(text) ? `${families.sans}, ${families.bangla}` : families.sans}`;
  ctx.font = font();
  while (ctx.measureText(text).width > width - 80 && size > 20) {
    size -= 4;
    ctx.font = font();
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = colour;
  for (const blur of [40, 18, 6]) {
    ctx.shadowBlur = blur;
    ctx.fillStyle = colour;
    ctx.fillText(text, width / 2, height / 2 + size * 0.04);
  }
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#fff8ec";
  ctx.globalAlpha = 0.85;
  ctx.fillText(text, width / 2, height / 2 + size * 0.04);
  return finish(c);
}

/** A big painted letter or word, for the sign painter's wall and the pond. `aspect` widens the
 * canvas for words; the text shrinks to fit. */
export function glyphTexture(text: string, colour: string, bg = "#00000000", size = 512, aspect = 1) {
  const w = size * aspect;
  const { c, ctx } = canvas(w, size);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, size);
  let px = size * 0.62;
  ctx.font = `600 ${px}px ${families.bangla}`;
  while (ctx.measureText(text).width > w * 0.9 && px > 24) {
    px -= 8;
    ctx.font = `600 ${px}px ${families.bangla}`;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = colour;
  ctx.shadowBlur = 30;
  ctx.fillStyle = colour;
  ctx.fillText(text, w / 2, size * 0.54);
  return finish(c);
}

/** Small random numbers that repeat for the same seed. */
export function seeded(seed: number) {
  let x = seed >>> 0 || 1;
  return () => {
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

/** A facade: a grid of windows, some lit warm, some dark, each with a grille and a sill, on a plain
 * wall colour, or on real plaster (`plaster`, tiled `tiles` times across) tinted by that colour. */
export function facadeTexture(wall: string, seed: number, cols = 6, rows = 4, lit = 0.55, plaster?: CanvasImageSource, tiles = 2) {
  const w = 512;
  const h = 512;
  const { c, ctx } = canvas(w, h);
  ctx.fillStyle = wall;
  ctx.fillRect(0, 0, w, h);
  if (plaster) {
    const t = w / tiles;
    for (let y = 0; y < h; y += t) for (let x = 0; x < w; x += t) ctx.drawImage(plaster, x, y, t, t);
    // Tint the plaster with the building's colour, a little lighter so the texture still shows.
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = wall;
    ctx.globalAlpha = 0.82;
    ctx.fillRect(0, 0, w, h);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
  const rand = seeded(seed);
  const cw = w / cols;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const on = rand() < lit;
      const warm = rand();
      // Most Dhaka windows that are lit are lit by tube lights: cool white; some by warmer bulbs.
      ctx.fillStyle = on ? (warm < 0.6 ? "#eef6ff" : warm < 0.88 ? "#ffd9a3" : "#ffc4d6") : "#151821";
      const x = k * cw + cw * 0.22;
      const y = r * rh + rh * 0.2;
      ctx.fillRect(x, y, cw * 0.56, rh * 0.55);
      // An iron grille over the window, as on nearly every Dhaka window, and a sill below.
      ctx.fillStyle = on ? "rgba(20,16,10,0.55)" : "rgba(120,125,135,0.35)";
      for (let b = 1; b < 5; b++) ctx.fillRect(x + (cw * 0.56 * b) / 5 - 1, y, 2, rh * 0.55);
      ctx.fillRect(x, y + rh * 0.27, cw * 0.56, 2);
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(x - cw * 0.03, y + rh * 0.55, cw * 0.62, Math.max(3, rh * 0.04));
      // Monsoon stains: dark streaks run down the plaster from the corners of each sill.
      for (const sx of [x + cw * 0.02, x + cw * 0.5]) {
        if (rand() < 0.35) continue;
        const len = rh * (0.25 + rand() * 0.55);
        const g = ctx.createLinearGradient(0, y + rh * 0.58, 0, y + rh * 0.58 + len);
        g.addColorStop(0, "rgba(25,22,18,0.38)");
        g.addColorStop(1, "rgba(25,22,18,0)");
        ctx.fillStyle = g;
        ctx.fillRect(sx, y + rh * 0.58, cw * (0.04 + rand() * 0.06), len);
      }
    }
  }
  // Damp along the top of the wall, where the roof's rain runs over.
  const damp = ctx.createLinearGradient(0, 0, 0, h * 0.12);
  damp.addColorStop(0, "rgba(20,24,18,0.4)");
  damp.addColorStop(1, "rgba(20,24,18,0)");
  ctx.fillStyle = damp;
  ctx.fillRect(0, 0, w, h * 0.12);
  return finish(c);
}

/** Emission for a facade: only the lit windows glow. */
export function facadeGlowTexture(seed: number, cols = 6, rows = 4, lit = 0.55) {
  const { c, ctx } = canvas(512, 512);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, 512, 512);
  const rand = seeded(seed);
  const cw = 512 / cols;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) {
      const on = rand() < lit;
      const warm = rand();
      if (!on) continue;
      ctx.fillStyle = warm < 0.6 ? "#dcebff" : warm < 0.88 ? "#ffc27a" : "#ffa8c4";
      ctx.fillRect(k * cw + cw * 0.22, r * rh + rh * 0.2, cw * 0.56, rh * 0.55);
    }
  }
  return finish(c);
}

/**
 * The city's blocks, four kinds in one 512 x 512 atlas, each tile 4 bays (12 m) by 4 floors
 * (12.4 m): plastered walls, near white (the block's own colour tints them), with a sunshade slab
 * over every window, iron grilles, a balcony here and there with its railing, AC boxes, and the
 * monsoon's black streaks. In the light map: tube lights (most windows that are lit, cool white),
 * some warmer bulbs, curtains glowing pink or blue, and the dark of everyone asleep.
 */
export function cityBlockTextures() {
  const S = 512;
  const T = S / 2;
  const { c, ctx } = canvas(S, S);
  const { c: gc, ctx: g } = canvas(S, S);
  g.fillStyle = "#000";
  g.fillRect(0, 0, S, S);
  const rand = seeded(4242);
  for (let v = 0; v < 4; v++) {
    const ox = (v % 2) * T;
    const oy = (1 - Math.floor(v / 2)) * T;
    // The wall: off-white plaster, unevenly weathered.
    ctx.fillStyle = "#ece7dc";
    ctx.fillRect(ox, oy, T, T);
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = `rgba(${90 + rand() * 40},${85 + rand() * 30},${70 + rand() * 25},${0.04 + rand() * 0.08})`;
      ctx.fillRect(ox + rand() * T, oy + rand() * T, 6 + rand() * 40, 4 + rand() * 30);
    }
    const bay = T / 4;
    const floor = T / 4;
    const balconies = v === 1 || v === 3;
    for (let f = 0; f < 4; f++) {
      const y = oy + f * floor;
      for (let b = 0; b < 4; b++) {
        const x = ox + b * bay;
        const wide = balconies && (b === 1 || b === 2);
        const wx = x + bay * (wide ? 0.08 : 0.2);
        const ww = bay * (wide ? 0.84 : 0.6);
        const wy = y + floor * 0.26;
        const wh = floor * (wide ? 0.62 : 0.46);
        // Glass (dark by day-light shading; the light map makes the lit ones glow).
        ctx.fillStyle = "#1b1f24";
        ctx.fillRect(wx, wy, ww, wh);
        const r = rand();
        const lit = r < 0.36 ? "#e6f2ff" : r < 0.5 ? "#ffd29a" : r < 0.56 ? "#ffb0c8" : r < 0.6 ? "#a9d0ff" : null;
        if (lit) {
          g.fillStyle = lit;
          // Not always the whole window: a curtain half drawn.
          const part = rand() < 0.3 ? 0.4 + rand() * 0.4 : 1;
          g.fillRect(wx, wy + wh * (1 - part), ww, wh * part);
        }
        // Iron grille: bars and a cross rail, over glass and glow alike.
        for (const k of [ctx, g]) {
          k.fillStyle = k === g ? "rgba(0,0,0,0.75)" : "rgba(60,62,66,0.9)";
          for (let i = 1; i < 6; i++) k.fillRect(wx + (ww * i) / 6 - 0.7, wy, 1.4, wh);
          k.fillRect(wx, wy + wh * 0.5, ww, 1.4);
        }
        // A balcony's railing across the bottom half, and what is drying on it.
        if (wide) {
          ctx.fillStyle = "#5d6066";
          ctx.fillRect(wx - 2, wy + wh * 0.55, ww + 4, 2);
          for (let i = 0; i <= 10; i++) ctx.fillRect(wx + (ww * i) / 10, wy + wh * 0.55, 1.2, wh * 0.45);
          g.fillStyle = "rgba(0,0,0,0.8)";
          g.fillRect(wx, wy + wh * 0.55, ww, wh * 0.45);
          if (rand() < 0.6) {
            const cloth = ["#c0392b", "#2e86c1", "#f1c40f", "#8e44ad", "#16a085", "#ecf0f1"][Math.floor(rand() * 6)];
            ctx.fillStyle = cloth;
            ctx.fillRect(wx + ww * rand() * 0.6, wy + wh * 0.6, ww * 0.3, wh * 0.3);
          }
        }
        // The sunshade slab over the window, its shadow under it, and a sill.
        ctx.fillStyle = "#cfc9bc";
        ctx.fillRect(wx - bay * 0.06, wy - floor * 0.09, ww + bay * 0.12, floor * 0.06);
        ctx.fillStyle = "rgba(0,0,0,0.35)";
        ctx.fillRect(wx - bay * 0.06, wy - floor * 0.03, ww + bay * 0.12, floor * 0.05);
        ctx.fillStyle = "rgba(0,0,0,0.3)";
        ctx.fillRect(wx - 1, wy + wh, ww + 2, 2);
        // An AC box under some windows.
        if (!wide && rand() < 0.18) {
          ctx.fillStyle = "#d9d9d4";
          ctx.fillRect(wx + ww * 0.2, wy + wh + 3, ww * 0.6, floor * 0.13);
          ctx.fillStyle = "rgba(0,0,0,0.3)";
          ctx.fillRect(wx + ww * 0.25, wy + wh + 6, ww * 0.5, 1.5);
        }
        // Monsoon stains running down from the slab's ends.
        for (const sx of [wx - bay * 0.05, wx + ww + bay * 0.02]) {
          if (rand() < 0.4) continue;
          const len = floor * (0.3 + rand() * 0.9);
          const st = ctx.createLinearGradient(0, wy - floor * 0.03, 0, wy + len);
          st.addColorStop(0, "rgba(30,28,22,0.45)");
          st.addColorStop(1, "rgba(30,28,22,0)");
          ctx.fillStyle = st;
          ctx.fillRect(sx, wy - floor * 0.03, bay * (0.03 + rand() * 0.05), len);
        }
      }
      // The floor line: a band where each slab meets the wall.
      ctx.fillStyle = "rgba(0,0,0,0.12)";
      ctx.fillRect(ox, y + floor - 2, T, 2);
    }
  }
  return { map: finish(c), emissive: finish(gc) };
}

/** Rooftop billboards, lit: four ads in a 512 x 256 atlas (2 x 2). */
export function billboardTextures() {
  const { c, ctx } = canvas(512, 256);
  const ads = [
    { bg: "#d62828", ink: "#ffffff", top: "আলো পেইন্টস", line: "রঙে রঙে ঘর সাজান" },
    { bg: "#1d3557", ink: "#ffd166", top: "সোনালী টেলিকম", line: "রিচার্জ · বিকাশ · ফ্লেক্সি" },
    { bg: "#2a9d8f", ink: "#ffffff", top: "নিউ মডেল কোচিং", line: "ভর্তি চলছে · ২০২৭" },
    { bg: "#f4a261", ink: "#1d1d1d", top: "ঢাকা ডেন্টাল কেয়ার", line: "সকাল ১০টা - রাত ১০টা" },
  ];
  ads.forEach((a, i) => {
    const x = (i % 2) * 256;
    const y = Math.floor(i / 2) * 128;
    ctx.fillStyle = a.bg;
    ctx.fillRect(x, y, 256, 128);
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.fillRect(x, y, 256, 40);
    ctx.fillStyle = a.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    let size = 40;
    ctx.font = `600 ${size}px ${families.bangla}`;
    while (ctx.measureText(a.top).width > 232 && size > 18) {
      size -= 2;
      ctx.font = `600 ${size}px ${families.bangla}`;
    }
    ctx.fillText(a.top, x + 128, y + 50);
    ctx.font = `600 18px ${families.bangla}`;
    ctx.fillText(a.line, x + 128, y + 98);
  });
  return finish(c);
}

export function rickshawArtTexture() {
  const w = 512;
  const h = 256;
  const { c, ctx } = canvas(w, h);
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#1d3fa8");
  g.addColorStop(1, "#0e1f5c");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#ffd23f";
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, w - 24, h - 24);
  ctx.strokeStyle = "#e63946";
  ctx.lineWidth = 5;
  ctx.strokeRect(26, 26, w - 52, h - 52);
  const flower = (x: number, y: number, r: number, petal: string, mid: string) => {
    ctx.fillStyle = petal;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.75, r * 0.45, a, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = mid;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  };
  flower(110, 128, 34, "#ff4f8b", "#ffd23f");
  flower(256, 112, 44, "#ff8c42", "#fff3b0");
  flower(402, 128, 34, "#ff4f8b", "#ffd23f");
  ctx.fillStyle = "#3ddc97";
  for (const x of [176, 336]) {
    ctx.beginPath();
    ctx.ellipse(x, 168, 34, 12, -0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  return finish(c);
}

/** A checked lungi for the rickshaw puller. */
export function checksTexture() {
  const { c, ctx } = canvas(64, 64);
  ctx.fillStyle = "#1f5f8b";
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  for (let i = 0; i < 64; i += 16) {
    ctx.fillRect(i, 0, 4, 64);
    ctx.fillRect(0, i, 64, 4);
  }
  return finish(c, [3, 3]);
}

const glows = new Map<string, THREE.CanvasTexture>();

/** A soft round glow for lamps, fireflies and light pools on the road. Shared per colour. */
export function glowTexture(colour = "#ffd28a") {
  const cached = glows.get(colour);
  if (cached) return cached;
  const { c, ctx } = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, colour);
  g.addColorStop(0.25, colour + "aa");
  g.addColorStop(1, colour + "00");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const t = finish(c);
  glows.set(colour, t);
  return t;
}

/** A chalkboard with a few lines of chalk text. */
export function chalkboardTexture(lines: string[]) {
  const { c, ctx } = canvas(768, 432);
  ctx.fillStyle = "#1d3b2c";
  ctx.fillRect(0, 0, 768, 432);
  ctx.strokeStyle = "#8a6a43";
  ctx.lineWidth = 24;
  ctx.strokeRect(0, 0, 768, 432);
  ctx.fillStyle = "rgba(240,240,230,0.92)";
  ctx.font = `500 46px ${families.mono}`;
  lines.forEach((l, i) => ctx.fillText(l, 52, 110 + i * 82));
  return finish(c);
}

/** A soft dark oval for under vehicles and the rickshaw. */
export function shadowTexture() {
  const { c, ctx } = canvas(128, 128);
  const g = ctx.createRadialGradient(64, 64, 6, 64, 64, 64);
  g.addColorStop(0, "rgba(0,0,0,0.85)");
  g.addColorStop(0.55, "rgba(0,0,0,0.5)");
  g.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  return finish(c);
}

/** A paper poster pasted on a wall, as on every wall in Dhaka: a coloured sheet, a Bangla
 * headline, a line under it and a phone number, slightly torn at one corner. */
export function posterTexture(headline: string, line: string, paper: string, ink: string, seed: number) {
  const w = 256;
  const h = 360;
  const { c, ctx } = canvas(w, h);
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, w, h);
  // Paper grain and a water stain.
  const rand = seeded(seed);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = `rgba(0,0,0,${rand() * 0.06})`;
    ctx.fillRect(rand() * w, rand() * h, 2, 2);
  }
  ctx.fillStyle = "rgba(90,60,20,0.12)";
  ctx.beginPath();
  ctx.ellipse(w * (0.3 + rand() * 0.4), h * 0.8, 70, 40, rand(), 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  let size = 64;
  ctx.font = `700 ${size}px ${families.bangla}`;
  while (ctx.measureText(headline).width > w - 24 && size > 24) {
    size -= 4;
    ctx.font = `700 ${size}px ${families.bangla}`;
  }
  ctx.fillText(headline, w / 2, 110);
  ctx.font = `600 26px ${families.bangla}`;
  ctx.fillText(line, w / 2, 175);
  ctx.fillRect(40, 200, w - 80, 3);
  ctx.font = `600 30px ${families.mono}`;
  ctx.fillText(`01${Math.floor(rand() * 9 + 1)}${String(Math.floor(rand() * 1e8)).padStart(8, "0")}`, w / 2, 260);
  // A torn corner.
  ctx.globalCompositeOperation = "destination-out";
  ctx.beginPath();
  ctx.moveTo(w, h);
  ctx.lineTo(w - 50 - rand() * 30, h);
  ctx.lineTo(w, h - 40 - rand() * 30);
  ctx.fill();
  ctx.globalCompositeOperation = "source-over";
  return finish(c);
}

/** A hand-painted shop board, as on every cha stall: a bright border, flowers in the corners and
 * Bangla lettering. */
export function boardTexture(headline: string, line: string, bg: string, ink: string, border: string) {
  const w = 512;
  const h = 160;
  const { c, ctx } = canvas(w, h);
  ctx.fillStyle = border;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = bg;
  ctx.fillRect(12, 12, w - 24, h - 24);
  const corners: [number, number][] = [
    [32, 32],
    [w - 32, 32],
    [32, h - 32],
    [w - 32, h - 32],
  ];
  for (const [x, y] of corners) {
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.fillStyle = i % 2 ? "#ff4f7b" : "#ffd23f";
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 8, y + Math.sin(a) * 8, 6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#2a9d8f";
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = 70;
  ctx.font = `600 ${size}px ${families.bangla}`;
  while (ctx.measureText(headline).width > w - 110 && size > 28) {
    size -= 4;
    ctx.font = `600 ${size}px ${families.bangla}`;
  }
  ctx.fillText(headline, w / 2, h * 0.42);
  ctx.font = `600 28px ${families.bangla}`;
  ctx.fillText(line, w / 2, h * 0.8);
  return finish(c);
}

type Interior = { wall: string; goods: string[]; rows: number; desks?: boolean; board?: string };

/** What each kind of shop looks like inside, through its door. */
const INTERIORS: Record<string, Interior> = {
  repair: { wall: "#e9eef2", goods: ["#1d2126", "#2f6fd6", "#d63b3b", "#f2f2f2", "#ffb020"], rows: 3 },
  stall: { wall: "#f1dca6", goods: ["#c98b3b", "#e7c06a", "#a8562a", "#d23b2f", "#3a8fd6"], rows: 2 },
  painter: { wall: "#f3ead7", goods: ["#e63946", "#ffd23f", "#2a9d8f", "#3d7fff", "#ff7a6b"], rows: 1, board: "#ffd23f" },
  depot: { wall: "#e3edf4", goods: ["#f6f3ea", "#e9f1f7", "#d7dde3", "#f6c445"], rows: 3 },
  garage: { wall: "#b9b2a4", goods: ["#3a3f45", "#8a1c1c", "#c9a227", "#5b6168"], rows: 2 },
  archive: { wall: "#efdcb8", goods: ["#7b1e1e", "#1f3a6b", "#c08a2b", "#2f5d3a", "#1b1b1b"], rows: 4 },
  university: { wall: "#e8e2d4", goods: ["#5b4a3a", "#8c4a2f", "#efe6d2"], rows: 1, board: "#c8b48a" },
  office: { wall: "#eef4f8", goods: ["#1d2a36", "#5fd0ff"], rows: 0, desks: true },
  school: { wall: "#d9e8d2", goods: ["#5b4a3a", "#efe6d2"], rows: 1, board: "#24452f" },
  stage: { wall: "#f0d3c2", goods: ["#e63946", "#ffd23f", "#2a9d8f"], rows: 1 },
};

/**
 * A shop's lit interior seen through its door or under its half-raised shutter: a wall in the
 * light of a tube light, shelves of whatever it sells (or desks, or a board), a clock, a calendar
 * and a ceiling fan, darker at the edges so it reads as a room behind the opening.
 */
export function interiorTexture(kind: string, seed: number, aspect: number) {
  const look = INTERIORS[kind] ?? INTERIORS.repair;
  const h = 256;
  const w = Math.round(h * aspect);
  const { c, ctx } = canvas(w, h);
  const rand = seeded(seed);
  // The wall, brightest under the light at the top.
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#fffaf0");
  g.addColorStop(0.25, look.wall);
  g.addColorStop(1, "#6b5a45");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  // Floor.
  ctx.fillStyle = "#5a4a38";
  ctx.fillRect(0, h * 0.86, w, h * 0.14);
  // Shelves of goods.
  for (let r = 0; r < look.rows; r++) {
    const y = h * (0.34 + r * (0.46 / Math.max(1, look.rows)));
    ctx.fillStyle = "#6e4f30";
    ctx.fillRect(w * 0.06, y, w * 0.88, 4);
    let x = w * 0.07;
    while (x < w * 0.92) {
      const gw = 5 + rand() * 12;
      const gh = 10 + rand() * 18;
      ctx.fillStyle = look.goods[Math.floor(rand() * look.goods.length)];
      ctx.fillRect(x, y - gh, gw, gh);
      x += gw + 1 + rand() * 3;
    }
  }
  // Desks with glowing monitors, or a board on the wall.
  if (look.desks) {
    for (let i = 0; i < 3; i++) {
      const x = w * (0.12 + i * 0.3);
      ctx.fillStyle = "#c9ced3";
      ctx.fillRect(x, h * 0.62, w * 0.22, 6);
      ctx.fillStyle = "#1d2a36";
      ctx.fillRect(x + w * 0.05, h * 0.47, w * 0.12, h * 0.13);
      ctx.fillStyle = "#5fd0ff";
      ctx.fillRect(x + w * 0.055, h * 0.48, w * 0.11, h * 0.11);
    }
  }
  if (look.board) {
    ctx.fillStyle = look.board;
    ctx.fillRect(w * 0.18, h * 0.3, w * 0.5, h * 0.3);
    ctx.fillStyle = "rgba(255,255,255,0.6)";
    for (let i = 0; i < 4; i++) ctx.fillRect(w * 0.22, h * (0.35 + i * 0.06), w * (0.2 + rand() * 0.2), 2);
  }
  // A wall clock and a calendar with its red header.
  ctx.fillStyle = "#fdfdfd";
  ctx.beginPath();
  ctx.arc(w * 0.82, h * 0.2, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#333";
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w * 0.82, h * 0.2);
  ctx.lineTo(w * 0.82 + 5, h * 0.2 - 3);
  ctx.stroke();
  ctx.fillStyle = "#f7f3ea";
  ctx.fillRect(w * 0.08, h * 0.08, 18, 24);
  ctx.fillStyle = "#c62828";
  ctx.fillRect(w * 0.08, h * 0.08, 18, 6);
  // The ceiling fan and the tube light.
  ctx.fillStyle = "rgba(40,35,30,0.85)";
  ctx.fillRect(w * 0.5 - 1, 0, 2, 12);
  ctx.beginPath();
  ctx.ellipse(w * 0.5, 13, 40, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(w * 0.3, 2, w * 0.4, 3);
  // Darker towards the edges of the opening.
  const v = ctx.createRadialGradient(w / 2, h * 0.45, h * 0.2, w / 2, h * 0.45, Math.max(w, h) * 0.75);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(20,12,4,0.55)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, h);
  return finish(c);
}

/** A shop's flex board: a bright printed banner with its name in Bangla and a phone number. */
export function flexTexture(name: string, phone: string, bg: string, ink: string) {
  const w = 1024;
  const h = 166;
  const { c, ctx } = canvas(w, h);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // A printed border and a glossy band, as on vinyl.
  ctx.strokeStyle = ink;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, w - 20, h - 20);
  ctx.globalAlpha = 0.12;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h * 0.35);
  ctx.globalAlpha = 1;
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = 84;
  ctx.font = `600 ${size}px ${families.bangla}`;
  while (ctx.measureText(name).width > w - 80 && size > 40) {
    size -= 4;
    ctx.font = `600 ${size}px ${families.bangla}`;
  }
  ctx.fillText(name, w / 2, h * 0.44);
  ctx.font = `600 26px ${families.bangla}`;
  ctx.fillText(`মোবাইল: ${phone}`, w / 2, h * 0.82);
  return finish(c);
}

/** An iron balcony grille: upright bars, a band of loops through the middle, a frame. */
export function grilleTexture() {
  const s = 128;
  const { c, ctx } = canvas(s, s);
  ctx.clearRect(0, 0, s, s);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, s, 5);
  ctx.fillRect(0, s - 5, s, 5);
  for (let x = 4; x < s; x += 14) ctx.fillRect(x, 0, 3, s);
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 3;
  for (let x = 11; x < s; x += 14) {
    ctx.beginPath();
    ctx.arc(x, s * 0.5, 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  t.repeat.set(3, 1);
  return t;
}
