"use client";

/**
 * Passengers. Someone waits on the footpath, waving; stop beside them and they climb on and ask
 * for a project ("ভাই, যাবেন?"). Ride them there for the fare. They prefer places not found yet,
 * so carrying passengers is also a way round the whole portfolio.
 */

import { useFrame } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { aim, ContactShadow, reach, useModel } from "./Models";
import { accentOf } from "./Places";
import { roadside } from "./solids";
import { deliver, getUi, rider, setUi } from "./state";
import { glowTexture, glyphTexture } from "./textures";
import { PLACES, RING } from "./world";

/** Footpath spots where people wait, away from the shops' doors. */
const SPOTS = roadside(22, RING.width / 2 + 2.6).filter((s) =>
  PLACES.every((p) => Math.hypot(s.x - p.anchor.x, s.z - p.anchor.z) > p.anchor.r + 4),
);

export type TripEvents = { board: () => void; paid: () => void };

/** Decides when a passenger appears, when they board and when they arrive. */
export function TripDirector({ events }: { events: TripEvents }) {
  const nextAt = useRef(9);
  useFrame(({ clock }) => {
    const ui = getUi();
    if (!ui.started) return;
    const t = clock.elapsedTime;
    const trip = ui.trip;
    if (!trip) {
      if (t < nextAt.current) return;
      const unfound = PLACES.filter((p) => !ui.found.includes(p.slug));
      const pool = unfound.length ? unfound : PLACES;
      const to = pool[Math.floor(Math.random() * pool.length)];
      const far = (s: { x: number; z: number }, x: number, z: number) => Math.hypot(s.x - x, s.z - z);
      const near = SPOTS.filter((s) => {
        const d = far(s, rider.x, rider.z);
        return d > 25 && d < 120 && far(s, to.anchor.x, to.anchor.z) > 40;
      });
      const list = near.length ? near : SPOTS;
      const at = list[Math.floor(Math.random() * list.length)];
      const fare = Math.max(40, Math.round((30 + far(at, to.anchor.x, to.anchor.z) * 0.4) / 10) * 10);
      setUi({ trip: { phase: "waiting", at, to: to.slug, fare } });
      return;
    }
    if (trip.phase === "waiting") {
      if (Math.hypot(rider.x - trip.at.x, rider.z - trip.at.z) < 4.5 && Math.abs(rider.speed) < 2.5) {
        setUi({ trip: { ...trip, phase: "riding" } });
        events.board();
      }
    } else if (ui.near === trip.to) {
      deliver(trip.fare);
      events.paid();
      nextAt.current = t + 8;
    }
  });
  return null;
}

// Where the passenger sits, in the rickshaw's own space (front is +z).
const SEAT = { hips: new THREE.Vector3(0, 1.02, -0.72), foot: { x: 0.15, y: 0.5, z: -0.2 }, hand: { x: 0.17, y: 0.98, z: -0.42 } };

type Bones = Record<
  "hips" | "spine" | "neck" | "headTop" | "lUp" | "lLeg" | "lFoot" | "lToe" | "rUp" | "rLeg" | "rFoot" | "rToe" | "lArm" | "lFore" | "lHand" | "rArm" | "rFore" | "rHand",
  THREE.Object3D
>;

type PassengerRig = { bones: Bones; hipsHeight: number; len: Record<string, number>; left: number };

/** Find the passenger's bones and limb lengths, measured in their own space. */
function buildPassengerRig(person: THREE.Object3D): PassengerRig | null {
  const find = (n: string) => person.getObjectByName(n) as THREE.Object3D;
  const bones: Bones = {
    hips: find("Hips_01"),
    spine: find("Spine_02"),
    neck: find("Neck_05"),
    headTop: find("HeadTop_End_011"),
    lUp: find("LeftUpLeg_063"),
    lLeg: find("LeftLeg_064"),
    lFoot: find("LeftFoot_065"),
    lToe: find("LeftToeBase_066"),
    rUp: find("RightUpLeg_068"),
    rLeg: find("RightLeg_069"),
    rFoot: find("RightFoot_070"),
    rToe: find("RightToeBase_071"),
    lArm: find("LeftArm_013"),
    lFore: find("LeftForeArm_014"),
    lHand: find("LeftHand_017"),
    rArm: find("RightArm_039"),
    rFore: find("RightForeArm_040"),
    rHand: find("RightHand_043"),
  };
  if (Object.values(bones).some((b) => !b)) return null;
  person.updateMatrixWorld(true);
  const at = (o: THREE.Object3D) => person.worldToLocal(o.getWorldPosition(new THREE.Vector3()));
  const d = (a: THREE.Object3D, b: THREE.Object3D) => at(a).distanceTo(at(b));
  return {
    bones,
    hipsHeight: at(bones.hips).y,
    left: Math.sign(at(bones.lUp).x) || 1,
    len: {
      thigh: d(bones.lUp, bones.lLeg),
      shin: d(bones.lLeg, bones.lFoot),
      upper: d(bones.lArm, bones.lFore),
      fore: d(bones.lFore, bones.lHand),
      spine: d(bones.spine, bones.neck),
      neck: d(bones.neck, bones.headTop),
    },
  };
}

