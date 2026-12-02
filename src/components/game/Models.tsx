"use client";

/**
 * Real 3D models (from Sketchfab, CC-BY; see src/content/credits.ts), made web-sized by
 * scripts/optimize-models.mjs. Each one loads on its own; until it arrives, the simple shape
 * drawn in code stands in, so the street is usable straight away.
 */

import { useFrame, useLoader, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { type GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { BUS, BusBody } from "./Bus";
import { initialTier, isPhone, settingsFor, type Tier } from "./quality";
import { poleSpots } from "./solids";
import { glowTexture, shadowTexture } from "./textures";

export type ModelName =
  | "rickshaw"
  | "human"
  | "cng"
  | "corolla"
  | "hiace"
  | "lorry"
  | "truck"
  | "pulsar"
  | "pole"
  | "tank"
  | "boiler"
  | "chair"
  | "lpg"
  | "brasspot"
  | "enamelpot"
  | "tyre"
  | "stool"
  | "rickshaw-park"
  | "rickshaw-lo";

/** Lighter versions for low-end devices (scripts/optimize-models.mjs makes them). */
const LIGHT: Partial<Record<ModelName, string>> = {
  rickshaw: "rickshaw-lo",
  human: "human-lo",
  cng: "cng-lo",
  pole: "pole-lo",
  corolla: "corolla-lo",
};

const withMeshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

const urlOf = (name: ModelName) => `/models/${initialTier() === "low" ? (LIGHT[name] ?? name) : name}.glb`;

const simpler = new WeakMap<THREE.Material, THREE.Material>();
const prepared = new WeakSet<object>();

/** On weak devices, swap each model's physically based materials for Lambert ones: the same colours
 * and textures, far less lighting maths per pixel. Done once per model; copies share the result. */
/**
 * three.js draws a see-through, two-sided material twice a frame (back faces, then front) and
 * re-checks its shader both times. Drawn once it looks the same for glass, hair and glows.
 */
export function singlePass(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    for (const m of ([] as THREE.Material[]).concat(mesh.material)) {
      if (m.transparent && m.side === THREE.DoubleSide) m.forceSinglePass = true;
    }
  });
}

/**
 * The CNG model's windscreen (one mesh with its tail lights) is fully metallic, so at night it
 * mirrors the sky and shows as a white slab: it becomes tinted glass the driver shows through.
 */
function glassCng(root: THREE.Object3D) {
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    const m = mesh.material as THREE.MeshStandardMaterial;
    if (!mesh.isMesh || Array.isArray(m) || !/^back_light/.test(mesh.name) || m.userData.glass) return;
    m.userData.glass = true;
    m.color.set("#0b1014");
    if (m.isMeshStandardMaterial) {
      m.metalness = 0.3;
      m.roughness = 0.05;
    }
    m.transparent = true;
    m.opacity = 0.42;
    m.depthWrite = false;
    m.needsUpdate = true;
  });
}

function prepare(gltf: GLTF) {
  if (prepared.has(gltf)) return;
  prepared.add(gltf);
  singlePass(gltf.scene);
  if (!settingsFor(initialTier()).simpleMaterials) {
    glassCng(gltf.scene);
    return;
  }
  const swap = (m: THREE.Material) => {
    const s = m as THREE.MeshStandardMaterial;
    if (!s.isMeshStandardMaterial) return m;
    let l = simpler.get(s);
    if (!l) {
      l = new THREE.MeshLambertMaterial({
        name: s.name,
        map: s.map,
        color: s.color,
        emissive: s.emissive,
        emissiveMap: s.emissiveMap,
        emissiveIntensity: s.emissiveIntensity,
        alphaMap: s.alphaMap,
        transparent: s.transparent,
        opacity: s.opacity,
        alphaTest: s.alphaTest,
        side: s.side,
        vertexColors: s.vertexColors,
        forceSinglePass: s.forceSinglePass,
      });
      simpler.set(s, l);
    }
    return l;
  };
  gltf.scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  glassCng(gltf.scene);
}

export function useModel(name: ModelName): GLTF {
  const gltf = useLoader(GLTFLoader, urlOf(name), withMeshopt);
  prepare(gltf);
  return gltf;
}

/** The models seen in the first seconds: fetched as soon as the street's code arrives. */
const FIRST: ModelName[] = ["rickshaw", "human", "cng", "corolla"];

export function preloadFirstModels() {
  for (const name of FIRST) useLoader.preload(GLTFLoader, urlOf(name), withMeshopt);
}

/** Renders nothing; calls `onLoaded` once the first models have arrived. */
export function FirstModelsLoaded({ onLoaded }: { onLoaded: () => void }) {
  const models = useLoader(GLTFLoader, FIRST.map(urlOf), withMeshopt);
  models.forEach(prepare);
  const get = useThree((s) => s.get);
  useEffect(() => {
    // Build the shaders now, while the page still covers the street, instead of stuttering later.
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onLoaded();
    };
    const { gl, scene, camera } = get();
    gl.compileAsync(scene, camera).then(finish, finish);
    const late = setTimeout(finish, 4000);
    // People, shop fronts and props arrive after the first models: build their shaders too, in
    // the background, before the rickshaw gets to them.
    const again = [5000, 12000].map((ms) =>
      setTimeout(() => {
        const s = get();
        void s.gl.compileAsync(s.scene, s.camera).catch(() => {});
      }, ms),
    );
    return () => {
      clearTimeout(late);
      again.forEach(clearTimeout);
    };
  }, [get, onLoaded]);
  return null;
}

