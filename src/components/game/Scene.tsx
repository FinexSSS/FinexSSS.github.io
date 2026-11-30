"use client";

import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from "@react-three/postprocessing";
import { Canvas, useFrame } from "@react-three/fiber";
import { ToneMappingMode } from "postprocessing";
import { Suspense, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";

import { FLEET, KIND_SIZE, NightReflections, poleSpots, PolesAndWires, VehicleBody } from "./Models";
import { LightPool, PlaceView } from "./Places";
import Rickshaw from "./Rickshaw";
import { catchFirefly, getUi, input, markFound, photo, rider, setUi, unlock } from "./state";
import { facadeGlowTexture, facadeTexture, glowTexture, seeded } from "./textures";
import { BOUNDS, FIREFLIES, obstacles, PLACES, POND, RING, ringPath } from "./world";

/** Sound hooks the overlay provides. */
export type SceneEvents = { found: (slug: string) => void; firefly: () => void };

function roundedRect(halfX: number, halfZ: number, r: number) {
  const s = new THREE.Shape();
  s.moveTo(-halfX + r, -halfZ);
  s.lineTo(halfX - r, -halfZ);
  s.quadraticCurveTo(halfX, -halfZ, halfX, -halfZ + r);
  s.lineTo(halfX, halfZ - r);
  s.quadraticCurveTo(halfX, halfZ, halfX - r, halfZ);
  s.lineTo(-halfX + r, halfZ);
  s.quadraticCurveTo(-halfX, halfZ, -halfX, halfZ - r);
  s.lineTo(-halfX, -halfZ + r);
  s.quadraticCurveTo(-halfX, -halfZ, -halfX + r, -halfZ);
  return s;
}

function Ground() {
  const { halfX, halfZ, radius, width } = RING;
  const road = useMemo(() => {
    const outer = roundedRect(halfX + width / 2, halfZ + width / 2, radius + width / 2);
    outer.holes.push(roundedRect(halfX - width / 2, halfZ - width / 2, radius - width / 2));
    return new THREE.ShapeGeometry(outer, 24);
  }, [halfX, halfZ, radius, width]);
  const walk = useMemo(() => {
    const outer = roundedRect(halfX + width / 2 + 5, halfZ + width / 2 + 5, radius + width / 2 + 5);
    outer.holes.push(roundedRect(halfX + width / 2, halfZ + width / 2, radius + width / 2));
    return new THREE.ShapeGeometry(outer, 24);
  }, [halfX, halfZ, radius, width]);
  const park = useMemo(
    () => new THREE.ShapeGeometry(roundedRect(halfX - width / 2, halfZ - width / 2, radius - width / 2), 24),
    [halfX, halfZ, radius, width],
  );
  const dashes = useRef<THREE.InstancedMesh>(null);
  const path = useMemo(() => ringPath(5), []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    path.forEach((p, i) => {
      const n = path[(i + 1) % path.length];
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(n.x - p.x, n.z - p.z));
      m.compose(new THREE.Vector3(p.x, 0.04, p.z), q, new THREE.Vector3(1, 1, 1));
      dashes.current?.setMatrixAt(i, m);
    });
    if (dashes.current) dashes.current.instanceMatrix.needsUpdate = true;
  }, [path]);
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[520, 520]} />
        <meshStandardMaterial color="#0c1016" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} geometry={walk}>
        <meshStandardMaterial color="#1c2029" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} geometry={road}>
        <meshStandardMaterial color="#1a1d23" roughness={0.75} metalness={0.15} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} geometry={park}>
        <meshStandardMaterial color="#0f2418" roughness={1} />
      </mesh>
      {/* Lane marks: thin, white and worn, lit by the lamps like the road around them. */}
      <instancedMesh ref={dashes} args={[undefined, undefined, path.length]}>
        <boxGeometry args={[0.12, 0.012, 1.5]} />
        <meshStandardMaterial color="#a9a496" roughness={0.85} />
      </instancedMesh>
    </group>
  );
}

