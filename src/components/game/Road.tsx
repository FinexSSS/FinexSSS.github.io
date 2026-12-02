"use client";

/**
 * The road as Dhaka keeps it: kerbs painted in black and yellow stripes, gone dull; potholes and
 * patches, manhole covers, oil, cracks, sand blown against the kerb, puddles that never quite dry;
 * a faded zebra crossing; speed breakers by the school and the university; and a heap of rubbish
 * on the footpath under a sign asking people not to leave rubbish there.
 */

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { Still } from "./Bits";
import { addSolids, roadside } from "./solids";
import { getUi } from "./state";
import { fontFamilies, seeded } from "./textures";
import { RING, ringPath } from "./world";

const HALF = RING.width / 2;

/** How far (x, z) is from the middle of the ring road, outwards positive (a rounded rectangle). */
export function roadOffset(x: number, z: number) {
  const bx = RING.halfX - RING.radius;
  const bz = RING.halfZ - RING.radius;
  const qx = Math.abs(x) - bx;
  const qz = Math.abs(z) - bz;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - RING.radius;
}

/** Speed breakers: across the road at these points (on its middle line), with the road's direction. */
export const BREAKERS = [
  { x: -RING.halfX, z: -24, dx: 0, dz: 1 },
  { x: -10, z: RING.halfZ, dx: 1, dz: 0 },
];

/** Where the rubbish heap is, on the footpath. */
export const RUBBISH = { x: 17, z: -RING.halfZ - HALF - 2.4, r: 1.25 };

// ---------------------------------------------------------------------------------------------
// Textures

type Ctx = CanvasRenderingContext2D;

/** Draw a blob: a wobbly closed shape round (cx, cy). */
function blob(ctx: Ctx, cx: number, cy: number, r: number, rand: () => number, wobble = 0.35) {
  ctx.beginPath();
  const n = 18;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 - wobble / 2 + rand() * wobble);
    const x = cx + Math.cos(a) * rr;
    const y = cy + Math.sin(a) * rr * 0.75;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

/** Eight kinds of mark, 256 px each, four across and two down: pothole, patch, manhole, oil,
 * cracks, sand, a zebra stripe, and a puddle's shape. */
