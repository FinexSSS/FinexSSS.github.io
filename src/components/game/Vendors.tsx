"use client";

/**
 * Night life on the park side of the road, where there are no lamps or poles: a winter pitha
 * stall with its clay stoves, a fuchka cart with a lit glass box, and rickshaws parked for the
 * night. The people who run them are in People.tsx; solids.ts makes them solid.
 */

import { useFrame } from "@react-three/fiber";
import { Suspense, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { Placed } from "./Models";
import { initialTier } from "./quality";
import { Fire, type Item, LightPool, Many, Nearby, PlasticSheet, Steam } from "./Bits";
import { FLAMES, stepFlames } from "./shelter";
import { addSolids } from "./solids";
import { getUi } from "./state";
import { boardTexture, glowTexture } from "./textures";
import { VENDORS } from "./world";

const unit = {
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 14),
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(1, 8, 6),
};

/** A hurricane lantern: a glass chimney with a warm flame, and the light it throws; put out with
 * the pitha stoves when it rains. */
function Lantern({ x, y, z }: { x: number; y: number; z: number }) {
  const glow = useMemo(() => glowTexture("#ffc46b"), []);
  const flame = useRef<THREE.MeshBasicMaterial>(null);
  const halo = useRef<THREE.SpriteMaterial>(null);
  useFrame(() => {
    const k = FLAMES.pitha;
    flame.current?.color.setRGB(1 * k + 0.12, 0.83 * k + 0.1, 0.54 * k + 0.08);
    if (halo.current) halo.current.opacity = 0.75 * k;
  });
  return (
    <group position={[x, y, z]}>
      <mesh position={[0, 0.03, 0]} scale={[0.07, 0.06, 0.07]} geometry={unit.cylinder}>
        <meshStandardMaterial color="#5a4b3a" metalness={0.6} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.15, 0]} scale={[0.05, 0.16, 0.05]} geometry={unit.cylinder}>
        <meshBasicMaterial ref={flame} color="#ffd48a" toneMapped={false} />
      </mesh>
      <sprite position={[0, 0.16, 0]} scale={[0.9, 0.9, 0.9]}>
        <spriteMaterial ref={halo} map={glow} transparent opacity={0.75} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
    </group>
  );
}

/** Winter pitha: two clay stoves with pots of bhapa pitha steaming under cloth, a tray of them,
 * a sack on the ground, a crate to sit on, a lantern. */
function PithaStall() {
  const { x, z, facing } = VENDORS.pitha;
  const items = useMemo(
    () => ({
      // Bhapa pithas on the tray, and chitoi pithas stacked beside them.
      pithas: [
        ...Array.from({ length: 9 }, (_, i): Item => ({ p: [1.05 + (i % 3) * 0.12, 0.44, -0.12 + Math.floor(i / 3) * 0.12], s: [0.05, 0.03, 0.05], c: "#f3ede0" })),
        ...Array.from({ length: 5 }, (_, i): Item => ({ p: [1.42, 0.43 + i * 0.022, 0.02], s: [0.07, 0.02, 0.07], c: "#e9d3a6" })),
      ],
    }),
    [],
  );
  return (
    <Nearby x={x} z={z} position={[x, 0, z]} rotation={[0, facing, 0]}>
      {/* A jute sack on the ground under everything. */}
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[3.2, 1.9]} />
        <meshStandardMaterial color="#7a6440" roughness={1} />
      </mesh>
      {[-0.45, 0.35].map((sx) => (
        <group key={sx} position={[sx, 0, 0.1]}>
          <mesh position={[0, 0.16, 0]} scale={[0.32, 0.32, 0.32]} geometry={unit.cylinder}>
            <meshStandardMaterial color="#8d4f33" roughness={1} />
          </mesh>
          <mesh position={[0, 0.42, 0]} scale={[0.24, 0.2, 0.24]} geometry={unit.cylinder}>
            <meshStandardMaterial color="#9aa0a6" metalness={0.6} roughness={0.4} />
          </mesh>
          {/* The cloth the pithas steam in. */}
          <mesh position={[0, 0.53, 0]} scale={[0.27, 0.03, 0.27]} geometry={unit.cylinder}>
            <meshStandardMaterial color="#efe9dc" roughness={0.95} />
          </mesh>
          <group position={[0, 0.55, 0]}>
            <Steam n={10} height={1.6} spread={0.18} size={0.55} lit="pitha" />
          </group>
          <Fire x={0} z={0} r={0.32} lit="pitha" />
        </group>
      ))}
      {/* The tray on a crate, and the stool the seller sits on. */}
      <mesh position={[1.2, 0.2, 0]} scale={[0.6, 0.4, 0.5]} geometry={unit.box}>
        <meshStandardMaterial color="#6b4b2e" roughness={0.9} />
      </mesh>
      <mesh position={[1.2, 0.41, 0]} scale={[0.29, 0.015, 0.29]} geometry={unit.cylinder}>
        <meshStandardMaterial color="#b8bcc0" metalness={0.7} roughness={0.35} />
      </mesh>
      <Many geometry={unit.cylinder} material={plain} items={items.pithas} />
      <Lantern x={-1.3} y={0} z={0.35} />
      <LightPool x={0} z={0.4} size={4.5} colour="#ffb768" opacity={0.45} lit="pitha" />
      {/* Over the stoves and the tray when it rains. */}
      <PlasticSheet cover="pitha" size={[2.6, 0.62, 0.86]} at={[0.35, 0.66, 0.1]} />
      {/* A crate to sit on, beside the stoves. */}
      <mesh position={[-1.0, 0.21, -0.5]} rotation={[0, 0.5, 0]} scale={[0.46, 0.42, 0.4]} geometry={unit.box}>
        <meshStandardMaterial color="#7d5a36" roughness={0.9} />
      </mesh>
    </Nearby>
  );
}

