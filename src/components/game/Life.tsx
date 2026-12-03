"use client";

/**
 * The street's own life, the things nobody puts in a guidebook: the jhalmuri-wala shaking his tin,
 * a van piled with cheap winter clothes ("যেটা নিবেন ১৫০!"), a wife giving her husband a piece of
 * her mind in public, a father walking his boy with a balloon, a girl crying for pitha, a man at a
 * wall under the sign telling him not to, dustbins overflowing, litter, and the street dogs, one
 * of which always chases a rickshaw. What they say shows over their heads when you are close.
 */

import { useFrame, useLoader } from "@react-three/fiber";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { type GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { barkAt, cryAt, giggleAt, rattleAt, voiceAt } from "./audio";
import { PlasticSheet, Still } from "./Bits";
import { reach } from "./Models";
import {
  type Assets,
  type Body,
  cast,
  type Dash,
  dashFor,
  endDash,
  type Clip,
  FOOTPATH,
  footsteps,
  loopOf,
  lookFor,
  markBody,
  holdUmbrella,
  PEOPLE_BODIES,
  Person,
  stepDash,
  POND_LOOP,
  umbrellaMesh,
  useAssets,
  type Who,
} from "./People";
import { initialTier, type Tier } from "./quality";
import { claimShelter, covered, COVERS, FLAMES, releaseShelter, type Shelter } from "./shelter";
import { addSolids, pushOut, roadside, type Solid, SOLIDS } from "./solids";
import { getUi, rider, say } from "./state";
import { fontFamilies, seeded } from "./textures";
import { RING } from "./world";

const withMeshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

const RANK: Record<Tier, number> = { low: 0, mid: 1, high: 2 };
/** The couple's umbrella: big enough for two, dark red. */
const COUPLE_BROLLY = new THREE.MeshStandardMaterial({ color: "#5a1626", roughness: 0.55, side: THREE.DoubleSide });
const near = (x: number, z: number, r: number) => Math.hypot(rider.x - x, rider.z - z) < r;
/** Quiet enough to overhear: no conversation of your own, no story open. */
const listening = () => {
  const ui = getUi();
  return ui.started && !ui.dialog && !ui.open;
};

type Voice = "man" | "woman" | "child";
type Line = { p: Person; voice: Voice; loud: boolean; bn: string; en: string };

/** Where someone's head is (for their speech bubble), or null when they are not to be seen. */
const headOf = (p: Person, h: number) => () => (p.root.visible ? { x: p.root.position.x, y: p.root.position.y + h, z: p.root.position.z } : null);

/** Lines said in turn, one every `gap` seconds, while the rickshaw is within `r` metres of the
 * first speaker. */
function script(lines: Line[], r: number, gap: number) {
  let next = 2 + Math.random() * 3;
  let i = 0;
  const first = lines[0].p.root.position;
  return (t: number) => {
    if (t < next || !near(first.x, first.z, r) || !listening()) return;
    const l = lines[i % lines.length];
    i += 1;
    next = t + gap * (0.8 + Math.random() * 0.4);
    const kid = l.voice === "child";
    say(l.bn, l.en, headOf(l.p, kid ? 1.45 : 1.95), Math.min(4.2, 1.6 + l.bn.length * 0.07));
    const pos = l.p.root.position;
    voiceAt(l.voice, l.loud, pos.x, pos.y + (kid ? 1.1 : 1.5), pos.z);
  };
}

/** A person put somewhere, turned, doing something. */
function place(p: Person, x: number, z: number, heading: number, clip: Clip, offset = Math.random()) {
  p.root.position.set(x, 0, z);
  p.root.rotation.y = heading;
  p.play(clip, 0, offset);
  return p;
}

/** One hand of `p` (by bone prefix and side) reaching to `target`, the elbow toward `pole`. */
function arm(p: Person, side: "L" | "R") {
  const bip = p.root.getObjectByName("Bip01_Pelvis") ? "Bip01" : "Bip02";
  const b = (n: string) => p.root.getObjectByName(`${bip}_${side}_${n}`);
  const upper = b("UpperArm");
  const lower = b("Forearm");
  const hand = b("Hand");
  if (!upper || !lower || !hand) return null;
  p.root.updateMatrixWorld(true);
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const la = at(upper).distanceTo(at(lower));
  const lb = at(lower).distanceTo(at(hand));
  return { upper, lower, hand, reach: (target: THREE.Vector3, pole: THREE.Vector3) => reach(upper, lower, hand, target, pole, la, lb) };
}

/** Some of the street's people, and what they get up to; `away` while any of them is off out of the
 * rain (see Dash in People.tsx: `dashes` follow `people`, null for someone who stays). */
type Actor = { people: Person[]; dashes?: (Dash | null)[]; update: (dt: number, t: number, away: boolean) => void; group?: THREE.Object3D; dispose?: () => void };

// ---------------------------------------------------------------------------------------------
// Props

const tmpColor = new THREE.Color();
/** Lumps (icosahedra) of the given colours, merged, for heaps of bags and clothes. */
function lumps(items: { x: number; y: number; z: number; r: number; sy?: number; colour: string; turn?: number }[]) {
  const geos = items.map((it) => {
    const g = new THREE.IcosahedronGeometry(it.r, 0).toNonIndexed();
    g.scale(1, it.sy ?? 0.6, 1);
    g.rotateY(it.turn ?? 0);
    g.translate(it.x, it.y, it.z);
    tmpColor.set(it.colour);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < col.length; k += 3) col.set([tmpColor.r, tmpColor.g, tmpColor.b], k);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.deleteAttribute("uv");
    return g;
  });
  return mergeGeometries(geos);
}

/** A box of a colour, as part of a merged, vertex-coloured mesh. */
function block(w: number, h: number, d: number, x: number, y: number, z: number, colour: string, turn = 0) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed();
  g.rotateY(turn);
  g.translate(x, y, z);
  tmpColor.set(colour);
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let k = 0; k < col.length; k += 3) col.set([tmpColor.r, tmpColor.g, tmpColor.b], k);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.deleteAttribute("uv");
  return g;
}

function cylinder(rt: number, rb: number, h: number, x: number, y: number, z: number, colour: string, seg = 10) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg).toNonIndexed();
  g.translate(x, y, z);
  tmpColor.set(colour);
  const col = new Float32Array(g.attributes.position.count * 3);
  for (let k = 0; k < col.length; k += 3) col.set([tmpColor.r, tmpColor.g, tmpColor.b], k);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.deleteAttribute("uv");
  return g;
}

