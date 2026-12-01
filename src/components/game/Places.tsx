"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { Placed } from "./Models";
import { type SurfaceName, useSurface } from "./Surfaces";

import {
  boardTexture,
  chalkboardTexture,
  facadeGlowTexture,
  facadeTexture,
  glowTexture,
  glyphTexture,
  posterTexture,
  seeded,
  signTexture,
} from "./textures";
import { type Place, POND, STALL } from "./world";

const ACCENT: Record<string, string> = {
  uddhar: "#4dd6a0",
  khichuri: "#ffb347",
  jukto: "#ffd23f",
  hypercopy: "#7cc8ff",
  roadledger: "#ffcf5a",
  banglaguard: "#ff7a6b",
  "advising-system": "#ffe2a8",
  startsmart: "#5fe0ff",
  "compiler-lab-guide": "#b4f0a0",
  "shared-traditions": "#ff6fb1",
  yggdrasil: "#3fffc0",
  // Nishipoddo's own haze colour, oklch(0.78 0.11 310).
  nishipoddo: "#cda4ec",
};

export const accentOf = (slug: string) => ACCENT[slug] ?? "#ffd28a";

const WALLS: SurfaceName[] = ["painted_plaster_wall", "peeling_painted_wall", "damaged_plaster"];

/** A block's walls: lit windows on its sides, a dark roof. On real plaster once that has loaded. */
function Walls({ place, seed, plaster, normal }: { place: Place; seed: number; plaster?: CanvasImageSource; normal?: THREE.Texture }) {
  const { w, d, h, colour } = place;
  const materials = useMemo(() => {
    const cols = Math.max(3, Math.round(w / 3));
    const rows = Math.max(2, Math.round(h / 3.2));
    const map = facadeTexture(colour, seed, cols, rows, 0.6, plaster, Math.max(2, Math.round(w / 6)));
    const glow = facadeGlowTexture(seed, cols, rows, 0.6);
    const side = new THREE.MeshStandardMaterial({
      map,
      normalMap: normal ?? null,
      emissiveMap: glow,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.9,
      roughness: 0.9,
    });
    const roof = new THREE.MeshStandardMaterial({ color: "#14171d", roughness: 1 });
    return [side, side, roof, roof, side, side];
  }, [w, h, colour, seed, plaster, normal]);
  return (
    <mesh position={[0, h / 2, 0]} material={materials}>
      <boxGeometry args={[w, h, d]} />
    </mesh>
  );
}

function PlasterWalls({ place, seed }: { place: Place; seed: number }) {
  const wall = useSurface(WALLS[seed % WALLS.length], [Math.max(2, Math.round(place.w / 6)), 2]);
  return <Walls place={place} seed={seed} plaster={wall.color.image as CanvasImageSource} normal={wall.normal} />;
}

