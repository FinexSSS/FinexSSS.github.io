"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { ContactShadow, RealRickshaw, WHEEL_RADIUS } from "./Models";
import { LightPool } from "./Bits";
import { initialTier, settingsFor } from "./quality";
import { GARLAND, garland } from "./Encounters";
import { getUi, photo, rider } from "./state";
import { checksTexture, glowTexture, rickshawArtTexture } from "./textures";

const WHEEL = 0.36;

function Wheel({ spin, x, z }: { spin: React.RefObject<number>; x: number; z: number }) {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.rotation.x = spin.current;
  });
  return (
    <group position={[x, WHEEL, z]}>
      <group ref={ref}>
        <mesh rotation={[0, Math.PI / 2, 0]}>
          <torusGeometry args={[WHEEL, 0.045, 8, 24]} />
          <meshStandardMaterial color="#15171b" roughness={0.8} />
        </mesh>
        {[0, 1, 2].map((i) => (
          <mesh key={i} rotation={[(i / 3) * Math.PI, 0, 0]}>
            <boxGeometry args={[0.02, WHEEL * 2, 0.02]} />
            <meshStandardMaterial color="#c9c9c9" metalness={0.8} roughness={0.3} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** A Dhaka cycle rickshaw with its puller, drawn from simple shapes: shown until the real model loads. */
function DrawnRickshaw({ spin }: { spin: React.RefObject<number> }) {
  const legs = useRef<THREE.Group>(null);
  const art = useMemo(() => rickshawArtTexture(), []);
  const lungi = useMemo(() => checksTexture(), []);
  useFrame(() => {
    if (legs.current) legs.current.rotation.x = spin.current * 0.6;
  });
  return (
    <group>
        {/* Frame */}
        <mesh position={[0, 0.62, 0.15]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 2.3, 8]} />
          <meshStandardMaterial color="#1d4e89" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, 0.85, 1.12]} rotation={[0.25, 0, 0]}>
          <cylinderGeometry args={[0.035, 0.035, 1.05, 8]} />
          <meshStandardMaterial color="#1d4e89" metalness={0.6} roughness={0.4} />
        </mesh>
        <mesh position={[0, 1.33, 1.24]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.03, 0.03, 0.75, 8]} />
          <meshStandardMaterial color="#c9c9c9" metalness={0.8} roughness={0.3} />
        </mesh>
        {/* Passenger seat and footboard */}
        <mesh position={[0, 0.95, -0.55]}>
          <boxGeometry args={[1.1, 0.22, 0.62]} />
          <meshStandardMaterial color="#c1121f" roughness={0.6} />
        </mesh>
        <mesh position={[0, 1.22, -0.82]}>
          <boxGeometry args={[1.1, 0.55, 0.12]} />
          <meshStandardMaterial color="#c1121f" roughness={0.6} />
        </mesh>
        <mesh position={[0, 0.5, -0.1]}>
          <boxGeometry args={[0.95, 0.06, 0.55]} />
          <meshStandardMaterial color="#2a2f36" />
        </mesh>
        {/* Painted back panel */}
        <mesh position={[0, 0.92, -0.9]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[1.12, 0.56]} />
          <meshStandardMaterial map={art} emissiveMap={art} emissive="#ffffff" emissiveIntensity={0.35} />
        </mesh>
        {/* Hood with a coloured band */}
        <mesh position={[0, 1.42, -0.62]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.66, 0.66, 1.18, 18, 1, true, 0, Math.PI]} />
          <meshStandardMaterial color="#111316" side={THREE.DoubleSide} roughness={0.7} />
        </mesh>
        <mesh position={[0, 1.42, -0.62]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.675, 0.675, 0.18, 18, 1, true, 0, Math.PI]} />
          <meshStandardMaterial color="#ffd23f" emissive="#ff9f1c" emissiveIntensity={0.25} side={THREE.DoubleSide} />
        </mesh>
        {[-0.55, -0.2, 0.2, 0.55].map((x, i) => (
          <mesh key={x} position={[x, 1.32, 0.02]} rotation={[Math.PI, 0, 0]}>
            <coneGeometry args={[0.05, 0.22, 6]} />
            <meshStandardMaterial color={["#e63946", "#3ddc97", "#ffd23f", "#3d7fff"][i]} emissive="#331" />
          </mesh>
        ))}
        {/* Puller */}
        <group position={[0, 0, 0.62]}>
          <mesh position={[0, 1.08, 0]}>
            <boxGeometry args={[0.26, 0.06, 0.3]} />
            <meshStandardMaterial color="#222" />
          </mesh>
          <mesh position={[0, 1.5, 0.12]} rotation={[0.35, 0, 0]}>
            <capsuleGeometry args={[0.17, 0.42, 4, 8]} />
            <meshStandardMaterial color="#f1e3c6" roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.98, 0.27]}>
            <sphereGeometry args={[0.14, 12, 10]} />
            <meshStandardMaterial color="#8d5a3b" roughness={0.8} />
          </mesh>
          <mesh position={[0, 2.06, 0.25]} rotation={[0.2, 0, 0]}>
            <torusGeometry args={[0.13, 0.04, 6, 14]} />
            <meshStandardMaterial color="#e9e1cf" />
          </mesh>
          {[-0.2, 0.2].map((x) => (
            <mesh key={x} position={[x, 1.55, 0.42]} rotation={[1.0, 0, x > 0 ? -0.2 : 0.2]}>
              <cylinderGeometry args={[0.04, 0.04, 0.62, 6]} />
              <meshStandardMaterial color="#8d5a3b" />
            </mesh>
          ))}
          <group ref={legs} position={[0, 1.02, 0.05]}>
            {[0, Math.PI].map((phase) => (
              <group key={phase} rotation={[phase, 0, 0]}>
                <mesh position={[phase ? -0.11 : 0.11, -0.28, 0.12]} rotation={[0.4, 0, 0]}>
                  <cylinderGeometry args={[0.07, 0.06, 0.6, 8]} />
                  <meshStandardMaterial map={lungi} />
                </mesh>
              </group>
            ))}
          </group>
        </group>
      <Wheel spin={spin} x={-0.56} z={-0.62} />
      <Wheel spin={spin} x={0.56} z={-0.62} />
      <Wheel spin={spin} x={0} z={1.12} />
    </group>
  );
}

