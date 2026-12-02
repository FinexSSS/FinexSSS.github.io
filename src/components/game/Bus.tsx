"use client";

/**
 * A Dhaka local bus, drawn in code: a tall box in a hand-painted livery (the company's name in big
 * Bangla letters, stripes, the route on a board above the windscreen) gone shabby with years of
 * Dhaka traffic: dents, scrapes, rust and mud. Inside, tube lights and the shapes of passengers,
 * sitting and standing; through the windscreen, the driver; in the front door, the helper.
 */

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { fontFamilies, seeded } from "./textures";

/** Size, in metres (front is +z): a 9.6 m local bus. */
export const BUS = { w: 2.45, l: 9.6, floor: 0.45, roof: 2.95 };
const W = BUS.w / 2;
const L = BUS.l / 2;
const Y0 = BUS.floor;
const Y1 = BUS.roof;
/** Along the side, as fractions of the length from the front: the doors (left side only) and windows. */
const FRONT_DOOR = [0.17, 0.25];
const REAR_DOOR = [0.58, 0.66];
const WHEELS = [3.55, -2.45];
/** Window band, as heights on the body. */
const WIN = [1.5, 2.5];

/** What the people inside wear, darkened by the glass. */
const SHIRTS = ["#2a2622", "#232a3a", "#3a2326", "#3d3b34", "#1e2b26", "#4a4238"];

const LIVERIES = [
  { body: "#b8231c", band: "#f4efe2", stripe: "#f2c230", name: "মায়ের দোয়া পরিবহন", route: "মিরপুর ১০ – মতিঝিল", ink: "#fff6e0" },
  { body: "#1f7a3a", band: "#f2c230", stripe: "#c62828", name: "শুভযাত্রা পরিবহন", route: "গাবতলী – গুলিস্তান", ink: "#fffbe6" },
  { body: "#1e4f9c", band: "#f4efe2", stripe: "#e0402a", name: "দোয়েল পরিবহন", route: "ফার্মগেট – যাত্রাবাড়ী", ink: "#ffffff" },
];

// The atlas: each side 1024 x 256 (the side is 9.6 m by 2.5 m), then front, back and roof.
const AW = 1024;
const AH = 768;
const RECT = {
  left: [0, 0, 1024, 256],
  right: [0, 256, 1024, 256],
  front: [0, 512, 256, 256],
  back: [256, 512, 256, 256],
  roof: [512, 512, 512, 256],
} as const;

type Ctx = CanvasRenderingContext2D;

/** Where a height on the body (metres) is on a side's canvas (pixels from its top). */
const yOf = (y: number, rect: readonly number[]) => rect[1] + (1 - (y - Y0) / (Y1 - Y0)) * rect[3];