/** Rolling shutters either side of the door: one pulled down, one half up over a lit counter. */
function Shutters({ place, seed }: { place: Place; seed: number }) {
  const s = useSurface(seed % 2 ? "rusted_shutter" : "painted_metal_shutter");
  const z = place.d / 2 + 0.03;
  const tint = seed % 3 === 0 ? "#9fb6c9" : seed % 3 === 1 ? "#c9b48f" : "#b9c4b0";
  return (
    <group>
      <mesh position={[-3.05, 1.3, z]}>
        <planeGeometry args={[2.7, 2.6]} />
        <meshStandardMaterial map={s.color} normalMap={s.normal ?? null} color={tint} metalness={0.45} roughness={0.6} />
      </mesh>
      <mesh position={[3.05, 2.17, z]}>
        <planeGeometry args={[2.7, 0.86]} />
        <meshStandardMaterial map={s.color} normalMap={s.normal ?? null} color={tint} metalness={0.45} roughness={0.6} />
      </mesh>
      <mesh position={[3.05, 0.87, z - 0.01]}>
        <planeGeometry args={[2.6, 1.74]} />
        <meshBasicMaterial color="#e8b867" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** A rusty tin shed on the roof, beside the water tanks. */
function TinShed({ place }: { place: Place }) {
  const s = useSurface("rusty_corrugated_iron", [2, 1]);
  return (
    <mesh position={[place.w / 2 - 2.7, place.h + 1.1, -place.d / 2 + 2.1]}>
      <boxGeometry args={[4, 2.2, 3]} />
      <meshStandardMaterial map={s.color} normalMap={s.normal ?? null} metalness={0.5} roughness={0.7} />
    </mesh>
  );
}

const POSTERS: [string, string, string, string][] = [
  ["টু-লেট", "২ রুম, ১ বাথ", "#f4f1e6", "#c0281e"],
  ["টিউশন", "গণিত ও ইংরেজি", "#fff3a8", "#1d3a8a"],
  ["জরুরি", "হারানো বিজ্ঞপ্তি", "#ffd9d0", "#202020"],
  ["সাবলেট", "মেয়েদের জন্য", "#d8f0ff", "#0b5c3a"],
  ["কম্পিউটার", "শেখানো হয়", "#e9ffd8", "#7a1f6b"],
];

/** Paper posters pasted beside the shop front, a little crooked, some overlapping. */
function Posters({ place, seed }: { place: Place; seed: number }) {
  const sheets = useMemo(() => {
    const rand = seeded(seed * 7 + 3);
    const n = 2 + Math.floor(rand() * 2);
    return Array.from({ length: n }, (_, i) => {
      const [head, line, paper, ink] = POSTERS[(seed + i * 2) % POSTERS.length];
      return {
        tex: posterTexture(head, line, paper, ink, seed * 13 + i),
        x: place.w / 2 - 1.2 - i * 0.62 - rand() * 0.3,
        y: 1.45 + (rand() - 0.5) * 0.35,
        tilt: (rand() - 0.5) * 0.12,
      };
    });
  }, [place.w, seed]);
  return (
    <group>
      {sheets.map((s, i) => (
        <mesh key={i} position={[s.x, s.y, place.d / 2 + 0.035 + i * 0.002]} rotation={[0, 0, s.tilt]}>
          <planeGeometry args={[0.56, 0.79]} />
          <meshStandardMaterial map={s.tex} transparent alphaTest={0.5} roughness={0.95} />
        </mesh>
      ))}
    </group>
  );
}

/** A block with lit windows on its sides, a dark roof, a door, shutters and a neon sign. */
function Building({ place, seed }: { place: Place; seed: number }) {
  const { w, d, h, sign, slug } = place;
  const signTex = useMemo(() => signTexture(sign, accentOf(slug)), [sign, slug]);
  return (
    <group>
      <Suspense fallback={<Walls place={place} seed={seed} />}>
        <PlasterWalls place={place} seed={seed} />
      </Suspense>
      <Suspense fallback={null}>
        {w >= 10 && <Shutters place={place} seed={seed} />}
        {seed % 2 === 0 && <TinShed place={place} />}
      </Suspense>
      {/* Door: warm light spilling out at street level. */}
      <mesh position={[0, 1.3, d / 2 + 0.02]}>
        <planeGeometry args={[3, 2.6]} />
        <meshBasicMaterial color="#ffcc7a" toneMapped={false} />
      </mesh>
      <mesh position={[0, Math.min(h - 0.8, 4.4), d / 2 + 0.06]}>
        <planeGeometry args={[Math.min(w * 0.82, 14), Math.min(w * 0.82, 14) * 0.1875]} />
        <meshBasicMaterial map={signTex} toneMapped={false} />
      </mesh>
      <LightPool x={0} z={d / 2 + 3} size={9} colour="#ffbf6e" opacity={0.35} />
      <Posters place={place} seed={seed} />
      {/* Water tanks on the roof, as on nearly every Dhaka building. */}
      <Suspense fallback={null}>
        <Placed name="tank" position={[-w / 2 + 2.4, h, -d / 2 + 1.4]} turn={seed % 2 ? 0.3 : -0.2} />
      </Suspense>
    </group>
  );
}

/** A soft pool of light on the ground. */
export function LightPool({
  x,
  z,
  size,
  colour,
  opacity = 0.5,
}: {
  x: number;
  z: number;
  size: number;
  colour: string;
  opacity?: number;
}) {
  const tex = useMemo(() => glowTexture(colour), [colour]);
  return (
    <mesh position={[x, 0.03, z]} rotation={[-Math.PI / 2, 0, 0]}>
      <planeGeometry args={[size, size]} />
      <meshBasicMaterial
        map={tex}
        transparent
        opacity={opacity}
        depthWrite={false}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  );
}

/** The repairman's bench on the pavement: a small table, a lamp, an opened phone and a circuit board. */
function RepairBench({ x, z }: { x: number; z: number }) {
  const glow = useMemo(() => glowTexture("#fff1c9"), []);
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.76, 0]}>
        <boxGeometry args={[1.2, 0.04, 0.6]} />
        <meshStandardMaterial color="#6b5a45" roughness={0.85} />
      </mesh>
      {[-0.52, 0.52].map((lx) => (
        <mesh key={lx} position={[lx, 0.37, 0]}>
          <boxGeometry args={[0.05, 0.74, 0.5]} />
          <meshStandardMaterial color="#3d342b" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0.15, 0.785, 0.05]}>
        <boxGeometry args={[0.22, 0.012, 0.16]} />
        <meshStandardMaterial color="#1f7a4a" roughness={0.6} />
      </mesh>
      <mesh position={[-0.2, 0.787, 0.08]} rotation={[0, 0.3, 0]}>
        <boxGeometry args={[0.08, 0.012, 0.16]} />
        <meshStandardMaterial color="#111418" roughness={0.3} />
      </mesh>
      {/* The lamp: a stem, a hot bulb, its glow and the pool on the table. */}
      <mesh position={[0.48, 0.98, -0.18]}>
        <cylinderGeometry args={[0.012, 0.012, 0.42, 6]} />
        <meshStandardMaterial color="#2b2b2b" />
      </mesh>
      <mesh position={[0.4, 1.17, -0.12]}>
        <sphereGeometry args={[0.04, 10, 8]} />
        <meshBasicMaterial color="#fff6dd" toneMapped={false} />
      </mesh>
      <sprite position={[0.4, 1.17, -0.12]} scale={[0.7, 0.7, 0.7]}>
        <spriteMaterial map={glow} transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <LightPool x={0.1} z={0.3} size={3.2} colour="#ffe2a8" opacity={0.45} />
    </group>
  );
}