/** A copy of a model's scene that can be placed independently. */
function useCopy(name: ModelName) {
  const gltf = useModel(name);
  return useMemo(() => {
    const copy = cloneSkinned(gltf.scene);
    copy.traverse((o) => {
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.frustumCulled = false;
    });
    return copy;
  }, [gltf]);
}

/** A soft dark patch under something, so it sits on the road instead of floating. */
export function ContactShadow({ w, l, opacity = 0.75 }: { w: number; l: number; opacity?: number }) {
  const tex = useMemo(() => shadowTexture(), []);
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.035, 0]} renderOrder={1}>
      <planeGeometry args={[w, l]} />
      <meshBasicMaterial map={tex} transparent opacity={opacity} depthWrite={false} toneMapped={false} />
    </mesh>
  );
}

/** A model standing somewhere, unmoving. */
export function Placed({
  name,
  position,
  turn = 0,
  tilt = 0,
  shadow,
}: {
  name: ModelName;
  position: [number, number, number];
  turn?: number;
  /** Turn about the x axis, for laying something on its side (a tyre flat on the ground). */
  tilt?: number;
  shadow?: [number, number];
}) {
  const copy = useCopy(name);
  return (
    <group position={position} rotation={[tilt, turn, 0]}>
      <primitive object={copy} />
      {shadow && <ContactShadow w={shadow[0]} l={shadow[1]} />}
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// The rickshaw and its puller

const v1 = new THREE.Vector3();
const v2 = new THREE.Vector3();
const v3 = new THREE.Vector3();
const q1 = new THREE.Quaternion();
const q2 = new THREE.Quaternion();
const q3 = new THREE.Quaternion();

/** Turn `bone` so that `child` points at `target` (all in world space). */
export function aim(bone: THREE.Object3D, child: THREE.Object3D, target: THREE.Vector3) {
  bone.getWorldPosition(v1);
  child.getWorldPosition(v2);
  const from = v2.sub(v1).normalize();
  const to = v3.copy(target).sub(v1).normalize();
  q1.setFromUnitVectors(from, to);
  bone.getWorldQuaternion(q2);
  bone.parent?.getWorldQuaternion(q3);
  bone.quaternion.copy(q3.invert().multiply(q1.multiply(q2)));
  bone.updateMatrixWorld(true);
}

const ik = { a: new THREE.Vector3(), dir: new THREE.Vector3(), side: new THREE.Vector3(), joint: new THREE.Vector3() };

/** Two-bone reach (hip-knee-ankle, shoulder-elbow-wrist): bend toward `pole` and touch `target`. */
export function reach(
  upper: THREE.Object3D,
  lower: THREE.Object3D,
  end: THREE.Object3D,
  target: THREE.Vector3,
  pole: THREE.Vector3,
  la: number,
  lb: number,
) {
  upper.getWorldPosition(ik.a);
  ik.dir.copy(target).sub(ik.a);
  const d = THREE.MathUtils.clamp(ik.dir.length(), Math.abs(la - lb) + 1e-3, la + lb - 1e-3);
  ik.dir.normalize();
  const cos = (la * la + d * d - lb * lb) / (2 * la * d);
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  ik.side.copy(pole).addScaledVector(ik.dir, -pole.dot(ik.dir)).normalize();
  ik.joint.copy(ik.a).addScaledVector(ik.dir, la * cos).addScaledVector(ik.side, la * sin);
  aim(upper, lower, ik.joint);
  aim(lower, end, target);
}

// Where the puller touches the rickshaw, in the rickshaw's own space (front is +z).
const SADDLE = new THREE.Vector3(0, 1.1, -0.09);
const GRIP = { x: 0.17, y: 1.12, z: 0.56 };
export const WHEEL_RADIUS = 0.39;
const GEARING = 2.2; // wheel turns per crank turn

type Rig = ReturnType<typeof buildRig>;

/** Find the rickshaw's moving parts, where its pedals are, and the puller's bones and limb lengths. */
function buildRig(body: THREE.Object3D, person: THREE.Object3D) {
  const parts = {
    front: body.getObjectByName("wheel_front"),
    rear: body.getObjectByName("wheel_rear"),
    crank: body.getObjectByName("crank"),
  };
  // Pedal positions in the crank's own space: the far ends of its vertices along the axle.
  const pedals: THREE.Vector3[] = [];
  if (parts.crank) {
    body.updateMatrixWorld(true);
    const inv = parts.crank.matrixWorld.clone().invert();
    const pts: THREE.Vector3[] = [];
    parts.crank.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      const rel = inv.clone().multiply(mesh.matrixWorld);
      const pos = mesh.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 3) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(rel));
    });
    // The crank axle runs along the source model's z.
    const zs = pts.map((p) => p.z);
    const lo = Math.min(...zs);
    const hi = Math.max(...zs);
    for (const pick of [(p: THREE.Vector3) => p.z > hi - (hi - lo) * 0.15, (p: THREE.Vector3) => p.z < lo + (hi - lo) * 0.15]) {
      const group = pts.filter(pick);
      pedals.push(group.reduce((sum, p) => sum.add(p), new THREE.Vector3()).multiplyScalar(1 / Math.max(1, group.length)));
    }
  }

  person.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.frustumCulled = false;
  });
  const bone = (n: string) => {
    const found = person.getObjectByName(n);
    if (!found) throw new Error(`puller has no bone ${n}`);
    return found;
  };
  const bones = {
    hips: bone("Hips_01"),
    spine: bone("Spine_02"),
    neck: bone("Neck_05"),
    headTop: bone("HeadTop_End_011"),
    lUp: bone("LeftUpLeg_063"),
    lLeg: bone("LeftLeg_064"),
    lFoot: bone("LeftFoot_065"),
    lToe: bone("LeftToeBase_066"),
    rUp: bone("RightUpLeg_068"),
    rLeg: bone("RightLeg_069"),
    rFoot: bone("RightFoot_070"),
    rToe: bone("RightToeBase_071"),
    lArm: bone("LeftArm_013"),
    lFore: bone("LeftForeArm_014"),
    lHand: bone("LeftHand_017"),
    rArm: bone("RightArm_039"),
    rFore: bone("RightForeArm_040"),
    rHand: bone("RightHand_043"),
  };
  person.updateMatrixWorld(true);
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const len = (x: THREE.Object3D, y: THREE.Object3D) => at(x).distanceTo(at(y));
  // Which side is the puller's left, measured in his own space (not the world's, which turns with the ride).
  const left = Math.sign(person.worldToLocal(at(bones.lUp)).x) || 1;
  // Each foot keeps its own pedal: the one on its side of the rickshaw.
  const sideOf = (p: THREE.Vector3) => (parts.crank ? Math.sign(body.worldToLocal(parts.crank.localToWorld(p.clone())).x) : 0);
  const pedalL = pedals.find((p) => sideOf(p) === left) ?? pedals[0];
  const pedalR = pedals.find((p) => p !== pedalL) ?? pedals[1];
  return {
    parts,
    pedalL,
    pedalR,
    b: bones,
    left,
    thigh: len(bones.lUp, bones.lLeg),
    shin: len(bones.lLeg, bones.lFoot),
    upperArm: len(bones.lArm, bones.lFore),
    foreArm: len(bones.lFore, bones.lHand),
    spineLen: len(bones.spine, bones.neck),
    neckLen: len(bones.neck, bones.headTop),
    t: {
      target: new THREE.Vector3(),
      pole: new THREE.Vector3(),
      fwd: new THREE.Vector3(),
      up: new THREE.Vector3(),
      side: new THREE.Vector3(),
      hips: new THREE.Vector3(),
    },
  };
}

