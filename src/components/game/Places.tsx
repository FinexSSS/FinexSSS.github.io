"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { Placed } from "./Models";

import {
  chalkboardTexture,
  facadeGlowTexture,
  facadeTexture,
  glowTexture,
  glyphTexture,
  seeded,
  signTexture,
  stripesTexture,
} from "./textures";
import { type Place, POND } from "./world";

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

/** A block with lit windows on its sides, a dark roof, a door and a neon sign. */
function Building({ place, seed }: { place: Place; seed: number }) {
  const { w, d, h, colour, sign, slug } = place;
  const materials = useMemo(() => {
    const cols = Math.max(3, Math.round(w / 3));
    const rows = Math.max(2, Math.round(h / 3.2));
    const map = facadeTexture(colour, seed, cols, rows, 0.6);
    const glow = facadeGlowTexture(seed, cols, rows, 0.6);
    const side = new THREE.MeshStandardMaterial({
      map,
      emissiveMap: glow,
      emissive: new THREE.Color("#ffffff"),
      emissiveIntensity: 0.9,
      roughness: 0.9,
    });
    const roof = new THREE.MeshStandardMaterial({ color: "#14171d", roughness: 1 });
    return [side, side, roof, roof, side, side];
  }, [w, h, colour, seed]);
  const signTex = useMemo(() => signTexture(sign, accentOf(slug)), [sign, slug]);
  return (
    <group>
      <mesh position={[0, h / 2, 0]} material={materials}>
        <boxGeometry args={[w, h, d]} />
      </mesh>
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
    <group position={[2.5, place.h + 4.2, 0.5]}>
      <mesh geometry={card}>
        <meshStandardMaterial color="#1a2433" roughness={0.6} />
      </mesh>
      <instancedMesh ref={cells} args={[undefined, undefined, cols * rows]}>
        <boxGeometry args={[0.7, 0.85, 0.05]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
    </group>
  );
}

/** khichuri: a street food stall with a striped awning and a steaming pot. */
function Stall({ place }: { place: Place }) {
  const awning = useMemo(() => stripesTexture(["#e63946", "#f1faee", "#e63946", "#ffd23f"], 10), []);
  const steam = useRef<THREE.Points>(null);
  const glow = useMemo(() => glowTexture("#f4f4f4"), []);
  const n = 18;
  const initial = useMemo(() => new Float32Array(n * 3), []);
  useFrame(({ clock }) => {
    const attr = steam.current?.geometry.attributes.position;
    if (!attr) return;
    const pos = attr.array as Float32Array;
    const t = clock.elapsedTime;
    for (let i = 0; i < n; i++) {
      const phase = (t * 0.35 + i / n) % 1;
      pos[i * 3] = Math.sin(i * 12.9 + t) * 0.35 * phase;
      pos[i * 3 + 1] = phase * 3.2;
      pos[i * 3 + 2] = Math.cos(i * 7.7 + t) * 0.35 * phase;
    }
    attr.needsUpdate = true;
  });
  return (
    <group>
      <mesh position={[0, 1.6, 2.6]} rotation={[-0.35, 0, 0]}>
        <planeGeometry args={[place.w * 0.9, 3]} />
        <meshStandardMaterial map={awning} side={THREE.DoubleSide} emissiveMap={awning} emissive="#ffffff" emissiveIntensity={0.35} />
      </mesh>
      <mesh position={[0, 0.55, 3.6]}>
        <boxGeometry args={[place.w * 0.7, 1.1, 1.6]} />
        <meshStandardMaterial color="#6b4423" roughness={0.9} />
      </mesh>
      <group position={[-2.5, 1.1, 3.6]}>
        <mesh position={[0, 0.55, 0]}>
          <cylinderGeometry args={[1.1, 0.95, 1.1, 20]} />
          <meshStandardMaterial color="#3b3f45" metalness={0.7} roughness={0.35} />
        </mesh>
        <mesh position={[0, 1.11, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[1.05, 20]} />
          <meshBasicMaterial color="#ffb347" toneMapped={false} />
        </mesh>
        <points ref={steam} position={[0, 1.2, 0]}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" args={[initial, 3]} />
          </bufferGeometry>
          <pointsMaterial map={glow} size={1.1} transparent opacity={0.35} depthWrite={false} blending={THREE.AdditiveBlending} />
        </points>
      </group>
      <Suspense fallback={null}>
        {/* A copper urn for cha on the counter, and somebody's Pulsar parked by the stall. */}
        <Placed name="boiler" position={[2.6, 1.1, 3.6]} />
        <Placed name="pulsar" position={[place.w * 0.42, 0, 5.4]} turn={-1.25} shadow={[1.1, 2.3]} />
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
    </group>
  );
}

/** BanglaGuard: an archive with stacks of comment cards, each tagged with a label. */
function Archive({ place }: { place: Place }) {
  const tags = ["#3ddc97", "#ffb020", "#ff5a4a", "#7cc8ff"];
  return (
    <group position={[0, 0, place.d / 2 + 2.4]}>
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
    </group>
  );
}

/** CSE420: a small school with a chalkboard out front. */
function School({ place }: { place: Place }) {
  const tex = useMemo(() => chalkboardTexture(["lexer  -> tokens", "parser -> tree", "LALR(1), step by step"]), []);
  return (
    <group position={[5, 0, place.d / 2 + 2.4]} rotation={[0, -0.2, 0]}>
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
      {pads.map((p, i) => (
        <mesh key={i} rotation={[-Math.PI / 2, 0, i]} position={[p.x, 0.08, p.z]}>
          <circleGeometry args={[p.s, 12, 0.4, Math.PI * 1.8]} />
          <meshStandardMaterial color="#1f6b3a" emissive="#0d3a1e" />
        </mesh>
      ))}
      <group ref={lotus}>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2;
          const inner = i % 2 === 0;
          return (
            <mesh
              key={i}
              position={[Math.cos(a) * (inner ? 0.9 : 1.4), 0.6, Math.sin(a) * (inner ? 0.9 : 1.4)]}
              rotation={[0, -a, inner ? 0.5 : 0.9]}
              scale={[1.2, 0.35, 0.55]}
            >
              <sphereGeometry args={[1, 10, 8]} />
              <meshStandardMaterial
                color={inner ? "#ffc6c4" : "#cda4ec"}
                emissive={inner ? "#e5a2ac" : "#9b72d6"}
                emissiveIntensity={inner ? 0.5 : 0.6}
              />
            </mesh>
          );
        })}
        <mesh position={[0, 0.75, 0]}>
          <sphereGeometry args={[0.55, 12, 10]} />
          <meshBasicMaterial color="#fff1af" toneMapped={false} />
        </mesh>
      </group>
      <mesh position={[0, 6, 0]}>
        <planeGeometry args={[18, 4.5]} />
        <meshBasicMaterial map={title} transparent depthWrite={false} toneMapped={false} side={THREE.DoubleSide} />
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