/** uddhar: an electronics repair shop with a giant SD card whose sectors blink green and red. */
function Repair({ place }: { place: Place }) {
  const cells = useRef<THREE.InstancedMesh>(null);
  const cols = 6;
  const rows = 5;
  const colours = useMemo(() => [new THREE.Color("#2fcf8f"), new THREE.Color("#ff5a4a"), new THREE.Color("#ffb020")], []);
  const rand = useMemo(() => seeded(7), []);
  const card = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-3, -3.8);
    s.lineTo(3, -3.8);
    s.lineTo(3, 3.8);
    s.lineTo(-1.6, 3.8);
    s.lineTo(-3, 2.4);
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth: 0.4, bevelEnabled: false });
  }, []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    for (let i = 0; i < cols * rows; i++) {
      m.makeTranslation(-2.2 + (i % cols) * 0.88, -2.9 + Math.floor(i / cols) * 1.1, 0.42);
      cells.current?.setMatrixAt(i, m);
      cells.current?.setColorAt(i, colours[0]);
    }
    if (cells.current?.instanceColor) cells.current.instanceColor.needsUpdate = true;
  }, [colours]);
  const last = useRef(0);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (t - last.current < 0.35 || !cells.current) return;
    last.current = t;
    for (let i = 0; i < cols * rows; i++) {
      const r = rand();
      cells.current.setColorAt(i, colours[r < 0.12 ? 1 : r < 0.2 ? 2 : 0]);
    }
    if (cells.current.instanceColor) cells.current.instanceColor.needsUpdate = true;
  });
  return (
    <>
      <Suspense fallback={null}>
        <Placed name="chair" position={[-6, 0, place.d / 2 + 1.6]} turn={0.5} shadow={[0.7, 0.7]} />
        <Placed name="stool" position={[-4.9, 0, place.d / 2 + 2.3]} turn={-0.3} shadow={[0.6, 0.6]} />
      </Suspense>
      <RepairBench x={2.2} z={place.d / 2 + 1.25} />
      <group position={[2.5, place.h + 4.2, 0.5]}>
      <mesh geometry={card}>
        <meshStandardMaterial color="#1a2433" roughness={0.6} />
      </mesh>
      <instancedMesh ref={cells} args={[undefined, undefined, cols * rows]}>
        <boxGeometry args={[0.7, 0.85, 0.05]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      </group>
    </>
  );
}

/** Steam rising from a pot: soft points drifting up and spreading. */
export function Steam({ n = 18, height = 3.2, spread = 0.35, size = 1.1 }: { n?: number; height?: number; spread?: number; size?: number }) {
  const steam = useRef<THREE.Points>(null);
  const glow = useMemo(() => glowTexture("#f4f4f4"), []);
  const initial = useMemo(() => new Float32Array(n * 3), [n]);
  useFrame(({ clock }) => {
    const attr = steam.current?.geometry.attributes.position;
    if (!attr) return;
    const pos = attr.array as Float32Array;
    const t = clock.elapsedTime;
    for (let i = 0; i < n; i++) {
      const phase = (t * 0.35 + i / n) % 1;
      pos[i * 3] = Math.sin(i * 12.9 + t) * spread * phase;
      pos[i * 3 + 1] = phase * height;
      pos[i * 3 + 2] = Math.cos(i * 7.7 + t) * spread * phase;
    }
    attr.needsUpdate = true;
  });
  return (
    <points ref={steam}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[initial, 3]} />
      </bufferGeometry>
      <pointsMaterial map={glow} size={size} transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

export type Item = { p: [number, number, number]; s?: [number, number, number]; r?: [number, number, number]; c?: string };

/** Small things repeated: one draw call for all of them, each with its own place, size and colour. */
export function Many({ items, geometry, material }: { items: Item[]; geometry: THREE.BufferGeometry; material: THREE.Material }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const colour = new THREE.Color();
    items.forEach((it, i) => {
      q.setFromEuler(e.set(...(it.r ?? [0, 0, 0])));
      m.compose(new THREE.Vector3(...it.p), q, new THREE.Vector3(...(it.s ?? [1, 1, 1])));
      mesh.setMatrixAt(i, m);
      if (it.c) mesh.setColorAt(i, colour.set(it.c));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }, [items]);
  return <instancedMesh ref={ref} args={[geometry, material, items.length]} />;
}

/** A clay stove's fire (the stove `r` metres round): a glow at its mouth and on the ground that
 * never quite settles. */
export function Fire({ x, z, r = 0.62 }: { x: number; z: number; r?: number }) {
  const k = r / 0.62;
  const mouth = useRef<THREE.MeshBasicMaterial>(null);
  const pool = useRef<THREE.MeshBasicMaterial>(null);
  const tex = useMemo(() => glowTexture("#ff8a2a"), []);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const f = 0.75 + 0.15 * Math.sin(t * 13) + 0.1 * Math.sin(t * 7.3 + 1.7);
    mouth.current?.color.setRGB(1.4 * f, (0.42 * f + 0.1) * 1.4 * f, 0.1 * f);
    if (pool.current) pool.current.opacity = 0.5 * f;
  });
  return (
    <group position={[x, 0, z]}>
      {/* The stove's mouth: a dark opening with embers glowing inside. */}
      <mesh position={[0, 0.16 * k, r + 0.005]}>
        <planeGeometry args={[0.34 * k, 0.24 * k]} />
        <meshBasicMaterial color="#1a0d08" />
      </mesh>
      <mesh position={[0, 0.15 * k, r + 0.01]}>
        <planeGeometry args={[0.42 * k, 0.3 * k]} />
        <meshBasicMaterial ref={mouth} map={tex} color="#ff7a1a" transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.035, r + 0.48]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.6 * k, 2.6 * k]} />
        <meshBasicMaterial ref={pool} map={tex} transparent opacity={0.5} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
    </group>
  );
}

const JAR_FILL = ["#c98b3b", "#e7c06a", "#a8562a", "#f2d98d", "#d77a2e"];
const PACKETS = ["#f6c445", "#e6493a", "#f4efe6", "#3a8fd6", "#f6c445", "#e6493a"];