/** How high the puller's hips are when standing, so they can be set on the saddle. */
function hipsHeightOf(person: THREE.Object3D) {
  person.updateMatrixWorld(true);
  const hips = person.getObjectByName("Hips_01");
  return hips ? hips.getWorldPosition(new THREE.Vector3()).y - person.getWorldPosition(new THREE.Vector3()).y : 1;
}

/** Turn the wheels and crank for `spin`, then pose the puller: leaning in, feet on the pedals, hands on the grips. */
function poseRig(rig: Rig, g: THREE.Object3D, spin: number) {
  const { parts, pedalL, pedalR, b, left, t } = rig;
  // Source axles run along the source z; rolling forward turns them negatively.
  if (parts.front) parts.front.rotation.z = -spin;
  if (parts.rear) parts.rear.rotation.z = -spin;
  const crankAngle = spin / GEARING;
  if (parts.crank) parts.crank.rotation.z = -crankAngle;
  g.updateMatrixWorld(true);

  // The rickshaw's directions in world space.
  t.fwd.set(0, 0, 1).transformDirection(g.matrixWorld);
  t.up.set(0, 1, 0).transformDirection(g.matrixWorld);
  t.side.set(left, 0, 0).transformDirection(g.matrixWorld);

  // Lean into the work, rocking a little from side to side with each push.
  const rock = Math.sin(crankAngle) * 0.05;
  b.hips.getWorldPosition(t.hips);
  t.target
    .copy(t.hips)
    .addScaledVector(t.up, Math.cos(0.5) * rig.spineLen)
    .addScaledVector(t.fwd, Math.sin(0.5) * rig.spineLen)
    .addScaledVector(t.side, rock);
  aim(b.spine, b.neck, t.target);
  b.neck.getWorldPosition(t.target);
  t.target.addScaledVector(t.up, rig.neckLen).addScaledVector(t.fwd, rig.neckLen * 0.35);
  aim(b.neck, b.headTop, t.target);

  // Feet on the pedals; knees bend forward and a touch outward.
  if (parts.crank && pedalL && pedalR) {
    const legs = [
      [b.lUp, b.lLeg, b.lFoot, b.lToe, 1, pedalL],
      [b.rUp, b.rLeg, b.rFoot, b.rToe, -1, pedalR],
    ] as const;
    for (const [upper, lower, foot, toe, sideSign, own] of legs) {
      const pedal = parts.crank.localToWorld(v1.copy(own)).clone();
      // The ankle sits above and behind the ball of the foot.
      t.target.copy(pedal).addScaledVector(t.up, 0.07).addScaledVector(t.fwd, -0.09);
      t.pole.copy(t.fwd).addScaledVector(t.side, 0.18 * sideSign);
      reach(upper, lower, foot, t.target, t.pole, rig.thigh, rig.shin);
      t.target.copy(pedal).addScaledVector(t.fwd, 0.08).addScaledVector(t.up, -0.02);
      aim(foot, toe, t.target);
    }
  }

  // Hands on the grips; elbows bend down and out.
  for (const [arm, fore, hand, sideSign] of [
    [b.lArm, b.lFore, b.lHand, 1],
    [b.rArm, b.rFore, b.rHand, -1],
  ] as const) {
    t.target.set(GRIP.x * left * sideSign, GRIP.y, GRIP.z);
    g.localToWorld(t.target);
    t.pole.copy(t.up).multiplyScalar(-1).addScaledVector(t.side, 0.6 * sideSign).addScaledVector(t.fwd, -0.3);
    reach(arm, fore, hand, t.target, t.pole, rig.upperArm, rig.foreArm);
  }
}