/** Street lamps along the outside of the ring: poles, heads and their glow, all instanced. */
function Lamps() {
  const spots = useMemo(() => {
    const out: { x: number; z: number }[] = [];
    const path = ringPath(16);
    path.forEach((p, i) => {
      // Step out from the road along the normal that points away from the park.
      const a = path[(i - 1 + path.length) % path.length];
      const b = path[(i + 1) % path.length];
      let nx = b.z - a.z;
      let nz = -(b.x - a.x);
      const len = Math.hypot(nx, nz) || 1;
      nx /= len;
      nz /= len;
      if (nx * p.x + nz * p.z < 0) {
        nx = -nx;
        nz = -nz;
      }
      const off = RING.width / 2 + 1.8;
      out.push({ x: p.x + nx * off, z: p.z + nz * off });
    });
    return out;
  }, []);
  const poles = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const glow = useMemo(() => glowTexture("#ffcf8a"), []);
  const glowPositions = useMemo(() => new Float32Array(spots.flatMap((s) => [s.x, 6.1, s.z])), [spots]);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    spots.forEach((s, i) => {
      m.makeTranslation(s.x, 3, s.z);
      poles.current?.setMatrixAt(i, m);
      m.makeTranslation(s.x, 6.1, s.z);
      heads.current?.setMatrixAt(i, m);
    });
    if (poles.current) poles.current.instanceMatrix.needsUpdate = true;
    if (heads.current) heads.current.instanceMatrix.needsUpdate = true;
  }, [spots]);
  return (
    <group>
      <instancedMesh ref={poles} args={[undefined, undefined, spots.length]}>
        <cylinderGeometry args={[0.08, 0.12, 6, 6]} />
        <meshStandardMaterial color="#2b2f36" />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, spots.length]}>
        <sphereGeometry args={[0.28, 10, 8]} />
        <meshBasicMaterial color={[3.2, 2.5, 1.5]} toneMapped={false} />
      </instancedMesh>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[glowPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial map={glow} size={5} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
      {spots.map((s, i) => (
        <LightPool key={i} x={s.x} z={s.z} size={11} colour="#ffbf6e" opacity={0.22} />
      ))}
    </group>
  );
}

/** Trees round the park, instanced. */
function Trees() {
  const spots = useMemo(() => {
    const rand = seeded(21);
    const out: { x: number; z: number; s: number }[] = [];
    const innerX = RING.halfX - RING.width / 2 - 3;
    const innerZ = RING.halfZ - RING.width / 2 - 3;
    while (out.length < 46) {
      const x = (rand() * 2 - 1) * innerX;
      const z = (rand() * 2 - 1) * innerZ;
      const inPond = (x / (POND.rx + 5)) ** 2 + (z / (POND.rz + 5)) ** 2 < 1;
      const nearTree = Math.hypot(x + 38, z) < 9;
      const onPath = Math.abs(z) < 2.5 || Math.abs(x) < 2.5;
      if (!inPond && !nearTree && !onPath) out.push({ x, z, s: 0.8 + rand() * 0.7 });
    }
    return out;
  }, []);
  const trunks = useRef<THREE.InstancedMesh>(null);
  const crowns = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    spots.forEach((t, i) => {
      m.compose(new THREE.Vector3(t.x, 1.2 * t.s, t.z), new THREE.Quaternion(), new THREE.Vector3(t.s, t.s, t.s));
      trunks.current?.setMatrixAt(i, m);
      m.compose(new THREE.Vector3(t.x, 3.4 * t.s, t.z), new THREE.Quaternion(), new THREE.Vector3(t.s, t.s, t.s));
      crowns.current?.setMatrixAt(i, m);
    });
    if (trunks.current) trunks.current.instanceMatrix.needsUpdate = true;
    if (crowns.current) crowns.current.instanceMatrix.needsUpdate = true;
  }, [spots]);
  return (
    <group>
      <instancedMesh ref={trunks} args={[undefined, undefined, spots.length]}>
        <cylinderGeometry args={[0.18, 0.26, 2.4, 6]} />
        <meshStandardMaterial color="#2e2219" />
      </instancedMesh>
      <instancedMesh ref={crowns} args={[undefined, undefined, spots.length]}>
        <icosahedronGeometry args={[1.7, 0]} />
        <meshStandardMaterial color="#123a26" flatShading roughness={1} />
      </instancedMesh>
    </group>
  );
}