function marksAtlas() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  const rand = seeded(808);
  const cell = (i: number) => [(i % 4) * 256, Math.floor(i / 4) * 256] as const;
  // Pothole: broken edge, a dark hollow, loose gravel.
  {
    const [x, y] = cell(0);
    ctx.fillStyle = "rgba(120,116,108,0.9)";
    blob(ctx, x + 128, y + 128, 100, rand, 0.5);
    ctx.fill();
    ctx.fillStyle = "rgba(14,13,12,0.95)";
    blob(ctx, x + 128, y + 132, 80, rand, 0.45);
    ctx.fill();
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = rand() < 0.5 ? "rgba(150,145,135,0.9)" : "rgba(60,58,54,0.9)";
      const a = rand() * Math.PI * 2;
      const r = rand() * 95;
      ctx.fillRect(x + 128 + Math.cos(a) * r, y + 130 + Math.sin(a) * r * 0.75, 2 + rand() * 4, 2 + rand() * 3);
    }
  }
  // Patch: a rectangle of newer, darker asphalt with tarred seams.
  {
    const [x, y] = cell(1);
    ctx.fillStyle = "rgba(20,20,22,0.85)";
    ctx.fillRect(x + 20, y + 40, 216, 176);
    ctx.strokeStyle = "rgba(8,8,8,0.9)";
    ctx.lineWidth = 6;
    ctx.strokeRect(x + 20, y + 40, 216, 176);
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = "rgba(70,70,72,0.5)";
      ctx.fillRect(x + 24 + rand() * 208, y + 44 + rand() * 168, 2, 2);
    }
  }
  // Manhole: an iron lid, its ribs, a ring of broken asphalt round it.
  {
    const [x, y] = cell(2);
    ctx.fillStyle = "rgba(40,38,36,0.85)";
    ctx.beginPath();
    ctx.arc(x + 128, y + 128, 118, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4b4a47";
    ctx.beginPath();
    ctx.arc(x + 128, y + 128, 96, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#2b2a28";
    ctx.lineWidth = 5;
    for (let r = 30; r < 96; r += 22) {
      ctx.beginPath();
      ctx.arc(x + 128, y + 128, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x + 128, y + 128);
      ctx.lineTo(x + 128 + Math.cos(a) * 96, y + 128 + Math.sin(a) * 96);
      ctx.stroke();
    }
  }
  // Oil: a dark, soft-edged stain.
  {
    const [x, y] = cell(3);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = "rgba(6,6,8,0.22)";
      blob(ctx, x + 128 + (rand() - 0.5) * 50, y + 128 + (rand() - 0.5) * 40, 50 + rand() * 50, rand, 0.6);
      ctx.fill();
    }
  }
  // Cracks: dark lines branching out.
  {
    const [x, y] = cell(4);
    ctx.strokeStyle = "rgba(10,10,10,0.85)";
    const crack = (px: number, py: number, a: number, len: number, w: number) => {
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(px, py);
      let cx = px;
      let cy = py;
      for (let i = 0; i < 8; i++) {
        a += (rand() - 0.5) * 0.9;
        cx += Math.cos(a) * len / 8;
        cy += Math.sin(a) * len / 8;
        ctx.lineTo(cx, cy);
        if (w > 1.5 && rand() < 0.25) crack(cx, cy, a + (rand() - 0.5) * 2, len * 0.4, w * 0.6);
      }
      ctx.stroke();
    };
    for (let k = 0; k < 3; k++) crack(x + 30 + rand() * 40, y + 60 + rand() * 140, (rand() - 0.5) * 0.8, 210, 3.5);
  }
  // Sand blown against the kerb: speckled, thicker at one edge.
  {
    const [x, y] = cell(5);
    for (let i = 0; i < 1600; i++) {
      const py = Math.pow(rand(), 2.2) * 256;
      ctx.fillStyle = `rgba(${150 + rand() * 40},${130 + rand() * 30},${95 + rand() * 25},${0.5 * (1 - py / 256)})`;
      ctx.fillRect(x + rand() * 256, y + py, 2 + rand() * 3, 2 + rand() * 2);
    }
  }
  // A zebra stripe, worn by tyres.
  {
    const [x, y] = cell(6);
    ctx.fillStyle = "rgba(215,212,200,0.75)";
    ctx.fillRect(x + 6, y + 6, 244, 244);
    ctx.globalCompositeOperation = "destination-out";
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(0,0,0,${0.4 + rand() * 0.6})`;
      ctx.fillRect(x + rand() * 256, y + rand() * 256, 4 + rand() * 18, 3 + rand() * 10);
    }
    ctx.globalCompositeOperation = "source-over";
  }
  // A puddle's shape: white where the water is.
  {
    const [x, y] = cell(7);
    ctx.fillStyle = "#ffffff";
    blob(ctx, x + 128, y + 128, 105, rand, 0.4);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    blob(ctx, x + 70, y + 150, 50, rand, 0.4);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Kerb paint: a yellow stripe and a black one every 2 m, both dulled by dust. */
function kerbTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 16;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.fillStyle = "#c9a92c";
  ctx.fillRect(0, 0, 64, 16);
  ctx.fillStyle = "#1c1b1a";
  ctx.fillRect(64, 0, 64, 16);
  const rand = seeded(5);
  for (let i = 0; i < 120; i++) {
    ctx.fillStyle = `rgba(${110 + rand() * 40},${100 + rand() * 30},${80 + rand() * 20},${0.15 + rand() * 0.3})`;
    ctx.fillRect(rand() * 128, rand() * 16, 1 + rand() * 6, 1 + rand() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

/** A speed breaker's paint: yellow and black bands across the road (along the hump's length). */
function breakerTexture() {
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.fillStyle = "#1c1b1a";
  ctx.fillRect(0, 0, 32, 256);
  ctx.fillStyle = "#c9a92c";
  ctx.fillRect(0, 0, 32, 128);
  const rand = seeded(3);
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = `rgba(60,55,45,${0.2 + rand() * 0.3})`;
    ctx.fillRect(rand() * 32, rand() * 256, 2 + rand() * 5, 2 + rand() * 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 6);
  return t;
}

/** "Don't throw rubbish here", painted on a tin sign. */
function signTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.fillStyle = "#f3efe2";
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = "#b3261e";
  ctx.lineWidth = 8;
  ctx.strokeRect(4, 4, 248, 120);
  ctx.fillStyle = "#b3261e";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 30px ${fontFamilies().bangla}`;
  ctx.fillText("এখানে ময়লা", 128, 46);
  ctx.fillText("ফেলবেন না", 128, 86);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------------------------------------
// Geometry

/** A flat mark on the road: `cell` of the atlas, `w` by `l` metres, turned to `turn`. */
function mark(x: number, z: number, w: number, l: number, turn: number, cell: number, y = 0.022) {
  const g = new THREE.PlaneGeometry(w, l);
  const uv = g.attributes.uv;
  const u0 = (cell % 4) * 0.25;
  const v0 = 1 - (Math.floor(cell / 4) + 1) * 0.5;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * 0.25, v0 + uv.getY(i) * 0.5);
  g.rotateX(-Math.PI / 2);
  g.rotateY(turn);
  g.translate(x, y, z);
  return g;
}

function markGeometry() {
  const rand = seeded(2026);
  const marks: THREE.BufferGeometry[] = [];
  const puddles: THREE.BufferGeometry[] = [];
  const spots = roadside(1, 0);
  const along = (s: (typeof spots)[number]) => Math.atan2(-s.nz, s.nx);
  const at = (s: (typeof spots)[number], off: number) => ({ x: s.x + s.nx * off, z: s.z + s.nz * off });
  spots.forEach((s, i) => {
    const r = rand();
    // Not too thick on the ground: about one thing every 8 m.
    if (r > 0.13) return;
    const off = (rand() - 0.5) * (RING.width - 1.5);
    const p = at(s, off);
    const turn = along(s) + (rand() - 0.5) * 0.6;
    const kind = rand();
    if (kind < 0.22) marks.push(mark(p.x, p.z, 0.9 + rand() * 0.9, 0.8 + rand() * 0.7, turn, 0));
    else if (kind < 0.4) marks.push(mark(p.x, p.z, 1.5 + rand() * 2, 1.2 + rand() * 1.5, turn, 1, 0.02));
    else if (kind < 0.5 && i % 2 === 0) marks.push(mark(at(s, (rand() < 0.5 ? -1 : 1) * 1.4).x, at(s, (rand() < 0.5 ? -1 : 1) * 1.4).z, 0.95, 0.95, rand() * 6, 2, 0.024));
    else if (kind < 0.68) marks.push(mark(p.x, p.z, 1.4 + rand() * 1.6, 1 + rand() * 1.2, turn, 3, 0.021));
    else if (kind < 0.86) marks.push(mark(p.x, p.z, 2 + rand() * 2, 1.2 + rand(), turn, 4, 0.021));
    else puddles.push(mark(p.x, p.z, 1.6 + rand() * 1.8, 1.2 + rand() * 1.2, turn, 7, 0.026));
  });
  // Sand along both kerbs, in drifts.
  roadside(6, 0, 2).forEach((s) => {
    if (rand() < 0.35) return;
    for (const side of [-1, 1]) {
      const p = at(s, side * (HALF - 0.45));
      // Long along the kerb, thickest against it.
      marks.push(mark(p.x, p.z, 3 + rand() * 3, 0.9, along(s) + Math.PI / 2 + (side > 0 ? Math.PI : 0), 5, 0.023));
    }
  });
  // A faded zebra crossing outside the university.
  for (let k = -5; k <= 5; k++) marks.push(mark(4, RING.halfZ + k * 0.95, 4.2, 0.5, 0, 6, 0.025));
  return { marks: mergeGeometries(marks), puddles: puddles.length ? mergeGeometries(puddles) : new THREE.BufferGeometry() };
}

/** Kerbs along both edges of the road: a 15 cm face toward the road and a 25 cm top. */
function kerbGeometry() {
  const path = ringPath(1);
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (const side of [-1, 1]) {
    let dist = 0;
    const base = pos.length / 3;
    path.forEach((p, i) => {
      const next = path[(i + 1) % path.length];
      const prev = path[(i - 1 + path.length) % path.length];
      let nx = next.z - prev.z;
      let nz = -(next.x - prev.x);
      const l = Math.hypot(nx, nz) || 1;
      nx /= l;
      nz /= l;
      if (nx * p.x + nz * p.z < 0) {
        nx = -nx;
        nz = -nz;
      }
      if (i > 0) dist += Math.hypot(p.x - prev.x, p.z - prev.z);
      const at = (off: number, y: number) => pos.push(p.x + nx * side * off, y, p.z + nz * side * off);
      // Face bottom, face top (= top inner), top outer.
      at(HALF, 0.015);
      at(HALF, 0.15);
      at(HALF + 0.25, 0.15);
      const u = dist / 2;
      uv.push(u, 0, u, 0.6, u, 1);
    });
    const n = path.length;
    for (let i = 0; i < n; i++) {
      const a = base + i * 3;
      const b = base + ((i + 1) % n) * 3;
      // Wind each strip so its front faces the road (and up, for the top).
      if (side > 0) index.push(a, b, b + 1, a, b + 1, a + 1, a + 1, b + 1, b + 2, a + 1, b + 2, a + 2);
      else index.push(a, b + 1, b, a, a + 1, b + 1, a + 1, b + 2, b + 1, a + 1, a + 2, b + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function breakerGeometry() {
  const geos = BREAKERS.map((b) => {
    // A low hump, 1.1 m from front to back, right across the road.
    const g = new THREE.CylinderGeometry(0.55, 0.55, RING.width, 16, 1, true, 0, Math.PI);
    g.rotateZ(Math.PI / 2);
    g.scale(1, 0.19, 1);
    g.rotateY(Math.atan2(b.dx, b.dz));
    g.translate(b.x, 0.015, b.z);
    return g;
  });
  return mergeGeometries(geos);
}

/** The rubbish heap: bags and peelings, one mesh coloured per lump. */
function rubbishGeometry() {
  const rand = seeded(9);
  const colours = ["#e8e6dc", "#1b1b1c", "#2b6cb0", "#4a5a2a", "#c9b38a", "#e8e6dc", "#b33b2e", "#1b1b1c"];
  const geos: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < 26; i++) {
    const g = new THREE.IcosahedronGeometry(0.22 + rand() * 0.22, 0).toNonIndexed();
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand()) * RUBBISH.r * 0.9;
    g.scale(1, 0.55 + rand() * 0.4, 1);
    g.rotateY(rand() * 6);
    g.translate(RUBBISH.x + Math.cos(a) * r, 0.12 + (1 - r / RUBBISH.r) * 0.35 + rand() * 0.1, RUBBISH.z + Math.sin(a) * r * 0.7);
    c.set(colours[Math.floor(rand() * colours.length)]);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < col.length; k += 3) col.set([c.r, c.g, c.b], k);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.deleteAttribute("uv");
    geos.push(g);
  }
  return mergeGeometries(geos);
}

// ---------------------------------------------------------------------------------------------

const WET = { value: 0 };

export default function Road() {
  const atlas = useMemo(() => marksAtlas(), []);
  const geo = useMemo(() => markGeometry(), []);
  const kerb = useMemo(() => kerbGeometry(), []);
  const kerbTex = useMemo(() => kerbTexture(), []);
  const breakers = useMemo(() => breakerGeometry(), []);
  const breakerTex = useMemo(() => breakerTexture(), []);
  const rubbish = useMemo(() => rubbishGeometry(), []);
  const sign = useMemo(() => signTexture(), []);
  const marks = useMemo(() => new THREE.MeshStandardMaterial({ map: atlas, transparent: true, depthWrite: false, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }), [atlas]);
  const water = useRef<THREE.MeshStandardMaterial>(null);
  // The puddles fill and shine more in the rain.
  useFrame((_, dt) => {
    WET.value += ((getUi().rain ? 1 : 0) - WET.value) * Math.min(1, dt * 0.35);
    if (water.current) water.current.opacity = 0.62 + 0.33 * WET.value;
  });
  useEffect(() => addSolids([{ x: RUBBISH.x, z: RUBBISH.z, r: RUBBISH.r }, { x: RUBBISH.x + 1.7, z: RUBBISH.z - 0.9, r: 0.1 }]), []);
  useEffect(
    () => () => {
      for (const d of [atlas, kerbTex, breakerTex, sign, marks]) d.dispose();
      for (const g of [geo.marks, geo.puddles, kerb, breakers, rubbish]) g.dispose();
    },
    [atlas, kerbTex, breakerTex, sign, marks, geo, kerb, breakers, rubbish],
  );
  return (
    <Still>
      <mesh geometry={kerb}>
        <meshStandardMaterial map={kerbTex} roughness={0.9} />
      </mesh>
      <mesh geometry={geo.marks} material={marks} renderOrder={1} />
      <mesh geometry={geo.puddles} renderOrder={1}>
        <meshStandardMaterial ref={water} color="#0d0f12" alphaMap={atlas} transparent opacity={0.62} depthWrite={false} roughness={0.06} metalness={0.2} envMapIntensity={1.6} polygonOffset polygonOffsetFactor={-3} />
      </mesh>
      <mesh geometry={breakers}>
        <meshStandardMaterial map={breakerTex} roughness={0.85} />
      </mesh>
      <mesh geometry={rubbish}>
        <meshStandardMaterial vertexColors roughness={0.7} />
      </mesh>
      {/* The sign, on its post, over the heap it asks people not to make. */}
      <mesh position={[RUBBISH.x + 1.7, 1.1, RUBBISH.z - 0.9]}>
        <cylinderGeometry args={[0.04, 0.04, 2.2, 6]} />
        <meshStandardMaterial color="#4a4d52" roughness={0.6} metalness={0.4} />
      </mesh>
      <mesh position={[RUBBISH.x + 1.7, 1.95, RUBBISH.z - 0.86]}>
        <planeGeometry args={[0.8, 0.4]} />
        <meshStandardMaterial map={sign} roughness={0.7} />
      </mesh>
    </Still>
  );
}