/** The real rickshaw, with spinning wheels and a puller whose feet stay on the pedals. */
export function RealRickshaw({ spin }: { spin: React.RefObject<number> }) {
  const body = useModel("rickshaw");
  const person = useModel("human");
  const root = useRef<THREE.Group>(null);
  const rig = useRef<Rig | null>(null);
  const hipsHeight = useMemo(() => hipsHeightOf(person.scene), [person]);
  useLayoutEffect(() => {
    rig.current = buildRig(body.scene, person.scene);
  }, [body, person]);
  useFrame(() => {
    if (rig.current && root.current) poseRig(rig.current, root.current, spin.current);
  });
  return (
    <group ref={root}>
      <primitive object={body.scene} />
      {/* The puller, hips on the saddle. */}
      <primitive object={person.scene} position={[SADDLE.x, SADDLE.y - hipsHeight, SADDLE.z]} />
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// Traffic

type Kind = "cng" | "corolla" | "hiace" | "lorry" | "truck" | "rickshaw" | "bus" | "bike" | "cycle";

/** Where each vehicle's lights are, in its own space (front is +z), and its footprint. */
const KINDS: Record<Kind, { head: [number, number, number][]; tail: [number, number, number][]; w: number; l: number }> = {
  cng: { head: [[0, 0.74, 1.3]], tail: [[-0.48, 0.55, -1.3], [0.48, 0.55, -1.3]], w: 1.5, l: 2.9 },
  corolla: { head: [[-0.62, 0.72, 2.22], [0.62, 0.72, 2.22]], tail: [[-0.7, 0.88, -2.24], [0.7, 0.88, -2.24]], w: 2.0, l: 4.8 },
  hiace: { head: [[-0.72, 0.82, 2.32], [0.72, 0.82, 2.32]], tail: [[-0.84, 0.95, -2.33], [0.84, 0.95, -2.33]], w: 2.0, l: 4.9 },
  lorry: { head: [[-0.88, 0.88, 4.06], [0.88, 0.88, 4.06]], tail: [[-1.1, 0.7, -4.08], [1.1, 0.7, -4.08]], w: 2.7, l: 8.4 },
  truck: { head: [[-0.92, 0.95, 3.7], [0.92, 0.95, 3.7]], tail: [[-1.05, 0.78, -3.72], [1.05, 0.78, -3.72]], w: 2.6, l: 7.7 },
  rickshaw: { head: [[0, 0.9, 0.86]], tail: [], w: 1.3, l: 2.7 },
  bus: { head: [[-0.92, 0.82, BUS.l / 2 + 0.02], [0.92, 0.82, BUS.l / 2 + 0.02]], tail: [[-1.05, 0.95, -BUS.l / 2 - 0.02], [1.05, 0.95, -BUS.l / 2 - 0.02]], w: BUS.w, l: BUS.l },
  bike: { head: [[0, 1.02, 0.86]], tail: [[0, 0.84, -0.98]], w: 0.8, l: 2.0 },
  cycle: { head: [], tail: [[0, 0.74, -0.68]], w: 0.6, l: 1.8 },
};

function Lights({ kind }: { kind: Kind }) {
  const warm = useMemo(() => glowTexture("#fff3d1"), []);
  const red = useMemo(() => glowTexture("#ff3b2f"), []);
  const k = KINDS[kind];
  return (
    <group>
      {k.head.map((p, i) => (
        <sprite key={`h${i}`} position={p} scale={[0.42, 0.42, 0.42]}>
          <spriteMaterial map={warm} color="#fff6dc" transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
      {k.tail.map((p, i) => (
        <sprite key={`t${i}`} position={p} scale={[0.3, 0.3, 0.3]}>
          <spriteMaterial map={red} transparent depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      ))}
    </group>
  );
}

/**
 * A rickshaw in the traffic: its own copy of the (lighter) rickshaw and of the puller, pedalling
 * as fast as it rolls, the wheels turning, as the player's does.
 */
function TrafficRickshaw() {
  const body = useCopy("rickshaw-lo");
  const person = useCopy("human");
  const hipsHeight = useMemo(() => hipsHeightOf(person), [person]);
  const root = useRef<THREE.Group>(null);
  const rig = useRef<Rig | null>(null);
  const roll = useRef({ spin: 0, last: new THREE.Vector3(), ready: false });
  useLayoutEffect(() => {
    rig.current = buildRig(body, person);
  }, [body, person]);
  const at = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const g = root.current;
    const r = rig.current;
    if (!g || !r) return;
    // However far it moved since last frame turns the wheels and the pedals.
    g.getWorldPosition(at);
    const s = roll.current;
    if (s.ready) s.spin += at.distanceTo(s.last) / WHEEL_RADIUS;
    s.last.copy(at);
    s.ready = true;
    poseRig(r, g, s.spin);
  });
  return (
    <group ref={root}>
      <primitive object={body} />
      <primitive object={person} position={[SADDLE.x, SADDLE.y - hipsHeight, SADDLE.z]} />
    </group>
  );
}

/** Each car its own colour: the materials its paint is made of, by the meshes' or materials' names. */
const PAINT: Partial<Record<Kind, RegExp>> = { corolla: /main_paint/i, hiace: /^paint$/i };

// ---------------------------------------------------------------------------------------------
// A delivery rider on a bicycle: a black roadster drawn in code, a pink jacket, a pink box on his
// back (no company's name), pedalling as fast as he rolls.

const CYCLE = { saddle: new THREE.Vector3(0, 0.95, -0.2), grip: { x: 0.25, y: 1.0, z: 0.45 }, crank: new THREE.Vector3(0, 0.33, 0.1), arm: 0.17, pedalX: 0.12, wheel: 0.34 };

function tube(a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6);
  g.translate(0, a.distanceTo(b) / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  return g.toNonIndexed();
}

/** The bicycle's frame, and its two wheels and crank as separate pieces to turn. */
function bicycleParts() {
  const p = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const head = p(0, 0.86, 0.38);
  const seat = p(0, 0.88, -0.2);
  const bb = CYCLE.crank;
  const rear = p(0, CYCLE.wheel, -0.52);
  const front = p(0, CYCLE.wheel, 0.52);
  const frame = mergeGeometries([
    tube(seat, head, 0.016),
    tube(head, bb, 0.018),
    tube(bb, seat, 0.017),
    tube(bb, rear, 0.012),
    tube(seat, rear, 0.011),
    tube(head, front, 0.014),
    tube(head, p(0, CYCLE.grip.y, CYCLE.grip.z), 0.014),
    tube(p(-CYCLE.grip.x, CYCLE.grip.y, CYCLE.grip.z), p(CYCLE.grip.x, CYCLE.grip.y, CYCLE.grip.z), 0.012),
    new THREE.BoxGeometry(0.15, 0.05, 0.26).translate(0, 0.92, -0.2).toNonIndexed(),
    // A rear carrier and a mudguard.
    new THREE.BoxGeometry(0.16, 0.015, 0.36).translate(0, 0.72, -0.48).toNonIndexed(),
  ]);
  const wheel = () => {
    const parts = [new THREE.TorusGeometry(CYCLE.wheel, 0.022, 6, 24).toNonIndexed()];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI;
      parts.push(tube(p(Math.cos(a) * CYCLE.wheel, Math.sin(a) * CYCLE.wheel, 0), p(-Math.cos(a) * CYCLE.wheel, -Math.sin(a) * CYCLE.wheel, 0), 0.003));
    }
    const g = mergeGeometries(parts);
    g.rotateY(Math.PI / 2);
    return g;
  };
  // The crank: two arms and two pedals, about the x axis.
  const crank = mergeGeometries([
    new THREE.BoxGeometry(0.02, CYCLE.arm, 0.03).translate(CYCLE.pedalX - 0.03, CYCLE.arm / 2, 0).toNonIndexed(),
    new THREE.BoxGeometry(0.02, CYCLE.arm, 0.03).translate(-CYCLE.pedalX + 0.03, -CYCLE.arm / 2, 0).toNonIndexed(),
    new THREE.BoxGeometry(0.09, 0.02, 0.06).translate(CYCLE.pedalX, CYCLE.arm, 0).toNonIndexed(),
    new THREE.BoxGeometry(0.09, 0.02, 0.06).translate(-CYCLE.pedalX, -CYCLE.arm, 0).toNonIndexed(),
    new THREE.CylinderGeometry(0.09, 0.09, 0.01, 16).rotateZ(Math.PI / 2).translate(0.05, 0, 0).toNonIndexed(),
  ]);
  return { frame, wheel: wheel(), crank, rear, front };
}

let cycleParts: ReturnType<typeof bicycleParts> | null = null;
const CYCLE_BLACK = new THREE.MeshStandardMaterial({ color: "#141618", roughness: 0.5, metalness: 0.5 });
const CYCLE_TYRE = new THREE.MeshStandardMaterial({ color: "#0b0b0b", roughness: 0.9 });
const PINK = new THREE.Color("#e2187a");
const BOX = new THREE.MeshStandardMaterial({ color: "#d81b72", roughness: 0.6 });
const BOX_LID = new THREE.MeshStandardMaterial({ color: "#f06aa8", roughness: 0.6 });

/** A pink jacket over whatever the rider wears below the waist: the outfit is tinted above a height. */
function jacketed(m: THREE.Material) {
  const c = (m as THREE.MeshStandardMaterial).clone();
  c.onBeforeCompile = (shader) => {
    shader.uniforms.uPink = { value: PINK };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vHeight;")
      .replace("#include <skinning_vertex>", "#include <skinning_vertex>\nvHeight = (modelMatrix * vec4(transformed, 1.0)).y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vHeight;\nuniform vec3 uPink;")
      .replace(
        "#include <map_fragment>",
        "#include <map_fragment>\nfloat jacket = smoothstep(1.0, 1.06, vHeight);\ndiffuseColor.rgb = mix(diffuseColor.rgb, uPink * (0.35 + dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * 1.2), jacket);",
      );
  };
  c.customProgramCacheKey = () => "delivery-jacket";
  return c;
}

function TrafficCycle() {
  const person = useCopy("human");
  const hipsHeight = useMemo(() => hipsHeightOf(person), [person]);
  const root = useRef<THREE.Group>(null);
  const wheels = useRef<(THREE.Mesh | null)[]>([]);
  const crank = useRef<THREE.Mesh>(null);
  const rig = useRef<Rig | null>(null);
  const roll = useRef({ spin: 0, last: new THREE.Vector3(), ready: false });
  const parts = useMemo(() => (cycleParts ??= bicycleParts()), []);
  const at = useMemo(() => new THREE.Vector3(), []);
  useLayoutEffect(() => {
    // The rider's bones and limb lengths (the bicycle has no modelled crank: pedals are worked out).
    rig.current = buildRig(new THREE.Group(), person);
    const own: THREE.Material[] = [];
    person.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh && !Array.isArray(mesh.material) && /outfit/i.test(mesh.material.name)) {
        mesh.material = jacketed(mesh.material);
        own.push(mesh.material);
      }
    });
    // The delivery box on his back, fixed to his spine so it leans with him.
    const spine = person.getObjectByName("Spine_02");
    const box = new THREE.Group();
    box.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.4, 0.3), BOX), new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.04, 0.31).translate(0, 0.21, 0), BOX_LID));
    if (spine) {
      person.updateMatrixWorld(true);
      const s = person.worldToLocal(spine.getWorldPosition(new THREE.Vector3()));
      box.position.set(0, s.y + 0.05, s.z - 0.26);
      person.add(box);
      person.updateMatrixWorld(true);
      spine.attach(box);
    }
    return () => {
      box.removeFromParent();
      for (const c of box.children) (c as THREE.Mesh).geometry.dispose();
      for (const m of own) m.dispose();
    };
  }, [person]);
  useFrame(() => {
    const g = root.current;
    const r = rig.current;
    if (!g || !r) return;
    g.getWorldPosition(at);
    const s = roll.current;
    if (s.ready) s.spin += at.distanceTo(s.last) / CYCLE.wheel;
    s.last.copy(at);
    s.ready = true;
    for (const w of wheels.current) if (w) w.rotation.x = s.spin;
    const angle = s.spin / 2.4;
    if (crank.current) crank.current.rotation.x = angle;
    poseCyclist(r, g, angle);
  });
  return (
    <group ref={root}>
      <mesh geometry={parts.frame} material={CYCLE_BLACK} />
      <mesh ref={(el) => void (wheels.current[0] = el)} geometry={parts.wheel} material={CYCLE_TYRE} position={parts.rear} />
      <mesh ref={(el) => void (wheels.current[1] = el)} geometry={parts.wheel} material={CYCLE_TYRE} position={parts.front} />
      <mesh ref={crank} geometry={parts.crank} material={CYCLE_BLACK} position={CYCLE.crank} />
      <primitive object={person} position={[CYCLE.saddle.x, CYCLE.saddle.y - hipsHeight, CYCLE.saddle.z]} />
    </group>
  );
}