/** The city beyond: tall blocks with lit windows, instanced and fogged. */
function Skyline() {
  const blocks = useMemo(() => {
    const rand = seeded(5);
    const out: { x: number; z: number; w: number; d: number; h: number }[] = [];
    for (let i = 0; i < 90; i++) {
      const a = rand() * Math.PI * 2;
      const r = 1.15 + rand() * 0.6;
      const x = Math.cos(a) * (BOUNDS.x + 18) * r;
      const z = Math.sin(a) * (BOUNDS.z + 18) * r;
      out.push({ x, z, w: 8 + rand() * 12, d: 8 + rand() * 12, h: 12 + rand() * 42 });
    }
    return out;
  }, []);
  const ref = useRef<THREE.InstancedMesh>(null);
  const material = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        map: facadeTexture("#1a1f2a", 44, 8, 10, 0.35),
        emissiveMap: facadeGlowTexture(44, 8, 10, 0.35),
        emissive: new THREE.Color("#ffffff"),
        emissiveIntensity: 0.8,
      }),
    [],
  );
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    blocks.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, b.h / 2, b.z), new THREE.Quaternion(), new THREE.Vector3(b.w, b.h, b.d));
      ref.current?.setMatrixAt(i, m);
    });
    if (ref.current) ref.current.instanceMatrix.needsUpdate = true;
  }, [blocks]);
  return (
    <instancedMesh ref={ref} args={[undefined, material, blocks.length]}>
      <boxGeometry args={[1, 1, 1]} />
    </instancedMesh>
  );
}

function Sky() {
  const stars = useMemo(() => {
    const rand = seeded(9);
    const p = new Float32Array(900 * 3);
    for (let i = 0; i < 900; i++) {
      const a = rand() * Math.PI * 2;
      const e = 0.08 + rand() * 1.3;
      p.set([Math.cos(a) * Math.cos(e) * 320, Math.sin(e) * 320, Math.sin(a) * Math.cos(e) * 320], i * 3);
    }
    return p;
  }, []);
  const glow = useMemo(() => glowTexture("#fff2d6"), []);
  return (
    <group>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[stars, 3]} />
        </bufferGeometry>
        <pointsMaterial color="#dfe8ff" size={1.3} sizeAttenuation={false} fog={false} />
      </points>
      <mesh position={[140, 110, -230]}>
        <sphereGeometry args={[11, 24, 16]} />
        <meshBasicMaterial color="#fff4d6" fog={false} toneMapped={false} />
      </mesh>
      <sprite position={[140, 110, -232]} scale={[90, 90, 1]}>
        <spriteMaterial map={glow} transparent opacity={0.5} fog={false} depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
    </group>
  );
}

/** Fireflies hiding round the street. Caught ones are gone. */
function Fireflies({ events }: { events: SceneEvents }) {
  const ref = useRef<THREE.Points>(null);
  const glow = useMemo(() => glowTexture("#d6ff7a"), []);
  const initial = useMemo(() => new Float32Array(FIREFLIES.length * 3), []);
  useFrame(({ clock }) => {
    const attr = ref.current?.geometry.attributes.position;
    if (!attr) return;
    const positions = attr.array as Float32Array;
    const t = clock.elapsedTime;
    const caught = getUi().fireflies;
    FIREFLIES.forEach((f, i) => {
      const gone = caught.includes(i);
      positions.set(
        gone ? [0, -50, 0] : [f.x + Math.sin(t * 0.7 + i) * 0.8, 1.6 + Math.sin(t * 1.9 + i * 2) * 0.5, f.z + Math.cos(t * 0.6 + i) * 0.8],
        i * 3,
      );
      if (!gone && getUi().started && Math.hypot(rider.x - f.x, rider.z - f.z) < 2.6 && catchFirefly(i)) events.firefly();
    });
    attr.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[initial, 3]} />
      </bufferGeometry>
      <pointsMaterial map={glow} size={1.4} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </points>
  );
}

/** The two lanes: keep left, as in Bangladesh, at a Dhaka evening crawl. */
const LANES = [
  { offset: -2.7, speed: 0.0125 },
  { offset: 2.7, speed: 0.0105 },
];