/** The passenger: waving on the footpath, or sitting in the rickshaw. */
export function PassengerFigure() {
  const gltf = useModel("human");
  const group = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const marker = useRef<THREE.Group>(null);
  const beacon = useRef<THREE.Mesh>(null);
  const beaconMat = useRef<THREE.MeshBasicMaterial>(null);
  const rig = useRef<PassengerRig | null>(null);
  const person = useMemo(() => {
    const copy = cloneSkinned(gltf.scene);
    copy.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      mesh.frustumCulled = false;
      // Not the puller's twin: the passenger's clothes are dyed blue (a copy, so the puller keeps his).
      const mat = mesh.material as THREE.MeshStandardMaterial;
      if (mat.name === "outfit") {
        mesh.material = mat.clone();
        (mesh.material as THREE.MeshStandardMaterial).color.set("#9db6ff");
      }
    });
    return copy;
  }, [gltf]);
  const taka = useMemo(() => glyphTexture("৳", "#ffcf6e", "#00000000", 256), []);
  const glow = useMemo(() => glowTexture("#ffcf6e"), []);
  const beam = useMemo(() => beamTexture(), []);

  useLayoutEffect(() => {
    rig.current = buildPassengerRig(person);
  }, [person]);

  const tmp = useMemo(
    () => ({ fwd: new THREE.Vector3(), up: new THREE.Vector3(), side: new THREE.Vector3(), a: new THREE.Vector3(), b: new THREE.Vector3(), pole: new THREE.Vector3() }),
    [],
  );

  useFrame(({ clock }) => {
    const g = group.current;
    const r = rig.current;
    const trip = getUi().trip;
    if (!g || !body.current || !r) return;
    g.visible = !!trip;
    if (beacon.current) beacon.current.visible = !!trip && trip.phase === "riding";
    if (!trip) return;
    const t = clock.elapsedTime;
    const { bones: b, len, left } = r;
    const v = tmp;
    const local = (x: number, y: number, z: number, out: THREE.Vector3) => g.localToWorld(out.set(x, y, z));

    if (trip.phase === "waiting") {
      // On the footpath, facing the road.
      g.position.set(trip.at.x, 0, trip.at.z);
      g.rotation.set(0, Math.atan2(-trip.at.nx, -trip.at.nz), 0);
      body.current.position.set(0, 0, 0);
      g.updateMatrixWorld(true);
      v.fwd.set(0, 0, 1).transformDirection(g.matrixWorld);
      v.up.set(0, 1, 0);
      v.side.set(left, 0, 0).transformDirection(g.matrixWorld);
      // Stand straight, legs down.
      for (const [up, leg, foot, s] of [
        [b.lUp, b.lLeg, b.lFoot, 1],
        [b.rUp, b.rLeg, b.rFoot, -1],
      ] as const) {
        up.getWorldPosition(v.a);
        v.b.copy(v.a).addScaledVector(v.up, -len.thigh).addScaledVector(v.side, 0.02 * s);
        aim(up, leg, v.b);
        aim(leg, foot, v.b.addScaledVector(v.up, -len.shin));
      }
      b.hips.getWorldPosition(v.a);
      aim(b.spine, b.neck, v.b.copy(v.a).addScaledVector(v.up, len.spine * 3));
      // One arm hangs, the other waves for a rickshaw.
      b.lArm.getWorldPosition(v.a);
      aim(b.lArm, b.lFore, v.b.copy(v.a).addScaledVector(v.up, -len.upper).addScaledVector(v.side, 0.08));
      b.lFore.getWorldPosition(v.a);
      aim(b.lFore, b.lHand, v.b.copy(v.a).addScaledVector(v.up, -len.fore).addScaledVector(v.fwd, 0.05));
      const wave = Math.sin(t * 7) * 0.22;
      b.rArm.getWorldPosition(v.a);
      aim(b.rArm, b.rFore, v.b.copy(v.a).addScaledVector(v.up, len.upper * 0.75).addScaledVector(v.side, -len.upper * 0.6).addScaledVector(v.fwd, 0.15));
      b.rFore.getWorldPosition(v.a);
      aim(b.rFore, b.rHand, v.b.copy(v.a).addScaledVector(v.up, len.fore * 0.95).addScaledVector(v.side, -wave));
      if (marker.current) {
        marker.current.visible = true;
        marker.current.position.y = 2.35 + Math.sin(t * 2.4) * 0.12;
      }
    } else {
      // In the rickshaw: hips on the seat, feet on the footboard, hands on the knees.
      g.position.set(rider.x, 0, rider.z);
      g.rotation.set(0, rider.heading, 0);
      body.current.position.set(SEAT.hips.x, SEAT.hips.y - r.hipsHeight, SEAT.hips.z);
      g.updateMatrixWorld(true);
      v.fwd.set(0, 0, 1).transformDirection(g.matrixWorld);
      v.up.set(0, 1, 0);
      v.side.set(left, 0, 0).transformDirection(g.matrixWorld);
      b.hips.getWorldPosition(v.a);
      aim(b.spine, b.neck, v.b.copy(v.a).addScaledVector(v.up, len.spine).addScaledVector(v.fwd, -0.06));
      b.neck.getWorldPosition(v.a);
      aim(b.neck, b.headTop, v.b.copy(v.a).addScaledVector(v.up, len.neck).addScaledVector(v.fwd, len.neck * 0.2));
      for (const [up, leg, foot, toe, s] of [
        [b.lUp, b.lLeg, b.lFoot, b.lToe, 1],
        [b.rUp, b.rLeg, b.rFoot, b.rToe, -1],
      ] as const) {
        local(SEAT.foot.x * left * s, SEAT.foot.y, SEAT.foot.z, v.a);
        v.pole.copy(v.fwd).addScaledVector(v.up, 0.6);
        reach(up, leg, foot, v.a, v.pole, len.thigh, len.shin);
        aim(foot, toe, v.b.copy(v.a).addScaledVector(v.fwd, 0.15).addScaledVector(v.up, -0.05));
      }
      for (const [arm, fore, hand, s] of [
        [b.lArm, b.lFore, b.lHand, 1],
        [b.rArm, b.rFore, b.rHand, -1],
      ] as const) {
        local(SEAT.hand.x * left * s, SEAT.hand.y, SEAT.hand.z, v.a);
        v.pole.copy(v.up).multiplyScalar(-1).addScaledVector(v.side, 0.5 * s).addScaledVector(v.fwd, -0.4);
        reach(arm, fore, hand, v.a, v.pole, len.upper, len.fore);
      }
      if (marker.current) marker.current.visible = false;
      // A light over where they want to go.
      const place = PLACES.find((p) => p.slug === trip.to);
      if (place && beacon.current && beaconMat.current) {
        beacon.current.position.set(place.anchor.x, 14, place.anchor.z);
        beaconMat.current.color.set(accentOf(place.slug));
        beaconMat.current.opacity = 0.42 + Math.sin(t * 2.2) * 0.12;
      }
    }
  });

  return (
    <>
      <group ref={group} visible={false}>
        <group ref={body}>
          <primitive object={person} />
        </group>
        <group ref={marker} position={[0, 2.35, 0]}>
          <sprite scale={[0.55, 0.55, 0.55]}>
            <spriteMaterial map={taka} transparent depthWrite={false} toneMapped={false} />
          </sprite>
          <sprite scale={[1.6, 1.6, 1.6]}>
            <spriteMaterial map={glow} transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
          </sprite>
        </group>
        <ContactShadow w={0.9} l={0.9} opacity={0.6} />
      </group>
      <mesh ref={beacon} visible={false}>
        <cylinderGeometry args={[1.3, 1.3, 28, 20, 1, true]} />
        <meshBasicMaterial ref={beaconMat} map={beam} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
    </>
  );
}

/** A vertical fade for the destination's light column: bright at the ground, gone at the top. */
function beamTexture() {
  const c = document.createElement("canvas");
  c.width = 8;
  c.height = 256;
  const ctx = c.getContext("2d");
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, "rgba(255,255,255,0)");
    g.addColorStop(0.75, "rgba(255,255,255,0.55)");
    g.addColorStop(1, "rgba(255,255,255,0.95)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 8, 256);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