const plain = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.7 });
const glass = new THREE.MeshStandardMaterial({ color: "#e4f2ff", transparent: true, opacity: 0.22, roughness: 0.05, depthWrite: false });

/** A fuchka cart: a painted wooden box on bicycle wheels, a glass case of fuchka lit by a bulb. */
function FuchkaCart() {
  const { x, z, facing } = VENDORS.fuchka;
  const board = useMemo(() => boardTexture("ফুচকা · চটপটি", "ফুচকা ৫০৳ · চটপটি ৪০৳", "#ffe9a8", "#1d4e89", "#c2185b"), []);
  const bulb = useMemo(() => glowTexture("#fff0c8"), []);
  const lamp = useRef<THREE.MeshBasicMaterial>(null);
  const halo = useRef<THREE.SpriteMaterial>(null);
  useFrame(() => {
    const k = FLAMES.fuchka;
    lamp.current?.color.setRGB(1 * k + 0.1, 0.96 * k + 0.1, 0.84 * k + 0.1);
    if (halo.current) halo.current.opacity = 0.7 * k;
  });
  const puffs = useMemo(
    () =>
      Array.from({ length: 26 }, (_, i): Item => {
        const row = Math.floor(i / 9);
        return { p: [-0.32 + (i % 9) * 0.08, 1.07 + row * 0.06, -0.08 + (row % 2) * 0.05], s: [0.038, 0.034, 0.038], c: i % 5 ? "#d9a85b" : "#c98f45" };
      }),
    [],
  );
  return (
    <Nearby x={x} z={z} position={[x, 0, z]} rotation={[0, facing, 0]}>
      {/* The wooden box and its painted board, facing the road. */}
      <mesh position={[0, 0.62, 0]} scale={[1.4, 0.7, 0.75]} geometry={unit.box}>
        <meshStandardMaterial color="#8a3b2a" roughness={0.85} />
      </mesh>
      <mesh position={[0, 0.62, 0.38]}>
        <planeGeometry args={[1.25, 0.39]} />
        <meshStandardMaterial map={board} roughness={0.8} emissiveMap={board} emissive="#ffffff" emissiveIntensity={0.25} />
      </mesh>
      <mesh position={[0, 0.98, 0]} scale={[1.44, 0.03, 0.79]} geometry={unit.box}>
        <meshStandardMaterial color="#5a2a1e" roughness={0.8} />
      </mesh>
      {/* Two bicycle wheels and a leg. */}
      {[-0.5, 0.5].map((wx) => (
        <mesh key={wx} position={[wx, 0.3, 0.42]} rotation={[0, 0, Math.PI / 2]}>
          <torusGeometry args={[0.28, 0.025, 6, 18]} />
          <meshStandardMaterial color="#222" roughness={0.7} />
        </mesh>
      ))}
      <mesh position={[0, 0.14, -0.3]} scale={[0.04, 0.28, 0.04]} geometry={unit.cylinder}>
        <meshStandardMaterial color="#333" />
      </mesh>
      {/* The glass case, the fuchka inside it, a bowl of chotpoti and the bulb on a stick. */}
      <mesh position={[0, 1.2, -0.05]} scale={[0.9, 0.42, 0.48]} geometry={unit.box} material={glass} />
      <Many geometry={unit.sphere} material={plain} items={puffs} />
      <mesh position={[0.52, 1.06, 0.18]} scale={[0.16, 0.1, 0.16]} geometry={unit.cylinder}>
        <meshStandardMaterial color="#c9c4ba" metalness={0.5} roughness={0.4} />
      </mesh>
      <mesh position={[-0.62, 1.4, -0.3]} scale={[0.02, 0.85, 0.02]} geometry={unit.cylinder}>
        <meshStandardMaterial color="#444" />
      </mesh>
      <mesh position={[-0.62, 1.84, -0.22]} scale={[0.05, 0.05, 0.05]} geometry={unit.sphere}>
        <meshBasicMaterial ref={lamp} color="#fff4d6" toneMapped={false} />
      </mesh>
      <sprite position={[-0.62, 1.84, -0.22]} scale={[0.5, 0.5, 0.5]}>
        <spriteMaterial ref={halo} map={bulb} transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <LightPool x={0} z={0.6} size={5} colour="#ffe6b0" opacity={0.42} lit="fuchka" />
      {/* Over the cart and its glass case when it rains. */}
      <PlasticSheet cover="fuchka" size={[1.62, 0.95, 0.96]} at={[0, 1.46, -0.02]} />
    </Nearby>
  );
}