/** The player's rickshaw: follows the rider, bobs, leans into turns, jumps a little at the bell. Faces +z. */
export default function Rickshaw() {
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const spin = useRef(0);
  const lamp = useRef<THREE.SpotLight>(null);
  const flowers = useRef<THREE.Mesh>(null);
  const target = useMemo(() => new THREE.Object3D(), []);
  const glow = useMemo(() => glowTexture("#fff1c2"), []);
  const art = useMemo(() => rickshawArtTexture(), []);
  const lights = settingsFor(initialTier()).lights;

  useEffect(() => {
    target.position.set(0, 0, 9);
    if (lamp.current) lamp.current.target = target;
  }, [target]);

  useFrame(({ clock }, dt) => {
    const g = root.current;
    if (!g) return;
    g.position.set(rider.x, 0, rider.z);
    g.rotation.y = rider.heading;
    spin.current = photo.on && photo.spin !== null ? photo.spin : spin.current + (rider.speed * dt) / WHEEL_RADIUS;
    const t = clock.elapsedTime;
    const ringing = t - rider.bellAt < 0.45;
    if (flowers.current) flowers.current.visible = getUi().garland;
    if (body.current) {
      body.current.position.y = Math.abs(Math.sin(spin.current * 0.5)) * 0.015 * Math.min(1, Math.abs(rider.speed) / 4) + (ringing ? Math.sin((t - rider.bellAt) * 40) * 0.03 : 0);
      body.current.rotation.z = THREE.MathUtils.lerp(body.current.rotation.z, -rider.lean * 0.05, 0.1);
      // Nose up a touch when pulling away, down when braking.
      body.current.rotation.x = THREE.MathUtils.lerp(body.current.rotation.x, -rider.pitch * 0.035, 0.15);
    }
  });

  return (
    <group ref={root}>
      <group ref={body}>
        <Suspense fallback={<DrawnRickshaw spin={spin} />}>
          <RealRickshaw spin={spin} />
        </Suspense>
        {/* A garland bought from a girl on the street, hanging from the handlebar. */}
        <mesh ref={flowers} geometry={garland()} material={GARLAND.material} position={[0, 0.98, 0.6]} visible={false} />
        {/* A small lamp on the front fork, as many rickshaws carry at night. */}
        <mesh position={[0, 0.9, 0.86]}>
          <sphereGeometry args={[0.035, 10, 8]} />
          <meshBasicMaterial color={[2.4, 2.1, 1.5]} toneMapped={false} />
        </mesh>
        <sprite position={[0, 0.9, 0.9]} scale={[0.28, 0.28, 0.28]}>
          <spriteMaterial map={glow} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
        </sprite>
        {/* Rickshaw art: the painted plate on the back, the first thing anyone behind a rickshaw sees. */}
        <mesh position={[0, 0.66, -1.005]} rotation={[0, Math.PI, 0]}>
          <planeGeometry args={[0.92, 0.36]} />
          <meshStandardMaterial map={art} roughness={0.55} metalness={0.1} />
        </mesh>
        {lights ? (
          <spotLight ref={lamp} position={[0, 1.0, 0.8]} angle={0.6} penumbra={0.75} intensity={34} distance={24} decay={1.4} color="#ffe2a8" />
        ) : (
          <LightPool x={0} z={5} size={7} colour="#ffe2a8" opacity={0.5} />
        )}
        <primitive object={target} />
      </group>
      <ContactShadow w={1.6} l={3.0} />
    </group>
  );
}
