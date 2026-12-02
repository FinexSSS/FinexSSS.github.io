"use client";

import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from "@react-three/postprocessing";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ToneMappingMode } from "postprocessing";
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { bellAt, clinkAt, type EngineKind, type Heard, type HornKind, hornAt, setChain, setListener, setMurmurAt, setStreetNear, setVehicles, thud } from "./audio";
import { Crew, type CrewKind } from "./Crew";
import { FirstModelsLoaded, FLEET, KIND_SIZE, moonlitReflections, NightReflections, PolesAndWires, VehicleBody } from "./Models";
import { TripDirector, type TripEvents } from "./Passenger";
import { Crowd, PassengerPerson, PEOPLE_BODIES } from "./People";
import { LightPool, Still } from "./Bits";
import { PlaceView } from "./Places";
import { getTier, initialTier, isPhone, settingsFor, stepDown, type Tier, useTier } from "./quality";
import Festoons from "./Festoons";
import Encounters from "./Encounters";
import Life from "./Life";
import Rain from "./Rain";
import Road, { BREAKERS, roadOffset } from "./Road";
import Rickshaw from "./Rickshaw";
import Streetscape from "./Streetscape";
import Vendors from "./Vendors";
import { LAMP_SPOTS, pushOut, SOLIDS, TREE_SPOTS } from "./solids";
import { type Surface, useSurface } from "./Surfaces";
import { catchFirefly, getUi, input, markFound, NOT_STARTED, photo, rider, setUi, unlock, view } from "./state";
import { billboardTextures, cityBlockTextures, glowTexture, seeded } from "./textures";
import { BOUNDS, FIREFLIES, PLACES, POND, RING, ringPath } from "./world";

/** Sound hooks the overlay provides. */
export type SceneEvents = TripEvents & { found: (slug: string) => void; firefly: () => void };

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


/** Road, footpath and park, with real cracked asphalt and dirty concrete once they load. The road
 * darkens and shines when it rains. */
function Ground({ roadTex, walkTex }: { roadTex?: Surface; walkTex?: Surface }) {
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
  const roadMat = useRef<THREE.MeshStandardMaterial>(null);
  const walkMat = useRef<THREE.MeshStandardMaterial>(null);
  const wet = useRef(0);
  const path = useMemo(() => ringPath(5), []);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const rand = seeded(17);
    path.forEach((p, i) => {
      const n = path[(i + 1) % path.length];
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(n.x - p.x, n.z - p.z));
      // Worn away: some dashes gone, the rest of different lengths.
      const left = rand() < 0.15 ? 0 : 0.5 + rand() * 0.5;
      m.compose(new THREE.Vector3(p.x, 0.04, p.z), q, new THREE.Vector3(left ? 1 : 0, 1, left));
      dashes.current?.setMatrixAt(i, m);
    });
    if (dashes.current) dashes.current.instanceMatrix.needsUpdate = true;
  }, [path]);
  useFrame((_, dt) => {
    wet.current += ((getUi().rain ? 1 : 0) - wet.current) * Math.min(1, dt * 0.35);
    const w = wet.current;
    if (roadMat.current) {
      roadMat.current.roughness = (roadTex?.rough ? 1 : 0.75) - (roadTex?.rough ? 0.62 : 0.55) * w;
      roadMat.current.metalness = 0.15 + 0.4 * w;
      roadMat.current.color.lerpColors(roadTex ? DRY_ROAD_TEX : DRY_ROAD, roadTex ? WET_ROAD_TEX : WET_ROAD, w);
    }
    if (walkMat.current) {
      walkMat.current.roughness = 1 - 0.5 * w;
      walkMat.current.color.lerpColors(walkTex ? DRY_WALK_TEX : DRY_WALK, walkTex ? WET_WALK_TEX : WET_WALK, w);
    }
  });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.01, 0]}>
        <planeGeometry args={[520, 520]} />
        <meshStandardMaterial color="#0c1016" roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]} geometry={walk}>
        <meshStandardMaterial
          ref={walkMat}
          color={walkTex ? DRY_WALK_TEX : DRY_WALK}
          map={walkTex?.color ?? null}
          normalMap={walkTex?.normal ?? null}
          roughnessMap={walkTex?.rough ?? null}
          roughness={1}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]} geometry={road}>
        <meshStandardMaterial
          ref={roadMat}
          color={roadTex ? DRY_ROAD_TEX : DRY_ROAD}
          map={roadTex?.color ?? null}
          normalMap={roadTex?.normal ?? null}
          roughnessMap={roadTex?.rough ?? null}
          roughness={roadTex?.rough ? 1 : 0.75}
          metalness={0.15}
        />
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

const DRY_ROAD = new THREE.Color("#1a1d23");
// With a real texture the colour only tints it: the asphalt photo already carries its own grey.
const DRY_ROAD_TEX = new THREE.Color("#8d8f94");
const WET_ROAD_TEX = new THREE.Color("#55585e");
const DRY_WALK_TEX = new THREE.Color("#a39f9a");
const WET_WALK_TEX = new THREE.Color("#6c6965");
const WET_ROAD = new THREE.Color("#0f1115");
const DRY_WALK = new THREE.Color("#1c2029");
const WET_WALK = new THREE.Color("#14171d");

/** The ground with its real surfaces: asphalt one tile per 5 m, concrete one per 3 m. */
function TexturedGround() {
  const roadTex = useSurface("road_damaged", [0.2, 0.2]);
  const walkTex = useSurface("dirty_concrete", [0.33, 0.33]);
  return <Ground roadTex={roadTex} walkTex={walkTex} />;
}

/** Dhaka street lights along the outside of the ring: a tall pole, an arm out over the road, a
 * lamp head with a glowing lens, light falling on the road below and, where it is affordable, a
 * faint cone of light in the night air. Every part is one instanced mesh. */