/** The cyclist: leaning over the bars, hands on the grips, each foot on its pedal at `angle`. */
function poseCyclist(rig: Rig, g: THREE.Object3D, angle: number) {
  const { b, left, t } = rig;
  g.updateMatrixWorld(true);
  t.fwd.set(0, 0, 1).transformDirection(g.matrixWorld);
  t.up.set(0, 1, 0).transformDirection(g.matrixWorld);
  t.side.set(left, 0, 0).transformDirection(g.matrixWorld);
  const rock = Math.sin(angle) * 0.04;
  b.hips.getWorldPosition(t.hips);
  t.target.copy(t.hips).addScaledVector(t.up, Math.cos(0.62) * rig.spineLen).addScaledVector(t.fwd, Math.sin(0.62) * rig.spineLen).addScaledVector(t.side, rock);
  aim(b.spine, b.neck, t.target);
  b.neck.getWorldPosition(t.target);
  t.target.addScaledVector(t.up, rig.neckLen).addScaledVector(t.fwd, rig.neckLen * 0.5);
  aim(b.neck, b.headTop, t.target);
  const legs = [
    [b.lUp, b.lLeg, b.lFoot, b.lToe, 1, 0],
    [b.rUp, b.rLeg, b.rFoot, b.rToe, -1, Math.PI],
  ] as const;
  for (const [upper, lower, foot, toe, sideSign, phase] of legs) {
    // This foot's pedal, on its own side of the crank.
    const a = angle + phase;
    t.target.set(CYCLE.pedalX * left * sideSign, CYCLE.crank.y + Math.cos(a) * CYCLE.arm, CYCLE.crank.z + Math.sin(a) * CYCLE.arm);
    g.localToWorld(t.target);
    const pedal = t.target.clone();
    t.target.addScaledVector(t.up, 0.07).addScaledVector(t.fwd, -0.08);
    t.pole.copy(t.fwd).addScaledVector(t.side, 0.15 * sideSign);
    reach(upper, lower, foot, t.target, t.pole, rig.thigh, rig.shin);
    t.target.copy(pedal).addScaledVector(t.fwd, 0.08).addScaledVector(t.up, -0.02);
    aim(foot, toe, t.target);
  }
  for (const [arm, fore, hand, sideSign] of [
    [b.lArm, b.lFore, b.lHand, 1],
    [b.rArm, b.rFore, b.rHand, -1],
  ] as const) {
    t.target.set(CYCLE.grip.x * left * sideSign, CYCLE.grip.y, CYCLE.grip.z);
    g.localToWorld(t.target);
    t.pole.copy(t.up).multiplyScalar(-1).addScaledVector(t.side, 0.5 * sideSign).addScaledVector(t.fwd, -0.3);
    reach(arm, fore, hand, t.target, t.pole, rig.upperArm, rig.foreArm);
  }
}