/**
 * khichuri: a roadside khichuri and cha stall, as on any Dhaka street at night. A blue tarp on
 * bamboo poles and a bare tube light; a cook at a clay stove with a big pot of khichuri; the
 * cha-wala behind a counter of biscuit jars, with bread and bananas hanging over it; a bench and a
 * plastic table for customers. (The people are in People.tsx.)
 */
function Stall({ place }: { place: Place }) {
  const { chula, counter, bench, table, chairs, poles, lpg, pulsar } = STALL;
  const top = counter.h;
  const board = useMemo(() => boardTexture("গরম খিচুড়ি · চা", "দুধ চা ১৫৳ · খিচুড়ি ৬০৳", "#fff4d6", "#b3261e", "#1f6f5c"), []);
  const tubeGlow = useMemo(() => glowTexture("#e8f4ff"), []);
  const kit = useMemo(
    () => ({
      cylinder: new THREE.CylinderGeometry(1, 1, 1, 14),
      box: new THREE.BoxGeometry(1, 1, 1),
      banana: new THREE.CapsuleGeometry(0.028, 0.15, 3, 6),
      glass: new THREE.MeshStandardMaterial({ color: "#d8ecff", transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false }),
      plain: new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7 }),
    }),
    [],
  );
  const items = useMemo(() => {
    const jarX = (i: number) => counter.x - 0.9 + i * 0.36;
    const back = counter.z - 0.18;
    const front = counter.z + 0.45;
    const hangX = [0, 1, 2, 3, 4, 5].map((i) => counter.x - 1.1 + i * 0.3);
    const bananaX = counter.x + 1.75;
    return {
      glass: JAR_FILL.map((_, i): Item => ({ p: [jarX(i), top + 0.14, back], s: [0.12, 0.27, 0.12] })),
      // What is inside each jar, the red lids, cups on the counter and on the table.
      solid: [
        ...JAR_FILL.map((c, i): Item => ({ p: [jarX(i), top + 0.11, back], s: [0.1, 0.2, 0.1], c })),
        ...JAR_FILL.map((_, i): Item => ({ p: [jarX(i), top + 0.29, back], s: [0.125, 0.04, 0.125], c: "#c0392b" })),
        ...[0, 1, 2].map((i): Item => ({ p: [counter.x + 0.95 + i * 0.13, top + 0.045, counter.z + 0.22], s: [0.04, 0.08, 0.04], c: "#f4efe6" })),
        { p: [table.x + 0.12, 0.76, table.z - 0.05], s: [0.04, 0.08, 0.04], c: "#f4efe6" } as Item,
      ],
      // Bread and cake packets on strings, and the strings themselves.
      boxes: [
        ...hangX.map((x, i): Item => ({ p: [x, 1.98 - (i % 2) * 0.08, front], s: [0.2, 0.26, 0.06], r: [0, (i % 3) * 0.25 - 0.25, 0], c: PACKETS[i] })),
        ...[...hangX, bananaX].map((x): Item => ({ p: [x, 2.27, front + 0.02], s: [0.006, 0.42, 0.006], c: "#dddddd" })),
      ],
      bananas: Array.from({ length: 9 }, (_, i): Item => {
        const a = (i / 9) * Math.PI * 2;
        return {
          p: [bananaX + Math.cos(a) * 0.09, 1.86 - (i % 3) * 0.07, front + 0.05 + Math.sin(a) * 0.09],
          r: [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5],
          c: i % 4 === 0 ? "#b9c43a" : "#e9c84a",
        };
      }),
    };
  }, [counter, table, top]);

  // Everything stands in front of the shop's wall (the group starts at the wall).
  return (
    <group position={[0, 0, place.d / 2]}>
      {/* Blue tarp on two bamboo poles, sloping from the wall to the front. */}
      <mesh position={[(poles[0].x + poles[1].x) / 2, 2.55, 1.38]} rotation={[-Math.PI / 2 + 0.17, 0, 0]}>
        <planeGeometry args={[poles[1].x - poles[0].x + 0.6, 2.85]} />
        <meshStandardMaterial color="#2463a6" roughness={0.75} side={THREE.DoubleSide} />
      </mesh>
      {poles.map((pl) => (
        <mesh key={pl.x} position={[pl.x, 1.16, pl.z]} scale={[0.05, 2.32, 0.05]} geometry={kit.cylinder}>
          <meshStandardMaterial color="#c9a46a" roughness={0.9} />
        </mesh>
      ))}
      {/* A bare tube light under the tarp, and the cool pool it throws. */}
      <mesh position={[counter.x, 2.3, 2.25]} rotation={[0, 0, Math.PI / 2]} scale={[0.025, 1.2, 0.025]} geometry={kit.cylinder}>
        <meshBasicMaterial color="#f2fbff" toneMapped={false} />
      </mesh>
      <sprite position={[counter.x, 2.3, 2.27]} scale={[2.4, 0.7, 1]}>
        <spriteMaterial map={tubeGlow} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <LightPool x={counter.x - 0.4} z={2.3} size={7.5} colour="#dceeff" opacity={0.4} />

      {/* The clay stove and its pot of khichuri, steaming. */}
      <group position={[chula.x, 0, chula.z]}>
        <mesh position={[0, 0.23, 0]} scale={[chula.r, 0.46, chula.r]} geometry={kit.cylinder}>
          <meshStandardMaterial color="#8a4a30" roughness={1} />
        </mesh>
        <mesh position={[0, 0.72, 0]} scale={[0.52, 0.5, 0.52]} geometry={kit.cylinder}>
          <meshStandardMaterial color="#b9bec4" metalness={0.75} roughness={0.32} />
        </mesh>
        <mesh position={[0, 0.975, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.5, 18]} />
          <meshStandardMaterial color="#d6a23e" emissive="#6b4510" emissiveIntensity={0.6} roughness={0.8} />
        </mesh>
        <group position={[0, 1, 0]}>
          <Steam n={16} height={2.4} spread={0.3} size={0.9} />
        </group>
      </group>
      <Fire x={chula.x} z={chula.z} />

      {/* The counter: dark wood, a lighter top, the painted board on its front. */}
      <group position={[counter.x, 0, counter.z]}>
        <mesh position={[0, top / 2 - 0.02, 0]} scale={[counter.w, top - 0.04, counter.d]} geometry={kit.box}>
          <meshStandardMaterial color="#5a3a22" roughness={0.9} />
        </mesh>
        <mesh position={[0, top - 0.02, 0.03]} scale={[counter.w + 0.12, 0.05, counter.d + 0.1]} geometry={kit.box}>
          <meshStandardMaterial color="#8b6a45" roughness={0.8} />
        </mesh>
        <mesh position={[0, top * 0.5, counter.d / 2 + 0.011]}>
          <planeGeometry args={[counter.w * 0.82, counter.w * 0.82 * 0.3125]} />
          <meshStandardMaterial map={board} roughness={0.8} emissiveMap={board} emissive="#ffffff" emissiveIntensity={0.18} />
        </mesh>
      </group>
      <Many geometry={kit.cylinder} material={kit.glass} items={items.glass} />
      <Many geometry={kit.cylinder} material={kit.plain} items={items.solid} />
      <Many geometry={kit.box} material={kit.plain} items={items.boxes} />
      <Many geometry={kit.banana} material={kit.plain} items={items.bananas} />

      {/* A wooden bench for customers, and a plastic table with two chairs. */}
      <group position={[bench.x, 0, bench.z]}>
        <mesh position={[0, 0.43, 0]} scale={[bench.w, 0.05, 0.36]} geometry={kit.box}>
          <meshStandardMaterial color="#7a5533" roughness={0.9} />
        </mesh>
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[sx * (bench.w / 2 - 0.12), 0.2, 0]} scale={[0.06, 0.41, 0.3]} geometry={kit.box}>
            <meshStandardMaterial color="#5e4026" roughness={0.9} />
          </mesh>
        ))}
      </group>
      <group position={[table.x, 0, table.z]}>
        <mesh position={[0, 0.71, 0]} scale={[0.42, 0.03, 0.42]} geometry={kit.cylinder}>
          <meshStandardMaterial color="#e8edf0" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.35, 0]} scale={[0.04, 0.7, 0.04]} geometry={kit.cylinder}>
          <meshStandardMaterial color="#e8edf0" roughness={0.6} />
        </mesh>
      </group>

      <Suspense fallback={null}>
        {/* The copper urn for cha and a kettle on the counter, a pot by the stove, gas against the
            wall, plastic chairs and somebody's Pulsar. */}
        <Placed name="boiler" position={[counter.x + 1.25, top, counter.z - 0.12]} />
        <Placed name="enamelpot" position={[counter.x - 1.25, top, counter.z + 0.05]} turn={0.6} />
        <Placed name="brasspot" position={[chula.x - 1.0, 0, chula.z - 0.55]} />
        <Placed name="lpg" position={[lpg.x, 0, lpg.z]} shadow={[0.55, 0.55]} />
        <Placed name="pulsar" position={[pulsar.x, 0, pulsar.z]} turn={pulsar.turn} shadow={[1.1, 2.3]} />
        {chairs.map((c, i) => (
          <Placed key={i} name="chair" position={[c.x, 0, c.z]} turn={c.turn} shadow={[0.7, 0.7]} />
        ))}
      </Suspense>
    </group>
  );
}