function Lamps({ beams }: { beams: boolean }) {
  const spots = LAMP_SPOTS;
  const poles = useRef<THREE.InstancedMesh>(null);
  const arms = useRef<THREE.InstancedMesh>(null);
  const heads = useRef<THREE.InstancedMesh>(null);
  const lenses = useRef<THREE.InstancedMesh>(null);
  const pools = useRef<THREE.InstancedMesh>(null);
  const cones = useRef<THREE.InstancedMesh>(null);
  // Sodium lamps: a deep orange, as most of Dhaka's still are.
  const glow = useMemo(() => glowTexture("#ffb15a"), []);
  const pool = useMemo(() => glowTexture("#ffa44a"), []);
  const beam = useMemo(() => beamTexture(), []);
  // Where each lamp's light comes from: the end of its arm, over the road.
  const heads3 = useMemo(() => spots.map((s) => ({ x: s.x - s.nx * 2.05, z: s.z - s.nz * 2.05 })), [spots]);
  const glowPositions = useMemo(() => new Float32Array(heads3.flatMap((h) => [h.x, 7.6, h.z])), [heads3]);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const turn = new THREE.Quaternion();
    const one = new THREE.Vector3(1, 1, 1);
    const p = new THREE.Vector3();
    const lie = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);
    const down = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
    spots.forEach((s, i) => {
      // Local +x points from the pole out over the road.
      turn.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(s.nz, -s.nx));
      const out = (d: number, y: number) => p.set(s.x - s.nx * d, y, s.z - s.nz * d);
      poles.current?.setMatrixAt(i, m.compose(out(0, 4), turn, one));
      arms.current?.setMatrixAt(i, m.compose(out(1.0, 7.85), q.copy(turn).multiply(lie), one));
      heads.current?.setMatrixAt(i, m.compose(out(2.05, 7.78), turn, one));
      lenses.current?.setMatrixAt(i, m.compose(out(2.05, 7.69), q.copy(turn).multiply(down), one));
      pools.current?.setMatrixAt(i, m.compose(out(2.6, 0.03), flat, one));
      cones.current?.setMatrixAt(i, m.compose(out(2.2, 3.8), turn, one));
    });
    for (const r of [poles, arms, heads, lenses, pools, cones]) if (r.current) r.current.instanceMatrix.needsUpdate = true;
  }, [spots]);
  return (
    <group>
      <instancedMesh ref={poles} args={[undefined, undefined, spots.length]}>
        <cylinderGeometry args={[0.07, 0.13, 8, 8]} />
        <meshStandardMaterial color="#6c6f73" roughness={0.7} metalness={0.3} />
      </instancedMesh>
      <instancedMesh ref={arms} args={[undefined, undefined, spots.length]}>
        <cylinderGeometry args={[0.04, 0.05, 2.1, 6]} />
        <meshStandardMaterial color="#6c6f73" roughness={0.7} metalness={0.3} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[undefined, undefined, spots.length]}>
        <boxGeometry args={[0.75, 0.16, 0.34]} />
        <meshStandardMaterial color="#3a3d42" roughness={0.6} metalness={0.4} />
      </instancedMesh>
      <instancedMesh ref={lenses} args={[undefined, undefined, spots.length]}>
        <planeGeometry args={[0.62, 0.26]} />
        <meshBasicMaterial color={[3.6, 2.2, 0.9]} toneMapped={false} />
      </instancedMesh>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[glowPositions, 3]} />
        </bufferGeometry>
        <pointsMaterial map={glow} size={4.2} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
      {/* The pools of light on the road under the lamp heads. */}
      <instancedMesh ref={pools} args={[undefined, undefined, spots.length]} renderOrder={1}>
        <planeGeometry args={[13, 13]} />
        <meshBasicMaterial map={pool} transparent opacity={0.26} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </instancedMesh>
      {beams && <Dust heads={heads3} />}
      {beams && (
        <instancedMesh ref={cones} args={[undefined, undefined, spots.length]} renderOrder={2}>
          <cylinderGeometry args={[0.3, 3.2, 7.6, 20, 1, true]} />
          <meshBasicMaterial map={beam} color="#ffb766" transparent opacity={0.07} depthWrite={false} side={THREE.DoubleSide} forceSinglePass blending={THREE.AdditiveBlending} toneMapped={false} />
        </instancedMesh>
      )}
    </group>
  );
}

/** Dust hanging in the lamp light, drifting slowly: Dhaka's air is never quite clear. */
function Dust({ heads }: { heads: { x: number; z: number }[] }) {
  const per = 20;
  const ref = useRef<THREE.Points>(null);
  const glow = useMemo(() => glowTexture("#ffe2b0"), []);
  const seeds = useMemo(() => {
    const rand = seeded(57);
    return heads.flatMap((h) =>
      Array.from({ length: per }, () => ({ x: h.x, z: h.z, a: rand() * Math.PI * 2, r: Math.sqrt(rand()) * 2.4, y: 0.6 + rand() * 6.4, s: 0.2 + rand() * 0.5 })),
    );
  }, [heads]);
  const initial = useMemo(() => new Float32Array(seeds.length * 3), [seeds]);
  useFrame(({ clock }) => {
    const attr = ref.current?.geometry.attributes.position;
    if (!attr) return;
    const pos = attr.array as Float32Array;
    const t = clock.elapsedTime;
    seeds.forEach((d, i) => {
      const a = d.a + t * 0.05 * d.s;
      // Wider lower down, like the cone of light itself.
      const spread = d.r * (0.35 + (7.4 - d.y) / 7.4);
      pos[i * 3] = d.x + Math.cos(a) * spread;
      pos[i * 3 + 1] = d.y + Math.sin(t * 0.3 * d.s + i) * 0.25;
      pos[i * 3 + 2] = d.z + Math.sin(a) * spread;
    });
    attr.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[initial, 3]} />
      </bufferGeometry>
      <pointsMaterial map={glow} size={0.09} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
    </points>
  );
}