/** A vehicle body: the real model with its lights and shadow. */
export function VehicleBody({ kind, paint, livery = 0 }: { kind: Kind; paint?: string; livery?: number }) {
  if (kind === "rickshaw") {
    return (
      <group>
        <TrafficRickshaw />
        <Lights kind={kind} />
        <ContactShadow w={1.3} l={2.7} />
      </group>
    );
  }
  if (kind === "cycle") {
    return (
      <group>
        <TrafficCycle />
        <Lights kind={kind} />
        <ContactShadow w={0.5} l={1.7} />
      </group>
    );
  }
  if (kind === "bus") {
    return (
      <group>
        <BusBody index={livery} />
        <Lights kind={kind} />
        <ContactShadow w={BUS.w + 0.3} l={BUS.l + 0.3} />
      </group>
    );
  }
  return <CarBody kind={kind} paint={paint} />;
}

function CarBody({ kind, paint }: { kind: Exclude<Kind, "rickshaw" | "bus" | "cycle">; paint?: string }) {
  const copy = useCopy(kind === "bike" ? "pulsar" : kind);
  const k = KINDS[kind];
  useLayoutEffect(() => {
    const re = PAINT[kind];
    if (!paint || !re) return;
    const own = new Map<THREE.Material, THREE.MeshStandardMaterial>();
    copy.traverse((o) => {
      const mesh = o as THREE.Mesh;
      const m = mesh.material as THREE.MeshStandardMaterial;
      if (!mesh.isMesh || Array.isArray(m) || !(re.test(mesh.name) || re.test(m.name))) return;
      let c = own.get(m);
      if (!c) {
        c = m.clone();
        c.color.set(paint);
        own.set(m, c);
      }
      mesh.material = c;
    });
    return () => own.forEach((m) => m.dispose());
  }, [copy, kind, paint]);
  return (
    <group>
      <primitive object={copy} />
      <Lights kind={kind} />
      <ContactShadow w={k.w} l={k.l} />
    </group>
  );
}