/** Put a merged prop at (x, z), turned, as one mesh. */
function prop(geos: THREE.BufferGeometry[], x: number, z: number, turn: number, material: THREE.Material) {
  const mesh = new THREE.Mesh(mergeGeometries(geos), material);
  mesh.position.set(x, 0, z);
  mesh.rotation.y = turn;
  return mesh;
}

/** The jhalmuri-wala's kit: a tall tin on a bamboo stand, a tray of little bottles, paper cones. */
function jhalmuriKit() {
  const g: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const leg = new THREE.CylinderGeometry(0.018, 0.022, 0.8, 5).toNonIndexed();
    leg.rotateZ(Math.cos(a) * 0.18);
    leg.rotateX(Math.sin(a) * 0.18);
    leg.translate(Math.cos(a) * 0.12, 0.4, Math.sin(a) * 0.12);
    tmpColor.set("#8a7448");
    const col = new Float32Array(leg.attributes.position.count * 3);
    for (let i = 0; i < col.length; i += 3) col.set([tmpColor.r, tmpColor.g, tmpColor.b], i);
    leg.setAttribute("color", new THREE.BufferAttribute(col, 3));
    leg.deleteAttribute("uv");
    g.push(leg);
  }
  g.push(cylinder(0.17, 0.17, 0.46, 0, 1.0, 0, "#c9ccce", 16));
  g.push(cylinder(0.175, 0.175, 0.03, 0, 1.24, 0, "#9ea2a6", 16));
  g.push(cylinder(0.24, 0.22, 0.05, 0, 1.28, 0, "#b8a070", 14));
  const bottles = ["#d6a419", "#9b2b1c", "#2f6b2f", "#e8e0c8", "#c9561c"];
  bottles.forEach((c, i) => {
    const a = (i / bottles.length) * Math.PI * 2;
    g.push(cylinder(0.025, 0.025, 0.11, Math.cos(a) * 0.15, 1.36, Math.sin(a) * 0.15, c, 6));
  });
  // Onions and chillies, and the paper cones.
  g.push(cylinder(0.035, 0.035, 0.05, 0.02, 1.33, 0.02, "#b5546a", 7));
  for (let i = 0; i < 6; i++) {
    const cone = new THREE.ConeGeometry(0.03, 0.11, 6).toNonIndexed();
    cone.rotateX(Math.PI);
    cone.translate(-0.06 + i * 0.024, 1.36, -0.08);
    tmpColor.set("#e9e2cf");
    const col = new Float32Array(cone.attributes.position.count * 3);
    for (let k = 0; k < col.length; k += 3) col.set([tmpColor.r, tmpColor.g, tmpColor.b], k);
    cone.setAttribute("color", new THREE.BufferAttribute(col, 3));
    cone.deleteAttribute("uv");
    g.push(cone);
  }
  return g;
}

/** A van-gari (a flat cargo tricycle) piled with sweaters, jackets and shawls, a bulb over them. */
function winterVan() {
  const rand = seeded(44);
  const g: THREE.BufferGeometry[] = [];
  // The bed, its frame and wheels.
  g.push(block(1.25, 0.06, 1.8, 0, 0.62, 0, "#6b4a2a"));
  for (const x of [-0.6, 0.6]) g.push(block(0.04, 0.04, 1.8, x, 0.58, 0, "#2a2a2c"));
  for (const [x, z] of [
    [-0.66, -0.55],
    [0.66, -0.55],
    [0, 1.25],
  ] as const) {
    const wheel = new THREE.TorusGeometry(0.28, 0.03, 6, 16).toNonIndexed();
    wheel.rotateY(Math.PI / 2);
    wheel.translate(x, 0.29, z);
    tmpColor.set("#151515");
    const col = new Float32Array(wheel.attributes.position.count * 3);
    for (let k = 0; k < col.length; k += 3) col.set([tmpColor.r, tmpColor.g, tmpColor.b], k);
    wheel.setAttribute("color", new THREE.BufferAttribute(col, 3));
    wheel.deleteAttribute("uv");
    g.push(wheel);
  }
  g.push(block(0.05, 0.05, 0.7, 0, 0.62, 1.0, "#2a2a2c"));
  g.push(block(0.55, 0.03, 0.03, 0, 1.05, 1.3, "#2a2a2c"));
  // The heap: folded sweaters in every colour.
  const colours = ["#b71c1c", "#1a237e", "#2e7d32", "#f9a825", "#4a148c", "#e65100", "#37474f", "#ad1457", "#00695c", "#efebe9", "#5d4037", "#283593"];
  const heap: { x: number; y: number; z: number; r: number; sy?: number; colour: string; turn?: number }[] = [];
  for (let i = 0; i < 26; i++) {
    const x = (rand() - 0.5) * 1.0;
    const z = (rand() - 0.5) * 1.5;
    heap.push({ x, y: 0.72 + rand() * 0.22 * (1 - Math.abs(x)), z, r: 0.2 + rand() * 0.12, sy: 0.35, colour: colours[Math.floor(rand() * colours.length)], turn: rand() * 3 });
  }
  g.push(lumps(heap));
  // A bamboo pole with jackets hanging from it, and the bulb.
  g.push(cylinder(0.025, 0.03, 1.7, -0.58, 1.45, -0.85, "#8a7448", 6));
  g.push(block(0.03, 0.03, 1.2, -0.58, 2.25, -0.3, "#8a7448"));
  for (const [z, c] of [
    [-0.55, "#263238"],
    [-0.15, "#7f1d1d"],
    [0.2, "#3e2723"],
  ] as const) g.push(block(0.42, 0.6, 0.05, -0.58, 1.9, z, c, Math.PI / 2));
  return g;
}

/** City dustbins, overflowing, and what has piled up round them. */
function binsAt(spots: { x: number; z: number }[]) {
  const rand = seeded(71);
  const g: THREE.BufferGeometry[] = [];
  const bags = ["#e8e6dc", "#1b1b1c", "#2b6cb0", "#4a5a2a", "#c9b38a", "#b33b2e", "#e8e6dc", "#7a8a3a"];
  for (const s of spots) {
    g.push(cylinder(0.3, 0.26, 0.82, s.x, 0.41, s.z, "#d2691e", 12));
    g.push(cylinder(0.32, 0.32, 0.05, s.x, 0.83, s.z, "#8b4513", 12));
    const heap: { x: number; y: number; z: number; r: number; colour: string; turn?: number }[] = [];
    for (let i = 0; i < 9; i++) {
      const a = rand() * Math.PI * 2;
      const r = i < 4 ? rand() * 0.15 : 0.35 + rand() * 0.4;
      heap.push({ x: s.x + Math.cos(a) * r, y: i < 4 ? 0.88 + rand() * 0.1 : 0.1, z: s.z + Math.sin(a) * r, r: 0.12 + rand() * 0.1, colour: bags[Math.floor(rand() * bags.length)], turn: rand() * 3 });
    }
    g.push(lumps(heap));
  }
  return mergeGeometries(g);
}