/** Where each vehicle is this frame, as circles along its length, so the rickshaw bumps into them. */
const TRAFFIC_BODIES: { x: number; z: number; r: number }[] = [];

/** A green CNG drawn from boxes, shown until the real models arrive. */
function BoxCng() {
  return (
    <group>
      <mesh position={[0, 0.95, 0]}>
        <boxGeometry args={[1.4, 1.2, 2.4]} />
        <meshStandardMaterial color="#1f7a3a" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.7, -0.1]}>
        <boxGeometry args={[1.45, 0.25, 2.2]} />
        <meshStandardMaterial color="#111" />
      </mesh>
    </group>
  );
}

/** Dhaka traffic doing laps of the ring: CNGs, Corollas, a microbus and two painted trucks. */
function Traffic({ wide }: { wide: boolean }) {
  const path = useMemo(() => ringPath(2), []);
  const fleet = useMemo(() => (wide ? FLEET : FLEET.filter((_, i) => i % 2 === 0)), [wide]);
  const cars = useRef<(THREE.Group | null)[]>([]);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    TRAFFIC_BODIES.length = 0;
    fleet.forEach((v, i) => {
      const g = cars.current[i];
      if (!g) return;
      const lane = LANES[v.lane];
      const dir = lane.offset > 0 ? -1 : 1;
      const u = (((v.start + dir * t * lane.speed) % 1) + 1) % 1;
      const f = u * path.length;
      const a = path[Math.floor(f) % path.length];
      const b = path[(Math.floor(f) + 1) % path.length];
      const k = f - Math.floor(f);
      const x = a.x + (b.x - a.x) * k;
      const z = a.z + (b.z - a.z) * k;
      const heading = Math.atan2(b.x - a.x, b.z - a.z) + (dir < 0 ? Math.PI : 0);
      // Keep to a lane: step sideways from the middle of the road.
      const px = x + Math.cos(heading) * lane.offset * dir;
      const pz = z - Math.sin(heading) * lane.offset * dir;
      g.position.set(px, 0, pz);
      g.rotation.y = heading;
      const size = KIND_SIZE[v.kind];
      const n = Math.max(1, Math.round(size.l / size.w));
      for (let j = 0; j < n; j++) {
        const along = ((j + 0.5) / n - 0.5) * (size.l - size.w * 0.6);
        TRAFFIC_BODIES.push({ x: px + Math.sin(heading) * along, z: pz + Math.cos(heading) * along, r: size.w / 2 });
      }
    });
  });
  return (
    <group>
      {fleet.map((v, i) => (
        <group key={i} ref={(el) => void (cars.current[i] = el)}>
          <Suspense fallback={<BoxCng />}>
            <VehicleBody kind={v.kind} />
          </Suspense>
          <LightPool x={0} z={KIND_SIZE[v.kind].l / 2 + 3.5} size={8} colour="#fff1c2" opacity={0.32} />
        </group>
      ))}
    </group>
  );
}

/** A soft light that rides along, so the rickshaw and the road around it are never black. */
function RideLight() {
  const ref = useRef<THREE.PointLight>(null);
  useFrame(() => {
    ref.current?.position.set(rider.x - Math.sin(rider.heading) * 2.5, 4, rider.z - Math.cos(rider.heading) * 2.5);
  });
  return <pointLight ref={ref} intensity={30} distance={16} decay={1.5} color="#ffd9a8" />;
}

const OBSTACLES = [...obstacles(), ...poleSpots().map((p) => ({ x: p.x, z: p.z, r: 0.3 }))];

