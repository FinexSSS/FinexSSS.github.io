"use client";

/**
 * The people in the vehicles: drivers at the wheel, passengers in the back of a CNG, a rider and a
 * pillion on a motorbike, a bus's helper hanging in the door. Each is a Rocketbox body (the same
 * people as on the street, dressed the Dhaka way) posed once in their seat, hands on the wheel,
 * then baked into plain meshes that move with the vehicle: nothing to animate, every frame free.
 */

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { aim, reach } from "./Models";
import { isPhone } from "./quality";
import { ACCESSORY, type Assets, accessorise, cast, type Dress, dressed, type Look, lookFor, useAssets, type Who } from "./People";
import { seeded } from "./textures";

type V3 = [number, number, number];

/** How someone sits (or stands) in a vehicle, in its own space (front is +z, up is +y). */
type Pose = {
  /** Where their feet would be standing, and which way they face (0 is forwards). */
  at: V3;
  yaw?: number;
  /** Which clip, and how far into it: sitting by default. */
  clip?: "sit" | "idle";
  t?: number;
  /** Leaning the chest forwards by this much (metres at the neck). */
  lean?: number;
  /** Left and right hand, left and right foot, where they hold or rest. */
  hands?: [V3, V3];
  feet?: [V3, V3];
  /** How far the elbows go out to the sides (0 down, 1 well out). */
  elbows?: number;
  /** Only one hand reaching (the other hangs): 0 left, 1 right. */
  oneHand?: 0 | 1;
  helmet?: boolean;
};

type Seat = Pose & { chance: number; women?: boolean };

export type CrewKind = "cng" | "corolla" | "hiace" | "lorry" | "bike" | "bus";

/**
 * Who sits where. The Corolla model is a left-hand-drive car: it is drawn mirrored, so its driver
 * (placed here on the model's left) ends up on the right, as in every car in Bangladesh.
 */
const SEATS: Record<CrewKind, { driver: Pose; others: Seat[] }> = {
  cng: {
    driver: { at: [0, 0.22, 0.28], hands: [[0.3, 0.93, 0.72], [-0.3, 0.93, 0.72]], lean: 0.16, elbows: 0.9 },
    others: [
      { at: [0.28, 0.2, -0.55], chance: 0.6, women: true },
      { at: [-0.28, 0.2, -0.55], chance: 0.45, women: true },
    ],
  },
  corolla: {
    driver: { at: [0.37, -0.03, -0.05], hands: [[0.55, 0.93, 0.5], [0.2, 0.93, 0.5]], feet: [[0.45, 0.24, 0.62], [0.29, 0.24, 0.6]], lean: 0.05, elbows: 0.6 },
    // The owner, in the back, behind the empty front seat.
    others: [{ at: [-0.37, 0, -0.95], feet: [[-0.27, 0.22, -0.4], [-0.47, 0.22, -0.4]], chance: 0.55, women: true }],
  },
  hiace: {
    driver: { at: [-0.45, 0.4, 1.2], hands: [[-0.27, 1.3, 1.62], [-0.63, 1.3, 1.62]], feet: [[-0.37, 0.62, 1.75], [-0.53, 0.62, 1.75]], elbows: 0.6 },
    others: [{ at: [0.45, 0.4, 1.2], feet: [[0.55, 0.62, 1.72], [0.35, 0.62, 1.72]], chance: 0.5 }],
  },
  lorry: {
    driver: { at: [-0.62, 1.4, 3.0], hands: [[-0.4, 2.18, 3.42], [-0.84, 2.18, 3.42]], feet: [[-0.52, 1.62, 3.72], [-0.72, 1.62, 3.72]], elbows: 0.6 },
    // The helper rides beside him.
    others: [{ at: [0.55, 1.4, 3.0], feet: [[0.65, 1.62, 3.65], [0.45, 1.62, 3.65]], chance: 0.8 }],
  },
  bike: {
    driver: { at: [0, 0.31, -0.1], hands: [[0.31, 1.0, 0.33], [-0.31, 1.0, 0.33]], feet: [[0.17, 0.36, 0.06], [-0.17, 0.36, 0.06]], lean: 0.2, elbows: 0.7, helmet: true },
    // Women ride pillion side-saddle, legs to the left (the kerb side).
    others: [{ at: [0.12, 0.36, -0.62], yaw: Math.PI / 2, chance: 0.5, women: true }],
  },
  bus: {
    driver: { at: [-0.72, 0.8, 3.95], hands: [[-0.52, 1.66, 4.24], [-0.92, 1.66, 4.24]], feet: [[-0.62, 1.0, 4.55], [-0.82, 1.0, 4.55]], lean: 0.08, elbows: 0.6 },
    // The helper on the step of the front door, leaning out, one hand on the rail, calling the stops.
    others: [{ at: [1.38, 0.3, 2.75], yaw: Math.PI / 2 - 0.5, clip: "idle", t: 0.3, hands: [[0, 0, 0], [1.28, 2.15, 3.12]], oneHand: 1, elbows: 0.3, chance: 1 }],
  },
};