/** Rickshaws parked for the night at the kerb (a lighter copy of the model: they never move). */
function ParkedRickshaws() {
  useLayoutEffect(() => addSolids(VENDORS.rickshaws.map((r) => ({ x: r.x, z: r.z, hw: 0.65, hd: 1.3, rot: r.heading }))), []);
  return (
    <Suspense fallback={null}>
      {VENDORS.rickshaws.map((r, i) => (
        <Placed key={i} name="rickshaw-park" position={[r.x, 0, r.z]} turn={r.heading} shadow={[1.3, 2.7]} />
      ))}
    </Suspense>
  );
}

export default function Vendors() {
  // A real light at each on strong devices; elsewhere the glow on the ground has to do.
  const tier = initialTier();
  const strong = tier === "high";
  const pithaLight = useRef<THREE.PointLight>(null);
  const fuchkaLight = useRef<THREE.PointLight>(null);
  useFrame((_, dt) => {
    stepFlames(Math.min(dt, 0.05), getUi().rain);
    if (pithaLight.current) pithaLight.current.intensity = 5 * FLAMES.pitha;
    if (fuchkaLight.current) fuchkaLight.current.intensity = 6 * FLAMES.fuchka;
  });
  return (
    <group>
      <PithaStall />
      <FuchkaCart />
      {/* Their lights stay on whether or not the stall and cart are drawn: in three.js the number
          of lights is part of every lit material's shader, so a light coming and going would
          rebuild all of them. */}
      {strong && (
        <>
          <group position={[VENDORS.pitha.x, 0, VENDORS.pitha.z]} rotation={[0, VENDORS.pitha.facing, 0]}>
            <pointLight ref={pithaLight} position={[-1.1, 0.9, 0.4]} intensity={5} distance={5} decay={1.5} color="#ffc27a" />
          </group>
          <group position={[VENDORS.fuchka.x, 0, VENDORS.fuchka.z]} rotation={[0, VENDORS.fuchka.facing, 0]}>
            <pointLight ref={fuchkaLight} position={[-0.4, 1.8, 0.3]} intensity={6} distance={5.5} decay={1.5} color="#ffe9c2" />
          </group>
        </>
      )}
      {tier !== "low" && <ParkedRickshaws />}
    </group>
  );
}