/** Everything on the road, and the weakest device each is shown on (`min`). */
export const FLEET: { kind: Kind; lane: 0 | 1; start: number; min: Tier; pace?: number; paint?: string; livery?: number }[] = [
  { kind: "rickshaw", lane: 0, start: 0.12, pace: 0.42, min: "high" },
  { kind: "rickshaw", lane: 1, start: 0.45, pace: 0.4, min: "high" },
  { kind: "rickshaw", lane: 0, start: 0.72, pace: 0.45, min: "high" },
  { kind: "cng", lane: 0, start: 0.02, min: "low" },
  { kind: "corolla", lane: 0, start: 0.2, paint: "#e9eaec", min: "mid" },
  { kind: "bus", lane: 0, start: 0.31, pace: 0.9, livery: 0, min: "mid" },
  { kind: "lorry", lane: 0, start: 0.44, min: "high" },
  { kind: "bike", lane: 0, start: 0.52, pace: 1.15, min: "high" },
  { kind: "cng", lane: 0, start: 0.63, min: "mid" },
  { kind: "hiace", lane: 0, start: 0.81, paint: "#c9ccd0", min: "low" },
  { kind: "truck", lane: 1, start: 0.1, min: "high" },
  { kind: "bike", lane: 1, start: 0.22, pace: 1.2, min: "low" },
  { kind: "cng", lane: 1, start: 0.34, min: "low" },
  { kind: "corolla", lane: 1, start: 0.56, paint: "#1b1d22", min: "high" },
  { kind: "bike", lane: 1, start: 0.66, pace: 1.1, min: "high" },
  { kind: "cng", lane: 1, start: 0.79, min: "high" },
  { kind: "bus", lane: 1, start: 0.91, pace: 0.9, livery: 1, min: "high" },
  // A food-delivery rider on his bicycle, a pink box on his back.
  // (On strong devices only: like the rickshaws', his pedalling is worked out every frame.)
  { kind: "cycle", lane: 0, start: 0.92, pace: 0.55, min: "high" },
];
export const KIND_SIZE = KINDS;

// ---------------------------------------------------------------------------------------------
// Electric poles and their tangle of wires