/** jukto: a sign painter's workshop with a huge painted conjunct on the wall. */
function Painter({ place }: { place: Place }) {
  const big = useMemo(() => glyphTexture("ক্ষ", "#ffd23f"), []);
  const a = useMemo(() => glyphTexture("জ্ঞ", "#ff7a6b", "#f3ead7"), []);
  const b = useMemo(() => glyphTexture("ন্ত", "#3d7fff", "#f3ead7"), []);
  return (
    <group>
      <mesh position={[-4.5, place.h * 0.62, place.d / 2 + 0.07]}>
        <planeGeometry args={[7, 7]} />
        <meshBasicMaterial map={big} transparent toneMapped={false} />
      </mesh>
      {[
        [5.5, a],
        [8, b],
      ].map(([x, tex], i) => (
        <group key={i} position={[x as number, 0, place.d / 2 + 2.2]} rotation={[0, -0.25 + i * 0.2, 0]}>
          <mesh position={[0, 1.7, 0]} rotation={[-0.12, 0, 0]}>
            <planeGeometry args={[1.8, 1.8]} />
            <meshStandardMaterial map={tex as THREE.Texture} emissiveMap={tex as THREE.Texture} emissive="#ffffff" emissiveIntensity={0.45} />
          </mesh>
          <mesh position={[0, 0.8, -0.15]} rotation={[0.2, 0, 0]}>
            <boxGeometry args={[0.08, 1.8, 0.08]} />
            <meshStandardMaterial color="#6b4423" />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** HyperCopy: a courier depot with boxes racing along a conveyor. */
function Depot({ place }: { place: Place }) {
  const boxes = useRef<THREE.InstancedMesh>(null);
  const n = 9;
  const len = place.w * 0.8;
  const m = useMemo(() => new THREE.Matrix4(), []);
  useFrame(({ clock }) => {
    if (!boxes.current) return;
    const t = clock.elapsedTime;
    for (let i = 0; i < n; i++) {
      const p = ((t * 0.55 + i / n) % 1) * len - len / 2;
      m.makeTranslation(p, 1.25, place.d / 2 + 2.2);
      boxes.current.setMatrixAt(i, m);
    }
    boxes.current.instanceMatrix.needsUpdate = true;
  });
  return (
    <group>
      <mesh position={[0, 0.5, place.d / 2 + 2.2]}>
        <boxGeometry args={[len + 1, 0.9, 1.5]} />
        <meshStandardMaterial color="#2a2f36" metalness={0.5} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.97, place.d / 2 + 2.2]}>
        <boxGeometry args={[len + 1, 0.04, 1.2]} />
        <meshBasicMaterial color="#7cc8ff" toneMapped={false} />
      </mesh>
      <instancedMesh ref={boxes} args={[undefined, undefined, n]}>
        <boxGeometry args={[0.9, 0.6, 0.9]} />
        <meshStandardMaterial color="#c8955a" roughness={0.8} />
      </instancedMesh>
    </group>
  );
}

function Car({ x, z, colour, turn = 0 }: { x: number; z: number; colour: string; turn?: number }) {
  return (
    <group position={[x, 0, z]} rotation={[0, turn, 0]}>
      <mesh position={[0, 0.65, 0]}>
        <boxGeometry args={[1.8, 0.7, 3.8]} />
        <meshStandardMaterial color={colour} metalness={0.4} roughness={0.4} />
      </mesh>
      <mesh position={[0, 1.25, -0.2]}>
        <boxGeometry args={[1.6, 0.6, 2]} />
        <meshStandardMaterial color="#1b2430" metalness={0.6} roughness={0.2} />
      </mesh>
      {[
        [-0.9, 1.2],
        [0.9, 1.2],
        [-0.9, -1.2],
        [0.9, -1.2],
      ].map(([wx, wz], i) => (
        <mesh key={i} position={[wx, 0.35, wz]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.35, 0.35, 0.25, 12]} />
          <meshStandardMaterial color="#111" />
        </mesh>
      ))}
      <mesh position={[0, 0.7, 1.91]}>
        <planeGeometry args={[1.4, 0.18]} />
        <meshBasicMaterial color="#fff6d8" toneMapped={false} />
      </mesh>
    </group>
  );
}

/** RoadLedger: a rent-a-car garage with a car and a microbus parked out front. */
function Garage({ place }: { place: Place }) {
  return (
    <group>
      <Suspense fallback={<Car x={-5} z={place.d / 2 + 3.2} colour="#1f8a70" turn={0.15} />}>
        <Placed name="corolla" position={[-5, 0, place.d / 2 + 3.4]} turn={0.15} shadow={[2.1, 4.9]} />
      </Suspense>
      <Suspense fallback={<Car x={1} z={place.d / 2 + 3.4} colour="#d9a400" turn={-0.1} />}>
        <Placed name="hiace" position={[1.5, 0, place.d / 2 + 3.6]} turn={-0.1} shadow={[2.2, 5.0]} />
      </Suspense>
      <Suspense fallback={null}>
        {/* Old tyres stacked by the door, and one leaning against the wall. */}
        {[0.085, 0.255, 0.425].map((y, i) => (
          <Placed key={y} name="tyre" position={[7.2, y, place.d / 2 + 2]} tilt={Math.PI / 2} turn={i * 0.7} />
        ))}
        <Placed name="tyre" position={[8.4, 0, place.d / 2 + 0.35]} turn={0.15} />
      </Suspense>
    </group>
  );
}

/** BanglaGuard: an archive with stacks of comment cards, each tagged with a label. */
function Archive({ place }: { place: Place }) {
  const tags = ["#3ddc97", "#ffb020", "#ff5a4a", "#7cc8ff"];
  return (
    <group position={[0, 0, place.d / 2 + 2.4]}>
      <Suspense fallback={null}>
        <Placed name="chair" position={[7.2, 0, -0.2]} turn={-0.6} shadow={[0.7, 0.7]} />
      </Suspense>
      {[-5, -2.6, 2.6, 5].map((x, i) => (
        <group key={x} position={[x, 0, 0]}>
          {[0, 1, 2].map((k) => (
            <mesh key={k} position={[0, 0.35 + k * 0.62, 0]} rotation={[0, (k - 1) * 0.12 + i, 0]}>
              <boxGeometry args={[1.4, 0.55, 1]} />
              <meshStandardMaterial color="#efe6d2" roughness={0.95} />
            </mesh>
          ))}
          <mesh position={[0, 2.05, 0.51]}>
            <planeGeometry args={[0.9, 0.26]} />
            <meshBasicMaterial color={tags[i]} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** Advising System: a university block with a clock tower that shows the real time. */
function University({ place }: { place: Place }) {
  const hour = useRef<THREE.Group>(null);
  const minute = useRef<THREE.Group>(null);
  useFrame(() => {
    const now = new Date();
    const m = now.getMinutes() + now.getSeconds() / 60;
    const h = (now.getHours() % 12) + m / 60;
    if (minute.current) minute.current.rotation.z = -(m / 60) * Math.PI * 2;
    if (hour.current) hour.current.rotation.z = -(h / 12) * Math.PI * 2;
  });
  return (
    <group position={[0, place.h, 0]}>
      <mesh position={[0, 3, 0]}>
        <boxGeometry args={[4, 6, 4]} />
        <meshStandardMaterial color="#6b5a46" roughness={0.9} />
      </mesh>
      <mesh position={[0, 6.6, 0]}>
        <coneGeometry args={[3, 2.4, 4]} />
        <meshStandardMaterial color="#3a2f26" />
      </mesh>
      <group position={[0, 3.6, 2.03]}>
        <mesh>
          <circleGeometry args={[1.4, 32]} />
          <meshBasicMaterial color="#fff6dc" toneMapped={false} />
        </mesh>
        <group ref={hour}>
          <mesh position={[0, 0.35, 0.01]}>
            <boxGeometry args={[0.12, 0.7, 0.02]} />
            <meshBasicMaterial color="#222" />
          </mesh>
        </group>
        <group ref={minute}>
          <mesh position={[0, 0.55, 0.02]}>
            <boxGeometry args={[0.07, 1.1, 0.02]} />
            <meshBasicMaterial color="#222" />
          </mesh>
        </group>
      </group>
    </group>
  );
}

/** StartSmart: a glass office with a neon bar chart that keeps growing. */
function Office({ place }: { place: Place }) {
  const bars = useRef<(THREE.Mesh | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    bars.current.forEach((b, i) => {
      if (!b) return;
      const v = 0.6 + i * 0.55 + Math.sin(t * 0.9 + i) * 0.25;
      b.scale.y = v;
      b.position.y = 1.2 + v / 2;
    });
  });
  return (
    <group position={[0, 0, place.d / 2 + 0.1]}>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} ref={(el) => void (bars.current[i] = el)} position={[-3 + i * 1.5, 2, 0]}>
          <boxGeometry args={[0.9, 1, 0.1]} />
          <meshBasicMaterial color="#5fe0ff" toneMapped={false} />
        </mesh>
      ))}
      {/* The night guard's chair by the door. */}
      <Suspense fallback={null}>
        <Placed name="chair" position={[4.3, 0, 0.95]} turn={-0.3} shadow={[0.7, 0.7]} />
      </Suspense>
    </group>
  );
}

/** CSE420: a small school with a chalkboard out front. */
function School({ place }: { place: Place }) {
  const tex = useMemo(() => chalkboardTexture(["lexer  -> tokens", "parser -> tree", "LALR(1), step by step"]), []);
  return (
    <group position={[5, 0, place.d / 2 + 2.4]} rotation={[0, -0.2, 0]}>
      <Suspense fallback={null}>
        {/* Two chairs facing the board: tonight's lab. */}
        <Placed name="chair" position={[-0.9, 0, 2.1]} turn={Math.PI + 0.15} shadow={[0.7, 0.7]} />
        <Placed name="chair" position={[0.9, 0, 2.2]} turn={Math.PI - 0.2} shadow={[0.7, 0.7]} />
      </Suspense>
      <mesh position={[0, 2.1, 0]}>
        <planeGeometry args={[4.6, 2.6]} />
        <meshStandardMaterial map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.4} />
      </mesh>
      {[-1.9, 1.9].map((x) => (
        <mesh key={x} position={[x, 0.9, -0.1]}>
          <boxGeometry args={[0.1, 1.8, 0.1]} />
          <meshStandardMaterial color="#6b4423" />
        </mesh>
      ))}
    </group>
  );
}

/** Shared Traditions: a small festival stage with bunting. */
function Stage({ place }: { place: Place }) {
  const colours = ["#e63946", "#ffd23f", "#3ddc97", "#3d7fff", "#ff6fb1"];
  return (
    <group position={[0, 0, place.d / 2 + 1]}>
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[10, 0.8, 4]} />
        <meshStandardMaterial color="#3a2430" />
      </mesh>
      {Array.from({ length: 14 }, (_, i) => (
        <mesh key={i} position={[-6.5 + i, 4.2 - Math.sin((i / 13) * Math.PI) * 0.6, 1.6]} rotation={[0, 0, Math.PI]}>
          <circleGeometry args={[0.38, 3]} />
          <meshBasicMaterial color={colours[i % colours.length]} side={THREE.DoubleSide} toneMapped={false} />
        </mesh>
      ))}
      <LightPool x={0} z={0} size={10} colour="#ff6fb1" opacity={0.4} />
    </group>
  );
}

