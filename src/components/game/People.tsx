"use client";

/**
 * People on the street, from Microsoft Rocketbox (MIT): six different Dhaka faces, sharing one set
 * of animations per build. Strollers round the pond, pedestrians on the footpath who stop for the
 * rickshaw, cha drinkers on the stall's plastic chairs, a man on his phone, and the passengers.
 */

import { useFrame, useLoader } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { type GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { ContactShadow } from "./Models";
import { accentOf } from "./Places";
import { initialTier, settingsFor } from "./quality";
import { roadside } from "./solids";
import { getUi, rider } from "./state";
import { glowTexture, glyphTexture, seeded } from "./textures";
import { PLACES, POND, RING, STALL_SEATS } from "./world";

export const PEOPLE = ["m15", "f06", "m17", "m04", "f11", "m05"] as const;
type Who = (typeof PEOPLE)[number];
type Clip = "walk" | "idle" | "wave" | "sit" | "phone";

const withMeshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

const LIGHT_CAST: readonly Who[] = PEOPLE.slice(0, 3);

/** How many different people this device loads: all six, or three on weak devices. The lists are
 * fixed, so loading and building them happens once. */
const cast = (): readonly Who[] => (settingsFor(initialTier()).lightModels ? LIGHT_CAST : PEOPLE);

/** Bodies of people the rickshaw bumps into, refreshed every frame. */
export const PEOPLE_BODIES: { x: number; z: number; r: number }[] = [];

type Assets = { bodies: Record<string, GLTF>; clips: Record<"m" | "f", THREE.AnimationClip[]> };

function useAssets(): Assets {
  const who = cast();
  const loaded = useLoader(
    GLTFLoader,
    [...who.map((w) => `/models/person-${w}.glb`), "/models/anims-m.glb", "/models/anims-f.glb"],
    withMeshopt,
  );
  return useMemo(() => {
    const bodies: Record<string, GLTF> = {};
    who.forEach((w, i) => (bodies[w] = loaded[i]));
    return { bodies, clips: { m: loaded[who.length].animations, f: loaded[who.length + 1].animations } };
  }, [loaded, who]);
}

/** One person: their own copy of a body, a mixer, and the clip they are playing. */
class Person {
  root = new THREE.Group();
  mixer: THREE.AnimationMixer;
  actions = new Map<Clip, THREE.AnimationAction>();
  current: Clip | null = null;
  /** Time not yet given to the mixer: people far away are animated every third frame. */
  owed = 0;
  frame = 0;
  /** Advance the animation; far from the rickshaw, only now and then, with the time saved up. */
  tick(dt: number) {
    this.owed += dt;
    const far = Math.hypot(this.root.position.x - rider.x, this.root.position.z - rider.z) > 25;
    this.frame = (this.frame + 1) % 3;
    if (far && this.frame !== 0) return;
    this.mixer.update(this.owed);
    this.owed = 0;
  }
  constructor(assets: Assets, public who: Who, tint?: THREE.ColorRepresentation) {
    const body = cloneSkinned(assets.bodies[who].scene);
    body.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      mesh.frustumCulled = false;
      // A second appearance of the same person wears differently dyed clothes (a copy of the body
      // material; the head keeps its own colours).
      if (!tint) return;
      mesh.material = ([] as THREE.Material[]).concat(mesh.material).map((m) => {
        if (!/body/i.test(m.name)) return m;
        const c = (m as THREE.MeshStandardMaterial).clone();
        c.color.set(tint);
        return c;
      });
    });
    this.root.add(body);
    this.mixer = new THREE.AnimationMixer(body);
    for (const clip of assets.clips[who[0] as "m" | "f"]) this.actions.set(clip.name as Clip, this.mixer.clipAction(clip));
  }
  play(name: Clip, fade = 0.35, offset = 0) {
    if (this.current === name) return;
    const next = this.actions.get(name) ?? this.actions.get("idle");
    if (!next) return;
    next.reset().play();
    if (offset) next.time = offset * next.getClip().duration;
    const prev = this.current ? this.actions.get(this.current) : null;
    if (prev && fade > 0) next.crossFadeFrom(prev, fade, false);
    else prev?.stop();
    this.current = name;
  }
}