// ---------------------------------------------------------------------------------------------
// Baking

const tmp = { m: new THREE.Matrix4(), p: new THREE.Vector3(), n: new THREE.Vector3(), w: new THREE.Vector4(), i: new THREE.Vector4() };

/** A skinned mesh's geometry as it is posed now, in the space of its topmost parent. */
function bakeGeometry(mesh: THREE.SkinnedMesh) {
  const g = mesh.geometry;
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const skinIndex = g.attributes.skinIndex as THREE.BufferAttribute;
  const skinWeight = g.attributes.skinWeight as THREE.BufferAttribute;
  const sk = mesh.skeleton;
  // For each bone, the whole chain from the rest pose to here: the vertex in the mesh's bind space,
  // moved by the bone, back to the mesh's space, then out to the parent's.
  const outer = new THREE.Matrix4().multiplyMatrices(mesh.matrixWorld, mesh.bindMatrixInverse);
  const per = sk.bones.map((b, k) => new THREE.Matrix4().multiplyMatrices(outer, new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[k])).multiply(mesh.bindMatrix));
  const positions = new Float32Array(pos.count * 3);
  const normals = new Float32Array(pos.count * 3);
  const e = tmp.m.elements;
  for (let v = 0; v < pos.count; v++) {
    tmp.i.fromBufferAttribute(skinIndex, v);
    tmp.w.fromBufferAttribute(skinWeight, v);
    e.fill(0);
    for (let k = 0; k < 4; k++) {
      const w = tmp.w.getComponent(k);
      if (!w) continue;
      const src = per[tmp.i.getComponent(k)].elements;
      for (let j = 0; j < 16; j++) e[j] += src[j] * w;
    }
    tmp.p.fromBufferAttribute(pos, v).applyMatrix4(tmp.m);
    positions.set([tmp.p.x, tmp.p.y, tmp.p.z], v * 3);
    if (nor) {
      tmp.n.fromBufferAttribute(nor, v).transformDirection(tmp.m);
      normals.set([tmp.n.x, tmp.n.y, tmp.n.z], v * 3);
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  if (nor) out.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  if (g.attributes.uv) out.setAttribute("uv", g.attributes.uv);
  // Where each point is on the body at rest (for the lungi), unchanged by the pose.
  if (g.attributes.aBind) out.setAttribute("aBind", g.attributes.aBind);
  if (g.index) out.setIndex(g.index);
  for (const grp of g.groups) out.addGroup(grp.start, grp.count, grp.materialIndex);
  out.computeBoundingSphere();
  return out;
}

const HELMET = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.62);
const HELMETS = ["#111317", "#b3121f", "#f2f2f2", "#1d3f8f"].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0.1 }));

/** Geometry for the same body in the same pose is baked once, and shared (and its pieces that
 * share a material, merged once). */
const BAKED = new Map<string, THREE.BufferGeometry[]>();
const MERGED = new Map<string, THREE.BufferGeometry>();