/** Paint one side: livery, windows with passengers, doors (on the left side), dents, rust and mud. */
function paintSide(ctx: Ctx, glow: Ctx, rect: readonly number[], liv: (typeof LIVERIES)[number], doors: boolean, rand: () => number, frontLeft: boolean) {
  const [x0, y0, w, h] = rect;
  // Along the bus from the front: on the left side the front is the canvas's left; on the right, its right.
  const xAt = (f: number) => x0 + (frontLeft ? f : 1 - f) * w;
  const span = (a: number, b: number) => [Math.min(xAt(a), xAt(b)), Math.abs(xAt(b) - xAt(a))] as const;
  ctx.fillStyle = liv.body;
  ctx.fillRect(x0, y0, w, h);
  // The pale band the windows sit in, and the stripes under it.
  const bandTop = yOf(WIN[1] + 0.18, rect);
  const bandBottom = yOf(WIN[0] - 0.12, rect);
  ctx.fillStyle = liv.band;
  ctx.fillRect(x0, bandTop, w, bandBottom - bandTop);
  ctx.fillStyle = liv.stripe;
  ctx.fillRect(x0, bandBottom + 4, w, 9);
  ctx.fillRect(x0, bandBottom + 18, w, 4);
  // A painted swoosh along the lower panel.
  ctx.strokeStyle = liv.stripe;
  ctx.lineWidth = 6;
  ctx.beginPath();
  for (let i = 0; i <= 40; i++) {
    const f = i / 40;
    const yy = yOf(0.95 + Math.sin(f * Math.PI * 3) * 0.12, rect);
    if (i) ctx.lineTo(xAt(f), yy);
    else ctx.moveTo(xAt(f), yy);
  }
  ctx.stroke();
  // The company's name, big, on the lower panel, read from the front backwards on both sides.
  const fam = fontFamilies().bangla;
  ctx.fillStyle = liv.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = 44;
  ctx.font = `600 ${size}px ${fam}`;
  while (ctx.measureText(liv.name).width > w * 0.42 && size > 20) {
    size -= 2;
    ctx.font = `600 ${size}px ${fam}`;
  }
  ctx.lineWidth = 5;
  ctx.strokeStyle = "rgba(0,0,0,0.55)";
  ctx.strokeText(liv.name, xAt(0.45), yOf(1.12, rect));
  ctx.fillText(liv.name, xAt(0.45), yOf(1.12, rect));

  // Windows: dark rubber frames, glass lit greenish-white by tube lights, the shapes of the people in
  // them; the same shapes, glowing, in the light map.
  const wy0 = yOf(WIN[1], rect);
  const wy1 = yOf(WIN[0], rect);
  const panes: [number, number][] = [];
  for (let f = 0.05; f < 0.95; f += 0.085) {
    const inDoor = doors && ((f + 0.07 > FRONT_DOOR[0] && f < FRONT_DOOR[1]) || (f + 0.07 > REAR_DOOR[0] && f < REAR_DOOR[1]));
    if (!inDoor) panes.push([f, f + 0.07]);
  }
  for (const [a, b] of panes) {
    const [px, pw] = span(a, b);
    ctx.fillStyle = "#121416";
    ctx.fillRect(px - 3, wy0 - 3, pw + 6, wy1 - wy0 + 6);
    // Brighter near the tube lights along the ceiling, dimmer low down.
    const lit = ctx.createLinearGradient(0, wy0, 0, wy1);
    lit.addColorStop(0, "#9db6a6");
    lit.addColorStop(1, "#4f5f57");
    ctx.fillStyle = lit;
    ctx.fillRect(px, wy0, pw, wy1 - wy0);
    const glowLit = glow.createLinearGradient(0, wy0 / 2, 0, wy1 / 2);
    glowLit.addColorStop(0, "#9cc4a8");
    glowLit.addColorStop(1, "#33453b");
    glow.fillStyle = glowLit;
    glow.fillRect(px / 2, wy0 / 2, pw / 2, (wy1 - wy0) / 2);
    // People: heads and shoulders of those sitting; now and then someone standing, an arm up to the rail.
    const people = 1 + Math.floor(rand() * 2.4);
    for (let k = 0; k < people; k++) {
      const cx = px + pw * (0.25 + rand() * 0.5);
      const standing = rand() < 0.35;
      const top = standing ? wy0 + (wy1 - wy0) * 0.08 : wy0 + (wy1 - wy0) * 0.38;
      for (const c of [ctx, glow]) {
        const s = c === glow ? 0.5 : 1;
        c.fillStyle = c === glow ? "#141a17" : SHIRTS[Math.floor(rand() * SHIRTS.length)];
        c.beginPath();
        c.ellipse(cx * s, (top + 9) * s, 7 * s, 9 * s, 0, 0, Math.PI * 2);
        c.fill();
        c.fillRect((cx - 15) * s, (top + 17) * s, 30 * s, (wy1 - top - 17) * s);
        if (standing) c.fillRect((cx + 9) * s, wy0 * s, 4 * s, 22 * s);
      }
    }
    // Bars across the open window, and a tube light's reflection on the glass above.
    ctx.fillStyle = "#1a1c1d";
    for (const k of [0.45, 0.72]) ctx.fillRect(px, wy0 + (wy1 - wy0) * k, pw, 3);
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.fillRect(px, wy0 + 3, pw, 3);
  }
  if (doors) {
    for (const [a, b] of [FRONT_DOOR, REAR_DOOR]) {
      const [px, pw] = span(a, b);
      const top = yOf(WIN[1] + 0.05, rect);
      // An open doorway: lit steps going up into the bus.
      ctx.fillStyle = "#121416";
      ctx.fillRect(px - 3, top - 3, pw + 6, y0 + h - top + 3);
      const g = ctx.createLinearGradient(0, top, 0, y0 + h);
      g.addColorStop(0, "#71877a");
      g.addColorStop(1, "#2c3330");
      ctx.fillStyle = g;
      ctx.fillRect(px, top, pw, y0 + h - top);
      ctx.fillStyle = "#2a2d2b";
      for (let s = 0; s < 3; s++) ctx.fillRect(px, y0 + h - 14 - s * 22, pw, 5);
      glow.fillStyle = "#5d7a68";
      glow.fillRect(px / 2, top / 2, pw / 2, (y0 + h - top) / 2);
      // The handrail.
      ctx.fillStyle = "#c9ccd0";
      ctx.fillRect(xAt(frontLeft ? a : b) + (frontLeft ? 3 : -6), top + 6, 3, h * 0.55);
    }
  }
  // Years of Dhaka: dents (a dark hollow with a light upper lip), scrapes, rust, and mud low down.
  for (let i = 0; i < 18; i++) {
    const cx = x0 + rand() * w;
    const cy = y0 + h * (0.45 + rand() * 0.5);
    const r = 8 + rand() * 22;
    const g = ctx.createRadialGradient(cx, cy + r * 0.25, 1, cx, cy, r);
    g.addColorStop(0, "rgba(0,0,0,0.38)");
    g.addColorStop(0.7, "rgba(0,0,0,0.12)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.4, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.2, r * 0.8, 0, Math.PI * 1.1, Math.PI * 1.9);
    ctx.stroke();
  }
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 40; i++) {
    const sx = x0 + rand() * w;
    const sy = y0 + h * (0.35 + rand() * 0.6);
    ctx.strokeStyle = rand() < 0.5 ? "rgba(255,255,255,0.35)" : "rgba(40,30,20,0.5)";
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + (rand() - 0.5) * 120, sy + (rand() - 0.5) * 14);
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const cx = x0 + rand() * w;
    const cy = y0 + h * (0.55 + rand() * 0.45);
    const r = 3 + rand() * 10;
    ctx.fillStyle = `rgba(${110 + rand() * 40},${55 + rand() * 20},${20 + rand() * 10},${0.45 + rand() * 0.35})`;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.6, r, 0, 0, Math.PI * 2);
    ctx.fill();
    // A rust streak running down from it.
    ctx.fillRect(cx - 1, cy, 2.5, r * 3 * rand());
  }
  const mud = ctx.createLinearGradient(0, y0 + h * 0.72, 0, y0 + h);
  mud.addColorStop(0, "rgba(70,55,35,0)");
  mud.addColorStop(1, "rgba(70,55,35,0.75)");
  ctx.fillStyle = mud;
  ctx.fillRect(x0, y0 + h * 0.72, w, h * 0.28);
  // Wheel arches: dark.
  for (const z of WHEELS) {
    const f = (L - z) / BUS.l;
    ctx.fillStyle = "#0d0d0e";
    ctx.beginPath();
    ctx.arc(xAt(f), y0 + h, 0.62 * (w / BUS.l), Math.PI, 0);
    ctx.fill();
  }
}