/** Light in the air: strong at the top of the cone, fading toward the ground. */
function beamTexture() {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 128;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(1, "rgba(255,255,255,0.05)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Trees round the park, instanced. */
function Trees() {
  const spots = TREE_SPOTS;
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

/** The two lanes: keep left, as in Bangladesh, at a Dhaka evening crawl. */
const LANES = [
  { offset: -2.7, speed: 0.0125 },
  { offset: 2.7, speed: 0.0105 },
];

/** Where each vehicle is this frame, as circles along its length, so the rickshaw bumps into them. */
const TRAFFIC_BODIES: { x: number; z: number; r: number }[] = [];

/** What each sounds like: its horns (Dhaka's buses and trucks love their musical horns) and its engine. */
const HORN: Record<(typeof FLEET)[number]["kind"], HornKind[]> = {
  cng: ["bulb"],
  corolla: ["car"],
  hiace: ["car"],
  lorry: ["truck", "musical"],
  truck: ["musical", "truck"],
  rickshaw: [],
  bus: ["bus", "musical", "bus"],
  bike: ["bike"],
  cycle: [],
};
const ENGINE: Partial<Record<(typeof FLEET)[number]["kind"], EngineKind>> = {
  cng: "cng",
  corolla: "car",
  hiace: "car",
  lorry: "diesel",
  truck: "diesel",
  bus: "diesel",
  bike: "bike",
};
const heard: Heard[] = [];

/** How far from the middle of the road each kind keeps: rickshaws by the kerb, motorbikes squeezing
 * past on the inside, everything else in the lane. */
const KEEP: Partial<Record<(typeof FLEET)[number]["kind"], number>> = { rickshaw: 1.6, bike: 0.45, cycle: 1.45 };
/** Pedalled, not driven: they keep to the kerb, and motor traffic goes round them. */
const PEDALLED = new Set<string>(["rickshaw", "cycle"]);

const MIRROR: [number, number, number] = [-1, 1, 1];
/** Vehicles with someone at the wheel (a rickshaw's puller is part of it; the TATA's cab is opaque). */
const CREWED: Partial<Record<(typeof FLEET)[number]["kind"], true>> = { cng: true, corolla: true, hiace: true, lorry: true, bus: true, bike: true };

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

/** Dhaka traffic doing laps of the ring. Each vehicle slows behind the one ahead, and behind the
 * rickshaw, and honks at it, the way Dhaka traffic does. */
function Traffic({ fleet }: { fleet: typeof FLEET }) {
  const path = useMemo(() => ringPath(2), []);
  const total = path.length * 2;
  const cars = useRef<(THREE.Group | null)[]>([]);
  // The people in each vehicle: only drawn near the rickshaw (far off, they are a few pixels).
  const crews = useRef<(THREE.Group | null)[]>([]);
  const sim = useRef(fleet.map((v) => ({ u: v.start, pace: 1, honked: -99 })));
  // Every vehicle's engine, gathered and passed to the sound a few times a second.
  const engines = useRef({ frame: 0 });
  useFrame(({ clock, camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = clock.elapsedTime;
    const s = sim.current;
    const started = getUi().started;
    const e = engines.current;
    e.frame = (e.frame + 1) % 3;
    heard.length = 0;
    TRAFFIC_BODIES.length = 0;
    fleet.forEach((v, i) => {
      const g = cars.current[i];
      if (!g) return;
      const lane = LANES[v.lane];
      const dir = lane.offset > 0 ? -1 : 1;
      const size = KIND_SIZE[v.kind];
      // Room to the next vehicle ahead in this lane: only those in its way count (rickshaws keep to
      // the kerb and motor traffic passes them; motorbikes squeeze past cars, but not lorries).
      let gap = Infinity;
      const keep = KEEP[v.kind] ?? 1;
      fleet.forEach((w, j) => {
        if (j === i || w.lane !== v.lane || PEDALLED.has(w.kind) !== PEDALLED.has(v.kind)) return;
        const apart = Math.abs((KEEP[w.kind] ?? 1) - keep) * Math.abs(lane.offset);
        if (apart > (size.w + KIND_SIZE[w.kind].w) / 2 - 0.1) return;
        const du = (((dir * (s[j].u - s[i].u)) % 1) + 1) % 1;
        gap = Math.min(gap, du * total - (size.l + KIND_SIZE[w.kind].l) / 2);
      });
      const f = s[i].u * path.length;
      const a = path[Math.floor(f) % path.length];
      const b = path[(Math.floor(f) + 1) % path.length];
      const k = f - Math.floor(f);
      const x = a.x + (b.x - a.x) * k;
      const z = a.z + (b.z - a.z) * k;
      const heading = Math.atan2(b.x - a.x, b.z - a.z) + (dir < 0 ? Math.PI : 0);
      // Keep to a lane: step sideways from the middle of the road.
      const offset = lane.offset * keep;
      const px = x + Math.cos(heading) * offset * dir;
      const pz = z - Math.sin(heading) * offset * dir;
      // Is the rickshaw in the way?
      const dx = rider.x - px;
      const dz = rider.z - pz;
      const along = dx * Math.sin(heading) + dz * Math.cos(heading);
      const across = dx * Math.cos(heading) - dz * Math.sin(heading);
      const riderGap = along > 0 && Math.abs(across) < Math.max(1.3, size.w / 2 + 1.3) ? along - size.l / 2 - 1.5 : Infinity;
      const room = Math.min(gap, riderGap);
      let want = room < 1.2 ? 0 : room < 9 ? (room - 1.2) / 7.8 : 1;
      // Everyone slows for a speed breaker, and crawls over it.
      for (const b of BREAKERS) {
        const ahead = (b.x - px) * Math.sin(heading) + (b.z - pz) * Math.cos(heading);
        const side = Math.abs((b.x - px) * Math.cos(heading) - (b.z - pz) * Math.sin(heading));
        if (ahead > -size.l / 2 && ahead < 12 && side < 7) want = Math.min(want, 0.3 + Math.max(0, ahead) / 12 * 0.5);
      }
      s[i].pace += (want - s[i].pace) * Math.min(1, dt * (want < s[i].pace ? 5 : 1.1));
      // Honking at the rickshaw in the way; and, being Dhaka, honking anyway every so often.
      const close = Math.hypot(dx, dz) < 70;
      const atRider = riderGap < 7 && t - s[i].honked > 4.5;
      if (started && close && (atRider || (t - s[i].honked > 3 && Math.random() < dt / 15))) {
        s[i].honked = t;
        const kinds = HORN[v.kind];
        if (PEDALLED.has(v.kind)) bellAt(px, pz);
        else hornAt(kinds[Math.floor(Math.random() * kinds.length)], px, pz);
      }
      const engine = ENGINE[v.kind];
      if (engine && e.frame === 0) heard.push({ id: i, kind: engine, x: px, z: pz, pace: s[i].pace * Math.min(1, v.pace ?? 1) });
      s[i].u = (((s[i].u + dir * lane.speed * (v.pace ?? 1) * s[i].pace * dt) % 1) + 1) % 1;
      g.position.set(px, 0, pz);
      g.rotation.y = heading;
      const crew = crews.current[i];
      if (crew) crew.visible = Math.hypot(camera.position.x - px, camera.position.z - pz) < (isPhone() ? 42 : 65);
      const n = Math.max(1, Math.round(size.l / size.w));
      for (let j = 0; j < n; j++) {
        const at = ((j + 0.5) / n - 0.5) * (size.l - size.w * 0.6);
        TRAFFIC_BODIES.push({ x: px + Math.sin(heading) * at, z: pz + Math.cos(heading) * at, r: size.w / 2 });
      }
    });
    if (e.frame === 0) setVehicles(started ? heard : []);
  });
  return (
    <group>
      {fleet.map((v, i) => (
        <group key={i} ref={(el) => void (cars.current[i] = el)} name={`traffic-${v.kind}`}>
          {/* The Corolla model is left-hand drive: mirrored, its wheel is on the right. */}
          <group scale={v.kind === "corolla" ? MIRROR : undefined}>
            <Suspense fallback={<BoxCng />}>
              <VehicleBody kind={v.kind} paint={v.paint} livery={v.livery} />
            </Suspense>
            {v.kind in CREWED && (
              <group ref={(el) => void (crews.current[i] = el)}>
                <Suspense fallback={null}>
                  <Crew kind={v.kind as CrewKind} seed={i} />
                </Suspense>
              </group>
            )}
          </group>
          <LightPool x={0} z={KIND_SIZE[v.kind].l / 2 + 3.5} size={8} colour="#fff1c2" opacity={0.32} />
        </group>
      ))}
    </group>
  );
}

/** Rain thickens the night: the fog closes in and turns a little blue. */
function Weather() {
  const wet = useRef(0);
  useFrame(({ scene }, dt) => {
    wet.current += ((getUi().rain ? 1 : 0) - wet.current) * Math.min(1, dt * 0.35);
    const fog = scene.fog as THREE.Fog | null;
    if (!fog) return;
    fog.near = 38 - 20 * wet.current;
    fog.far = 215 - 90 * wet.current;
    fog.color.lerpColors(NIGHT_FOG, RAIN_FOG, wet.current);
  });
  return null;
}

// Dhaka's night air: haze lit dull orange-brown by the lamps; greyer in the rain.
const NIGHT_FOG = new THREE.Color("#211a16");
const RAIN_FOG = new THREE.Color("#1a1b1d");

// The rickshaw collides as three circles along its length: front wheel, middle and back.
const PROBES = [0.85, 0, -0.85];

/** Riding: input, a little physics, collisions, arriving at places, and the camera. */
function Controller({ events, wide }: { events: SceneEvents; wide: boolean }) {
  // Auto-riding: how long it has been stuck, and how long it is backing out.
  const unstick = useRef({ slow: 0, reverse: 0, side: 1, stopping: false });
  // The handlebar's eased position, where the camera is pointing, and when the last knock sounded.
  const drive = useRef({ steer: 0, yaw: Number.NaN, thudAt: 0, sound: 0 });
  const look = useMemo(() => new THREE.Vector3(), []);
  const crane = useMemo(() => ({ pos: new THREE.Vector3(), look: new THREE.Vector3(), follow: new THREE.Vector3() }), []);
  // Stopped at a place, the camera eases round to face it: how far (0 to 1), and for how long the
  // rickshaw has been standing still.
  const framing = useRef({ amount: 0, still: 0, x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0 });

  useFrame(({ camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const ui = getUi();
    const k = input.keys;
    const manualThrottle =
      (k.has("ArrowUp") || k.has("KeyW") ? 1 : 0) - (k.has("ArrowDown") || k.has("KeyS") ? 1 : 0) + input.stick.y;
    const manualSteer =
      (k.has("ArrowLeft") || k.has("KeyA") ? 1 : 0) - (k.has("ArrowRight") || k.has("KeyD") ? 1 : 0) - input.stick.x;
    // Riding is never blocked: a story can be open while you ride, and closes when you ride away.
    let throttle = ui.started ? THREE.MathUtils.clamp(manualThrottle, -1, 1) : 0;
    let steer = ui.started ? THREE.MathUtils.clamp(manualSteer, -1, 1) : 0;

    // While someone is talking, climbing on or paying, the rickshaw waits for them.
    const tp = ui.trip?.phase;
    const waiting = ui.dialog !== null || tp === "talking" || tp === "boarding" || tp === "arriving";
    if (waiting) {
      throttle = 0;
      steer = 0;
      rider.route = [];
      rider.speed *= Math.exp(-dt * 6);
      if (Math.abs(rider.speed) < 0.05) rider.speed = 0;
    }
    const manual = throttle !== 0 || steer !== 0;
    if (manual) rider.route = [];
    if (!rider.route.length) {
      // Arrived by itself: brake to a stop (unless someone takes the handlebars).
      const stopping = unstick.current.stopping && !manual && Math.abs(rider.speed) > 0.3;
      unstick.current = { slow: 0, reverse: 0, side: 1, stopping };
      if (stopping) throttle = -Math.sign(rider.speed);
    }
    const braking = unstick.current.stopping && !rider.route.length;
    if (rider.route.length && ui.started) {
      const next = rider.route[0];
      const dx = next.x - rider.x;
      const dz = next.z - rider.z;
      const dist = Math.hypot(dx, dz);
      if (dist < (rider.route.length > 1 ? 4.5 : 2.5)) rider.route.shift();
      if (!rider.route.length) unstick.current.stopping = true;
      const want = Math.atan2(dx, dz);
      const diff = Math.atan2(Math.sin(want - rider.heading), Math.cos(want - rider.heading));
      steer = THREE.MathUtils.clamp(diff * 2.2, -1, 1);
      // A speed to aim for: slow for sharp turns, slowing down to arrive; brake if above it.
      let aim = Math.abs(diff) > 1.2 ? 2.5 : Math.abs(diff) > 0.5 ? 5 : 10;
      if (rider.route.length <= 1) aim = Math.min(aim, 1.5 + dist * 0.7);
      throttle = rider.speed > aim + 0.8 ? -0.8 : rider.speed < aim ? 1 : 0.25;
      // Look ahead: steer round anything solid in the way (lamp posts, props, people, traffic).
      // In the final few metres only people and traffic count, so the goal itself is never avoided.
      const fx = Math.sin(rider.heading);
      const fz = Math.cos(rider.heading);
      const px = rider.x + fx * 2.2;
      const pz = rider.z + fz * 2.2;
      const arriving = rider.route.length <= 1 && dist < 7;
      for (const list of arriving ? [TRAFFIC_BODIES, PEOPLE_BODIES] : [SOLIDS, TRAFFIC_BODIES, PEOPLE_BODIES]) {
        const r = pushOut(px, pz, 0.9, list);
        if (!r.hit) continue;
        // Which side the obstacle pushes toward: turn that way.
        const side = fx * (r.z - pz) - fz * (r.x - px);
        steer = THREE.MathUtils.clamp(steer + (side > 0 ? -1.2 : 1.2), -1, 1);
        throttle = Math.min(throttle, 0.6);
      }
      // Stuck anyway: back out with the wheel turned, then try again.
      const u = unstick.current;
      if (u.reverse > 0) {
        u.reverse -= dt;
        throttle = -1;
        steer = u.side;
      } else if (Math.abs(rider.speed) < 0.6) {
        u.slow += dt;
        if (u.slow > 1.1) {
          u.slow = 0;
          u.reverse = 0.8;
          u.side = -Math.sign(diff || 1);
        }
      } else u.slow = 0;
    }

    // The handlebar turns smoothly: keys are all or nothing, hands are not.
    const d = drive.current;
    d.steer += (steer - d.steer) * Math.min(1, dt * (Math.abs(steer) > Math.abs(d.steer) ? 7 : 10));
    // Pedalling: strong from a standstill, fading towards top speed (about 30 km/h). The brake is
    // stronger. Let go and it rolls on for a while.
    const max = 10.5;
    const v = rider.speed;
    let accel = 0;
    if (throttle > 0) accel = v < -0.2 ? 9 * throttle : throttle * 6 * (1 - Math.min(1, v / max) ** 2);
    else if (throttle < 0) accel = v > 0.2 ? 9 * throttle : throttle * 3 * (1 - Math.min(1, -v / 3) ** 2);
    const drag = Math.min(Math.abs(v) / dt, throttle === 0 ? 0.6 + Math.abs(v) * 0.22 : 0.25 + Math.abs(v) * 0.07);
    rider.speed = THREE.MathUtils.clamp(v + (accel - Math.sign(v) * drag) * dt, -3, max);
    // Braking to a stop never rolls it backwards.
    if (braking && rider.speed * v < 0) rider.speed = 0;
    if (Math.abs(rider.speed) < 0.03 && throttle === 0) rider.speed = 0;
    rider.pitch += (THREE.MathUtils.clamp(accel / 9, -1, 1) - rider.pitch) * Math.min(1, dt * 4);
    // It turns like a tricycle: about its back axle, the front wheel turning less at speed.
    const wheel = d.steer * THREE.MathUtils.lerp(0.75, 0.22, Math.min(1, Math.abs(rider.speed) / max));
    rider.heading += ((rider.speed * Math.tan(wheel)) / 1.6) * dt;
    rider.lean = THREE.MathUtils.lerp(rider.lean, d.steer * Math.min(1, Math.abs(rider.speed) / 6), 0.15);

    const wantX = rider.x + Math.sin(rider.heading) * rider.speed * dt;
    const wantZ = rider.z + Math.cos(rider.heading) * rider.speed * dt;
    let nx = wantX;
    let nz = wantZ;
    let hit = false;
    for (const off of PROBES) {
      const fx = Math.sin(rider.heading) * off;
      const fz = Math.cos(rider.heading) * off;
      for (const list of [SOLIDS, TRAFFIC_BODIES, PEOPLE_BODIES]) {
        const r = pushOut(nx + fx, nz + fz, 0.62, list);
        if (r.hit) {
          nx = r.x - fx;
          nz = r.z - fz;
          hit = true;
        }
      }
    }
    if (hit) {
      // How head-on it was: 0 for a scrape along a wall, 1 for straight into it.
      const px = nx - wantX;
      const pz = nz - wantZ;
      const pl = Math.hypot(px, pz);
      const dir = Math.sign(rider.speed) || 1;
      const head = pl > 1e-6 ? (-(Math.sin(rider.heading) * px + Math.cos(rider.heading) * pz) / pl) * dir : 0;
      const hard = Math.abs(rider.speed);
      if (head > 0.55 && hard > 2.5) {
        // A real knock: it bounces back a little, with a thud and a shake.
        rider.speed = -rider.speed * 0.22;
        rider.bump = Math.min(1, hard / 9);
        const now = performance.now() / 1000;
        if (now - d.thudAt > 0.4) {
          thud(hard / 9);
          d.thudAt = now;
        }
      } else {
        // A scrape slows it, more the more head-on, and it slides along; pinned against
        // something, its speed is only what it really moves (so the autopilot sees it is stuck).
        rider.speed *= Math.exp(-dt * (0.6 + 6 * Math.max(0, head)));
        const moved = Math.hypot(nx - rider.x, nz - rider.z) / dt;
        rider.speed = Math.sign(rider.speed) * Math.min(Math.abs(rider.speed), moved);
      }
    }
    rider.bump = Math.max(0, rider.bump - dt * 2.5);
    // The rickshaw's chain, and voices when passing the busier shops.
    d.sound = (d.sound + 1) % 8;
    if (d.sound === 0 && ui.started) {
      setChain(rider.speed);
      let busy = 0;
      let at: (typeof PLACES)[number] | null = null;
      for (const p of PLACES) {
        if (p.kind === "pond" || p.kind === "tree") continue;
        const k = 1 - Math.hypot(rider.x - p.anchor.x, rider.z - p.anchor.z) / 22;
        if (k > busy) {
          busy = k;
          at = p;
        }
      }
      if (at) setMurmurAt(at.x + Math.sin(at.facing) * (at.d / 2 + 2), at.z + Math.cos(at.facing) * (at.d / 2 + 2), busy);
      else setMurmurAt(0, 0, 0);
      // The street's own sound: full on the road and by the shops, softer deep in the park.
      setStreetNear(1 - Math.max(0, -roadOffset(rider.x, rider.z) - RING.width / 2) / 20);
      // At the tea stall, someone is always stirring a glass of cha.
      if (at?.kind === "stall" && busy > 0.2 && Math.random() < 0.02) clinkAt(at.x + 1.5, at.z + Math.cos(at.facing) * (at.d / 2 + 1.2));
    }
    nx = THREE.MathUtils.clamp(nx, -BOUNDS.x, BOUNDS.x);
    nz = THREE.MathUtils.clamp(nz, -BOUNDS.z, BOUNDS.z);
    rider.distance += Math.hypot(nx - rider.x, nz - rider.z);
    // Up or down a kerb, or over a speed breaker: a jolt, harder the faster.
    const before = roadOffset(rider.x, rider.z);
    const after = roadOffset(nx, nz);
    let jolt = 0;
    if (Math.abs(before) <= RING.width / 2 !== Math.abs(after) <= RING.width / 2) jolt = 0.25 + Math.abs(rider.speed) / 14;
    for (const b of BREAKERS) {
      const a0 = (rider.x - b.x) * b.dx + (rider.z - b.z) * b.dz;
      const a1 = (nx - b.x) * b.dx + (nz - b.z) * b.dz;
      const across = Math.abs((nx - b.x) * b.dz - (nz - b.z) * b.dx);
      if (Math.sign(a0) !== Math.sign(a1) && across < RING.width / 2) jolt = Math.max(jolt, 0.2 + Math.abs(rider.speed) / 8);
    }
    if (jolt > 0) {
      rider.bump = Math.max(rider.bump, Math.min(1, jolt));
      const now = performance.now() / 1000;
      if (now - d.thudAt > 0.3) {
        thud(Math.min(1, jolt) * 0.6);
        d.thudAt = now;
      }
    }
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
    // Nothing opens by itself: being near shows a prompt; the story opens on E or a tap.
    if (near !== ui.near) setUi(ui.open && ui.open !== near ? { near, open: null } : { near });
    if (near && ui.started && markFound(near)) events.found(near);

    if (photo.on) {
      camera.position.set(photo.x, photo.y, photo.z);
      camera.lookAt(photo.lx, photo.ly, photo.lz);
      return;
    }
    // Camera: behind and above (higher and further on narrow screens), swinging round after the
    // rickshaw a little late, and pulling back and widening as it speeds up.
    if (Number.isNaN(d.yaw)) d.yaw = rider.heading;
    d.yaw += Math.atan2(Math.sin(rider.heading - d.yaw), Math.cos(rider.heading - d.yaw)) * Math.min(1, dt * 3.2);
    const fx = Math.sin(d.yaw);
    const fz = Math.cos(d.yaw);
    const sp = Math.abs(rider.speed);
    const back = (wide ? 10 : 13) + sp * 0.16;
    let up = (wide ? 5.2 : 7) + sp * 0.05;
    let cx = rider.x - fx * back;
    let cz = rider.z - fz * back;
    look.set(rider.x + Math.sin(rider.heading) * 5, 1.4, rider.z + Math.cos(rider.heading) * 5);
    const cam = camera as THREE.PerspectiveCamera;
    const fov = (wide ? 55 : 62) + sp * 0.55;
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov += (fov - cam.fov) * Math.min(1, dt * 3);
      cam.updateProjectionMatrix();
    }

    // Standing still at a shop, the view swings round to its front (and, with the story open
    // beside it, keeps the shop clear of the panel). Any key brings it straight back.
    const f = framing.current;
    const place = near ? PLACES.find((p) => p.slug === near) : undefined;
    const still = throttle === 0 && steer === 0 && Math.abs(rider.speed) < 0.4 && ui.started;
    f.still = still ? f.still + dt : 0;
    const want = place && place.kind !== "pond" && place.kind !== "tree" && (f.still > 0.7 || (ui.open === place.slug && Math.abs(rider.speed) < 1)) ? 1 : 0;
    if (place && want) {
      const nx = Math.sin(place.facing);
      const nz = Math.cos(place.facing);
      const tx = Math.cos(place.facing);
      const tz = -Math.sin(place.facing);
      const front = { x: place.x + nx * (place.d / 2), z: place.z + nz * (place.d / 2) };
      // Stand on the rickshaw's side of the shop, a little along the street.
      const side = (rider.x - front.x) * tx + (rider.z - front.z) * tz > 0 ? 1 : -1;
      // With the story open the camera comes in closer: beside the panel on a wide screen, the shop
      // kept high in the picture above the sheet on a narrow one.
      const open = ui.open === place.slug;
      const shift = open && wide ? 2.6 : 0;
      const away = open ? 8.5 : 12.5;
      f.x = front.x + nx * away + tx * side * 2;
      f.z = front.z + nz * away + tz * side * 2;
      f.y = open ? 2.7 : 3.4;
      f.lx = front.x + nx * 2 + tx * shift;
      f.ly = open && !wide ? 0.6 : 2.2;
      f.lz = front.z + nz * 2 + tz * shift;
    }
    f.amount += (want - f.amount) * (1 - Math.exp(-dt * (want ? 1.4 : 5)));
    if (f.amount > 0.001) {
      const e = f.amount * f.amount * (3 - 2 * f.amount);
      cx += (f.x - cx) * e;
      cz += (f.z - cz) * e;
      up += (f.y - up) * e;
      look.set(look.x + (f.lx - look.x) * e, look.y + (f.ly - look.y) * e, look.z + (f.lz - look.z) * e);
    }
    // The opening shot: from high over the street, swooping down behind the rickshaw.
    const since = rider.startedAt === NOT_STARTED ? 0 : performance.now() / 1000 - rider.startedAt;
    const intro = Math.min(1, since / 2.8);
    if (intro < 1) {
      const e = 1 - (1 - intro) ** 3;
      crane.pos.set(rider.x - fx * 24 + fz * 20, 26, rider.z - fz * 24 - fx * 20);
      crane.look.set(rider.x + fx * 18, 0, rider.z + fz * 18);
      camera.position.lerpVectors(crane.pos, crane.follow.set(cx, up, cz), e);
      camera.lookAt(crane.look.lerp(look, e));
      return;
    }
    const ease = 1 - Math.exp(-dt * 3);
    camera.position.x += (cx - camera.position.x) * ease;
    camera.position.y += (up - camera.position.y) * ease;
    camera.position.z += (cz - camera.position.z) * ease;
    camera.lookAt(look);
    if (rider.bump > 0) {
      const k = rider.bump * rider.bump * 0.12;
      camera.position.x += (Math.random() - 0.5) * k;
      camera.position.y += (Math.random() - 0.5) * k;
    }
  });
  return null;
}

/** Light that glows past its edges, filmic colour and darker corners, by device: ambient occlusion
 * (soft shadow where things meet) on strong ones, bloom on most, nothing extra on weak ones. */
function Effects() {
  const tier = useTier();
  const s = settingsFor(tier);
  // N8AO looks for see-through materials by walking the whole scene every frame and then draws
  // them in a pass of their own. Here those are glows, light pools and glass, which need no
  // shading from ambient occlusion, so it is switched off (which also stops the walking).
  const ao = useRef<{ configuration: { transparencyAware: boolean } } | null>(null);
  useEffect(() => {
    if (ao.current) ao.current.configuration.transparencyAware = false;
  });
  if (!s.bloom) return null;
  if (s.ao) {
    return (
      <EffectComposer multisampling={s.msaa}>
        <N8AO ref={ao as never} halfRes aoRadius={1.6} intensity={2.4} distanceFalloff={0.8} />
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

/** Hold the frame rate: every second, draw fewer pixels if it is low, a few more if there is room
 * (slowly, so the picture does not pulse). If the lowest resolution is still too slow, drop a tier. */
function PerfWatch() {
  const setDpr = useThree((st) => st.setDpr);
  const acc = useRef({ frames: 0, time: 0, warm: 0, good: 0, scale: 1 });
  useFrame((_, dt) => {
    const a = acc.current;
    if (dt > 0.25) {
      // A tab switch or a hitch, not the steady frame rate.
      a.frames = 0;
      a.time = 0;
      return;
    }
    a.warm += dt;
    if (a.warm < 3) return;
    a.frames += 1;
    a.time += dt;
    if (a.time < 1) return;
    const fps = a.frames / a.time;
    a.frames = 0;
    a.time = 0;
    const max = Math.min(window.devicePixelRatio, settingsFor(getTier()).dpr);
    if (fps < 50) {
      a.good = 0;
      if (a.scale > 0.7) a.scale = Math.max(0.7, a.scale - (fps < 35 ? 0.15 : 0.08));
      else if (fps < 40 && stepDown()) {
        a.scale = 1;
        a.warm = 0;
      }
    } else if (fps > 57) {
      a.good += 1;
      if (a.good >= 3 && a.scale < 1) a.scale = Math.min(1, a.scale + 0.05);
    }
    setDpr(Math.max(0.6, max * a.scale));
  });
  return null;
}

/** Which vehicles drive, by device: everything on strong ones; fewer on others (no rickshaws in the
 * traffic: each pedalling puller is costly to pose; one bus; no lorries on weak ones). */
const RANK: Record<Tier, number> = { low: 0, mid: 1, high: 2 };
function fleetFor(tier: Tier) {
  return FLEET.filter((v) => RANK[v.min] <= RANK[tier]);
}

/** The city beyond the shops: Dhaka's blocks of flats, five to nine floors mostly, a few taller,
 * crowded close, in their faded colours, every window under a sunshade and behind a grille, lit
 * by tube lights or dark; water tanks on the roofs and a lit billboard here and there. Instanced,
 * one draw call for the blocks; the haze swallows the far ones. */
function Skyline() {
  const blocks = useMemo(() => {
    const rand = seeded(5);
    const out: { x: number; z: number; w: number; d: number; h: number; turn: number; colour: THREE.Color }[] = [];
    for (let i = 0; i < 120; i++) {
      const a = rand() * Math.PI * 2;
      const r = 1.12 + rand() * 0.7;
      const x = Math.cos(a) * (BOUNDS.x + 18) * r;
      const z = Math.sin(a) * (BOUNDS.z + 18) * r;
      // Floors: mostly five to nine, now and then a tower of twelve or more.
      const t = rand();
      const floors = t < 0.7 ? 5 + Math.floor(rand() * 5) : t < 0.94 ? 9 + Math.floor(rand() * 4) : 13 + Math.floor(rand() * 5);
      out.push({
        x,
        z,
        w: 3 * (3 + Math.floor(rand() * 4)),
        d: 3 * (3 + Math.floor(rand() * 4)),
        h: floors * 3.1,
        // Facing the ring, roughly.
        turn: -a + Math.PI / 2 + (rand() - 0.5) * 0.3,
        colour: new THREE.Color(CITY_COLOURS[Math.floor(rand() * CITY_COLOURS.length)]),
      });
    }
    return out;
  }, []);
  const ref = useRef<THREE.InstancedMesh>(null);
  const tanks = useRef<THREE.InstancedMesh>(null);
  const boards = useRef<THREE.InstancedMesh>(null);
  const textures = useMemo(() => cityBlockTextures(), []);
  const material = useMemo(() => {
    const m = new THREE.MeshStandardMaterial({ map: textures.map, emissiveMap: textures.emissive, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.85, roughness: 0.95 });
    m.onBeforeCompile = (shader) => {
      // Each face shows as many 12 m tiles as it is big (the boxes are scaled per block), from one
      // of four kinds of block; roofs are plain and dark.
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vCity;\nvarying float vKind;\nvarying float vRoof;")
        .replace(
          "#include <uv_vertex>",
          `#include <uv_vertex>
          {
            float lx = length(instanceMatrix[0].xyz);
            float ly = length(instanceMatrix[1].xyz);
            float lz = length(instanceMatrix[2].xyz);
            vec2 size = abs(normal.x) > 0.5 ? vec2(lz, ly) : abs(normal.z) > 0.5 ? vec2(lx, ly) : vec2(lx, lz);
            vCity = uv * size / vec2(12.0, 12.4);
            vKind = floor(fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * 4.0);
            vRoof = abs(normal.y) > 0.5 ? 1.0 : 0.0;
          }`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vCity;\nvarying float vKind;\nvarying float vRoof;")
        .replace(
          "#include <map_fragment>",
          // The kind is a whole number, but interpolated it can come out a hair under: round it.
          `float kind = floor(vKind + 0.5);
          vec2 cityUv = fract(vCity) * 0.5 + vec2(mod(kind, 2.0), floor(kind / 2.0)) * 0.5;
          // Sampled with the unbroken coordinates' gradients, so no seam shows where the tiles wrap.
          vec2 cityDx = dFdx(vCity * 0.5);
          vec2 cityDy = dFdy(vCity * 0.5);
          diffuseColor *= vRoof > 0.5 ? vec4(0.2, 0.19, 0.18, 1.0) : textureGrad(map, cityUv, cityDx, cityDy);`,
        )
        .replace("#include <emissivemap_fragment>", "totalEmissiveRadiance *= vRoof > 0.5 ? vec3(0.0) : textureGrad(emissiveMap, cityUv, cityDx, cityDy).rgb;");
    };
    m.customProgramCacheKey = () => "dhaka-city";
    return m;
  }, [textures]);
  const boardMaterial = useMemo(() => {
    const map = billboardTextures();
    return new THREE.MeshBasicMaterial({ map, toneMapped: false, color: new THREE.Color(0.85, 0.85, 0.85) });
  }, []);
  // Two or three tanks on each roof; a billboard on every eighth.
  const roofs = useMemo(() => {
    const rand = seeded(77);
    const out: { x: number; y: number; z: number; s: number }[] = [];
    const ads: { x: number; y: number; z: number; turn: number; ad: number }[] = [];
    blocks.forEach((b, i) => {
      const n = 1 + Math.floor(rand() * 3);
      for (let k = 0; k < n; k++) {
        const lx = (rand() - 0.5) * (b.w - 3);
        const lz = (rand() - 0.5) * (b.d - 3);
        out.push({ x: b.x + lx * Math.cos(b.turn) + lz * Math.sin(b.turn), y: b.h, z: b.z - lx * Math.sin(b.turn) + lz * Math.cos(b.turn), s: 0.8 + rand() * 0.5 });
      }
      if (i % 8 === 3) ads.push({ x: b.x, y: b.h + 2.4, z: b.z, turn: b.turn, ad: Math.floor(rand() * 4) });
    });
    return { tanks: out, ads };
  }, [blocks]);
  const boardGeometry = useMemo(() => {
    // One quad per billboard, each showing its ad from the atlas, facing the ring.
    const geos = roofs.ads.map((a) => {
      const g = new THREE.PlaneGeometry(9, 4.5);
      const uv = g.attributes.uv;
      const u0 = (a.ad % 2) * 0.5;
      const v0 = (1 - Math.floor(a.ad / 2)) * 0.5;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, u0 + uv.getX(i) * 0.5, v0 + uv.getY(i) * 0.5);
      g.rotateY(a.turn + Math.PI);
      g.translate(a.x, a.y, a.z);
      return g;
    });
    return geos.length ? mergeGeometries(geos) : new THREE.BufferGeometry();
  }, [roofs]);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    blocks.forEach((b, i) => {
      m.compose(new THREE.Vector3(b.x, b.h / 2, b.z), q.setFromAxisAngle(up, b.turn), new THREE.Vector3(b.w, b.h, b.d));
      ref.current?.setMatrixAt(i, m);
      ref.current?.setColorAt(i, b.colour);
    });
    roofs.tanks.forEach((t, i) => {
      m.compose(new THREE.Vector3(t.x, t.y + 0.6 * t.s, t.z), q.identity(), new THREE.Vector3(t.s, t.s, t.s));
      tanks.current?.setMatrixAt(i, m);
    });
    for (const r of [ref, tanks]) {
      if (!r.current) continue;
      r.current.instanceMatrix.needsUpdate = true;
      if (r.current.instanceColor) r.current.instanceColor.needsUpdate = true;
    }
  }, [blocks, roofs]);
  useEffect(
    () => () => {
      textures.map.dispose();
      textures.emissive.dispose();
      material.dispose();
      boardMaterial.map?.dispose();
      boardMaterial.dispose();
      boardGeometry.dispose();
    },
    [textures, material, boardMaterial, boardGeometry],
  );
  return (
    <Still>
      <instancedMesh ref={ref} args={[undefined, material, blocks.length]}>
        <boxGeometry args={[1, 1, 1]} />
      </instancedMesh>
      <instancedMesh ref={tanks} args={[undefined, undefined, roofs.tanks.length]}>
        <cylinderGeometry args={[0.65, 0.65, 1.2, 10]} />
        <meshStandardMaterial color="#1a1a1c" roughness={0.6} />
      </instancedMesh>
      <mesh ref={boards} geometry={boardGeometry} material={boardMaterial} />
    </Still>
  );
}

/** Faded Dhaka colours: off-white, cream, pale pink, pale green, pale blue, grey, brick, yellow. */
const CITY_COLOURS = ["#e2ddd2", "#d9c9a3", "#d6aea6", "#b9c6aa", "#aebdcb", "#a4a29b", "#a8664d", "#dccb86", "#e2ddd2", "#c9c3b8"];

/**
 * Dhaka's night sky: no stars, a lid of haze lit dull orange from below by the city's lamps,
 * darker overhead; the moon only a smudge of light through it.
 */
function Sky() {
  const dome = useMemo(() => {
    const g = new THREE.SphereGeometry(420, 32, 16);
    const pos = g.attributes.position;
    const colours = new Float32Array(pos.count * 3);
    const low = new THREE.Color("#4a3322");
    const mid = new THREE.Color("#231a17");
    const high = new THREE.Color("#0c0b0e");
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i) / 420;
      if (y < 0.12) c.lerpColors(low, mid, THREE.MathUtils.smoothstep(y, -0.05, 0.12));
      else c.lerpColors(mid, high, THREE.MathUtils.smoothstep(y, 0.12, 0.6));
      colours.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
    return g;
  }, []);
  const glow = useMemo(() => glowTexture("#e8d7bd"), []);
  return (
    <group>
      <mesh geometry={dome} renderOrder={-1}>
        <meshBasicMaterial vertexColors side={THREE.BackSide} fog={false} depthWrite={false} />
      </mesh>
      <sprite position={[140, 120, -230]} scale={[70, 70, 1]}>
        <spriteMaterial map={glow} transparent opacity={0.22} fog={false} depthWrite={false} blending={THREE.AdditiveBlending} />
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


/** The ears are where the camera is, facing where it looks. */
const facing = new THREE.Vector3();
function Listener() {
  useFrame(({ camera }) => {
    camera.getWorldDirection(facing);
    setListener(camera.position.x, camera.position.y, camera.position.z, facing.x, facing.y, facing.z);
  });
  return null;
}

/** A soft light that rides along, so the rickshaw and the road around it are never black. */
function RideLight() {
  const ref = useRef<THREE.PointLight>(null);
  useFrame(() => {
    ref.current?.position.set(rider.x - Math.sin(rider.heading) * 2.5, 4, rider.z - Math.cos(rider.heading) * 2.5);
  });
  return <pointLight ref={ref} intensity={30} distance={16} decay={1.5} color="#ffd9a8" />;
}


/** Plan a ride to a place: round the ring the short way, then up to the place. */
export function routeTo(slug: string) {
  const place = PLACES.find((p) => p.slug === slug);
  if (!place) return;
  const ring = ringPath(4);
  const nearest = (x: number, z: number) =>
    ring.reduce((best, p, i) => (Math.hypot(p.x - x, p.z - z) < Math.hypot(ring[best].x - x, ring[best].z - z) ? i : best), 0);
  // Shops: stop on the road at the kerb, not on the pavement among their chairs and customers.
  let goal = { x: place.x + Math.sin(place.facing) * (place.d / 2 + 6.6), z: place.z + Math.cos(place.facing) * (place.d / 2 + 6.6) };
  if (place.kind === "tree") goal = { x: place.x - 5, z: place.z };
  if (place.kind === "pond") {
    const edges = [
      { x: 0, z: POND.rz + 4 },
      { x: 0, z: -POND.rz - 4 },
      { x: POND.rx + 4, z: 0 },
      // Not from the west: Yggdrasil stands on that path.
    ];
    goal = edges.reduce((b, e) => (Math.hypot(e.x - rider.x, e.z - rider.z) < Math.hypot(b.x - rider.x, b.z - rider.z) ? e : b));
  }
  const from = nearest(rider.x, rider.z);
  const to = nearest(goal.x, goal.z);
  const n = ring.length;
  const forward = (to - from + n) % n;
  const step = forward <= n / 2 ? 1 : -1;
  const count = step === 1 ? forward : n - forward;
  // To a shop, leave the road two points (8 m) early, so the last stretch is a shallow diagonal to
  // the kerb and the rickshaw stops along the road, not facing the shop.
  const shop = place.kind !== "pond" && place.kind !== "tree";
  const end = shop && count > 2 ? (to - 2 * step + n) % n : to;
  const pts: { x: number; z: number }[] = [];
  for (let i = from; i !== end; i = (i + step + n) % n) pts.push(ring[i]);
  pts.push(ring[end], goal);
  rider.route = pts;
}


export default function Scene({ events, wide, onLoaded }: { events: SceneEvents; wide: boolean; onLoaded: () => void }) {
  useEffect(
    () => () => {
      view.toScreen = null;
    },
    [],
  );
  const start = initialTier();
  const set = settingsFor(start);
  const fleet = useMemo(() => fleetFor(start), [start]);
  return (
    <Canvas
      camera={{ fov: wide ? 55 : 62, near: 0.5, far: 700, position: [rider.x - 10, 26, rider.z] }}
      dpr={Math.min(typeof window === "undefined" ? 1 : window.devicePixelRatio, set.dpr)}
      gl={{ antialias: false, stencil: false, powerPreference: "high-performance" }}
      aria-hidden="true"
      onCreated={({ gl, camera, scene, get }) => {
        const p = new THREE.Vector3();
        view.toScreen = (x, y, z) => {
          const { camera: cam, size } = get();
          p.set(x, y, z).project(cam);
          if (p.z > 1) return null;
          return { x: ((p.x + 1) / 2) * size.width + size.left, y: ((1 - p.y) / 2) * size.height + size.top };
        };
        // Development aid (see Game.tsx): renderer, camera and scene for screenshot scripts.
        const w = window as unknown as { __photo?: Record<string, unknown> };
        if (w.__photo) Object.assign(w.__photo, { gl, camera, scene });
      }}
    >
      <color attach="background" args={["#0d0b0c"]} />
      <fog attach="fog" args={[NIGHT_FOG.getStyle(), 38, 215]} />
      <hemisphereLight args={["#6a5d66", "#1d1814", set.lights ? 0.85 : 1.05]} />
      <ambientLight intensity={0.18} />
      <NightReflections intensity={0.9} sky={moonlitReflections()} />
      <directionalLight position={[140, 110, -230]} intensity={0.4} color="#c4c0d8" />
      <Sky />
      <Suspense fallback={<Ground />}>
        <TexturedGround />
      </Suspense>
      <Lamps beams={set.lights} />
      <Trees />
      <Skyline />
      {PLACES.map((p, i) => (
        <PlaceView key={p.slug} place={p} index={i} />
      ))}
      <Suspense fallback={null}>
        <PolesAndWires />
      </Suspense>
      <Fireflies events={events} />
      <Traffic fleet={fleet} />
      {set.lights && <RideLight />}
      <Rickshaw />
      <Vendors />
      <Streetscape />
      <Festoons />
      <Road />
      <Suspense fallback={null}>
        <PassengerPerson />
        <Crowd />
      </Suspense>
      <Life />
      <Encounters />
      <TripDirector events={events} />
      <Rain drops={set.rain} />
      <Weather />
      <Controller events={events} wide={wide} />
      <Listener />
      <Effects />
      <PerfWatch />
      <Suspense fallback={null}>
        <FirstModelsLoaded onLoaded={onLoaded} />
      </Suspense>
    </Canvas>
  );
}