/** Put a body in a pose, then bake it (and whatever it wears) into still meshes. */
function bake(assets: Assets, who: Who, pose: Pose, look: Look, helmetColour: number) {
  const body = cloneSkinned(assets.bodies[who].scene);
  // Accessories go on in the rest pose, fixed to their bones, so they follow the posing.
  accessorise(body, look);
  const bone = (n: string) => body.getObjectByName(n);
  if (pose.helmet) {
    const head = bone("Bip01_Head");
    const neck = bone("Bip01_Neck");
    if (head && neck) {
      body.updateWorldMatrix(true, true);
      const m = new THREE.Mesh(HELMET, HELMETS[helmetColour % HELMETS.length]);
      m.position.copy(neck.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.12, 0.01)));
      m.scale.set(0.15, 0.16, 0.17);
      body.add(m);
      m.updateWorldMatrix(true, false);
      head.attach(m);
    }
  }
  const root = new THREE.Group();
  root.add(body);
  const clip = assets.clips[who[0] as "m" | "f"].find((c) => c.name === (pose.clip ?? "sit"));
  if (clip) {
    const mixer = new THREE.AnimationMixer(body);
    mixer.clipAction(clip).play();
    // Left as it is: stopping the clip would put the bones back in their rest pose.
    mixer.setTime((pose.t ?? 0.5) * clip.duration);
  }
  root.position.set(...pose.at);
  root.rotation.y = pose.yaw ?? 0;
  root.updateMatrixWorld(true);

  const fwd = new THREE.Vector3(Math.sin(pose.yaw ?? 0), 0, Math.cos(pose.yaw ?? 0));
  const side = new THREE.Vector3(Math.cos(pose.yaw ?? 0), 0, -Math.sin(pose.yaw ?? 0));
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const len = (a: THREE.Object3D, b: THREE.Object3D) => at(a).distanceTo(at(b));
  if (pose.lean) {
    const spine = bone("Bip01_Spine2");
    const neck = bone("Bip01_Neck");
    if (spine && neck) aim(spine, neck, at(neck).addScaledVector(fwd, pose.lean));
  }
  if (pose.hands) {
    (["L", "R"] as const).forEach((s, i) => {
      if (pose.oneHand !== undefined && pose.oneHand !== i) return;
      const up = bone(`Bip01_${s}_UpperArm`);
      const fore = bone(`Bip01_${s}_Forearm`);
      const hand = bone(`Bip01_${s}_Hand`);
      if (!up || !fore || !hand) return;
      const pole = new THREE.Vector3(0, -1, 0).addScaledVector(side, (s === "L" ? 1 : -1) * (pose.elbows ?? 0.5)).addScaledVector(fwd, -0.2);
      reach(up, fore, hand, new THREE.Vector3(...pose.hands![i]), pole, len(up, fore), len(fore, hand));
    });
  }
  if (pose.feet) {
    (["L", "R"] as const).forEach((s, i) => {
      const thigh = bone(`Bip01_${s}_Thigh`);
      const calf = bone(`Bip01_${s}_Calf`);
      const foot = bone(`Bip01_${s}_Foot`);
      if (!thigh || !calf || !foot) return;
      const pole = fwd.clone().addScaledVector(side, (s === "L" ? 1 : -1) * 0.15);
      reach(thigh, calf, foot, new THREE.Vector3(...pose.feet![i]), pole, len(thigh, calf), len(calf, foot));
    });
  }
  root.updateMatrixWorld(true);

  const out = new THREE.Group();
  const key = `${who}|${JSON.stringify(pose)}`;
  let geos = BAKED.get(key);
  const skinned: THREE.SkinnedMesh[] = [];
  const worn: THREE.Mesh[] = [];
  body.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (m.isSkinnedMesh) skinned.push(m);
    else if ((o as THREE.Mesh).isMesh) worn.push(o as THREE.Mesh);
  });
  if (!geos) {
    geos = skinned.map(bakeGeometry);
    BAKED.set(key, geos);
  }
  const own = new Map<THREE.Material, THREE.Material>();
  const dye = (m: THREE.Material) => {
    if (!/body|head/i.test(m.name)) return m;
    let c = own.get(m);
    if (!c) own.set(m, (c = dressed(m, look)));
    return c;
  };
  // The body comes in several pieces; those sharing a material are drawn as one.
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  skinned.forEach((m, k) => {
    if (Array.isArray(m.material)) {
      const mesh = new THREE.Mesh(geos[k], m.material.map(dye));
      mesh.matrixAutoUpdate = false;
      out.add(mesh);
      return;
    }
    // Eyelashes and wisps of hair (see-through cards) cannot be seen in a vehicle on a phone's screen.
    if (isPhone() && m.material.transparent) return;
    const mat = dye(m.material);
    byMaterial.set(mat, [...(byMaterial.get(mat) ?? []), geos[k]]);
  });
  for (const [mat, list] of byMaterial) {
    const mkey = `${key}|${list.map((g) => g.uuid).join(",")}`;
    let geo = MERGED.get(mkey);
    if (!geo && list.length > 1) {
      // Pieces that cannot be merged (their attributes differ) are drawn one by one.
      const merged = mergeGeometries(list);
      if (merged) MERGED.set(mkey, (geo = merged));
    }
    for (const g of geo ? [geo] : list) {
      const mesh = new THREE.Mesh(g, mat);
      mesh.matrixAutoUpdate = false;
      out.add(mesh);
    }
  }
  for (const w of worn) {
    const mesh = new THREE.Mesh(w.geometry, w.material);
    w.matrixWorld.decompose(mesh.position, mesh.quaternion, mesh.scale);
    mesh.updateMatrix();
    mesh.matrixAutoUpdate = false;
    out.add(mesh);
  }
  // Materials made for this person (their clothes, gamcha, orna) go with them; shared ones stay.
  const shared = new Set<THREE.Material>([ACCESSORY.white, ...HELMETS]);
  out.userData.own = [...own.values(), ...worn.map((w) => w.material as THREE.Material).filter((m) => !shared.has(m))];
  return out;
}