/** The front: windscreen (cut out, so the driver shows), the route board above it, headlights. */
function paintFront(ctx: Ctx, glow: Ctx, liv: (typeof LIVERIES)[number], rand: () => number) {
  const [x0, y0, w, h] = RECT.front;
  ctx.fillStyle = liv.body;
  ctx.fillRect(x0, y0, w, h);
  ctx.fillStyle = liv.band;
  ctx.fillRect(x0, yOf(1.42, RECT.front), w, 10);
  // Windscreen: transparent (cut away by the alpha test).
  const top = yOf(2.62, RECT.front);
  const bottom = yOf(1.5, RECT.front);
  ctx.fillStyle = "#101214";
  ctx.fillRect(x0 + 8, top - 4, w - 16, bottom - top + 8);
  ctx.clearRect(x0 + 12, top, w - 24, bottom - top);
  ctx.fillStyle = "#101214";
  ctx.fillRect(x0 + w / 2 - 2, top, 4, bottom - top);
  // The route, lit, above the glass.
  ctx.fillStyle = "#1a1410";
  ctx.fillRect(x0 + 18, yOf(2.9, RECT.front), w - 36, top - yOf(2.9, RECT.front) - 6);
  const fam = fontFamilies().bangla;
  ctx.fillStyle = "#ffd66b";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let size = 20;
  ctx.font = `600 ${size}px ${fam}`;
  while (ctx.measureText(liv.route).width > w - 46 && size > 10) {
    size -= 1;
    ctx.font = `600 ${size}px ${fam}`;
  }
  const ry = (yOf(2.9, RECT.front) + top - 6) / 2;
  ctx.fillText(liv.route, x0 + w / 2, ry);
  glow.fillStyle = "#ffd66b";
  glow.fillRect((x0 + 18) / 2, yOf(2.9, RECT.front) / 2, (w - 36) / 2, (top - yOf(2.9, RECT.front) - 6) / 2);
  // Grille, number plate, a painted flower or two.
  ctx.fillStyle = "#1b1c1e";
  ctx.fillRect(x0 + 60, yOf(1.05, RECT.front), w - 120, 30);
  ctx.fillStyle = "#f4f4f0";
  ctx.fillRect(x0 + w / 2 - 34, yOf(0.72, RECT.front), 68, 18);
  ctx.fillStyle = "#111";
  ctx.font = `600 11px ${fam}`;
  ctx.fillText("ঢাকা মেট্রো-ব ১১-২৪৭৩", x0 + w / 2, yOf(0.72, RECT.front) + 9);
  for (const fx of [0.18, 0.82]) {
    ctx.fillStyle = liv.stripe;
    ctx.beginPath();
    ctx.arc(x0 + w * fx, yOf(1.25, RECT.front), 10, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.beginPath();
    ctx.ellipse(x0 + rand() * w, yOf(0.6 + rand() * 0.8, RECT.front), 6 + rand() * 10, 4 + rand() * 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The back: a rear window, lights, "লোকাল", and soot from the exhaust. */
function paintBack(ctx: Ctx, glow: Ctx, liv: (typeof LIVERIES)[number]) {
  const [x0, y0, w, h] = RECT.back;
  ctx.fillStyle = liv.body;
  ctx.fillRect(x0, y0, w, h);
  const top = yOf(2.55, RECT.back);
  const bottom = yOf(1.75, RECT.back);
  ctx.fillStyle = "#121416";
  ctx.fillRect(x0 + 24, top - 3, w - 48, bottom - top + 6);
  ctx.fillStyle = "#93a796";
  ctx.fillRect(x0 + 28, top, w - 56, bottom - top);
  glow.fillStyle = "#b9d8c0";
  glow.fillRect((x0 + 28) / 2, top / 2, (w - 56) / 2, (bottom - top) / 2);
  ctx.fillStyle = liv.ink;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 26px ${fontFamilies().bangla}`;
  ctx.fillText("লোকাল", x0 + w / 2, yOf(1.4, RECT.back));
  const soot = ctx.createLinearGradient(0, y0 + h * 0.6, 0, y0 + h);
  soot.addColorStop(0, "rgba(10,10,10,0)");
  soot.addColorStop(1, "rgba(10,10,10,0.7)");
  ctx.fillStyle = soot;
  ctx.fillRect(x0, y0 + h * 0.6, w, h * 0.4);
}

/** Livery and light map for one bus. */
function busTextures(index: number) {
  const liv = LIVERIES[index % LIVERIES.length];
  const rand = seeded(97 + index * 13);
  const c = document.createElement("canvas");
  c.width = AW;
  c.height = AH;
  const g = document.createElement("canvas");
  g.width = AW / 2;
  g.height = AH / 2;
  const ctx = c.getContext("2d");
  const glow = g.getContext("2d");
  if (!ctx || !glow) throw new Error("2D canvas unavailable");
  glow.fillStyle = "#000";
  glow.fillRect(0, 0, g.width, g.height);
  paintSide(ctx, glow, RECT.left, liv, true, rand, true);
  paintSide(ctx, glow, RECT.right, liv, false, rand, false);
  paintFront(ctx, glow, liv, rand);
  paintBack(ctx, glow, liv);
  ctx.fillStyle = "#6d6f70";
  ctx.fillRect(...RECT.roof);
  ctx.fillStyle = "rgba(30,25,20,0.4)";
  for (let i = 0; i < 30; i++) ctx.fillRect(RECT.roof[0] + rand() * RECT.roof[2], RECT.roof[1] + rand() * RECT.roof[3], 10 + rand() * 40, 3 + rand() * 12);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const emissive = new THREE.CanvasTexture(g);
  emissive.colorSpace = THREE.SRGBColorSpace;
  return { map, emissive };
}

/** One quad, corners counter-clockwise seen from outside (bottom-left first), on a rect of the atlas. */
function quad(a: number[], b: number[], c: number[], d: number[], rect: readonly number[]) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3));
  const u0 = rect[0] / AW;
  const u1 = (rect[0] + rect[2]) / AW;
  // Canvas rows go down; texture v goes up (flipY).
  const v0 = 1 - (rect[1] + rect[3]) / AH;
  const v1 = 1 - rect[1] / AH;
  geo.setAttribute("uv", new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  return geo;
}

/** The body: five painted faces in one mesh. */
function bodyGeometry() {
  const parts = [
    quad([W, Y0, L], [W, Y0, -L], [W, Y1, -L], [W, Y1, L], RECT.left),
    quad([-W, Y0, -L], [-W, Y0, L], [-W, Y1, L], [-W, Y1, -L], RECT.right),
    quad([-W, Y0, L], [W, Y0, L], [W, Y1, L], [-W, Y1, L], RECT.front),
    quad([W, Y0, -L], [-W, Y0, -L], [-W, Y1, -L], [W, Y1, -L], RECT.back),
    quad([-W, Y1, L], [W, Y1, L], [W, Y1, -L], [-W, Y1, -L], RECT.roof),
  ];
  return mergeGeometries(parts);
}

/** Wheels, bumpers, mirrors and the underside: all dark, one mesh. */
function darkGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (const z of WHEELS) {
    for (const side of [-1, 1]) {
      const t = new THREE.CylinderGeometry(0.5, 0.5, 0.34, 16);
      t.rotateZ(Math.PI / 2);
      t.translate(side * (W - 0.2), 0.5, z);
      parts.push(t);
    }
  }
  for (const [z, d] of [[L + 0.08, 0.16], [-L - 0.08, 0.16]] as const) {
    const b = new THREE.BoxGeometry(BUS.w + 0.06, 0.22, d);
    b.translate(0, 0.55, z);
    parts.push(b);
  }
  const under = new THREE.BoxGeometry(BUS.w - 0.1, 0.25, BUS.l - 0.4);
  under.translate(0, Y0 + 0.02, 0);
  parts.push(under);
  // The driver's big, nearly flat wheel.
  const wheel = new THREE.TorusGeometry(0.24, 0.025, 6, 20);
  wheel.rotateX(-Math.PI / 2 + 0.45);
  wheel.translate(-0.72, 1.62, 4.3);
  parts.push(wheel);
  for (const side of [-1, 1]) {
    const arm = new THREE.BoxGeometry(0.05, 0.05, 0.5);
    arm.translate(side * (W + 0.15), 2.3, L - 0.1);
    const mirror = new THREE.BoxGeometry(0.06, 0.4, 0.22);
    mirror.translate(side * (W + 0.38), 2.15, L + 0.1);
    parts.push(arm, mirror);
  }
  return mergeGeometries(parts.map((p) => p.toNonIndexed()));
}

const DARK = new THREE.MeshStandardMaterial({ color: "#151618", roughness: 0.85 });
const INSIDE = new THREE.MeshBasicMaterial({ color: "#5d6b62", side: THREE.BackSide });
const GLASS = new THREE.MeshStandardMaterial({ color: "#0b1216", transparent: true, opacity: 0.3, roughness: 0.08, metalness: 0.6, depthWrite: false });

let shared: { body: THREE.BufferGeometry; dark: THREE.BufferGeometry; inside: THREE.BufferGeometry; glass: THREE.BufferGeometry } | null = null;
function sharedGeometry() {
  if (!shared) {
    const inside = new THREE.BoxGeometry(BUS.w - 0.08, Y1 - Y0 - 0.5, BUS.l - 0.1);
    inside.translate(0, (Y0 + 0.45 + Y1 - 0.05) / 2, 0);
    const glass = new THREE.PlaneGeometry(BUS.w - 0.2, 1.1);
    glass.translate(0, 2.06, L + 0.01);
    shared = { body: bodyGeometry(), dark: darkGeometry(), inside, glass };
  }
  return shared;
}

/** One bus body; `index` picks its livery. */
export function BusBody({ index }: { index: number }) {
  const geo = sharedGeometry();
  const material = useMemo(() => {
    const { map, emissive } = busTextures(index);
    return new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.75, roughness: 0.62, metalness: 0.15, alphaTest: 0.5 });
  }, [index]);
  useEffect(
    () => () => {
      material.map?.dispose();
      material.emissiveMap?.dispose();
      material.dispose();
    },
    [material],
  );
  return (
    <group>
      <mesh geometry={geo.body} material={material} />
      <mesh geometry={geo.inside} material={INSIDE} />
      <mesh geometry={geo.dark} material={DARK} />
      <mesh geometry={geo.glass} material={GLASS} />
    </group>
  );
}
