"use client";

/**
 * What Dhaka strings up over its streets: a wedding house draped from the roof down in strings of
 * little lights that chase each other; banners on bamboo poles across the road (Victory Day, a
 * coaching centre, a free medical camp); and bundles of cable sagging from one side to the other.
 */

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { Still } from "./Bits";
import { addSolids, poleSpots } from "./solids";
import { fontFamilies, glowTexture, seeded } from "./textures";
import { PLACES, RING } from "./world";

/** The buildings with a wedding on: their fronts are covered in strings of lights. */
const WEDDINGS = ["jukto", "banglaguard"];
const BULBS = ["#ffd36b", "#ff4f5e", "#5fb3ff", "#7dff8a", "#ffffff", "#ff7ad9", "#ffd36b"];

function fairyLights() {
  const rand = seeded(31);
  const pos: number[] = [];
  const col: number[] = [];
  const phase: number[] = [];
  const c = new THREE.Color();
  for (const slug of WEDDINGS) {
    const p = PLACES.find((q) => q.slug === slug);
    if (!p) continue;
    // In front of the facade, across its width; from the roof down to above the shop signs.
    const fx = Math.sin(p.facing);
    const fz = Math.cos(p.facing);
    const rx = Math.cos(p.facing);
    const rz = -Math.sin(p.facing);
    const cx = p.x + fx * (p.d / 2 + 0.2);
    const cz = p.z + fz * (p.d / 2 + 0.2);
    const strings = Math.floor(p.w / 0.45);
    for (let k = 0; k <= strings; k++) {
      const across = -p.w / 2 + (k * p.w) / strings;
      c.set(BULBS[Math.floor(rand() * BULBS.length)]);
      const ph = rand() * Math.PI * 2;
      const bottom = p.h * (0.42 + rand() * 0.08);
      for (let y = p.h - 0.15; y > bottom; y -= 0.24 + rand() * 0.06) {
        // Each string hangs a little away from the wall as it falls.
        const out = 0.05 + (p.h - y) * 0.01;
        pos.push(cx + rx * across + fx * out, y, cz + rz * across + fz * out);
        col.push(c.r, c.g, c.b);
        phase.push(ph);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute("phase", new THREE.Float32BufferAttribute(phase, 1));
  return g;
}

const BANNERS = [
  { bg: "#0b6b3a", band: "#d7263d", ink: "#ffffff", head: "মহান বিজয় দিবস", line: "১৬ ডিসেম্বর · সবাইকে শুভেচ্ছা" },
  { bg: "#fff3c4", band: "#1d3557", ink: "#1d3557", head: "ভর্তি চলছে!", line: "ইউনিক কোচিং সেন্টার · ০১৭১১-২৩৪৫৬৭" },
  { bg: "#e9f5ff", band: "#c1121f", ink: "#c1121f", head: "ফ্রি মেডিকেল ক্যাম্প", line: "শুক্রবার সকাল ৯টা · মসজিদ প্রাঙ্গণ" },
];

/** The banners, three to a 1024 x 512 canvas. */
function bannerTexture() {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 512;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("2D canvas unavailable");
  const fam = fontFamilies().bangla;
  const rand = seeded(12);
  BANNERS.forEach((b, i) => {
    const y = i * 170;
    ctx.fillStyle = b.bg;
    ctx.fillRect(0, y, 1024, 160);
    ctx.fillStyle = b.band;
    ctx.fillRect(0, y, 1024, 14);
    ctx.fillRect(0, y + 146, 1024, 14);
    ctx.fillStyle = b.ink;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `600 64px ${fam}`;
    ctx.fillText(b.head, 512, y + 62);
    ctx.font = `600 30px ${fam}`;
    ctx.fillText(b.line, 512, y + 118);
    // Cloth that has hung in the weather: creases and grime.
    for (let k = 0; k < 14; k++) {
      ctx.fillStyle = `rgba(0,0,0,${0.03 + rand() * 0.06})`;
      ctx.fillRect(rand() * 1024, y, 3 + rand() * 10, 160);
    }
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Across the road at three places: where each banner hangs (on the road's centre line). */
const BANNER_SPOTS = [
  { x: -14, z: -RING.halfZ, nx: 0, nz: -1 },
  { x: RING.halfX, z: 2, nx: 1, nz: 0 },
  { x: 16, z: RING.halfZ, nx: 0, nz: 1 },
];
const HALF_ROAD = RING.width / 2;

function bannerParts() {
  const cloth: THREE.BufferGeometry[] = [];
  const ropes: THREE.BufferGeometry[] = [];
  const bamboo: THREE.BufferGeometry[] = [];
  const posts: { x: number; z: number }[] = [];
  const point = (s: (typeof BANNER_SPOTS)[number], across: number, y: number) => new THREE.Vector3(s.x + s.nx * across, y, s.z + s.nz * across);
  BANNER_SPOTS.forEach((s, i) => {
    // The banner faces along the road, so riders see it coming; it is printed on both sides.
    const turn = Math.atan2(-s.nz, s.nx);
    for (const back of [0, Math.PI]) {
      const g = new THREE.PlaneGeometry(7, 1.12);
      const uv = g.attributes.uv;
      const v0 = 1 - (i * 170 + 160) / 512;
      const v1 = 1 - (i * 170) / 512;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k), v0 + uv.getY(k) * (v1 - v0));
      g.rotateY(turn + back);
      g.translate(s.x, 5.3, s.z);
      cloth.push(g);
    }
    // A bamboo pole each side of the road, and the rope the banner hangs from.
    for (const side of [-1, 1]) {
      const pole = new THREE.CylinderGeometry(0.06, 0.08, 6.6, 6);
      const at = point(s, side * (HALF_ROAD + 0.9), 3.3);
      pole.translate(at.x, at.y, at.z);
      bamboo.push(pole);
      posts.push({ x: at.x, z: at.z });
    }
    const a = point(s, -(HALF_ROAD + 0.9), 6.4);
    const b = point(s, HALF_ROAD + 0.9, 6.4);
    const mid = a.clone().lerp(b, 0.5).setY(5.95);
    ropes.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 16, 0.015, 3, false));
    for (const side of [-1, 1]) {
      const top = point(s, side * 3.4, 6.0);
      ropes.push(new THREE.TubeGeometry(new THREE.LineCurve3(top, top.clone().setY(5.86)), 1, 0.012, 3, false));
    }
  });
  // Bundles of cable sagging across the road, from the electric poles to bamboo on the park side.
  const rand = seeded(64);
  const spots = poleSpots();
  spots.forEach((s, k) => {
    if (k % 3 !== 1) return;
    const near = new THREE.Vector3(s.x - s.nx * 0.3, 8.4, s.z - s.nz * 0.3);
    const farPole = new THREE.Vector3(s.x - s.nx * (2 * (HALF_ROAD + 3.4)), 0, s.z - s.nz * (2 * (HALF_ROAD + 3.4)));
    const pole = new THREE.CylinderGeometry(0.07, 0.09, 7.4, 6);
    pole.translate(farPole.x, 3.7, farPole.z);
    bamboo.push(pole);
    posts.push({ x: farPole.x, z: farPole.z });
    const cables = 3 + Math.floor(rand() * 3);
    for (let c = 0; c < cables; c++) {
      const a = near.clone().add(new THREE.Vector3((rand() - 0.5) * 0.4, (rand() - 0.5) * 0.5, (rand() - 0.5) * 0.4));
      const b = farPole.clone().setY(7.1 + (rand() - 0.5) * 0.4);
      const mid = a.clone().lerp(b, 0.5);
      mid.y -= 0.7 + rand() * 1.1;
      ropes.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 18, 0.014 + rand() * 0.01, 3, false));
    }
  });
  return { cloth: mergeGeometries(cloth), ropes: mergeGeometries(ropes), bamboo: mergeGeometries(bamboo), posts };
}

/** The lights' clock (shared by the material; set every frame). */
const TIME = { value: 0 };

export default function Festoons() {
  const lights = useMemo(() => fairyLights(), []);
  const parts = useMemo(() => bannerParts(), []);
  const banner = useMemo(() => bannerTexture(), []);
  const glow = useMemo(() => glowTexture("#ffffff"), []);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        uniforms: { uTime: TIME, uMap: { value: glow } },
        vertexShader: `
          attribute vec3 color;
          attribute float phase;
          uniform float uTime;
          varying vec3 vColor;
          void main() {
            // Waves of light running down each string.
            float on = 0.3 + 0.7 * (0.5 + 0.5 * sin(uTime * 2.6 - position.y * 1.7 + phase));
            vColor = color * on;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = 0.24 * (420.0 / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform sampler2D uMap;
          varying vec3 vColor;
          void main() {
            vec4 t = texture2D(uMap, gl_PointCoord);
            gl_FragColor = vec4(vColor * t.rgb * 2.2, t.a);
          }`,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [glow],
  );
  const cloth = useMemo(() => new THREE.MeshStandardMaterial({ map: banner, roughness: 0.95, emissive: new THREE.Color("#ffffff"), emissiveMap: banner, emissiveIntensity: 0.08 }), [banner]);
  useFrame(({ clock }) => {
    TIME.value = clock.elapsedTime;
  });
  // The bamboo poles are in the way of people walking and of the rickshaw.
  useEffect(() => addSolids(parts.posts.map((q) => ({ x: q.x, z: q.z, r: 0.14 }))), [parts]);
  useEffect(
    () => () => {
      lights.dispose();
      parts.cloth.dispose();
      parts.ropes.dispose();
      parts.bamboo.dispose();
      banner.dispose();
      glow.dispose();
      material.dispose();
      cloth.dispose();
    },
    [lights, parts, banner, glow, material, cloth],
  );
  return (
    <Still>
      <points geometry={lights} material={material} frustumCulled={false} />
      <mesh geometry={parts.cloth} material={cloth} />
      <mesh geometry={parts.ropes}>
        <meshStandardMaterial color="#0f1011" roughness={0.8} />
      </mesh>
      <mesh geometry={parts.bamboo}>
        <meshStandardMaterial color="#7d6c48" roughness={0.9} />
      </mesh>
    </Still>
  );
}