/** Personal Yggdrasil: a glowing tree in the park, with motes of light drifting round it. */
function Tree() {
  const motes = useRef<THREE.Points>(null);
  const glow = useMemo(() => glowTexture("#3fffc0"), []);
  const n = 40;
  const positions = useMemo(() => {
    const rand = seeded(3);
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2;
      const r = 2 + rand() * 4;
      p.set([Math.cos(a) * r, 2 + rand() * 10, Math.sin(a) * r], i * 3);
    }
    return p;
  }, []);
  useFrame(({ clock }) => {
    if (motes.current) motes.current.rotation.y = clock.elapsedTime * 0.15;
  });
  return (
    <group>
      <mesh position={[0, 3, 0]}>
        <cylinderGeometry args={[0.5, 0.9, 6, 8]} />
        <meshStandardMaterial color="#3b2a1f" />
      </mesh>
      {[0, 1, 2, 3].map((i) => (
        <mesh key={i} position={[0, 6 + i * 2.2, 0]}>
          <coneGeometry args={[4.6 - i, 3.4, 9]} />
          <meshStandardMaterial color="#0f5a48" emissive="#1fd1a0" emissiveIntensity={0.35 + i * 0.12} flatShading />
        </mesh>
      ))}
      <points ref={motes}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        </bufferGeometry>
        <pointsMaterial map={glow} size={0.9} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
      <LightPool x={0} z={0} size={16} colour="#3fffc0" opacity={0.45} />
    </group>
  );
}

