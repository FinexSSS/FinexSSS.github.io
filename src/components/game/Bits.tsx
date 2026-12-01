"use client";

/** Small pieces shared by the shops and stalls: light on the ground, steam, fire, repeated things. */

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { glowTexture } from "./textures";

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