/** Riding: input, a little physics, collisions, arriving at places, and the follow camera. */
function Controller({ events, wide }: { events: SceneEvents; wide: boolean }) {
  const stillNear = useRef({ slug: "", time: 0, dismissed: "" });
  const look = useMemo(() => new THREE.Vector3(), []);

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const ui = getUi();
    const k = input.keys;
    const manualThrottle =
      (k.has("ArrowUp") || k.has("KeyW") ? 1 : 0) - (k.has("ArrowDown") || k.has("KeyS") ? 1 : 0) + input.stick.y;
    const manualSteer =
      (k.has("ArrowLeft") || k.has("KeyA") ? 1 : 0) - (k.has("ArrowRight") || k.has("KeyD") ? 1 : 0) - input.stick.x;
    let throttle = ui.started && !ui.open ? THREE.MathUtils.clamp(manualThrottle, -1, 1) : 0;
    let steer = ui.started && !ui.open ? THREE.MathUtils.clamp(manualSteer, -1, 1) : 0;

    if (throttle !== 0 || steer !== 0) rider.route = [];
    if (rider.route.length && ui.started && !ui.open) {
      const next = rider.route[0];
      const dx = next.x - rider.x;
      const dz = next.z - rider.z;
      const dist = Math.hypot(dx, dz);
      if (dist < (rider.route.length > 1 ? 4.5 : 2.5)) rider.route.shift();
      const want = Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(want - rider.heading), Math.cos(want - rider.heading));
      steer = THREE.MathUtils.clamp(diff * 2.2, -1, 1);
      throttle = rider.route.length <= 1 && dist < 8 ? 0.35 : Math.abs(diff) > 1.2 ? 0.4 : 1;
    }

    // Speed: pedal power, drag, and a gentle brake when nothing is pressed.
    const max = 12.5;
    rider.speed += throttle * (throttle > 0 ? 7 : 9) * dt;
    rider.speed -= rider.speed * (throttle === 0 ? 1.6 : 0.35) * dt;
    rider.speed = THREE.MathUtils.clamp(rider.speed, -4, max);
    if (Math.abs(rider.speed) < 0.02 && throttle === 0) rider.speed = 0;
    const grip = Math.min(1, Math.abs(rider.speed) / 3.5) * Math.sign(rider.speed || 1);
    rider.heading += steer * 1.9 * grip * dt;
    rider.lean = THREE.MathUtils.lerp(rider.lean, steer * Math.min(1, Math.abs(rider.speed) / 6), 0.15);

    let nx = rider.x + Math.sin(rider.heading) * rider.speed * dt;
    let nz = rider.z + Math.cos(rider.heading) * rider.speed * dt;
    for (const list of [OBSTACLES, TRAFFIC_BODIES]) {
      for (const o of list) {
        const dx = nx - o.x;
        const dz = nz - o.z;
        const d = Math.hypot(dx, dz);
        const min = o.r + 1;
        if (d < min && d > 0.0001) {
          nx = o.x + (dx / d) * min;
          nz = o.z + (dz / d) * min;
          rider.speed *= 0.6;
        }
      }
    }
    nx = THREE.MathUtils.clamp(nx, -BOUNDS.x, BOUNDS.x);
    nz = THREE.MathUtils.clamp(nz, -BOUNDS.z, BOUNDS.z);
    rider.distance += Math.hypot(nx - rider.x, nz - rider.z);
    rider.x = nx;
    rider.z = nz;
    if (rider.distance > 1000) unlock("distance");

    // Arriving somewhere.
    let near: string | null = null;
    for (const p of PLACES) {
      if (Math.hypot(rider.x - p.anchor.x, rider.z - p.anchor.z) < p.anchor.r) {
        near = p.slug;
        break;
      }
    }
    if (near !== ui.near) setUi({ near });
    if (near && ui.started && markFound(near)) events.found(near);
    const s = stillNear.current;
    if (!near) {
      s.slug = "";
      s.dismissed = "";
    } else if (near !== s.slug) {
      s.slug = near;
      s.time = 0;
    } else if (!ui.open && Math.abs(rider.speed) < 1 && s.dismissed !== near) {
      s.time += dt;
      if (s.time > 0.7) {
        s.dismissed = near;
        setUi({ open: near });
      }
    }

    if (photo.on) {
      camera.position.set(photo.x, photo.y, photo.z);
      camera.lookAt(photo.lx, photo.ly, photo.lz);
      return;
    }
    // Camera: behind and above, eased, a little higher and further on narrow screens.
    const back = wide ? 10 : 13;
    const up = wide ? 5.2 : 7;
    const cx = rider.x - Math.sin(rider.heading) * back;
    const cz = rider.z - Math.cos(rider.heading) * back;
    const ease = 1 - Math.exp(-dt * 3);
    camera.position.x += (cx - camera.position.x) * ease;
    camera.position.y += (up - camera.position.y) * ease;
    camera.position.z += (cz - camera.position.z) * ease;
    look.set(rider.x + Math.sin(rider.heading) * 5, 1.4, rider.z + Math.cos(rider.heading) * 5);
    camera.lookAt(look);
  });
  return null;
}