/** Litter: wrappers, cups, peels and paper, flat on the footpaths and against the kerbs. */
function litter(count: number) {
  const rand = seeded(88);
  const outer = roadside(2.3, RING.width / 2 + 0.4);
  const inner = roadside(2.9, -(RING.width / 2 + 0.6), 1);
  const spots = [...outer, ...inner];
  const colours = ["#e9e4d4", "#d6c9a8", "#c0392b", "#2c7fb8", "#f1c40f", "#7f8c8d", "#e9e4d4", "#a3c45a"];
  const geos: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const s = spots[Math.floor(rand() * spots.length)];
    const g = new THREE.PlaneGeometry(0.08 + rand() * 0.16, 0.06 + rand() * 0.14).toNonIndexed();
    g.rotateX(-Math.PI / 2);
    g.rotateY(rand() * Math.PI * 2);
    const along = (rand() - 0.5) * 2;
    g.translate(s.x + s.nz * along + s.nx * (rand() - 0.5) * 1.6, 0.028 + rand() * 0.004, s.z - s.nx * along + s.nz * (rand() - 0.5) * 1.6);
    tmpColor.set(colours[Math.floor(rand() * colours.length)]);
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < col.length; k += 3) col.set([tmpColor.r, tmpColor.g, tmpColor.b], k);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.deleteAttribute("uv");
    geos.push(g);
  }
  return mergeGeometries(geos);
}

