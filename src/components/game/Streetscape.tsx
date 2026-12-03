"use client";

/**
 * What makes a Dhaka street look like one, beyond its shops: paper posters pasted over every
 * wall, shutter, electric pole and lamp post (to-let notices, tuition, lost and found, job
 * circulars, coaching, film posters); flex boards with the shops' names over the shutters; and on
 * the floors above, balconies behind iron grilles with laundry hanging, and AC units. Each kind
 * of thing is one draw call: merged quads on one texture, or instanced boxes.
 */

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { AWNED, AWNING, awningHeight, fromWall } from "./shelter";
import { LAMP_SPOTS, poleSpots } from "./solids";
import { getUi } from "./state";
import { flexTexture, grilleTexture, posterTexture, seeded } from "./textures";
import { type Place, PLACES } from "./world";

/** The posters: what they say, the paper and the ink. */
const POSTERS: [string, string, string, string][] = [
  ["টু-লেট", "২ রুম, ১ বাথ", "#f4f1e6", "#c0281e"],
  ["টিউশন", "গণিত ও ইংরেজি", "#fff3a8", "#1d3a8a"],
  ["হারানো বিজ্ঞপ্তি", "সন্ধান চাই", "#ffd9d0", "#202020"],
  ["সাবলেট", "মেয়েদের জন্য", "#d8f0ff", "#0b5c3a"],
  ["কম্পিউটার", "শেখানো হয়", "#e9ffd8", "#7a1f6b"],
  ["নিয়োগ বিজ্ঞপ্তি", "অফিস সহকারী", "#fdfdf8", "#111111"],
  ["ভর্তি চলছে", "কোচিং সেন্টার", "#ffe0f0", "#a3124d"],
  ["বাসা ভাড়া", "ফ্যামিলি", "#f2f2f2", "#b3261e"],
  ["মেস ভাড়া", "ছাত্রদের জন্য", "#fff8d6", "#2f4f2f"],
  ["ডাক্তার", "চেম্বার সন্ধ্যা ৬টা", "#e6f4ff", "#0b3d91"],
  ["ভালোবাসা", "শীঘ্রই আসছে", "#c2185b", "#fff3a8"],
  ["প্রতিশোধ", "সকল হলে", "#1b1b1b", "#ffcc00"],
  ["মায়ের দোয়া", "পরিবারের ছবি", "#0d47a1", "#ffffff"],
  ["টু-লেট", "দোকান ভাড়া", "#fff4c2", "#c0281e"],
  ["জরুরি", "রক্ত প্রয়োজন", "#ffffff", "#c62828"],
  ["সেল", "৫০% ছাড়", "#ffeb3b", "#d32f2f"],
];
const COLS = 8;
const ROWS = 2;