/** Nishipoddo: a lotus pond in the park under a lavender haze, the colours of the poem itself:
 * lavender outer petals, peach-pink inner ones, a pale gold heart. */
function Pond() {
  const lotus = useRef<THREE.Group>(null);
  const title = useMemo(() => glyphTexture("নিশিপদ্ম", "#cda4ec", "#00000000", 512, 4), []);
  const pads = useMemo(() => {
    const rand = seeded(11);
    return Array.from({ length: 14 }, () => {
      const a = rand() * Math.PI * 2;
      const r = 0.35 + rand() * 0.55;
      return { x: Math.cos(a) * POND.rx * r, z: Math.sin(a) * POND.rz * r, s: 0.9 + rand() * 1.2 };
    });
  }, []);
  const padMesh = useRef<THREE.InstancedMesh>(null);
  const innerPetals = useRef<THREE.InstancedMesh>(null);
  const outerPetals = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    pads.forEach((p, i) => {
      q.setFromEuler(e.set(-Math.PI / 2, 0, i));
      m.compose(new THREE.Vector3(p.x, 0.08, p.z), q, new THREE.Vector3(p.s, p.s, p.s));
      padMesh.current?.setMatrixAt(i, m);
    });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const inner = i % 2 === 0;
      q.setFromEuler(e.set(0, -a, inner ? 0.5 : 0.9));
      m.compose(new THREE.Vector3(Math.cos(a) * (inner ? 0.9 : 1.4), 0.6, Math.sin(a) * (inner ? 0.9 : 1.4)), q, new THREE.Vector3(1.2, 0.35, 0.55));
      (inner ? innerPetals : outerPetals).current?.setMatrixAt(Math.floor(i / 2), m);
    }
    for (const r of [padMesh, innerPetals, outerPetals]) if (r.current) r.current.instanceMatrix.needsUpdate = true;
  }, [pads]);
  useFrame(({ clock }) => {
    if (lotus.current) {
      lotus.current.rotation.y = clock.elapsedTime * 0.1;
      lotus.current.position.y = 0.25 + Math.sin(clock.elapsedTime * 0.8) * 0.06;
    }
  });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]} scale={[POND.rx, POND.rz, 1]}>
        <circleGeometry args={[1, 48]} />
        <meshStandardMaterial color="#0e1233" metalness={0.75} roughness={0.15} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} scale={[POND.rx + 1.2, POND.rz + 1.2, 1]}>
        <ringGeometry args={[0.93, 1, 48]} />
        <meshStandardMaterial color="#5b5550" roughness={1} />
      </mesh>
      {/* Lily pads: one instanced mesh, not fourteen. */}
      <instancedMesh ref={padMesh} args={[undefined, undefined, pads.length]}>
        <circleGeometry args={[1, 12, 0.4, Math.PI * 1.8]} />
        <meshStandardMaterial color="#1f6b3a" emissive="#0d3a1e" />
      </instancedMesh>
      <group ref={lotus}>
        {/* Petals in two rings: peach-pink inside, lavender outside, each ring one instanced mesh. */}
        {[true, false].map((inner) => (
          <instancedMesh key={String(inner)} ref={inner ? innerPetals : outerPetals} args={[undefined, undefined, 6]}>
            <sphereGeometry args={[1, 10, 8]} />
            <meshStandardMaterial
              color={inner ? "#ffc6c4" : "#cda4ec"}
              emissive={inner ? "#e5a2ac" : "#9b72d6"}
              emissiveIntensity={inner ? 0.5 : 0.6}
            />
          </instancedMesh>
        ))}
        <mesh position={[0, 0.75, 0]}>
          <sphereGeometry args={[0.55, 12, 10]} />
          <meshBasicMaterial color="#fff1af" toneMapped={false} />
        </mesh>
      </group>
      <mesh position={[0, 6, 0]}>
        <planeGeometry args={[18, 4.5]} />
        <meshBasicMaterial map={title} transparent depthWrite={false} toneMapped={false} side={THREE.DoubleSide} forceSinglePass />
      </mesh>
      <LightPool x={0} z={0} size={10} colour="#cda4ec" opacity={0.55} />
      {/* The lavender haze over the whole pond. */}
      <LightPool x={0} z={0} size={POND.rx * 2.3} colour="#b48ee0" opacity={0.28} />
    </group>
  );
}

const PROPS: Partial<Record<Place["kind"], (p: { place: Place }) => React.ReactNode>> = {
  repair: Repair,
  stall: Stall,
  painter: Painter,
  depot: Depot,
  garage: Garage,
  archive: Archive,
  university: University,
  office: Office,
  school: School,
  stage: Stage,
};

export function PlaceView({ place, index }: { place: Place; index: number }) {
  if (place.kind === "tree") {
    return (
      <group position={[place.x, 0, place.z]}>
        <Tree />
      </group>
    );
  }
  if (place.kind === "pond") {
    return (
      <group position={[place.x, 0, place.z]}>
        <Pond />
      </group>
    );
  }
  const Props = PROPS[place.kind];
  return (
    <group position={[place.x, 0, place.z]} rotation={[0, place.facing, 0]}>
      <Building place={place} seed={index * 97 + 13} />
      {Props && <Props place={place} />}
    </group>
  );
}