/** A loop people walk along, with the distance round it. */
function loopOf(points: { x: number; z: number }[]) {
  const cum = [0];
  for (let i = 1; i <= points.length; i++) {
    const a = points[i - 1];
    const b = points[i % points.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const total = cum[points.length];
  const at = (d: number) => {
    const s = ((d % total) + total) % total;
    let i = 0;
    while (cum[i + 1] < s) i++;
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const t = (s - cum[i]) / (cum[i + 1] - cum[i] || 1);
    return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, heading: Math.atan2(b.x - a.x, b.z - a.z) };
  };
  return { total, at };
}

const POND_LOOP = loopOf(Array.from({ length: 96 }, (_, i) => ({ x: Math.cos((i / 96) * Math.PI * 2) * (POND.rx + 4), z: Math.sin((i / 96) * Math.PI * 2) * (POND.rz + 3.4) })));
const FOOTPATH = loopOf(roadside(1, RING.width / 2 + 0.75));
const WALK_SPEED = 1.35;

type Walker = { person: Person; loop: ReturnType<typeof loopOf>; d: number; dir: 1 | -1; speed: number; aside: number };

/** Everyone except the passenger. */
type CrowdState = { walkers: Walker[]; still: Person[] };

/** Who is where: strollers, pedestrians, cha drinkers and a man on his phone. */
function buildCrowd(assets: Assets, light: boolean): CrowdState {
  const rand = seeded(31);
  const who = cast();
  const pick = (i: number) => who[i % who.length];
  const walkers: Walker[] = [];
  const still: Person[] = [];
  // Whoever appears again gets differently dyed clothes.
  const seen = new Map<Who, number>();
  const TINTS = ["#b7c9ff", "#ffd2b0", "#c8f0c0"];
  const make = (w: Who) => {
    const n = seen.get(w) ?? 0;
    seen.set(w, n + 1);
    return new Person(assets, w, n > 0 ? TINTS[(n - 1) % TINTS.length] : undefined);
  };
  const add = (loop: ReturnType<typeof loopOf>, w: Who, d: number, dir: 1 | -1, speed: number) => {
    const person = make(w);
    person.play("walk", 0, rand());
    walkers.push({ person, loop, d, dir, speed, aside: 0 });
  };
  add(POND_LOOP, pick(1), 0, 1, 1.1);
  add(FOOTPATH, pick(2), FOOTPATH.total * 0.18, -1, WALK_SPEED);
  if (!light) {
    add(POND_LOOP, pick(4), POND_LOOP.total * 0.5, -1, 1.2);
    add(FOOTPATH, pick(3), FOOTPATH.total * 0.55, 1, WALK_SPEED * 0.95);
    add(FOOTPATH, pick(5), FOOTPATH.total * 0.8, -1, WALK_SPEED * 1.05);
  }
  // Cha drinkers on the stall's chairs, facing the counter; a man on his phone by the repair shop.
  const stall = PLACES.find((q) => q.kind === "stall");
  const repair = PLACES.find((q) => q.kind === "repair");
  const seats = light ? [STALL_SEATS[0]] : [STALL_SEATS[0], STALL_SEATS[2]];
  if (stall) {
    seats.forEach((seat, i) => {
      const person = make(pick(i === 0 ? 0 : 3));
      const c = Math.cos(stall.facing);
      const sn = Math.sin(stall.facing);
      const lz = stall.d / 2 + seat.z;
      person.root.position.set(stall.x + seat.x * c + lz * sn, 0, stall.z - seat.x * sn + lz * c);
      person.root.rotation.y = stall.facing + seat.turn;
      person.play("sit", 0, rand());
      still.push(person);
    });
  }
  if (repair && !light) {
    const person = make(pick(5));
    const c = Math.cos(repair.facing);
    const sn = Math.sin(repair.facing);
    const lx = -8.2;
    const lz = repair.d / 2 + 1.4;
    person.root.position.set(repair.x + lx * c + lz * sn, 0, repair.z - lx * sn + lz * c);
    person.root.rotation.y = repair.facing + 0.6;
    person.play("phone", 0, rand());
    still.push(person);
  }
  return { walkers, still };
}

/** Move everyone on by `dt`. Walkers step aside and slow down when the rickshaw comes close, as
 * people on a footpath do, instead of standing in its way. */
function stepCrowd(crowd: CrowdState, dt: number) {
  PEOPLE_BODIES.length = 0;
  for (const w of crowd.walkers) {
    const here = w.loop.at(w.d);
    // Away from the road (or the pond): the side to step to.
    const nx = Math.cos(here.heading);
    const nz = -Math.sin(here.heading);
    const out = nx * here.x + nz * here.z > 0 ? 1 : -1;
    const x = here.x + nx * out * w.aside;
    const z = here.z + nz * out * w.aside;
    const close = Math.hypot(rider.x - x, rider.z - z) < 3.6;
    w.aside += ((close ? 1.3 : 0) - w.aside) * Math.min(1, dt * 3);
    const speed = close ? w.speed * 0.35 : w.speed;
    w.d += w.dir * speed * dt;
    w.person.play("walk");
    const walk = w.person.actions.get("walk");
    if (walk) walk.timeScale = speed / WALK_SPEED;
    w.person.root.position.set(x, 0, z);
    w.person.root.rotation.y = here.heading + (w.dir < 0 ? Math.PI : 0);
    w.person.tick(dt);
    PEOPLE_BODIES.push({ x, z, r: 0.35 });
  }
  for (const person of crowd.still) {
    person.tick(dt);
    PEOPLE_BODIES.push({ x: person.root.position.x, z: person.root.position.z, r: 0.35 });
  }
}

/** Everyone except the passenger. */
export function Crowd() {
  const assets = useAssets();
  const light = settingsFor(initialTier()).lightModels;
  const group = useRef<THREE.Group>(null);
  const crowd = useRef<CrowdState | null>(null);

  useLayoutEffect(() => {
    const g = group.current;
    if (!g) return;
    const c = buildCrowd(assets, light);
    for (const w of c.walkers) g.add(w.person.root);
    for (const person of c.still) g.add(person.root);
    crowd.current = c;
    return () => {
      for (const w of c.walkers) g.remove(w.person.root);
      for (const person of c.still) g.remove(person.root);
      crowd.current = null;
      PEOPLE_BODIES.length = 0;
    };
  }, [assets, light]);

  useFrame((_, rawDt) => {
    if (crowd.current) stepCrowd(crowd.current, Math.min(rawDt, 0.05));
  });

  return <group ref={group} />;
}

/** The part of each wave clip where the arm is raised and waving (fractions of the clip). */
const WAVING = { f: [0.2, 0.42], m: [0.25, 0.68] } as const;

// The passenger sits here in the rickshaw's own space (front is +z); the sitting clip's hips are
// at chair height, so the body is raised to the rickshaw's seat.
const SEAT = { x: 0, y: 0.52, z: -0.62 };

/** The passenger: someone different each time, waving on the footpath, then sitting in the rickshaw. */
export function PassengerPerson() {
  const assets = useAssets();
  const group = useRef<THREE.Group>(null);
  const marker = useRef<THREE.Group>(null);
  const beacon = useRef<THREE.Mesh>(null);
  const beaconMat = useRef<THREE.MeshBasicMaterial>(null);
  const taka = useMemo(() => glyphTexture("৳", "#ffcf6e", "#00000000", 256), []);
  const glow = useMemo(() => glowTexture("#ffcf6e"), []);
  const beam = useMemo(() => beamTexture(), []);
  const state = useRef<{ people: Person[]; trip: object | null; person: Person | null }>({ people: [], trip: null, person: null });

  useLayoutEffect(() => {
    const g = group.current;
    if (!g) return;
    const people = cast().map((w) => new Person(assets, w));
    for (const person of people) {
      person.root.visible = false;
      g.add(person.root);
    }
    state.current = { people, trip: null, person: null };
    return () => {
      for (const person of people) g.remove(person.root);
    };
  }, [assets]);

  useFrame(({ clock }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const trip = getUi().trip;
    const s = state.current;
    // A new trip: a different person (never the same twice in a row).
    if (trip !== s.trip && (!trip || !s.trip || trip.at !== (s.trip as { at?: unknown }).at)) {
      if (s.person) s.person.root.visible = false;
      const others = s.people.filter((q) => q !== s.person);
      s.person = trip ? (others[Math.floor(Math.random() * others.length)] ?? s.people[0] ?? null) : null;
    }
    s.trip = trip;
    if (beacon.current) beacon.current.visible = !!trip && trip.phase === "riding";
    if (marker.current) marker.current.visible = !!trip && trip.phase === "waiting";
    const p = s.person;
    if (!trip || !p) return;
    p.root.visible = true;
    const t = clock.elapsedTime;
    if (trip.phase === "waiting") {
      p.root.position.set(trip.at.x, 0, trip.at.z);
      p.root.rotation.set(0, Math.atan2(-trip.at.nx, -trip.at.nz), 0);
      p.play("wave", 0.2);
      if (marker.current) {
        marker.current.position.set(trip.at.x, 2.35 + Math.sin(t * 2.4) * 0.12, trip.at.z);
      }
    } else {
      const c = Math.cos(rider.heading);
      const sn = Math.sin(rider.heading);
      p.root.position.set(rider.x + SEAT.x * c + SEAT.z * sn, SEAT.y, rider.z - SEAT.x * sn + SEAT.z * c);
      p.root.rotation.set(0, rider.heading, 0);
      p.play("sit", 0.25);
      const place = PLACES.find((q) => q.slug === trip.to);
      if (place && beacon.current && beaconMat.current) {
        beacon.current.position.set(place.anchor.x, 14, place.anchor.z);
        beaconMat.current.color.set(accentOf(place.slug));
        beaconMat.current.opacity = 0.42 + Math.sin(t * 2.2) * 0.12;
      }
    }
    p.mixer.update(dt);
    // Keep waving: loop only the stretch of the clip where the arm is up.
    if (p.current === "wave") {
      const a = p.actions.get("wave");
      if (a) {
        const d = a.getClip().duration;
        const [from, to] = WAVING[p.who[0] as "m" | "f"];
        if (a.time > to * d || a.time < from * d) a.time = from * d;
      }
    }
  });

  return (
    <>
      <group ref={group} />
      <group ref={marker} visible={false}>
        <sprite scale={[0.55, 0.55, 0.55]}>
          <spriteMaterial map={taka} transparent depthWrite={false} toneMapped={false} />
        </sprite>
        <sprite scale={[1.6, 1.6, 1.6]}>
          <spriteMaterial map={glow} transparent opacity={0.6} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
        </sprite>
      </group>
      <mesh ref={beacon} visible={false}>
        <cylinderGeometry args={[1.3, 1.3, 28, 20, 1, true]} />
        <meshBasicMaterial ref={beaconMat} map={beam} transparent depthWrite={false} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} toneMapped={false} />
      </mesh>
      <ContactShadowAt />
    </>
  );
}

/** The waiting passenger's shadow (it follows the trip spot). */
function ContactShadowAt() {
  const ref = useRef<THREE.Group>(null);
  useFrame(() => {
    const trip = getUi().trip;
    const g = ref.current;
    if (!g) return;
    g.visible = !!trip && trip.phase === "waiting";
    if (trip) g.position.set(trip.at.x, 0, trip.at.z);
  });
  return (
    <group ref={ref} visible={false}>
      <ContactShadow w={0.9} l={0.9} opacity={0.6} />
    </group>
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