/** Poles along the footpath, wires sagging between them, and a few loose cables. */
export function PolesAndWires({ every = 30 }: { every?: number }) {
  const pole = useModel("pole");
  const spots = useMemo(() => poleSpots(every), [every]);

  // One instanced mesh per part of the pole model.
  const parts = useMemo(() => {
    pole.scene.updateMatrixWorld(true);
    const out: { geometry: THREE.BufferGeometry; material: THREE.Material; matrix: THREE.Matrix4 }[] = [];
    pole.scene.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) out.push({ geometry: m.geometry, material: m.material as THREE.Material, matrix: m.matrixWorld.clone() });
    });
    return out;
  }, [pole]);
  const refs = useRef<(THREE.InstancedMesh | null)[]>([]);
  useLayoutEffect(() => {
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    spots.forEach((s, i) => {
      // The cross-arms (the model's x) run across the road.
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(-s.nz, s.nx));
      m.compose(new THREE.Vector3(s.x, 0, s.z), q, new THREE.Vector3(1, 1, 1));
      parts.forEach((p, k) => refs.current[k]?.setMatrixAt(i, m.clone().multiply(p.matrix)));
    });
    refs.current.forEach((r) => r && (r.instanceMatrix.needsUpdate = true));
  }, [spots, parts]);

  const wires = useMemo(() => {
    // Where wires hang from: across the road from the pole (metres), and height.
    const hooks: [number, number][] = [
      [-1.85, 9.28],
      [-0.9, 9.28],
      [0.9, 9.28],
      [1.85, 9.28],
      [-1.5, 8.62],
      [1.5, 8.62],
    ];
    const geos: THREE.BufferGeometry[] = [];
    const rand = (() => {
      let x = 7;
      return () => ((x = (x * 16807) % 2147483647) / 2147483647);
    })();
    const point = (s: (typeof spots)[number], across: number, h: number) => new THREE.Vector3(s.x + s.nx * across, h, s.z + s.nz * across);
    spots.forEach((s, i) => {
      const n = spots[(i + 1) % spots.length];
      hooks.forEach(([across, h], k) => {
        const a = point(s, across, h);
        const b = point(n, across, h);
        const sag = 0.5 + rand() * 0.6 + (k > 3 ? 0.4 : 0);
        const mid = a.clone().lerp(b, 0.5).setY((a.y + b.y) / 2 - sag * 2);
        const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
        geos.push(new THREE.TubeGeometry(curve, 14, 0.018, 3, false));
      });
      // A loose cable or two dropping toward the shops, the way Dhaka's wiring does.
      for (let j = 0; j < 2; j++) {
        const a = point(s, (rand() - 0.5) * 3, 8.6);
        const b = point(s, 4 + rand() * 4, 4.5 + rand() * 2.5);
        b.x += (n.x - s.x) * (0.15 + rand() * 0.5);
        b.z += (n.z - s.z) * (0.15 + rand() * 0.5);
        const mid = a.clone().lerp(b, 0.5).setY(Math.min(a.y, b.y) - 0.8 - rand());
        geos.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 12, 0.014, 3, false));
      }
    });
    return mergeGeometries(geos);
  }, [spots]);

  return (
    <group>
      {parts.map((p, k) => (
        <instancedMesh key={k} ref={(el) => void (refs.current[k] = el)} args={[p.geometry, p.material, spots.length]} />
      ))}
      <mesh geometry={wires}>
        <meshStandardMaterial color="#0d0e10" roughness={0.7} metalness={0.2} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------------------------
// Light for reflections

/** A night sky to reflect: dark above, the orange glow of sodium lamps low down, a few bright lamps.
 * On stronger devices the sky is a real moonlit one (Poly Haven, CC0) once it loads.
 * Car paint, chrome and glass need something to reflect or they look black. */
export function NightReflections({ intensity = 0.8, sky = false }: { intensity?: number; sky?: boolean }) {
  const get = useThree((state) => state.get);
  useEffect(() => {
    const { gl, scene } = get();
    let alive = true;
    let target: THREE.WebGLRenderTarget | null = null;
    let photo: THREE.Texture | null = null;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(50, 32, 16),
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        vertexShader: "varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
        fragmentShader:
          "varying vec3 vDir; void main() { float h = vDir.y; vec3 zenith = vec3(0.010, 0.016, 0.040); vec3 glow = vec3(0.32, 0.17, 0.07); vec3 ground = vec3(0.025, 0.022, 0.02); vec3 c = h > 0.0 ? mix(glow, zenith, pow(min(h * 2.2, 1.0), 0.6)) : mix(glow * 0.6, ground, min(-h * 4.0, 1.0)); gl_FragColor = vec4(c, 1.0); }",
      }),
    );
    const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 3.6, 1.6) });
    const ball = new THREE.SphereGeometry(1.4, 12, 8);
    const build = (moonlit: THREE.Texture | null) => {
      const env = new THREE.Scene();
      if (moonlit) {
        env.background = moonlit;
        env.backgroundIntensity = 0.3;
      } else env.add(dome);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + 0.3;
        const m = new THREE.Mesh(ball, lamp);
        m.position.set(Math.cos(a) * 30, 8 + (i % 3) * 3, Math.sin(a) * 30);
        env.add(m);
      }
      const pm = new THREE.PMREMGenerator(gl);
      const next = pm.fromScene(env, 0.02);
      pm.dispose();
      if (!alive) {
        next.dispose();
        return;
      }
      scene.environment = next.texture;
      scene.environmentIntensity = intensity;
      target?.dispose();
      target = next;
    };
    build(null);
    if (sky) {
      new HDRLoader().load("/sky/night.hdr", (t) => {
        t.mapping = THREE.EquirectangularReflectionMapping;
        photo = t;
        if (alive) build(t);
      });
    }
    return () => {
      alive = false;
      scene.environment = null;
      target?.dispose();
      photo?.dispose();
      ball.dispose();
      lamp.dispose();
      dome.geometry.dispose();
      (dome.material as THREE.Material).dispose();
    };
  }, [get, intensity, sky]);
  return null;
}

/** Whether this device gets the real moonlit sky in its reflections. */
export const moonlitReflections = () => !isPhone() && !settingsFor(initialTier()).simpleMaterials;