/** The famous painted warning: "Do not urinate here. Fine: 100 taka." */
function warningTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  ctx.fillStyle = "#e7dfcf";
  ctx.fillRect(0, 0, 512, 256);
  // Old plaster, stained.
  const rand = seeded(5);
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(60,50,35,${0.04 + rand() * 0.08})`;
    ctx.fillRect(rand() * 512, rand() * 256, 10 + rand() * 60, 6 + rand() * 40);
  }
  ctx.fillStyle = "#b3141b";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `700 52px ${fontFamilies().bangla}`;
  ctx.fillText("এখানে প্রস্রাব করিবেন না", 256, 92);
  ctx.font = `600 34px ${fontFamilies().bangla}`;
  ctx.fillText("করিলে ১০০ টাকা জরিমানা", 256, 168);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------------------------------------------------------------------------------------------
// Where things are

const JHAL = { x: -24, z: -RING.halfZ + RING.width / 2 + 2.2, facing: Math.PI };
const VAN = { x: 27, z: RING.halfZ - RING.width / 2 - 2.4, facing: 0 };
const COUPLE = { x: RING.halfX - RING.width / 2 - 2.2, z: -12 };
const WALL = { x: -16.5, z: -56.2, w: 16.2 };
const BINS = [
  { x: -46, z: -RING.halfZ + RING.width / 2 + 1.6 },
  { x: 40, z: RING.halfZ - RING.width / 2 - 1.6 },
  { x: RING.halfX - RING.width / 2 - 1.6, z: 24 },
  { x: -RING.halfX + RING.width / 2 + 1.6, z: -22 },
  { x: -17, z: RING.halfZ + RING.width / 2 + 2.1 },
  { x: 50, z: -RING.halfZ - RING.width / 2 - 2.2 },
];

// ---------------------------------------------------------------------------------------------
// Dogs

type Dog = { root: THREE.Object3D; mixer: THREE.AnimationMixer; walk: THREE.AnimationAction; idle: THREE.AnimationAction; material: THREE.Material };

function makeDog(gltf: GLTF, colour: string): Dog {
  const root = cloneSkinned(gltf.scene);
  let material: THREE.Material = new THREE.MeshStandardMaterial();
  root.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    m.frustumCulled = false;
    const own = (m.material as THREE.MeshStandardMaterial).clone();
    own.color.set(colour);
    own.roughness = 0.95;
    own.metalness = 0;
    m.material = own;
    material = own;
  });
  const mixer = new THREE.AnimationMixer(root);
  const clip = (re: RegExp) => gltf.animations.find((a) => re.test(a.name)) ?? gltf.animations[0];
  const walk = mixer.clipAction(clip(/walk/i));
  const idle = mixer.clipAction(clip(/idle/i));
  idle.play();
  return { root, mixer, walk, idle, material };
}

function moveDog(d: Dog, walking: boolean, pace: number) {
  if (walking && !d.walk.isRunning()) d.walk.reset().play().crossFadeFrom(d.idle, 0.25, false);
  if (!walking && !d.idle.isRunning()) d.idle.reset().play().crossFadeFrom(d.walk, 0.3, false);
  d.walk.timeScale = pace;
}

/** The park edge, where the dog that chases rickshaws walks up and down. */
const PARK_EDGE = loopOf(roadside(1, -(RING.width / 2 + 1.2)));

type DogState = { dogs: Dog[]; chaser: { d: number; dir: number; chase: number; barkAt: number; pause: number; x: number; z: number }; rain: DogRain[] };

/** A dog out of the rain: where it went, and where it came from. */
type DogRain = { spot: Shelter | null; home: { x: number; z: number; heading: number } };

/** The nearest point of the chaser's round to where it is. */
function nearestOnEdge(x: number, z: number, d: number) {
  let best = d;
  let bestD = Infinity;
  for (let k = 0; k < 60; k++) {
    const dd = (k / 60) * PARK_EDGE.total;
    const p = PARK_EDGE.at(dd);
    const m = Math.hypot(p.x - x, p.z - z);
    if (m < bestD) {
      bestD = m;
      best = dd;
    }
  }
  return best;
}

/** In the rain a dog trots to the nearest cover and lies low there; after, it goes back (the chaser
 * just picks up its round from where it is). True while this is moving it. */
function shelterDog(d: Dog, r: DogRain, raining: boolean, dt: number, roams: boolean) {
  const pos = d.root.position;
  if (raining && !r.spot) {
    if (covered(pos.x, pos.z)) return false;
    r.spot = claimShelter(pos.x, pos.z, 40);
    if (!r.spot) return false;
  }
  if (!r.spot) return false;
  if (!raining && roams) {
    releaseShelter(r.spot);
    r.spot = null;
    return false;
  }
  const goal = raining ? r.spot : r.home;
  const dx = goal.x - pos.x;
  const dz = goal.z - pos.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.1) {
    const step = Math.min(dist, (raining ? 2.6 : 1.1) * dt);
    pos.x += (dx / dist) * step;
    pos.z += (dz / dist) * step;
    const want = Math.atan2(dx, dz);
    d.root.rotation.y += Math.atan2(Math.sin(want - d.root.rotation.y), Math.cos(want - d.root.rotation.y)) * Math.min(1, dt * 8);
    moveDog(d, true, raining ? 2.1 : 1);
    return true;
  }
  moveDog(d, false, 1);
  if (raining) return true;
  releaseShelter(r.spot);
  r.spot = null;
  d.root.rotation.y = r.home.heading;
  return false;
}

/** The dogs, a frame on: the chaser walks its round, sniffs, runs after a passing rickshaw barking,
 * and trots back; the others stay where they are. */
function stepDogs(s: DogState, dt: number, t: number) {
  const raining = getUi().rain;
  s.dogs.forEach((d, i) => {
    if (i > 0) shelterDog(d, s.rain[i], raining, dt, false);
  });
  const c = s.chaser;
  const dog = s.dogs[0];
  const pos = dog.root.position;
  const wasAway = !!s.rain[0].spot;
  if (shelterDog(dog, s.rain[0], raining, dt, true)) {
    seeDogs(s, dt);
    return;
  }
  if (wasAway) {
    c.d = nearestOnEdge(pos.x, pos.z, c.d);
    c.pause = 1;
  }
  const toRider = Math.hypot(rider.x - pos.x, rider.z - pos.z);
  // A rickshaw going by close and fast: it runs after it, barking; then it trots back.
  if (c.chase <= 0 && toRider < 6.5 && Math.abs(rider.speed) > 2.2 && getUi().started) c.chase = 3.2;
  let tx: number;
  let tz: number;
  let speed: number;
  if (c.chase > 0) {
    c.chase -= dt;
    const side = Math.atan2(pos.x - rider.x, pos.z - rider.z);
    tx = rider.x + Math.sin(side) * 2.4;
    tz = rider.z + Math.cos(side) * 2.4;
    speed = 4.2;
    if (t - c.barkAt > 0.7) {
      c.barkAt = t;
      barkAt(pos.x, pos.z);
    }
    if (c.chase <= 0) {
      // Back to the nearest point of its round.
      c.d = nearestOnEdge(pos.x, pos.z, c.d);
      c.pause = 2;
    }
  } else if (c.pause > 0) {
    c.pause -= dt;
    tx = pos.x;
    tz = pos.z;
    speed = 0;
  } else {
    c.d += c.dir * 1.05 * dt;
    // Now and then it stops to sniff, or turns back.
    if (Math.random() < dt / 9) c.pause = 2 + Math.random() * 4;
    if (Math.random() < dt / 40) c.dir = -c.dir;
    const p = PARK_EDGE.at(c.d);
    tx = p.x;
    tz = p.z;
    speed = 1.05;
  }
  const dx = tx - pos.x;
  const dz = tz - pos.z;
  const dist = Math.hypot(dx, dz);
  const moving = dist > 0.05 && speed > 0;
  if (moving) {
    const step = Math.min(dist, speed * dt);
    const free = pushOut(pos.x + (dx / dist) * step, pos.z + (dz / dist) * step, 0.3, SOLIDS);
    pos.x = free.x;
    pos.z = free.z;
    const want = Math.atan2(dx, dz);
    dog.root.rotation.y += Math.atan2(Math.sin(want - dog.root.rotation.y), Math.cos(want - dog.root.rotation.y)) * Math.min(1, dt * 8);
  }
  moveDog(dog, moving, speed > 2 ? 2.1 : 1);
  seeDogs(s, dt);
  // The black dog at the heap growls at a rickshaw stopping by it.
  const heap = s.dogs[1];
  if (heap && !raining && Math.random() < dt / 7 && near(heap.root.position.x, heap.root.position.z, 9) && getUi().started) barkAt(heap.root.position.x, heap.root.position.z);
}

/** Each dog moves only when it can be seen. */
function seeDogs(s: DogState, dt: number) {
  for (const d of s.dogs) {
    const far = Math.hypot(rider.x - d.root.position.x, rider.z - d.root.position.z);
    d.root.visible = far < 55;
    d.root.matrixWorldAutoUpdate = d.root.visible;
    if (d.root.visible) d.mixer.update(dt);
    PEOPLE_BODIES.push({ x: d.root.position.x, z: d.root.position.z, r: 0.3 });
  }
}

function Dogs({ tier }: { tier: Tier }) {
  const gltf = useLoader(GLTFLoader, "/models/dog.glb", withMeshopt);
  const group = useRef<THREE.Group>(null);
  const state = useRef<DogState | null>(null);
  useLayoutEffect(() => {
    const g = group.current;
    if (!g) return;
    // A tan street dog that chases rickshaws; a black one at the rubbish heap; a brown-and-white
    // one waiting by the khichuri bench for scraps.
    const dogs = [makeDog(gltf, "#b98a55")];
    if (RANK[tier] >= 2) dogs.push(makeDog(gltf, "#2b2624"));
    if (RANK[tier] >= 2) dogs.push(makeDog(gltf, "#8a5a35"));
    const start = PARK_EDGE.at(PARK_EDGE.total * 0.12);
    dogs[0].root.position.set(start.x, 0, start.z);
    if (dogs[1]) {
      dogs[1].root.position.set(15.6, 0, -47.6);
      dogs[1].root.rotation.y = Math.PI / 2;
    }
    if (dogs[2]) {
      dogs[2].root.position.set(2.9, 0, -44.7);
      dogs[2].root.rotation.y = -2.4;
    }
    dogs.forEach((d, i) => {
      d.mixer.update(i * 0.37);
      g.add(d.root);
    });
    const rain = dogs.map((d): DogRain => ({ spot: null, home: { x: d.root.position.x, z: d.root.position.z, heading: d.root.rotation.y } }));
    state.current = { dogs, chaser: { d: PARK_EDGE.total * 0.12, dir: 1, chase: 0, barkAt: 0, pause: 0, x: start.x, z: start.z }, rain };
    return () => {
      for (const r of rain) releaseShelter(r.spot);
      for (const d of dogs) {
        g.remove(d.root);
        d.material.dispose();
        d.mixer.stopAllAction();
      }
      state.current = null;
    };
  }, [gltf, tier]);
  useFrame(({ clock }, rawDt) => {
    if (state.current) stepDogs(state.current, Math.min(rawDt, 0.05), clock.elapsedTime);
  });
  return <group ref={group} />;
}

// ---------------------------------------------------------------------------------------------
// Children: the Rocketbox boy and girl, moved by the grown-ups' clips (renamed for their bones,
// the root's movement scaled to their size).

export function useKids(adults: Assets): Assets {
  const [boy, girl] = useLoader(GLTFLoader, ["/models/person-cm01.glb", "/models/person-cf01.glb"], withMeshopt);
  return useMemo(() => {
    const rootY = (g: THREE.Object3D, name: string) => g.getObjectByName(name)?.position.length() ?? 1;
    const adultBody = Object.values(adults.bodies)[0]?.scene;
    const ratio = adultBody ? rootY(boy.scene, "Bip02") / rootY(adultBody, "Bip01") : 0.7;
    const retarget = (clips: THREE.AnimationClip[]) =>
      clips.map((c) => {
        const k = c.clone();
        k.tracks = k.tracks.map((tr) => {
          const t = tr.clone();
          t.name = t.name.replace(/^Bip01/, "Bip02");
          if (t.name.endsWith(".position")) t.values = t.values.map((v) => v * ratio) as typeof t.values;
          return t;
        });
        return k;
      });
    markBody(boy.scene);
    markBody(girl.scene);
    return { bodies: { mk1: boy, fk1: girl }, clips: { m: retarget(adults.clips.m), f: retarget(adults.clips.f) } };
  }, [adults, boy, girl]);
}

// ---------------------------------------------------------------------------------------------

function people(assets: Assets, tier: Tier, kids: Assets | null): Actor[] {
  const actors: Actor[] = [];
  const who = cast();
  const pickOf = (...prefs: Who[]) => prefs.find((w) => who.includes(w)) ?? who[0];
  const seen = new Map<string, number>();
  const make = (a: Assets, w: Body, dress: "street" | "worker" = "street") => {
    const n = (seen.get(w) ?? 30) + 1;
    seen.set(w, n);
    return new Person(a, w, lookFor(w, n, dress));
  };
  const fwd = (heading: number, d: number) => ({ x: Math.sin(heading) * d, z: Math.cos(heading) * d });

  // The jhalmuri-wala, facing the road, shaking his tin and calling; on strong devices, a man
  // squatting beside him, eating out of a paper cone.
  {
    const f = fwd(JHAL.facing, -0.45);
    const seller = place(make(assets, pickOf("m05", "m17"), "worker"), JHAL.x + f.x, JHAL.z + f.z, JHAL.facing, "work");
    const crew = [seller];
    let eater: Person | null = null;
    if (RANK[tier] >= 2) {
      eater = place(make(assets, pickOf("m08", "m04")), JHAL.x + 1.1, JHAL.z + 0.2, JHAL.facing - 0.9, "crouch");
      crew.push(eater);
    }
    const lines: Line[] = [
      { p: seller, voice: "man", loud: true, bn: "ঝালমুড়ি! ঝাল ঝাল ঝালমুড়ি!", en: "Jhalmuri! Spicy, spicy jhalmuri!" },
      { p: seller, voice: "man", loud: true, bn: "দশ টাকা, দশ টাকা! মামা, খাইয়া যান!", en: "Ten taka, ten taka! Have some, mama!" },
      ...(eater ? [{ p: eater, voice: "man" as Voice, loud: false, bn: "মামা, ঝাল আরেকটু বাড়ায় দেন।", en: "Mama, make it a bit spicier." }] : []),
    ];
    const talk = script(lines, 18, 6.5);
    let shake = 3;
    actors.push({
      people: crew,
      dashes: crew.map((p) => dashFor(p, { cover: p === seller ? "jhalmuri" : undefined })),
      update: (dt, t, away) => {
        // No selling in the rain.
        if (away || getUi().rain) return;
        talk(t);
        if (t > shake && near(JHAL.x, JHAL.z, 16) && getUi().started) {
          shake = t + 3.5 + Math.random() * 3;
          rattleAt(JHAL.x, JHAL.z);
        }
      },
    });
  }
  if (RANK[tier] < 1) return actors;

  // The winter-wear van and its seller calling out the price; on strong devices, a woman picking.
  {
    const seller = place(make(assets, pickOf("m15", "m04"), "worker"), VAN.x - 1.0, VAN.z + 0.3, VAN.facing + 0.4, "talk");
    const crew = [seller];
    if (RANK[tier] >= 2) crew.push(place(make(assets, pickOf("f11", "f06")), VAN.x + 0.95, VAN.z + 0.15, VAN.facing - Math.PI / 2, "idle"));
    const talk = script(
      [
        { p: seller, voice: "man", loud: true, bn: "যেটা নিবেন দেড়শো! বাইছা লন দেড়শো!", en: "Any one, 150! Pick and choose, 150!" },
        { p: seller, voice: "man", loud: true, bn: "শীতের কাপড়, একদম কম দামে!", en: "Winter clothes, dirt cheap!" },
        { p: seller, voice: "man", loud: true, bn: "আসেন আপা, দেইখা যান, ছুঁইয়া যান!", en: "Come, apa, have a look, have a feel!" },
      ],
      18,
      5.5,
    );
    actors.push({ people: crew, dashes: crew.map((p) => dashFor(p, { cover: p === seller ? "van" : undefined })), update: (_, t, away) => !away && !getUi().rain && talk(t) });
  }

  // A wife telling her husband exactly what she thinks of him, in front of everyone.
  {
    const wife = place(make(assets, pickOf("f06", "f11")), COUPLE.x, COUPLE.z - 0.55, 0, "angry");
    const husband = place(make(assets, pickOf("m17", "m15")), COUPLE.x, COUPLE.z + 0.55, Math.PI, "deny");
    const talk = script(
      [
        { p: wife, voice: "woman", loud: true, bn: "সারাদিন কোথায় ছিলা? বাজারের টাকা কই?", en: "Where were you all day? Where's the market money?" },
        { p: husband, voice: "man", loud: false, bn: "আস্তে বলো, মানুষ দেখতেছে!", en: "Keep your voice down, people are watching!" },
        { p: wife, voice: "woman", loud: true, bn: "দেখুক! সবাই দেখুক!", en: "Let them! Let everyone see!" },
        { p: husband, voice: "man", loud: false, bn: "আচ্ছা, বাসায় গিয়া কথা বলি?", en: "Fine, can we talk at home?" },
        { p: wife, voice: "woman", loud: true, bn: "বাসায়? তোমার মা'র সামনে?", en: "At home? In front of your mother?" },
      ],
      17,
      3.2,
    );
    actors.push({ people: [wife, husband], dashes: [dashFor(wife), dashFor(husband)], update: (_, t) => talk(t) });
  }

  // A man at the wall at the end of the alley, back to the street, under the sign telling him not to.
  {
    const man = place(make(assets, pickOf("m08", "m05", "m17"), "worker"), WALL.x + 3.6, WALL.z + 0.55, Math.PI, "idle");
    const left = arm(man, "L");
    const right = arm(man, "R");
    const pelvis = man.root.getObjectByName("Bip01_Pelvis");
    const v = { t: new THREE.Vector3(), pole: new THREE.Vector3(0, -1, 0.4) };
    man.after = () => {
      if (!pelvis) return;
      // Both hands low in front: nothing to see from the road, which is the point.
      pelvis.getWorldPosition(v.t);
      v.t.z -= 0.2;
      v.t.y -= 0.06;
      left?.reach(v.t.clone().setX(v.t.x - 0.05), v.pole);
      right?.reach(v.t.clone().setX(v.t.x + 0.05), v.pole);
    };
    // He does not move: posed once, nothing worked out for him after that.
    man.frozen = true;
    actors.push({ people: [man], dashes: [dashFor(man)], update: () => {} });
  }

  // A father with his boy, hand in hand, the boy holding a balloon and giggling at it.
  if (kids) {
    const father = make(assets, pickOf("m15", "m04", "m17"));
    const boy = make(kids, "mk1");
    father.play("walk", 0, 0.2);
    boy.play("walk", 0, 0.6);
    const fArm = arm(father, "L");
    const bArm = arm(boy, "R");
    const bHand = boy.root.getObjectByName("Bip02_L_Hand");
    const balloonMat = new THREE.MeshStandardMaterial({ color: "#e0262c", roughness: 0.35, emissive: new THREE.Color("#5a0a0c"), emissiveIntensity: 0.6 });
    const balloon = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), balloonMat);
    balloon.scale.set(1, 1.15, 1);
    const stringGeo = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(6), 3));
    const string = new THREE.Line(stringGeo, new THREE.LineBasicMaterial({ color: "#dddddd" }));
    string.frustumCulled = false;
    const props = new THREE.Group();
    props.add(balloon, string);
    const walk = { d: FOOTPATH.total * 0.37, stride: 0, strideB: 0.5 };
    const v = { m: new THREE.Vector3(), s1: new THREE.Vector3(), s2: new THREE.Vector3(), pole: new THREE.Vector3(), hand: new THREE.Vector3() };
    const fShoulder = father.root.getObjectByName("Bip01_L_UpperArm");
    const bShoulder = boy.root.getObjectByName("Bip02_R_UpperArm");
    // The hands meet between them, the father's arm down, the boy's up.
    father.after = () => {
      if (!fShoulder || !bShoulder) return;
      fShoulder.getWorldPosition(v.s1);
      bShoulder.getWorldPosition(v.s2);
      v.m.lerpVectors(v.s1, v.s2, 0.62);
      v.m.y = v.s2.y - 0.32;
      v.pole.set(0, -1, 0);
      fArm?.reach(v.m, v.pole);
    };
    boy.after = () => {
      v.pole.set(0, -1, 0);
      bArm?.reach(v.m, v.pole);
    };
    const talk = script(
      [
        { p: boy, voice: "child", loud: true, bn: "আব্বু, দেখো! বেলুন উড়তেছে!", en: "Abbu, look! The balloon's flying!" },
        { p: father, voice: "man", loud: false, bn: "শক্ত কইরা ধরো, নাইলে উইড়া যাবে।", en: "Hold it tight, or it'll fly away." },
      ],
      14,
      9,
    );
    let giggle = 4;
    // In the rain the father runs for cover (see Dash) and the boy keeps to his side, at a trot.
    const rain = { side: 0 };
    actors.push({
      people: [father, boy],
      dashes: [dashFor(father, { roams: true, shield: false }), null],
      group: props,
      update: (dt, t, away) => {
        let heading: number;
        let f: { x: number; z: number };
        if (away) {
          heading = father.root.rotation.y;
          const lx = Math.cos(heading);
          const lz = -Math.sin(heading);
          f = father.root.position;
          if (!rain.side) rain.side = Math.sign((boy.root.position.x - f.x) * lx + (boy.root.position.z - f.z) * lz) || 1;
          boy.root.position.set(f.x + lx * rain.side * 0.62, 0, f.z + lz * rain.side * 0.62);
          boy.root.rotation.y = heading;
          const clip = father.current === "run" ? "run" : father.current === "walk" ? "walk" : "idle";
          boy.play(clip, 0.25);
          const fa = father.actions.get(clip);
          const ba = boy.actions.get(clip);
          if (fa && ba) ba.timeScale = fa.timeScale * 1.3;
        } else {
          rain.side = 0;
          // Slowly along the footpath, the boy on the inside.
          walk.d += 0.95 * dt;
          const here = FOOTPATH.at(walk.d);
          heading = here.heading;
          const nx = Math.cos(here.heading);
          const nz = -Math.sin(here.heading);
          const out = nx * here.x + nz * here.z > 0 ? 1 : -1;
          f = pushOut(here.x + nx * out * 0.25, here.z + nz * out * 0.25, 0.3, SOLIDS);
          father.root.position.set(f.x, 0, f.z);
          boy.root.position.set(f.x - nx * out * 0.62, 0, f.z - nz * out * 0.62);
          father.root.rotation.y = boy.root.rotation.y = here.heading;
          father.play("walk", 0.3);
          boy.play("walk", 0.3);
          const fw = father.actions.get("walk");
          if (fw) fw.timeScale = 0.95 / 1.35;
          const bw = boy.actions.get("walk");
          if (bw) bw.timeScale = 0.95 / 1.0;
          footsteps(walk, 0.95 * dt, f.x, f.z);
        }
        // The balloon floats above the boy's other hand, tugging in the breeze.
        if (bHand && boy.root.visible) {
          bHand.getWorldPosition(v.hand);
          balloon.position.set(v.hand.x + Math.sin(t * 1.3) * 0.12 - Math.sin(heading) * 0.25, v.hand.y + 0.95 + Math.sin(t * 2.1) * 0.05, v.hand.z + Math.cos(t * 1.1) * 0.1 - Math.cos(heading) * 0.25);
          const a = stringGeo.attributes.position as THREE.BufferAttribute;
          a.setXYZ(0, v.hand.x, v.hand.y, v.hand.z);
          a.setXYZ(1, balloon.position.x, balloon.position.y - 0.18, balloon.position.z);
          a.needsUpdate = true;
        }
        props.visible = boy.root.visible;
        if (t > giggle && near(f.x, f.z, 12) && getUi().started) {
          giggle = t + 5 + Math.random() * 6;
          giggleAt(boy.root.position.x, boy.root.position.z);
        }
        talk(t);
      },
      dispose: () => {
        balloon.geometry.dispose();
        balloonMat.dispose();
        stringGeo.dispose();
        (string.material as THREE.Material).dispose();
      },
    });
  }

  // A young couple strolling round the pond; in the rain, under one umbrella, which he holds.
  // (On strong devices: everyone added here is more to animate on a phone.)
  if (RANK[tier] >= 2) {
    const him = make(assets, pickOf("m08", "m15", "m17"));
    const her = make(assets, pickOf("f11", "f06"));
    him.play("walk", 0, 0.1);
    her.play("walk", 0, 0.55);
    const { mesh, canopy, stick } = umbrellaMesh(COUPLE_BROLLY, 1.35);
    const hold = arm(him, "R");
    const himHead = him.root.getObjectByName("Bip01_Head");
    const herHead = her.root.getObjectByName("Bip01_Head");
    const stroll = { d: POND_LOOP.total * 0.6, stride: 0, open: 0 };
    const v = { a: new THREE.Vector3(), b: new THREE.Vector3(), mid: new THREE.Vector3(), hand: new THREE.Vector3(), pole: new THREE.Vector3() };
    // His arm up, the stick between their heads.
    him.after = () => {
      if (stroll.open < 0.02 || !hold || !himHead || !herHead) return;
      himHead.getWorldPosition(v.a);
      herHead.getWorldPosition(v.b);
      v.mid.lerpVectors(v.a, v.b, 0.45);
      v.mid.y -= 0.32;
      v.pole.set(0, -1, 0);
      hold.reach(v.mid, v.pole);
    };
    const dry = script(
      [
        { p: her, voice: "woman", loud: false, bn: "ফুচকা খাওয়াবা?", en: "Will you buy me fuchka?" },
        { p: him, voice: "man", loud: false, bn: "আজকে না, মাসের শেষ।", en: "Not today, it's the end of the month." },
        { p: her, voice: "woman", loud: false, bn: "প্রতিদিনই তোমার মাসের শেষ!", en: "With you it's always the end of the month!" },
      ],
      14,
      6,
    );
    const wet = script(
      [
        { p: her, voice: "woman", loud: false, bn: "কি বৃষ্টি রে বাবা!", en: "What rain, my goodness!" },
        { p: him, voice: "man", loud: false, bn: "আরো কাছে আসো, ভিজে যাবা।", en: "Come closer, you'll get wet." },
        { p: her, voice: "woman", loud: false, bn: "ইশ, ঢং!", en: "Oh please, don't be cheesy!" },
      ],
      14,
      6,
    );
    actors.push({
      people: [him, her],
      group: mesh,
      update: (dt, t) => {
        const raining = getUi().rain;
        stroll.open += Math.sign((raining ? 1 : 0) - stroll.open) * Math.min(Math.abs((raining ? 1 : 0) - stroll.open), dt / 0.8);
        // Closer together under the umbrella.
        const gap = 0.62 - 0.22 * stroll.open;
        stroll.d += 0.85 * dt;
        const here = POND_LOOP.at(stroll.d);
        const nx = Math.cos(here.heading);
        const nz = -Math.sin(here.heading);
        him.root.position.set(here.x + nx * gap * 0.5, 0, here.z + nz * gap * 0.5);
        her.root.position.set(here.x - nx * gap * 0.5, 0, here.z - nz * gap * 0.5);
        him.root.rotation.y = her.root.rotation.y = here.heading;
        for (const p of [him, her]) {
          const w = p.actions.get("walk");
          if (w) w.timeScale = 0.85 / 1.3;
        }
        footsteps(stroll, 0.85 * dt, here.x, here.z);
        mesh.visible = stroll.open > 0.01 && him.root.visible;
        if (mesh.visible && himHead && herHead) {
          himHead.getWorldPosition(v.a);
          herHead.getWorldPosition(v.b);
          v.mid.lerpVectors(v.a, v.b, 0.5);
          const hand = him.root.getObjectByName("Bip01_R_Hand");
          if (hand) hand.getWorldPosition(v.hand);
          holdUmbrella(canopy, stick, v.mid, v.hand, stroll.open, 0.55);
        }
        (raining ? wet : dry)(t);
      },
    });
  }

  // On strong devices: a girl by the pitha stall, crying for pitha, and her mother.
  if (kids && RANK[tier] >= 2) {
    const x = -19.2;
    const z = RING.halfZ - RING.width / 2 - 1.9;
    const mother = place(make(assets, pickOf("f11", "f06", "f16")), x, z, -0.4, "talk");
    const girl = place(make(kids, "fk1"), x + 0.7, z + 0.35, -1.9, "cry");
    const talk = script(
      [
        { p: girl, voice: "child", loud: true, bn: "আম্মু, পিঠা খাবো!", en: "Ammu, I want pitha!" },
        { p: mother, voice: "woman", loud: false, bn: "চুপ কর! কাল কিনে দিবো।", en: "Hush! I'll buy you some tomorrow." },
        { p: girl, voice: "child", loud: true, bn: "না! এখনই খাবো!", en: "No! I want it now!" },
      ],
      16,
      4,
    );
    let sob = 2;
    actors.push({
      people: [mother, girl],
      dashes: [dashFor(mother), dashFor(girl)],
      update: (_, t) => {
        talk(t);
        const at = girl.root.position;
        if (t > sob && near(at.x, at.z, 14) && getUi().started) {
          sob = t + 4 + Math.random() * 4;
          cryAt(at.x, at.z);
        }
      },
    });
  }
  return actors;
}

/** Everyone in this file, ticking like the rest of the street. */
function Characters({ tier, kids }: { tier: Tier; kids: Assets | null }) {
  const assets = useAssets();
  const group = useRef<THREE.Group>(null);
  const actors = useRef<Actor[]>([]);
  useLayoutEffect(() => {
    const g = group.current;
    if (!g) return;
    const list = people(assets, tier, kids);
    for (const a of list) {
      for (const p of a.people) g.add(p.root);
      if (a.group) g.add(a.group);
    }
    actors.current = list;
    return () => {
      for (const a of list) {
        for (const p of a.people) g.remove(p.root);
        if (a.group) g.remove(a.group);
        a.dispose?.();
        a.people.forEach((p, i) => {
          const d = a.dashes?.[i];
          if (d) endDash(p, d);
        });
      }
      COVERS.jhalmuri = COVERS.van = 0;
      actors.current = [];
    };
  }, [assets, tier, kids]);
  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    for (const a of actors.current) {
      let away = false;
      a.people.forEach((p, i) => {
        const d = a.dashes?.[i];
        if (d && stepDash(p, d, dt)) away = true;
      });
      a.update(dt, t, away);
      for (const p of a.people) {
        const moving = p.current === "walk" || p.current === "run";
        p.tick(dt, moving);
        if (p.root.visible) PEOPLE_BODIES.push({ x: p.root.position.x, z: p.root.position.z, r: 0.35 });
      }
    }
  });
  return <group ref={group} />;
}

function WithKids({ tier }: { tier: Tier }) {
  const adults = useAssets();
  const kids = useKids(adults);
  return <Characters tier={tier} kids={kids} />;
}

/** The props: the jhalmuri kit, the winter-wear van, the alley wall and its sign, bins and litter. */
function Props({ tier }: { tier: Tier }) {
  const built = useMemo(() => {
    const coloured = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
    const tin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.5 });
    const meshes: THREE.Object3D[] = [prop(jhalmuriKit(), JHAL.x, JHAL.z, JHAL.facing, tin)];
    const solids: Solid[] = [{ x: JHAL.x, z: JHAL.z, r: 0.3 }];
    const binGeo = binsAt(BINS.slice(0, RANK[tier] >= 1 ? BINS.length : 3));
    meshes.push(new THREE.Mesh(binGeo, coloured));
    for (const b of BINS.slice(0, RANK[tier] >= 1 ? BINS.length : 3)) solids.push({ x: b.x, z: b.z, r: 0.45 });
    const trash = litter(RANK[tier] >= 1 ? 170 : 90);
    const trashMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 });
    meshes.push(new THREE.Mesh(trash, trashMat));
    let warning: THREE.Texture | null = null;
    let bulbMat: THREE.MeshBasicMaterial | null = null;
    const extra: THREE.Material[] = [];
    if (RANK[tier] >= 1) {
      meshes.push(prop(winterVan(), VAN.x, VAN.z, VAN.facing, coloured));
      solids.push({ x: VAN.x, z: VAN.z, r: 1.0 });
      // The bulb over the van: a glow, no real light.
      bulbMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.6, 1.8), toneMapped: false });
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), bulbMat);
      bulb.position.set(VAN.x - 0.58, 2.15, VAN.z - 0.2);
      meshes.push(bulb);
      extra.push(bulbMat);
      // The alley's end wall, its painted warning, and the stains below it.
      warning = warningTexture();
      const plaster = new THREE.MeshStandardMaterial({ color: "#8c8273", roughness: 0.95 });
      const wall = new THREE.Mesh(new THREE.BoxGeometry(WALL.w, 2.4, 0.25), plaster);
      wall.position.set(WALL.x, 1.2, WALL.z);
      const signMat = new THREE.MeshStandardMaterial({ map: warning, roughness: 0.9 });
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.2), signMat);
      sign.position.set(WALL.x - 1.4, 1.55, WALL.z + 0.13);
      const stainMat = new THREE.MeshBasicMaterial({ color: "#000000", transparent: true, opacity: 0.35, depthWrite: false });
      const stain = new THREE.Mesh(new THREE.CircleGeometry(0.45, 14), stainMat);
      stain.rotation.x = -Math.PI / 2;
      stain.scale.set(1, 0.6, 1);
      stain.position.set(WALL.x + 3.6, 0.03, WALL.z + 0.45);
      const streak = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.7), stainMat);
      streak.position.set(WALL.x + 3.6, 0.35, WALL.z + 0.13);
      meshes.push(wall, sign, stain, streak);
      extra.push(plaster, signMat, stainMat);
      solids.push({ x: WALL.x, z: WALL.z, hw: WALL.w / 2, hd: 0.2, rot: 0 });
    }
    return { meshes, solids, materials: [coloured, tin, trashMat, ...extra], warning, bulbMat };
  }, [tier]);
  useEffect(() => addSolids(built.solids), [built]);
  // The van's bulb off while the heap is under its plastic.
  useFrame(() => glowWith(built.bulbMat, FLAMES.van));
  useEffect(
    () => () => {
      for (const o of built.meshes) {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
      }
      for (const m of built.materials) m.dispose();
      built.warning?.dispose();
    },
    [built],
  );
  return (
    <Still>
      {built.meshes.map((o, i) => (
        <primitive key={i} object={o} />
      ))}
    </Still>
  );
}

/** A bulb's glow, as bright as `k`. */
function glowWith(m: THREE.MeshBasicMaterial | null, k: number) {
  m?.color.setRGB(3 * k + 0.08, 2.6 * k + 0.07, 1.8 * k + 0.06);
}

/** The jhalmuri-wala's tin and the van's heap, under blue plastic in the rain (see COVERS). */
function RainSheets({ tier }: { tier: Tier }) {
  return (
    <group>
      <group position={[JHAL.x, 0, JHAL.z]} rotation={[0, JHAL.facing, 0]}>
        <PlasticSheet cover="jhalmuri" size={[0.62, 0.62, 0.62]} at={[0, 1.5, 0]} />
      </group>
      {RANK[tier] >= 1 && (
        <group position={[VAN.x, 0, VAN.z]} rotation={[0, VAN.facing, 0]}>
          <PlasticSheet cover="van" size={[1.4, 0.56, 1.95]} at={[0, 1.14, 0]} />
        </group>
      )}
    </group>
  );
}

export default function Life() {
  const tier = initialTier();
  return (
    <>
      <Props tier={tier} />
      <RainSheets tier={tier} />
      <Suspense fallback={null}>
        {RANK[tier] >= 1 ? <WithKids tier={tier} /> : <Characters tier={tier} kids={null} />}
        <Dogs tier={tier} />
      </Suspense>
    </>
  );
}