/** Plan a ride to a place: round the ring the short way, then up to the place. */
export function routeTo(slug: string) {
  const place = PLACES.find((p) => p.slug === slug);
  if (!place) return;
  const ring = ringPath(4);
  const nearest = (x: number, z: number) =>
    ring.reduce((best, p, i) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(ring[best].x - x, ring[best].z - z) ? i : best), 0);
  let goal = { x: place.anchor.x, z: place.anchor.z };
  if (place.kind === "pond") {
    const edges = [
      { x: 0, z: POND.rz + 4 },
      { x: 0, z: -POND.rz - 4 },
      { x: POND.rx + 4, z: 0 },
      { x: -POND.rx - 4, z: 0 },
    ];
    goal = edges.reduce((b, e) => (Math.hypot(e.x - rider.x, e.z - rider.z) < Math.hypot(b.x - rider.x, b.z - rider.z) ? e : b));
  }
  const from = nearest(rider.x, rider.z);
  const to = nearest(goal.x, goal.z);
  const n = ring.length;
  const forward = (to - from + n) % n;
  const step = forward <= n / 2 ? 1 : -1;
  const pts: { x: number; z: number }[] = [];
  for (let i = from; i !== to; i = (i + step + n) % n) pts.push(ring[i]);
  pts.push(ring[to], goal);
  rider.route = pts;
}

/** Light that glows past its edges, filmic colour, and darker corners, the way a camera sees a street at night.
 * Ambient occlusion (soft shadow where things meet) only on larger screens. */
function Effects({ wide }: { wide: boolean }) {
  if (wide) {
    return (
      <EffectComposer multisampling={4}>
        <N8AO halfRes aoRadius={1.6} intensity={2.4} distanceFalloff={0.8} />
        <Bloom mipmapBlur luminanceThreshold={0.72} luminanceSmoothing={0.2} intensity={0.9} radius={0.72} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette offset={0.3} darkness={0.55} />
      </EffectComposer>
    );
  }
  return (
    <EffectComposer multisampling={0}>
      <Bloom mipmapBlur luminanceThreshold={0.72} luminanceSmoothing={0.2} intensity={0.8} radius={0.7} />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      <Vignette offset={0.3} darkness={0.5} />
    </EffectComposer>
  );
}

export default function Scene({ events, wide }: { events: SceneEvents; wide: boolean }) {
  return (
    <Canvas
      camera={{ fov: wide ? 55 : 62, near: 0.5, far: 700, position: [rider.x - 10, 6, rider.z] }}
      dpr={[1, wide ? 1.75 : 1.5]}
      gl={{ antialias: false, stencil: false, powerPreference: "high-performance" }}
      aria-hidden="true"
      onCreated={({ gl }) => {
        // Development aid (see Game.tsx): renderer stats for screenshot scripts.
        const w = window as unknown as { __photo?: Record<string, unknown> };
        if (w.__photo) w.__photo.gl = gl;
      }}
    >
      <color attach="background" args={["#060a15"]} />
      <fog attach="fog" args={["#0a1020", 45, 230]} />
      <hemisphereLight args={["#4a63a8", "#161b24", 0.85]} />
      <ambientLight intensity={0.18} />
      <NightReflections intensity={0.9} />
      <directionalLight position={[140, 110, -230]} intensity={0.55} color="#a9bcff" />
      <Sky />
      <Ground />
      <Lamps />
      <Trees />
      <Skyline />
      {PLACES.map((p, i) => (
        <PlaceView key={p.slug} place={p} index={i} />
      ))}
      <Suspense fallback={null}>
        <PolesAndWires />
      </Suspense>
      <Fireflies events={events} />
      <Traffic wide={wide} />
      <RideLight />
      <Rickshaw />
      <Controller events={events} wide={wide} />
      <Effects wide={wide} />
    </Canvas>
  );
}