/** All the posters drawn once into one texture, eight across and two down. */
function posterAtlas() {
  const cw = 256;
  const ch = 360;
  const c = document.createElement("canvas");
  c.width = cw * COLS;
  c.height = ch * ROWS;
  const ctx = c.getContext("2d");
  if (ctx) {
    POSTERS.forEach(([head, line, paper, ink], i) => {
      const t = posterTexture(head, line, paper, ink, 101 + i);
      ctx.drawImage(t.image as CanvasImageSource, (i % COLS) * cw, Math.floor(i / COLS) * ch, cw, ch);
      t.dispose();
    });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Shop names as on Dhaka's flex boards, with a phone number. */
const SHOPS = [
  "মায়ের দোয়া স্টোর",
  "আল্লাহর দান হোটেল",
  "ভাই ভাই টেলিকম",
  "নিউ বিসমিল্লাহ ফার্মেসি",
  "জননী টেইলার্স",
  "মদিনা ক্লথ স্টোর",
  "সততা হার্ডওয়্যার",
  "বিক্রমপুর মিষ্টান্ন ভাণ্ডার",
  "নিউ মডার্ন সেলুন",
  "শাপলা ভ্যারাইটিজ",
];
const BOARD_COLOURS: [string, string][] = [
  ["#c62828", "#ffffff"],
  ["#1b5e20", "#fff59d"],
  ["#0d47a1", "#ffffff"],
  ["#f9a825", "#1b1b1b"],
  ["#6a1b9a", "#ffffff"],
];

/** Places whose fronts have room above the shutters for flex boards (others have banners there). */
const BOARDED: Place["kind"][] = ["repair", "painter", "depot", "garage", "archive"];

type Quad = { x: number; y: number; z: number; w: number; h: number; turn: number; tilt: number; cell: number; shade: number };

/** A point in a place's own space (x along its front, z out from its centre) in the street's. */
function local(p: Place, x: number, z: number) {
  const c = Math.cos(p.facing);
  const s = Math.sin(p.facing);
  return { x: p.x + x * c + z * s, z: p.z - x * s + z * c };
}

/** Quads into one geometry: each a rectangle turned `turn` about y and tilted in its plane, with
 * the uv of its cell in a grid of `cols` by `rows`, and a shade for paper that has aged. */
function quads(list: Quad[], cols: number, rows: number) {
  const pos = new Float32Array(list.length * 12);
  const uv = new Float32Array(list.length * 8);
  const nor = new Float32Array(list.length * 12);
  const col = new Float32Array(list.length * 12);
  const idx: number[] = [];
  const v = new THREE.Vector3();
  list.forEach((q, i) => {
    const corners = [
      [-q.w / 2, -q.h / 2],
      [q.w / 2, -q.h / 2],
      [q.w / 2, q.h / 2],
      [-q.w / 2, q.h / 2],
    ];
    const ct = Math.cos(q.tilt);
    const st = Math.sin(q.tilt);
    corners.forEach(([cx, cy], k) => {
      const x = cx * ct - cy * st;
      const y = cx * st + cy * ct;
      // In the quad's plane (x across, y up), turned to face along `turn`.
      v.set(x * Math.cos(q.turn), y, -x * Math.sin(q.turn));
      pos.set([q.x + v.x, q.y + v.y, q.z + v.z], (i * 4 + k) * 3);
      nor.set([Math.sin(q.turn), 0, Math.cos(q.turn)], (i * 4 + k) * 3);
      col.set([q.shade, q.shade, q.shade], (i * 4 + k) * 3);
    });
    const u0 = (q.cell % cols) / cols;
    const v0 = 1 - (Math.floor(q.cell / cols) + 1) / rows;
    const du = 1 / cols;
    const dv = 1 / rows;
    uv.set([u0, v0, u0 + du, v0, u0 + du, v0 + dv, u0, v0 + dv], i * 8);
    const b = i * 4;
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeBoundingSphere();
  return g;
}

/** Where the posters go: walls and shutters beside each shop's door, round poles and lamp posts. */
function posterQuads(): Quad[] {
  const rand = seeded(2024);
  const out: Quad[] = [];
  const paste = (x: number, y: number, z: number, turn: number, scale = 1) =>
    out.push({ x, y, z, w: 0.5 * scale, h: 0.7 * scale, turn, tilt: (rand() - 0.5) * 0.16, cell: Math.floor(rand() * POSTERS.length), shade: 0.72 + rand() * 0.28 });
  for (const p of PLACES) {
    if (p.kind === "pond" || p.kind === "tree") continue;
    const n = Math.round(p.w * 1.6);
    let tries = 0;
    for (let i = 0; i < n && tries < n * 6; tries++) {
      const x = (rand() * 2 - 1) * (p.w / 2 - 0.45);
      const y = 0.95 + rand() * 1.55;
      // Not over the lit door, nor the half-raised shutter's opening.
      if (Math.abs(x) < 1.65) continue;
      if (p.w >= 10 && x > 1.65 && x < 4.45 && y < 2.15) continue;
      const at = local(p, x, p.d / 2 + 0.028 + i * 0.0012);
      paste(at.x, y, at.z, p.facing, 0.85 + rand() * 0.3);
      i++;
    }
  }
  // Round the poles and lamp posts, facing every way.
  for (const s of poleSpots()) {
    for (let k = 0; k < 6; k++) {
      const a = rand() * Math.PI * 2;
      paste(s.x + Math.sin(a) * 0.17, 1.1 + rand() * 1.4, s.z + Math.cos(a) * 0.17, a, 0.75);
    }
  }
  for (const s of LAMP_SPOTS) {
    for (let k = 0; k < 3; k++) {
      const a = rand() * Math.PI * 2;
      paste(s.x + Math.sin(a) * 0.1, 1.2 + rand() * 1.1, s.z + Math.cos(a) * 0.1, a, 0.6);
    }
  }
  return out;
}

/** Flex boards over the two shutters of the shops that have room. */
function boardQuads(): Quad[] {
  const out: Quad[] = [];
  let i = 0;
  for (const p of PLACES) {
    if (!BOARDED.includes(p.kind)) continue;
    for (const x of [-3.05, 3.05]) {
      const at = local(p, x, p.d / 2 + 0.07);
      out.push({ x: at.x, y: 2.84, z: at.z, w: 2.6, h: 0.42, turn: p.facing, tilt: 0, cell: i % SHOPS.length, shade: 1 });
      i++;
    }
  }
  return out;
}

/** All the flex boards in one texture, one board to a row. */
function boardAtlas() {
  const w = 1024;
  const rh = 166;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = rh * SHOPS.length;
  const ctx = c.getContext("2d");
  if (ctx) {
    SHOPS.forEach((name, i) => {
      const [bg, ink] = BOARD_COLOURS[i % BOARD_COLOURS.length];
      const t = flexTexture(name, `০১৭${String(11223344 + i * 7919).slice(0, 8)}`, bg, ink);
      ctx.drawImage(t.image as CanvasImageSource, 0, i * rh, w, rh);
      t.dispose();
    });
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

type Box = { x: number; y: number; z: number; w: number; h: number; d: number; turn: number; c?: string };

/** Balconies, their grilles and laundry, and AC units, on the floors above the shops' signs. */
function upperFloors() {
  const rand = seeded(77);
  const slabs: Box[] = [];
  const grilles: Box[] = [];
  const laundry: Box[] = [];
  const acs: Box[] = [];
  const CLOTHES = ["#c62828", "#1565c0", "#f9a825", "#2e7d32", "#ad1457", "#f5f5f5", "#6d4c41", "#00838f"];
  for (const p of PLACES) {
    if (p.kind === "pond" || p.kind === "tree" || p.h < 8) continue;
    // The same window grid as the facade texture (Places.tsx's Walls).
    const cols = Math.max(3, Math.round(p.w / 3));
    const rows = Math.max(2, Math.round(p.h / 3.2));
    const cw = p.w / cols;
    const rh = p.h / rows;
    for (let r = 0; r < rows; r++) {
      const sill = p.h - (r + 0.75) * rh;
      if (sill < 6.1) continue;
      for (let k = 0; k < cols; k++) {
        const x = -p.w / 2 + (k + 0.5) * cw;
        const roll = rand();
        // The sign painter's giant letter covers that part of his wall.
        if (p.kind === "painter" && x < 0.5) continue;
        if (roll < 0.42) {
          // A balcony: a slab, an iron grille in front, a line of washing behind it.
          const at = local(p, x, p.d / 2 + 0.45);
          slabs.push({ x: at.x, y: sill - 0.05, z: at.z, w: cw * 0.86, h: 0.12, d: 0.9, turn: p.facing });
          const front = local(p, x, p.d / 2 + 0.88);
          grilles.push({ x: front.x, y: sill + 0.5, z: front.z, w: cw * 0.86, h: 1.0, d: 1, turn: p.facing });
          const n = 1 + Math.floor(rand() * 3);
          for (let j = 0; j < n; j++) {
            const lx = x - cw * 0.3 + (j + 0.5) * ((cw * 0.6) / n);
            const hang = local(p, lx, p.d / 2 + 0.6);
            laundry.push({ x: hang.x, y: sill + 0.75, z: hang.z, w: 0.38 + rand() * 0.2, h: 0.5 + rand() * 0.35, d: 0.02, turn: p.facing, c: CLOTHES[Math.floor(rand() * CLOTHES.length)] });
          }
        } else if (roll < 0.62) {
          // An AC unit beside the window.
          const at = local(p, x + cw * 0.38 * (rand() < 0.5 ? -1 : 1), p.d / 2 + 0.2);
          acs.push({ x: at.x, y: sill + 0.15, z: at.z, w: 0.72, h: 0.46, d: 0.32, turn: p.facing });
        }
      }
    }
  }
  return { slabs, grilles, laundry, acs };
}

/** Tin, as Dhaka's shops have it over their shutters: rusted brown, zinc grey, painted blue or green. */
const TINS = ["#7d5a44", "#8c9196", "#55708f", "#5f7a5c", "#9a6a4a", "#7f878c"];

/** The awnings over the pulled-down shutters (where people stand out of the rain, see shelter.ts):
 * corrugated sheets sloping from the wall, each its own colour, rust streaking down them, on two
 * iron brackets. One geometry. */
function awningGeometry() {
  const rand = seeded(61);
  const pos: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  const iron = new THREE.Color("#2a2622");
  // Four points to each wave of the corrugation, which runs down the slope.
  const cols = Math.round(AWNING.w / 0.076) * 4;
  const quad = (a: number, b: number, d: number, e: number) => idx.push(a, b, d, b, e, d);
  for (const p of AWNED) {
    const y0 = awningHeight(p);
    const base = new THREE.Color(TINS[Math.floor(rand() * TINS.length)]);
    const first = pos.length / 3;
    for (let i = 0; i <= cols; i++) {
      const u = -AWNING.w / 2 + (i / cols) * AWNING.w;
      const ripple = 0.013 * Math.sin((i / 4) * Math.PI * 2);
      const streak = 0.78 + rand() * 0.3;
      for (const v of [0, AWNING.depth]) {
        const at = fromWall(p, AWNING.x + u, v);
        pos.push(at.x, y0 - AWNING.drop * (v / AWNING.depth) + ripple, at.z);
        c.copy(base).multiplyScalar(v > 0 ? streak : streak * 0.85);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < cols; i++) quad(first + i * 2, first + i * 2 + 1, first + i * 2 + 2, first + i * 2 + 3);
    // The brackets: an iron bar from the wall up to near the front of the sheet, at each end.
    for (const u of [-AWNING.w / 2 + 0.25, AWNING.w / 2 - 0.25]) {
      const from = fromWall(p, AWNING.x + u, 0.02);
      const to = fromWall(p, AWNING.x + u, AWNING.depth * 0.85);
      const y1 = y0 - 0.62;
      const y2 = y0 - AWNING.drop * 0.85 - 0.03;
      const k = pos.length / 3;
      for (const [dx, dy] of [
        [-0.018, -0.018],
        [0.018, -0.018],
        [0.018, 0.018],
        [-0.018, 0.018],
      ]) {
        // Across the bar: along the wall for dx, up for dy.
        const ax = Math.cos(p.facing) * dx;
        const az = -Math.sin(p.facing) * dx;
        pos.push(from.x + ax, y1 + dy, from.z + az, to.x + ax, y2 + dy, to.z + az);
        col.push(iron.r, iron.g, iron.b, iron.r, iron.g, iron.b);
      }
      for (let f = 0; f < 4; f++) quad(k + f * 2, k + f * 2 + 1, k + ((f + 1) % 4) * 2, k + ((f + 1) % 4) * 2 + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Rain running off the awnings' front edges: short streaks falling from it, one draw call; seen only
 * while it rains. Moved on the graphics card (see `drips`). */
const DRIP = { uTime: { value: 0 }, uRain: { value: 0 } };

function dripGeometry() {
  const rand = seeded(62);
  const pos: number[] = [];
  const phase: number[] = [];
  const end: number[] = [];
  for (const p of AWNED) {
    const y = awningHeight(p) - AWNING.drop - 0.02;
    for (let i = 0; i < 18; i++) {
      const at = fromWall(p, AWNING.x - AWNING.w / 2 + 0.08 + (i / 17) * (AWNING.w - 0.16), AWNING.depth + 0.01);
      const ph = rand();
      for (const e of [0, 1]) {
        pos.push(at.x, y, at.z);
        phase.push(ph);
        end.push(e);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("aPhase", new THREE.Float32BufferAttribute(phase, 1));
  g.setAttribute("aEnd", new THREE.Float32BufferAttribute(end, 1));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 200);
  return g;
}

function dripMaterial() {
  const m = new THREE.LineBasicMaterial({ color: "#cfd8e6", transparent: true, opacity: 0.55, depthWrite: false });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = DRIP.uTime;
    shader.uniforms.uRain = DRIP.uRain;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;\nuniform float uRain;\nattribute float aPhase;\nattribute float aEnd;\nvarying float vDrip;")
      .replace(
        "#include <begin_vertex>",
        // Each streak falls from the edge to the ground over and over, at its own moment.
        `#include <begin_vertex>
        float fall = fract(uTime * 1.25 + aPhase);
        transformed.y -= fall * (position.y - 0.05) + aEnd * 0.24;
        vDrip = uRain * (1.0 - fall * 0.6);`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vDrip;")
      .replace("#include <opaque_fragment>", "#include <opaque_fragment>\ngl_FragColor.a *= vDrip;");
  };
  m.customProgramCacheKey = () => "awning-drips";
  return m;
}

function Drips({ geometry, material }: { geometry: THREE.BufferGeometry; material: THREE.Material }) {
  const ref = useRef<THREE.LineSegments>(null);
  useFrame(({ clock }, dt) => {
    DRIP.uTime.value = clock.elapsedTime;
    DRIP.uRain.value += ((getUi().rain ? 1 : 0) - DRIP.uRain.value) * Math.min(1, dt * 0.6);
    if (ref.current) ref.current.visible = DRIP.uRain.value > 0.01;
  });
  return <lineSegments ref={ref} geometry={geometry} material={material} matrixAutoUpdate={false} frustumCulled={false} />;
}

/** One instanced mesh of boxes (or planes), each placed, turned, sized and coloured. */
function Boxes({ items, geometry, material }: { items: Box[]; geometry: THREE.BufferGeometry; material: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const colour = new THREE.Color();
    items.forEach((b, i) => {
      q.setFromAxisAngle(up, b.turn);
      mesh.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, b.y, b.z), q, new THREE.Vector3(b.w, b.h, b.d)));
      if (b.c) mesh.setColorAt(i, colour.set(b.c));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} matrixAutoUpdate={false} />;
}

export default function Streetscape() {
  const built = useMemo(() => {
    const posters = posterQuads();
    const boards = boardQuads();
    return {
      posters: quads(posters, COLS, ROWS),
      posterMat: new THREE.MeshStandardMaterial({ map: posterAtlas(), vertexColors: true, alphaTest: 0.5, roughness: 0.95 }),
      boards: quads(boards, 1, SHOPS.length),
      boardMat: (() => {
        const map = boardAtlas();
        return new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.32, roughness: 0.7 });
      })(),
      floors: upperFloors(),
      box: new THREE.BoxGeometry(1, 1, 1),
      plane: new THREE.PlaneGeometry(1, 1),
      concrete: new THREE.MeshStandardMaterial({ color: "#8e8a82", roughness: 1 }),
      grille: new THREE.MeshStandardMaterial({ map: grilleTexture(), alphaTest: 0.5, color: "#3a3d40", metalness: 0.4, roughness: 0.6, side: THREE.DoubleSide }),
      cloth: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.95, side: THREE.DoubleSide }),
      ac: new THREE.MeshStandardMaterial({ color: "#d4d6d8", roughness: 0.6 }),
      awnings: awningGeometry(),
      tin: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.62, side: THREE.DoubleSide }),
      drips: dripGeometry(),
      dripMat: dripMaterial(),
    };
  }, []);
  useEffect(
    () => () => {
      for (const m of [built.posterMat, built.boardMat, built.concrete, built.grille, built.cloth, built.ac, built.tin, built.dripMat]) {
        m.map?.dispose();
        m.dispose();
      }
      for (const g of [built.posters, built.boards, built.box, built.plane, built.awnings, built.drips]) g.dispose();
    },
    [built],
  );
  return (
    <group matrixAutoUpdate={false}>
      <mesh geometry={built.posters} material={built.posterMat} matrixAutoUpdate={false} />
      <mesh geometry={built.boards} material={built.boardMat} matrixAutoUpdate={false} />
      <Boxes items={built.floors.slabs} geometry={built.box} material={built.concrete} />
      <Boxes items={built.floors.grilles} geometry={built.plane} material={built.grille} />
      <Boxes items={built.floors.laundry} geometry={built.plane} material={built.cloth} />
      <Boxes items={built.floors.acs} geometry={built.box} material={built.ac} />
      <mesh geometry={built.awnings} material={built.tin} matrixAutoUpdate={false} />
      <Drips geometry={built.drips} material={built.dripMat} />
    </group>
  );
}