/** The crew of one vehicle: always a driver, sometimes passengers, different for each `seed`. */
export function Crew({ kind, seed }: { kind: CrewKind; seed: number }) {
  const assets = useAssets();
  const group = useMemo(() => {
    const g = new THREE.Group();
    g.matrixAutoUpdate = false;
    const rand = seeded(seed * 7919 + kind.length * 31);
    const all = cast();
    const men = all.filter((w) => w[0] === "m");
    const pick = (list: readonly Who[]) => list[Math.floor(rand() * list.length)] ?? all[0];
    const seats = SEATS[kind];
    const driver = pick(men);
    // CNG, bus and lorry drivers mostly in lungis; car drivers in pressed shirts.
    const dress: Dress = kind === "corolla" || kind === "hiace" ? "chauffeur" : kind === "bike" ? "street" : "driver";
    g.add(bake(assets, driver, seats.driver, lookFor(driver, 11 + seed, dress), seed));
    for (const seat of seats.others) {
      // On a phone only the driver (and a bus's helper) ride: each person is more to draw.
      if (rand() > seat.chance || (isPhone() && kind !== "bus")) continue;
      const who = pick(seat.women ? all : men);
      // A woman pillion rides side-saddle; a man astride, behind the rider.
      const pose: Pose = kind === "bike" && who[0] === "m" ? { at: [0, 0.38, -0.55], feet: [[0.2, 0.42, -0.4], [-0.2, 0.42, -0.4]] } : seat;
      // A lorry's or a bus's helper dresses like the driver.
      g.add(bake(assets, who, pose, lookFor(who, 17 + seed * 3, kind === "lorry" || kind === "bus" ? "driver" : "street"), seed + 1));
    }
    return g;
  }, [assets, kind, seed]);
  useEffect(
    () => () => {
      group.traverse((o) => {
        const own = o.userData.own as THREE.Material[] | undefined;
        own?.forEach((m) => m.dispose());
      });
    },
    [group],
  );
  return <primitive object={group} />;
}
