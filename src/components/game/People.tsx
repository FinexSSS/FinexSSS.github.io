"use client";

/**
 * People on the street, from Microsoft Rocketbox (MIT): six different Dhaka faces, sharing one set
 * of animations per build: strollers, pedestrians, the people who keep the shops, their customers,
 * and the passengers.
 */

import { useFrame, useLoader } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { type GLTF, GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";

import { stepAt, voiceAt } from "./audio";
import { ContactShadow, reach, singlePass } from "./Models";
import { accentOf } from "./Places";
import { initialTier, isPhone, settingsFor, type Tier } from "./quality";
import { claimShelter, type Cover, covered, COVERS, releaseShelter, routeTo, type Shelter } from "./shelter";
import { pushOut, roadside, SOLIDS } from "./solids";
import { getUi, rider, say, setUi, type Trip } from "./state";
import { glowTexture, glyphTexture, seeded } from "./textures";
import { type PlaceKind, PLACES, POND, RING, SHOP, STALL, VENDORS } from "./world";

export const PEOPLE = ["m15", "f06", "m17", "m04", "f11", "m05", "f10", "f16", "m08"] as const;
export type Who = (typeof PEOPLE)[number];
export type Clip = "walk" | "idle" | "wave" | "sit" | "phone" | "drink" | "talk" | "work" | "worktable" | "clap" | "deny" | "sad" | "crouch" | "laugh" | "angry" | "cry" | "run" | "umbrella";
/** A body: one of the grown-ups, or a child (a boy, a girl; see Life.tsx). */
export type Body = Who | "mk1" | "fk1";

const withMeshopt = (loader: GLTFLoader) => {
  loader.setMeshoptDecoder(MeshoptDecoder);
};

const LIGHT_CAST: readonly Who[] = PEOPLE.slice(0, 3);
const MID_CAST: readonly Who[] = PEOPLE.slice(0, 6);

/** How many different people this device loads: all nine on strong devices (with the two women
 * in burqas and the man in an office shirt), six on most, three on weak ones. The lists are fixed,
 * so loading and building them happens once. */
export const cast = (): readonly Who[] => (initialTier() === "high" ? PEOPLE : settingsFor(initialTier()).lightModels ? LIGHT_CAST : MID_CAST);

/** Bodies of people the rickshaw bumps into, refreshed every frame. */
export const PEOPLE_BODIES: { x: number; z: number; r: number }[] = [];

export type Assets = { bodies: Record<string, GLTF>; clips: Record<"m" | "f", THREE.AnimationClip[]> };

export function useAssets(): Assets {
  const who = cast();
  const loaded = useLoader(
    GLTFLoader,
    [...who.map((w) => `/models/person-${w}.glb`), "/models/anims-m.glb", "/models/anims-f.glb"],
    withMeshopt,
  );
  return useMemo(() => {
    const bodies: Record<string, GLTF> = {};
    who.forEach((w, i) => {
      bodies[w] = loaded[i];
      singlePass(loaded[i].scene);
      markBody(loaded[i].scene);
    });
    // The clips also move a "footsteps" helper the bodies do not have; three.js warns about every
    // such track, for every person, so it goes.
    const clean = (clips: THREE.AnimationClip[]) => {
      for (const c of clips) c.tracks = c.tracks.filter((k) => !k.name.startsWith("Bip01_Footsteps"));
      return clips;
    };
    return { bodies, clips: { m: clean(loaded[who.length].animations), f: clean(loaded[who.length + 1].animations) } };
  }, [loaded, who]);
}

/** What someone on the street is doing, which decides what they say when asked for a ride. */
export type Role = "walker" | "worker" | "sitter" | "puller";

/** Someone on the street who could be asked for a ride, and where they were before. */
type StreetPerson = {
  person: Person;
  role: Role;
  home: { x: number; y: number; z: number; heading: number; clip: Clip };
  /** Taken away from what they were doing: talking the fare over, or riding. */
  borrowed: boolean;
  askedAt: number;
};

/** Everyone on the street (Crowd fills it). */
export const STREET: StreetPerson[] = [];

/** Whether the passenger bodies are ready, so trips can start. */
export const passengers = { ready: false };

/** The closest person to (x, z), within a few metres, not asked in the last 45 s. */
export function nearestAskable(x: number, z: number) {
  const now = performance.now() / 1000;
  let best: { index: number; entry: StreetPerson } | null = null;
  let bestD = 3.8;
  STREET.forEach((entry, index) => {
    if (entry.borrowed || now - entry.askedAt < 45 || !entry.person.root.visible) return;
    const p = entry.person.root.position;
    const d = Math.hypot(p.x - x, p.z - z);
    if (d < bestD) {
      bestD = d;
      best = { index, entry };
    }
  });
  return best as { index: number; entry: StreetPerson } | null;
}

/** Someone asked on the street goes back to what they were doing, where they were doing it. */
export function giveBack(i: number) {
  const s = STREET[i];
  if (!s) return;
  s.borrowed = false;
  s.person.root.position.set(s.home.x, s.home.y, s.home.z);
  s.person.root.rotation.y = s.home.heading;
  s.person.play(s.home.clip, 0.3);
}

const roleOf = (clip: Clip): Role => (clip === "sit" || clip === "drink" ? "sitter" : clip === "work" || clip === "worktable" || clip === "talk" ? "worker" : "walker");

/** Two skeletons are the same if they move the same bones with the same bind pose. */
function sameBinding(a: THREE.Skeleton, b: THREE.Skeleton) {
  if (a.bones.length !== b.bones.length) return false;
  for (let i = 0; i < a.bones.length; i++) {
    if (a.bones[i] !== b.bones[i] || !a.boneInverses[i].equals(b.boneInverses[i])) return false;
  }
  return true;
}

/**
 * How someone looks: skin browned to a Bangladeshi tone, clothes recoloured (or left as they are),
 * and maybe a tupi, a gamcha over the shoulder, or an orna.
 */
export type Look = { skin: THREE.Color; cloth: THREE.Color | null; tupi: boolean; gamcha: string | null; orna: string | null; lungi: THREE.Color | null };

/**
 * How someone dresses: on the street, as anyone; at work (shopkeepers, vendors, pullers) and at the
 * wheel of a CNG, bus or lorry, mostly in a checked lungi with a vest or an old shirt, a gamcha
 * over the shoulder; at the wheel of a car, in a pressed shirt and trousers.
 */
export type Dress = "street" | "worker" | "driver" | "chauffeur";

/** How much each body's skin is darkened (the Rocketbox faces are mostly pale). */
const SKIN: Record<string, [number, number, number]> = {
  mk1: [0.7, 0.58, 0.48],
  fk1: [0.72, 0.6, 0.5],
  m04: [1, 1, 1],
  m05: [0.6, 0.48, 0.4],
  m15: [0.86, 0.76, 0.67],
  m17: [0.8, 0.68, 0.58],
  f06: [0.72, 0.6, 0.5],
  f11: [0.74, 0.62, 0.52],
  f10: [0.74, 0.62, 0.52],
  f16: [0.74, 0.62, 0.52],
  m08: [0.62, 0.5, 0.42],
};

/** Colours Dhaka wears: panjabi and shirts for men, salwar kameez for women. */
const MEN = ["#f2efe6", "#e8dcc0", "#a9c4e8", "#9aa0a6", "#7a2430", "#6b6b3a", "#2c3e66", "#f2efe6"];
const WOMEN = ["#e05a8a", "#8a1e3c", "#2aa198", "#e8b923", "#3f8f4a", "#7b4fa0", "#e07a2e", "#c2185b"];
const GAMCHA = ["#c62828", "#2e7d32", "#1565c0"];
/** Lungis: checked cotton in blues, greens, maroons and browns. */
const LUNGI = ["#1f3f7a", "#2c5e3a", "#6b1f2a", "#4a3b2a", "#1d4f5c", "#3b2f6b", "#5a5a2a"];
/** What men in lungis wear above: a white vest, or a faded shirt. */
const VEST = ["#ece8dc", "#e8e2d2", "#d9d4c4"];
const OLD_SHIRT = ["#8a8f96", "#a8b4c4", "#7a6a55", "#5b6b7a", "#b8a888", "#6e7f5e"];
const CHAUFFEUR = ["#f2f2f0", "#dfe8f2", "#cfd8e4"];

/** A look for the `n`th person of body `who`: varied, but the same every visit. */
export function lookFor(who: Body, n: number, dress: Dress = "street"): Look {
  const rand = seeded(who.charCodeAt(1) * 31 + who.charCodeAt(2) * 7 + n * 101 + dress.length * 977);
  const male = who[0] === "m";
  const [r, g, b] = SKIN[who] ?? [0.85, 0.74, 0.64];
  // Everyone a shade of their own: the same body twice is not the same man.
  const shade = 0.88 + rand() * 0.16;
  const pickOf = (list: string[]) => new THREE.Color(list[Math.floor(rand() * list.length)]);
  // A burqa stays the colour it is.
  const burqa = who === "f10" || who === "f16";
  const lungiChance = !male ? 0 : dress === "driver" ? 0.75 : dress === "worker" ? 0.6 : dress === "street" ? 0.2 : 0;
  const lungi = rand() < lungiChance ? pickOf(LUNGI) : null;
  let cloth: THREE.Color | null;
  if (burqa) cloth = null;
  else if (dress === "chauffeur") cloth = pickOf(CHAUFFEUR);
  else if (lungi) cloth = rand() < 0.45 ? pickOf(VEST) : pickOf(OLD_SHIRT);
  // The first of each keeps the clothes it came in; the rest get local colours.
  else cloth = n === 0 && dress === "street" && rand() < 0.6 ? null : pickOf(male ? MEN : WOMEN);
  const working = dress === "worker" || dress === "driver";
  return {
    skin: new THREE.Color(r * shade, g * shade, b * shade),
    cloth,
    tupi: male && who !== "m15" && dress !== "chauffeur" && rand() < (working ? 0.35 : 0.25),
    gamcha: male && dress !== "chauffeur" && rand() < (working ? 0.55 : 0.3) ? GAMCHA[Math.floor(rand() * GAMCHA.length)] : null,
    // Women not in hijab often wear an orna over the kameez.
    orna: !male && who !== "f06" && cloth ? `#${cloth.clone().offsetHSL(0.06, 0, 0.12).getHexString()}` : null,
    lungi,
  };
}

/**
 * Where on the body each vertex is, in its rest pose, as a fraction of the body's height (feet at
 * 0): `aBind`, so the clothes shader can tell a lungi's place (below the waist) from a shirt's.
 * Done once per body; every copy shares the geometry.
 */
export function markBody(body: THREE.Object3D) {
  const meshes: THREE.SkinnedMesh[] = [];
  body.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) meshes.push(o as THREE.SkinnedMesh);
  });
  if (!meshes.length || meshes.every((m) => m.geometry.attributes.aBind)) return;
  const box = new THREE.Box3();
  for (const m of meshes) {
    m.geometry.computeBoundingBox();
    if (m.geometry.boundingBox) box.union(m.geometry.boundingBox);
  }
  const h = box.max.y - box.min.y || 1;
  const cx = (box.min.x + box.max.x) / 2;
  const cz = (box.min.z + box.max.z) / 2;
  for (const m of meshes) {
    const pos = m.geometry.attributes.position;
    const out = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) out.set([(pos.getX(i) - cx) / h, (pos.getY(i) - box.min.y) / h, (pos.getZ(i) - cz) / h], i * 3);
    m.geometry.setAttribute("aBind", new THREE.BufferAttribute(out, 3));
  }
}

/**
 * Someone coming or going fades like a screen door: fewer and fewer of their pixels are drawn, in
 * a fixed 4 x 4 pattern, until none are (`uFade` from 1 to 0). No see-through sorting, no popping.
 */
function withDissolve(fragmentShader: string) {
  return fragmentShader
    .replace("#include <common>", "#include <common>\nuniform float uFade;")
    .replace(
      "#include <clipping_planes_fragment>",
      `#include <clipping_planes_fragment>
      {
        const float bayer[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
        ivec2 cell = ivec2(mod(gl_FragCoord.xy, 4.0));
        if ((bayer[cell.x + cell.y * 4] + 0.5) / 16.0 > uFade) discard;
      }`,
    );
}

/** A copy of one of a person's other materials (hair, eyelashes) that fades with them. */
function fading(m: THREE.Material, fade: { value: number }) {
  const c = m.clone();
  c.onBeforeCompile = (shader) => {
    shader.uniforms.uFade = fade;
    shader.fragmentShader = withDissolve(shader.fragmentShader);
  };
  c.customProgramCacheKey = () => "dhaka-fade";
  return c;
}

/**
 * The body and head materials, changed in the shader: pixels that look like skin (warm, a little
 * saturated, not dark) are browned; the rest, the clothes, take the new colour with their own
 * shading. One shader for everyone; the colours (and how faded they are) are per person.
 */
export function dressed(m: THREE.Material, look: Look, fade = { value: 1 }) {
  const c = (m as THREE.MeshStandardMaterial).clone();
  const uniforms = {
    uSkin: { value: look.skin },
    uCloth: { value: look.cloth ?? new THREE.Color(1, 1, 1) },
    uClothMix: { value: look.cloth && /body/i.test(m.name) ? 0.82 : 0 },
    uLungi: { value: look.lungi ?? new THREE.Color(0, 0, 0) },
    uLungiOn: { value: look.lungi && /body/i.test(m.name) ? 1 : 0 },
    uFade: fade,
  };
  c.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 aBind;\nvarying vec3 vBind;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvBind = aBind;");
    shader.fragmentShader = withDissolve(shader.fragmentShader)
      .replace("#include <common>", "#include <common>\nuniform vec3 uSkin;\nuniform vec3 uCloth;\nuniform float uClothMix;\nuniform vec3 uLungi;\nuniform float uLungiOn;\nvarying vec3 vBind;")
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
        {
          vec3 cc = diffuseColor.rgb;
          float mx = max(cc.r, max(cc.g, cc.b));
          float mn = min(cc.r, min(cc.g, cc.b));
          float sat = (mx - mn) / max(mx, 1e-3);
          float skin = step(cc.b, cc.g) * step(cc.g, cc.r) * smoothstep(0.1, 0.22, sat) * (1.0 - smoothstep(0.62, 0.8, sat)) * smoothstep(0.04, 0.12, mx);
          float lum = dot(cc, vec3(0.299, 0.587, 0.114));
          vec3 cloth = mix(cc, lum * uCloth * 1.9, uClothMix);
          // A lungi from the waist down: checked, lines running round and down, in its own colour.
          if (uLungiOn > 0.5 && vBind.y < 0.55) {
            float ring = fract(atan(vBind.x, vBind.z) * 3.2);
            float down = fract(vBind.y * 15.0);
            float lines = max(step(0.84, ring), step(0.84, down)) * 0.5 + step(0.5, fract(vBind.y * 3.75)) * 0.12;
            cloth = mix(uLungi, vec3(0.92, 0.9, 0.84), lines) * (0.35 + lum * 1.3);
          }
          diffuseColor.rgb = mix(cloth, cc * uSkin, skin);
        }`,
      );
  };
  c.customProgramCacheKey = () => "dhaka-person";
  return c;
}

/** A checked cloth texture for gamchas. */
const checks = new Map<string, THREE.Texture>();
function checkTexture(colour: string) {
  let t = checks.get(colour);
  if (t) return t;
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, 64, 64);
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (let i = 0; i < 64; i += 16) {
      ctx.fillRect(i, 0, 5, 64);
      ctx.fillRect(0, i, 64, 5);
    }
  }
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 4);
  checks.set(colour, t);
  return t;
}

export const ACCESSORY = {
  cap: new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
  strip: new THREE.BoxGeometry(1, 1, 1),
  white: new THREE.MeshStandardMaterial({ color: "#f4f2ea", roughness: 0.9 }),
};

/**
 * Put a tupi on the head, a gamcha over the left shoulder, an orna round the neck: placed in the
 * body's rest pose in the street's own space, then fixed to the bone they move with.
 */
export function accessorise(body: THREE.Object3D, look: Look) {
  if (!look.tupi && !look.gamcha && !look.orna) return;
  body.updateWorldMatrix(true, true);
  const bone = (name: string) => body.getObjectByName(name);
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const head = bone("Bip01_Head");
  const neck = bone("Bip01_Neck");
  const lArm = bone("Bip01_L_UpperArm");
  const rArm = bone("Bip01_R_UpperArm");
  const spine = bone("Bip01_Spine2");
  const add = (parent: THREE.Object3D | undefined, mesh: THREE.Mesh, pos: THREE.Vector3, scale: THREE.Vector3) => {
    if (!parent) return;
    mesh.position.copy(pos);
    mesh.scale.copy(scale);
    body.add(mesh);
    mesh.updateWorldMatrix(true, false);
    parent.attach(mesh);
  };
  if (look.tupi && head && neck) {
    // On top of the head: the head bone is at its base; the crown is about 0.17 m above the neck.
    const top = at(neck).add(new THREE.Vector3(0, 0.205, 0.005));
    add(head, new THREE.Mesh(ACCESSORY.cap, ACCESSORY.white), top, new THREE.Vector3(0.095, 0.055, 0.105));
  }
  if (look.gamcha && neck && lArm) {
    // Over the left shoulder, hanging down the front and the back.
    const shoulder = at(neck).lerp(at(lArm), 0.55).add(new THREE.Vector3(0, 0.03, 0));
    const mat = new THREE.MeshStandardMaterial({ map: checkTexture(look.gamcha), roughness: 0.95 });
    add(bone("Bip01_L_Clavicle") ?? neck, new THREE.Mesh(ACCESSORY.strip, mat), shoulder.clone().add(new THREE.Vector3(0, -0.2, 0.11)), new THREE.Vector3(0.13, 0.42, 0.015));
    add(bone("Bip01_L_Clavicle") ?? neck, new THREE.Mesh(ACCESSORY.strip, mat), shoulder.clone().add(new THREE.Vector3(0, -0.22, -0.1)), new THREE.Vector3(0.13, 0.46, 0.015));
  }
  if (look.orna && spine && lArm && rArm) {
    // Over both shoulders and down the front, the two ends falling in a V toward the waist: thin
    // strips of cloth (wide flat boards looked like cardboard).
    const mat = new THREE.MeshStandardMaterial({ color: look.orna, roughness: 0.9, side: THREE.DoubleSide });
    for (const [arm, sign] of [
      [lArm, 1],
      [rArm, -1],
    ] as const) {
      const s = at(neck ?? spine).lerp(at(arm), 0.55);
      const strip = new THREE.Mesh(ACCESSORY.strip, mat);
      strip.rotation.z = -0.3 * sign;
      strip.rotation.x = -0.12;
      add(spine, strip, s.clone().add(new THREE.Vector3(-0.05 * sign, -0.21, 0.1)), new THREE.Vector3(0.09, 0.44, 0.008));
    }
  }
}

/** Beyond this, people are not drawn: at night, down the street, they are a few pixels tall (and
 * fewer still on a phone's small screen). */
export const viewDistance = () => (isPhone() ? 45 : 62);

/** One person: their own copy of a body, a mixer, and the clip they are playing. */
export class Person {
  root = new THREE.Group();
  mixer: THREE.AnimationMixer;
  actions = new Map<Clip, THREE.AnimationAction>();
  current: Clip | null = null;
  /** Time not yet given to the mixer: people further away are animated every few frames. */
  owed = 0;
  frame = 0;
  /** The body's skeletons (one, normally), and whether its bones moved this frame. */
  skeletons: THREE.Skeleton[] = [];
  dirty = true;
  /** Their place on the street, if they have one. */
  street: StreetPerson | null = null;
  /** How much of them is drawn (0 to 1), shared by all their materials; and where it is heading
   * when they come or go (`fadeTo`), apart from fading out at the edge of sight. */
  fadeU = { value: 1 };
  fade = 1;
  fadeTo = 1;
  /** Something done after each animation step while close (a scratch, holding a hand): bones
   * moved by hand on top of the clip. Close by, someone with one is animated every frame. */
  after: ((dt: number) => void) | null = null;
  /** Someone who never moves (only fades): posed once when first seen, then left as they are, with
   * nothing worked out for them again. */
  frozen = false;
  posed = false;
  /** What they wear (tupi, gamcha, orna): hidden once they are mostly faded. */
  worn: THREE.Object3D[] = [];
  /** Fade toward `fadeTo`, and out toward the edge of sight; draw them only while any of them shows. */
  fadeBy(dt: number, distance: number) {
    this.fade += Math.sign(this.fadeTo - this.fade) * Math.min(Math.abs(this.fadeTo - this.fade), dt * 1.25);
    const f = this.fade * THREE.MathUtils.clamp((viewDistance() - distance) / 9, 0, 1);
    this.fadeU.value = f;
    for (const w of this.worn) w.visible = f > 0.5;
    return f > 0.01;
  }
  /** Advance the animation: every frame up close, every second or fourth frame further off (with
   * the time saved up), and not at all, nor drawn, once out of sight down the street. Someone who
   * stands still and was not animated this frame keeps last frame's bones: three.js is told not to
   * work their skeleton out again. */
  tick(dt: number, moving = false) {
    this.owed = Math.min(this.owed + dt, 1);
    const d = Math.hypot(this.root.position.x - rider.x, this.root.position.z - rider.z);
    const visible = this.fadeBy(dt, d);
    this.root.visible = visible;
    if (this.frozen) {
      const first = visible && !this.posed;
      if (first) {
        this.mixer.update(0);
        this.after?.(0);
        this.posed = true;
      }
      this.dirty = first;
      this.root.matrixWorldAutoUpdate = first;
      return;
    }
    let animated = false;
    if (visible) {
      this.frame = (this.frame + 1) % 4;
      const close = !!this.after && d < 22;
      const every = close ? 1 : d > 25 ? 4 : d > 12 || !moving ? 2 : 1;
      if (this.frame % every === 0) {
        this.mixer.update(this.owed);
        this.owed = 0;
        animated = true;
        if (close) this.after?.(dt);
      }
    }
    this.dirty = visible && (animated || moving);
    this.root.matrixWorldAutoUpdate = this.dirty;
  }
  constructor(assets: Assets, public who: Body, look: Look = lookFor(who, 0)) {
    const body = cloneSkinned(assets.bodies[who].scene);
    // Each person's own copy of the body and head materials, with their skin and clothes (one copy
    // per material, shared by the meshes using it). A mesh keeps a single material as a single
    // material: wrapped in a list, three.js would not draw it.
    const own = new Map<THREE.Material, THREE.Material>();
    const dye = (m: THREE.Material) => {
      let c = own.get(m);
      if (!c) own.set(m, (c = /body|head/i.test(m.name) ? dressed(m, look, this.fadeU) : fading(m, this.fadeU)));
      return c;
    };
    body.traverse((o) => {
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isSkinnedMesh) return;
      mesh.frustumCulled = false;
      mesh.material = Array.isArray(mesh.material) ? mesh.material.map(dye) : dye(mesh.material);
      // Cloning gives each part of the body (clothes, head, hair) its own copy of the same
      // skeleton, and three.js works out and uploads every copy every frame. Parts bound the same
      // way share one.
      const same = this.skeletons.find((k) => sameBinding(k, mesh.skeleton));
      if (same) mesh.bind(same, mesh.bindMatrix);
      else this.skeletons.push(mesh.skeleton);
    });
    // Between animation frames, someone standing still keeps last frame's bones (see tick).
    for (const k of this.skeletons) {
      const update = k.update.bind(k);
      k.update = () => {
        if (this.dirty) update();
      };
    }
    accessorise(body, look);
    body.traverse((o) => {
      if ((o as THREE.Mesh).isMesh && !(o as THREE.SkinnedMesh).isSkinnedMesh) this.worn.push(o);
    });
    this.root.add(body);
    // three.js skips only the root's own matrix when told not to update it, and still works out
    // every bone below it each frame: while they are hidden or holding still (see tick), skip all
    // of them.
    const update = this.root.updateMatrixWorld.bind(this.root);
    this.root.updateMatrixWorld = (force?: boolean) => {
      if (this.root.matrixWorldAutoUpdate) update(force);
    };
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
export function loopOf(points: { x: number; z: number }[]) {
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

export const POND_LOOP = loopOf(Array.from({ length: 96 }, (_, i) => ({ x: Math.cos((i / 96) * Math.PI * 2) * (POND.rx + 4), z: Math.sin((i / 96) * Math.PI * 2) * (POND.rz + 3.4) })));
export const FOOTPATH = loopOf(roadside(1, RING.width / 2 + 0.75));
export const WALK_SPEED = 1.35;
/** How fast the run clip goes at its own pace (its stride: 1.85 m in 0.77 s, 1.89 m in 0.83 s). */
export const RUN_SPEED = 2.35;

/** Someone walking a loop, and how far into their next step they are (for the sound of it). */
type Walker = { person: Person; loop: ReturnType<typeof loopOf>; d: number; dir: 1 | -1; speed: number; aside: number; stride: number; halt?: number };

const headAt = new THREE.Vector3();
const handAt = new THREE.Vector3();
const reachFor = new THREE.Vector3();
const elbow = new THREE.Vector3();

/** Rain: umbrellas open one by one (each walker in their own moment), held up over the head, the
 * right arm raised to hold it; the first to open near the rickshaw stops and curses the weather. */
function stepBrollies(crowd: CrowdState, dt: number) {
  const raining = getUi().rain;
  const started = raining && !crowd.wasRaining;
  crowd.wasRaining = raining;
  let cursed = !started;
  for (const b of crowd.brollies) {
    const p = b.person;
    if (started) b.pause = b.delay;
    if (raining && b.pause > 0) b.pause -= dt;
    const want = raining && b.pause <= 0 ? 1 : 0;
    const before = b.open;
    b.open += Math.sign(want - b.open) * Math.min(Math.abs(want - b.open), dt / 0.7);
    // Someone standing about takes the umbrella pose to open it, and goes back to what they were doing.
    if (b.dry) p.play(b.open > 0.01 ? "umbrella" : b.dry, 0.4);
    b.mesh.visible = b.open > 0.01 && p.root.visible;
    if (!b.mesh.visible || !b.head) continue;
    b.head.getWorldPosition(headAt);
    if (b.hand) b.hand.getWorldPosition(handAt);
    else handAt.copy(headAt).setY(headAt.y - 0.3);
    holdUmbrella(b.canopy, b.stick, headAt, handAt, b.open);
    // Just opened, close to the rickshaw: stop, look up, and say what everyone says.
    if (!cursed && before < 0.05 && b.open >= 0.05 && Math.hypot(rider.x - headAt.x, rider.z - headAt.z) < 16 && getUi().started) {
      cursed = true;
      if (b.walker) b.walker.halt = 2.6;
      const male = p.who[0] === "m";
      say(male ? "ধুর! এই অসময়ের বৃষ্টি আর থামবে না!" : "উফ! আবার বৃষ্টি! কাপড় সব ভিজে গেল!", male ? "Ugh! This untimely rain won't ever stop!" : "Ugh! Rain again! My clothes are soaked!", () => (p.root.visible ? { x: p.root.position.x, y: 1.95, z: p.root.position.z } : null), 3.2);
      voiceAt(male ? "man" : "woman", true, p.root.position.x, 1.5, p.root.position.z);
    }
  }
}

/** The right arm raised to hold an umbrella's stick, in front of the face (on top of the walk). */
function umbrellaArm(p: Person, brolly: () => number) {
  const b = (n: string) => p.root.getObjectByName(n);
  const upper = b("Bip01_R_UpperArm");
  const lower = b("Bip01_R_Forearm");
  const hand = b("Bip01_R_Hand");
  if (!upper || !lower || !hand) return null;
  p.root.updateMatrixWorld(true);
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const la = at(upper).distanceTo(at(lower));
  const lb = at(lower).distanceTo(at(hand));
  return () => {
    const k = brolly();
    if (k <= 0.01) return;
    const h = p.root.rotation.y;
    upper.getWorldPosition(reachFor);
    hand.getWorldPosition(handAt);
    // In front of the chest, just below the chin, a little to the middle.
    reachFor.x += Math.sin(h) * 0.24 + Math.cos(h) * 0.1;
    reachFor.z += Math.cos(h) * 0.24 - Math.sin(h) * 0.1;
    reachFor.y += 0.02;
    handAt.lerp(reachFor, Math.min(1, k * 1.5));
    elbow.set(-Math.cos(h) * 0.6, -1, Math.sin(h) * 0.6);
    reach(upper, lower, hand, handAt, elbow, la, lb);
  };
}

/** Footsteps: a step every 0.72 m walked; heard only close by. */
export function footsteps(w: { stride: number }, metres: number, x: number, z: number) {
  w.stride += metres / 0.72;
  if (w.stride < 1) return;
  w.stride -= 1;
  stepAt(x, z);
}

/**
 * Now and then, a scratch: the right hand round to the back of the right hip, rubbing, for a couple
 * of seconds every quarter of a minute, the clip's own pose blended in and out around it.
 */
function scratcher(p: Person) {
  const b = (n: string) => p.root.getObjectByName(n);
  const upper = b("Bip01_R_UpperArm");
  const lower = b("Bip01_R_Forearm");
  const hand = b("Bip01_R_Hand");
  const pelvis = b("Bip01_Pelvis");
  if (!upper || !lower || !hand || !pelvis) return null;
  p.root.updateMatrixWorld(true);
  const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const la = at(upper).distanceTo(at(lower));
  const lb = at(lower).distanceTo(at(hand));
  const v = { hip: new THREE.Vector3(), cur: new THREE.Vector3(), pole: new THREE.Vector3(), fwd: new THREE.Vector3(), side: new THREE.Vector3() };
  let t = Math.random() * 10;
  return (dt: number) => {
    t += dt;
    const k = t % 15;
    if (k > 2.8) return;
    const w = THREE.MathUtils.smoothstep(k, 0, 0.45) * (1 - THREE.MathUtils.smoothstep(k, 2.35, 2.8));
    const h = p.root.rotation.y;
    v.fwd.set(Math.sin(h), 0, Math.cos(h));
    // A Rocketbox body's own +x is its left: its right is the other way.
    v.side.set(-Math.cos(h), 0, Math.sin(h));
    pelvis.getWorldPosition(v.hip);
    v.hip.addScaledVector(v.fwd, -0.17).addScaledVector(v.side, 0.11);
    v.hip.y += -0.04 + Math.sin(t * 17) * 0.035;
    hand.getWorldPosition(v.cur).lerp(v.hip, w);
    v.pole.copy(v.side).multiplyScalar(0.7).addScaledVector(v.fwd, -0.6);
    v.pole.y = -0.3;
    reach(upper, lower, hand, v.cur, v.pole, la, lb);
  };
}

/** A cup of cha that follows a drinker's right hand. */
type Cup = { person: Person; hand: THREE.Object3D; finger: THREE.Object3D; mesh: THREE.Mesh };
const CUP = new THREE.CylinderGeometry(0.036, 0.028, 0.078, 10);
const CUP_MATERIAL = new THREE.MeshStandardMaterial({ color: "#f4efe6", roughness: 0.5 });

type CrowdState = { walkers: Walker[]; still: Person[]; cups: Cup[]; brollies: Brolly[]; wasRaining: boolean; dashes: Map<Person, Dash> };

/** An umbrella: a dark canopy on a stick, opening from closed when it starts to rain. */
/** Carried by a walker (held up by the arm, see umbrellaArm), or by someone standing about (the
 * "umbrella" clip holds it: `dry` is what they do when it is not raining). */
type Brolly = { person: Person; walker: Walker | null; dry: Clip | null; mesh: THREE.Group; canopy: THREE.Object3D; stick: THREE.Object3D; open: number; delay: number; head: THREE.Object3D | null; hand: THREE.Object3D | null; pause: number };
const BROLLY_COLOURS = ["#15171c", "#1d2a4a", "#3a1420", "#123826", "#2b2b2b"].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, side: THREE.DoubleSide }));
const STICK_MATERIAL = new THREE.MeshStandardMaterial({ color: "#2a2620", roughness: 0.6, metalness: 0.3 });
const CANOPY = new THREE.ConeGeometry(0.55, 0.26, 10, 1, true);
const STICK = new THREE.CylinderGeometry(0.011, 0.011, 1, 5);

/** An umbrella's parts, in a group: the canopy above, the stick down from it. */
export function umbrellaMesh(material: THREE.Material, size = 1) {
  const mesh = new THREE.Group();
  const canopy = new THREE.Mesh(CANOPY, material);
  canopy.userData.size = size;
  const stick = new THREE.Mesh(STICK, STICK_MATERIAL);
  mesh.add(canopy, stick);
  mesh.visible = false;
  return { mesh, canopy, stick };
}

const up = new THREE.Vector3();
const low = new THREE.Vector3();

/** Hold an umbrella: the canopy above `head` (opened `open`, 0 to 1), the stick down to `hand`. */
export function holdUmbrella(canopy: THREE.Object3D, stick: THREE.Object3D, head: THREE.Vector3, hand: THREE.Vector3, open: number, lift = 0.5) {
  up.copy(head);
  up.y += lift;
  const k = Math.max(0.12, open);
  const s = (canopy.userData.size as number | undefined) ?? 1;
  canopy.position.copy(up);
  // Opening: the ribs spread out and the canopy flattens.
  canopy.scale.set(k * s, s * (1.6 - 0.6 * k), k * s);
  low.copy(hand);
  stick.position.lerpVectors(up, low, 0.5);
  stick.scale.set(1, Math.max(0.2, up.distanceTo(low)), 1);
  stick.lookAt(up);
  stick.rotateX(Math.PI / 2);
}
/**
 * Running for cover when it rains, and walking back once it stops (see shelter.ts). Everyone out
 * in the open without an umbrella has one of these: a moment after the rain starts (a vendor first
 * throws plastic over the goods) they run, a hand over the head, to the nearest free cover on
 * their side of the road; stand there facing the rain, still doing what they were (talking,
 * arguing, crying); and a little after it stops, walk back and carry on.
 */
export type Dash = {
  phase: "home" | "ready" | "going" | "under" | "back";
  /** Seconds left: before they run, or before they go back. */
  t: number;
  spot: Shelter | null;
  route: { x: number; z: number }[];
  step: number;
  /** Where they were and what they were doing (followed while home, for someone walking about). */
  home: { x: number; y: number; z: number; heading: number; clip: Clip };
  roams: boolean;
  /** Under cover already (in a doorway, under the tarp or a tree, in a rickshaw under its hood). */
  stays: boolean;
  /** No cover near enough this time: they get wet. */
  gaveUp: boolean;
  pace: number;
  /** Their goods, to throw plastic over before they go. */
  cover: Cover | null;
  /** A hand over the head while they run (not for someone holding a child by the hand). */
  shield: boolean;
  /** What they do with their hands at home (put back when they are). */
  own: Person["after"];
  frozen: boolean;
  stride: number;
  stuck: number;
};

export function dashFor(p: Person, opts: { roams?: boolean; cover?: Cover; shield?: boolean; stays?: boolean } = {}): Dash {
  const r = p.root;
  return {
    phase: "home",
    t: 0,
    spot: null,
    route: [],
    step: 0,
    home: { x: r.position.x, y: r.position.y, z: r.position.z, heading: r.rotation.y, clip: p.current ?? "idle" },
    roams: !!opts.roams,
    stays: opts.stays ?? (!opts.roams && covered(r.position.x, r.position.z)),
    gaveUp: false,
    pace: 2.5 + Math.random() * 0.7,
    cover: opts.cover ?? null,
    shield: opts.shield ?? true,
    own: null,
    frozen: false,
    stride: Math.random(),
    stuck: 0,
  };
}

/** What people say running for it, and waiting under cover while it rains (one at a time, near you). */
const RUNNING = {
  m: [
    ["ইশ্‌, ভিজে গেলাম!", "Ugh, I'm getting soaked!"],
    ["দৌড় দেন, দৌড় দেন!", "Run, run!"],
    ["বৃষ্টি নামছে রে!", "Here comes the rain!"],
  ],
  f: [
    ["আল্লাহ, ভিজে গেলাম!", "Oh God, I'm soaked!"],
    ["চুল সব ভিজে গেল!", "My hair's all wet!"],
  ],
};
const WAITING = {
  m: [
    ["এই বৃষ্টি সহজে থামবে না।", "This rain won't stop any time soon."],
    ["এখন আর রিকশা পাওয়া যাবে না।", "No chance of a rickshaw now."],
    ["রাস্তায় আবার পানি জমবে।", "The road's going to flood again."],
  ],
  f: [
    ["বাসায় যাবো কিভাবে এখন?", "How am I going to get home now?"],
    ["ছাতাটা আনলাম না আজকেই!", "The one day I didn't bring my umbrella!"],
  ],
};
const rainTalk = { next: 0 };

/** Now and then, someone near the rickshaw says what everyone says. */
function rainLine(p: Person, lines: typeof RUNNING, loud: boolean) {
  const ui = getUi();
  const now = performance.now() / 1000;
  const pos = p.root.position;
  if (now < rainTalk.next || !ui.started || ui.dialog || ui.open || !p.root.visible || p.who.endsWith("k1") || Math.hypot(rider.x - pos.x, rider.z - pos.z) > 13) return;
  rainTalk.next = now + 7 + Math.random() * 6;
  const male = p.who[0] === "m";
  const list = male ? lines.m : lines.f;
  const [bn, en] = list[Math.floor(Math.random() * list.length)];
  say(bn, en, () => (p.root.visible ? { x: p.root.position.x, y: 1.95, z: p.root.position.z } : null), 3);
  voiceAt(male ? "man" : "woman", loud, pos.x, 1.5, pos.z);
}

/** What they keep doing under cover: talking, arguing and crying go on; anything else, they stand. */
const KEPT: Clip[] = ["talk", "angry", "deny", "cry", "phone", "laugh", "sad", "clap"];

const shields = new WeakMap<Person, ((dt: number) => void) | null>();
const shieldAt = new THREE.Vector3();
const shieldPole = new THREE.Vector3();

/** The left hand held flat over the brow, as people run in the rain. */
function shieldArm(p: Person) {
  if (shields.has(p)) return shields.get(p) ?? null;
  const bip = p.root.getObjectByName("Bip01_Pelvis") ? "Bip01" : "Bip02";
  const b = (n: string) => p.root.getObjectByName(`${bip}_${n}`);
  const upper = b("L_UpperArm");
  const lower = b("L_Forearm");
  const hand = b("L_Hand");
  const head = b("Head");
  let fn: ((dt: number) => void) | null = null;
  if (upper && lower && hand && head) {
    const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());
    const la = at(upper).distanceTo(at(lower));
    const lb = at(lower).distanceTo(at(hand));
    fn = () => {
      const h = p.root.rotation.y;
      head.getWorldPosition(shieldAt);
      // In front of the forehead, a little to the left; the elbow out to the left.
      shieldAt.x += Math.sin(h) * 0.13 + Math.cos(h) * 0.03;
      shieldAt.z += Math.cos(h) * 0.13 - Math.sin(h) * 0.03;
      shieldAt.y += 0.1;
      shieldPole.set(Math.cos(h), -0.3, -Math.sin(h));
      reach(upper, lower, hand, shieldAt, shieldPole, la, lb);
    };
  }
  shields.set(p, fn);
  return fn;
}

/** Out of the door: what they were doing with their hands is put away for the run. */
function leave(p: Person, d: Dash) {
  if (!d.frozen) {
    d.own = p.after;
    d.frozen = p.frozen;
  }
  p.frozen = false;
  p.after = d.shield ? shieldArm(p) : d.own;
}

/** Along `d.route` at `speed`, running or walking; true once at its end. Things in the way are walked
 * round (unless they started inside one: off a chair, say), and if that gets nowhere, through. */
function follow(p: Person, d: Dash, speed: number, clip: Clip, dt: number) {
  const pos = p.root.position;
  const goal = d.route[d.step];
  const dx = goal.x - pos.x;
  const dz = goal.z - pos.z;
  const dist = Math.hypot(dx, dz);
  const last = d.step === d.route.length - 1;
  if (dist < (last ? 0.06 : 0.6)) {
    if (last) return true;
    d.step++;
    d.stuck = 0;
    return false;
  }
  const s = Math.min(dist, speed * dt);
  let nx = pos.x + (dx / dist) * s;
  let nz = pos.z + (dz / dist) * s;
  if (d.stuck < 1.5 && !last && !pushOut(pos.x, pos.z, 0.25, SOLIDS).hit) {
    const free = pushOut(nx, nz, 0.25, SOLIDS);
    if (Math.hypot(free.x - pos.x, free.z - pos.z) < s * 0.3) d.stuck += dt;
    nx = free.x;
    nz = free.z;
  }
  pos.set(nx, pos.y + (0 - pos.y) * Math.min(1, dt * 8), nz);
  turnTo(p, Math.atan2(dx, dz), dt * 1.5);
  p.play(clip, 0.25);
  const a = p.actions.get(clip);
  if (a) a.timeScale = speed / (clip === "run" ? RUN_SPEED : WALK_SPEED);
  if (p.root.visible) footsteps(d, s, nx, nz);
  return false;
}

/** The way back from their cover to where they were. */
function backRoute(d: Dash) {
  const out = d.spot ? routeTo(d.home.x, d.home.z, d.spot).slice(0, -1).reverse() : [];
  out.push({ x: d.home.x, z: d.home.z });
  return out;
}

/** One frame of it. True while they are away (going, under cover, coming back): where they are is
 * this's to say, not their usual round's. */
export function stepDash(p: Person, d: Dash, dt: number) {
  const raining = getUi().rain;
  const pos = p.root.position;
  if (d.cover) {
    // Covered while they are away, or while it rains on a vendor staying put under a tree.
    const want = d.phase !== "home" || (raining && (d.stays || d.gaveUp)) ? 1 : 0;
    COVERS[d.cover] += Math.sign(want - COVERS[d.cover]) * Math.min(Math.abs(want - COVERS[d.cover]), dt / 1.4);
  }
  // Someone walking about is "home" wherever they have got to (they walk on a moment before running).
  if (d.roams && (d.phase === "home" || d.phase === "ready")) {
    d.home.x = pos.x;
    d.home.y = pos.y;
    d.home.z = pos.z;
    d.home.heading = p.root.rotation.y;
    d.home.clip = p.current ?? "idle";
  }
  switch (d.phase) {
    case "home": {
      if (!raining) {
        d.gaveUp = false;
        return false;
      }
      if (d.stays || d.gaveUp || (d.roams && covered(pos.x, pos.z))) return false;
      d.phase = "ready";
      // A vendor covers the goods first; anyone else looks up a moment, each in their own time.
      d.t = d.cover ? 1.8 + Math.random() * 0.8 : 0.3 + Math.random() * 2.0;
      if (d.cover) p.play("work", 0.3);
      return false;
    }
    case "ready": {
      if (!raining) {
        d.phase = "home";
        if (d.cover) p.play(d.home.clip, 0.3);
        return false;
      }
      d.t -= dt;
      if (d.t > 0) return false;
      d.spot = claimShelter(pos.x, pos.z);
      if (!d.spot) {
        d.gaveUp = true;
        d.phase = "home";
        if (d.cover) p.play(d.home.clip, 0.3);
        return false;
      }
      d.route = routeTo(pos.x, pos.z, d.spot);
      d.step = 0;
      d.stuck = 0;
      d.phase = "going";
      leave(p, d);
      rainLine(p, RUNNING, true);
      return true;
    }
    case "going": {
      if (follow(p, d, d.pace, "run", dt)) {
        d.phase = "under";
        d.t = 1.5 + Math.random() * 4;
        pos.y = 0;
        p.after = d.shield ? null : d.own;
        p.play(KEPT.includes(d.home.clip) ? d.home.clip : "idle", 0.4);
      }
      return true;
    }
    case "under": {
      if (d.spot) turnTo(p, d.spot.heading, dt);
      if (raining) {
        d.t = 1.5 + Math.random() * 4;
        // Talking already (the couple arguing, the girl crying): no.
        if (!KEPT.includes(d.home.clip)) rainLine(p, WAITING, false);
        return true;
      }
      d.t -= dt;
      if (d.t > 0) return true;
      d.route = backRoute(d);
      d.step = 0;
      d.stuck = 0;
      d.phase = "back";
      return true;
    }
    case "back": {
      // Caught again on the way back: back under.
      if (raining && d.spot) {
        d.route = [{ x: d.spot.x, z: d.spot.z }];
        d.step = 0;
        d.phase = "going";
        leave(p, d);
        return true;
      }
      if (!follow(p, d, WALK_SPEED, "walk", dt)) return true;
      endDash(p, d);
      p.play(d.home.clip, 0.4);
      return false;
    }
  }
}

/** Back where they were, as they were; or, asked for a ride on the way (see giveBack), left where
 * they are with their hands their own again. */
export function endDash(p: Person, d: Dash, there = true) {
  if (d.phase === "home" || d.phase === "ready") {
    d.phase = "home";
    return;
  }
  if (there) {
    p.root.position.set(d.home.x, d.home.y, d.home.z);
    p.root.rotation.y = d.home.heading;
  }
  p.after = d.own;
  if (d.frozen) {
    p.frozen = true;
    p.posed = false;
  }
  d.frozen = false;
  releaseShelter(d.spot);
  d.spot = null;
  d.phase = "home";
}

type Spot = { x: number; z: number; turn: number };

/**
 * Who is where. Strollers round the pond and pedestrians on the footpath; at the khichuri stall a
 * cook, the cha-wala and their customers; along the street people at work: a phone repairman at his
 * bench, a sign painter at an easel, a worker at the copier, a teacher with a student, a mechanic,
 * and a guard outside the office. Weaker devices get fewer of them.
 */
function buildCrowd(assets: Assets, tier: Tier): CrowdState {
  const light = settingsFor(tier).lightModels;
  const full = tier === "high";
  const rand = seeded(31);
  const who = cast();
  const pick = (i: number) => who[i % who.length];
  /** The first of these people this device has loaded (the light cast has m15, f06 and m17). */
  const pickOf = (...prefs: Who[]) => prefs.find((w) => who.includes(w)) ?? who[0];
  const walkers: Walker[] = [];
  const still: Person[] = [];
  const cups: Cup[] = [];
  // Everyone gets their own look, so the same body seen twice is dressed differently.
  const seen = new Map<Who, number>();
  const make = (w: Who, dress: Dress = "street") => {
    const n = seen.get(w) ?? 0;
    seen.set(w, n + 1);
    return new Person(assets, w, lookFor(w, n, dress));
  };
  const dressOf = (role: Role): Dress => (role === "worker" || role === "puller" ? "worker" : "street");
  STREET.length = 0;
  const register = (person: Person, role: Role) => {
    const pos = person.root.position;
    const entry: StreetPerson = { person, role, home: { x: pos.x, y: pos.y, z: pos.z, heading: person.root.rotation.y, clip: person.current ?? "idle" }, borrowed: false, askedAt: -1e9 };
    person.street = entry;
    STREET.push(entry);
    return person;
  };
  const add = (loop: ReturnType<typeof loopOf>, w: Who, d: number, dir: 1 | -1, speed: number) => {
    const person = make(w);
    person.play("walk", 0, rand());
    walkers.push({ person, loop, d, dir, speed, aside: 0, stride: rand() });
    register(person, "walker");
  };
  /** Someone standing or sitting at a place, at a spot measured from its wall (raised `y`, onto a stage). */
  const at = (kind: PlaceKind, spot: Spot, w: Who, clip: Clip, y = 0, role = roleOf(clip)) => {
    const place = PLACES.find((q) => q.kind === kind);
    if (!place) return null;
    const person = make(w, dressOf(role));
    const c = Math.cos(place.facing);
    const sn = Math.sin(place.facing);
    const lz = place.d / 2 + spot.z;
    person.root.position.set(place.x + spot.x * c + lz * sn, y, place.z - spot.x * sn + lz * c);
    person.root.rotation.y = place.facing + spot.turn;
    person.play(clip, 0, rand());
    still.push(person);
    return register(person, role);
  };
  /** Sitting on the bottola's edge round Yggdrasil, `a` round from east, facing out. */
  const tree = PLACES.find((q) => q.kind === "tree");
  const onBottola = (a: number, w: Who) =>
    tree && atWorld(tree.x + Math.cos(a) * (SHOP.bottola.r - 0.15), tree.z + Math.sin(a) * (SHOP.bottola.r - 0.15), Math.atan2(Math.cos(a), Math.sin(a)), w, "sit", SHOP.bottola.h - 0.45);

  /** Someone at a spot in the street's own coordinates, turned `heading`, raised `y` (a seat). */
  const atWorld = (x: number, z: number, heading: number, w: Who, clip: Clip, y = 0, role = roleOf(clip)) => {
    const person = make(w, dressOf(role));
    person.root.position.set(x, y, z);
    person.root.rotation.y = heading;
    person.play(clip, 0, rand());
    still.push(person);
    return register(person, role);
  };
  /** A spot measured in a vendor's own space (x across, z towards the road). */
  const near = (v: { x: number; z: number; facing: number }, lx: number, lz: number, turn: number, w: Who, clip: Clip, role = roleOf(clip)) =>
    atWorld(v.x + lx * Math.cos(v.facing) + lz * Math.sin(v.facing), v.z - lx * Math.sin(v.facing) + lz * Math.cos(v.facing), v.facing + turn, w, clip, 0, role);

  add(POND_LOOP, pick(1), 0, 1, 1.1);
  add(FOOTPATH, pick(2), FOOTPATH.total * 0.18, -1, WALK_SPEED);
  if (full) {
    add(POND_LOOP, pickOf("f16", "f11"), POND_LOOP.total * 0.5, -1, 1.2);
    add(FOOTPATH, pickOf("m08", "m04"), FOOTPATH.total * 0.55, 1, WALK_SPEED * 0.95);
    add(FOOTPATH, pickOf("f10", "m05"), FOOTPATH.total * 0.8, -1, WALK_SPEED * 1.05);
  }

  // The khichuri stall is never empty: the cook at his pot, the cha-wala chatting behind the counter.
  at("stall", STALL.cook, pickOf("m05", "m17"), "work");
  at("stall", STALL.chawala, pickOf("m15"), "talk");
  at("stall", STALL.benchSitters[0], pickOf("m04", "m17"), "sit");
  if (full) {
    at("stall", STALL.benchSitters[1], pickOf("f11"), "sit");
    const drinker = at("stall", STALL.drinker, pickOf("m17"), "drink");
    const hand = drinker?.root.getObjectByName("Bip01_R_Hand");
    const finger = drinker?.root.getObjectByName("Bip01_R_Finger2");
    if (drinker && hand && finger) cups.push({ person: drinker, hand, finger, mesh: new THREE.Mesh(CUP, CUP_MATERIAL) });
    at("repair", { x: -8.2, z: 1.4, turn: 0.6 }, pickOf("m05"), "phone");
  }
  let pithaSeller: Person | null = null;
  let fuchkawala: Person | null = null;
  if (!light) {
    // Along the street, people at work.
    at("repair", { x: SHOP.phone.counter.x, z: 0.5, turn: 0 }, pickOf("m04"), "worktable");
    // At the copy shop someone copies; at the book stall someone looks through a pile.
    at("depot", { x: SHOP.copy.copier.x, z: SHOP.copy.copier.z + 0.95, turn: Math.PI }, pickOf("m15"), "worktable");
    at("archive", { x: SHOP.books.tables[0].x + 0.4, z: SHOP.books.tables[0].z + 0.95, turn: Math.PI }, pickOf("m17"), "worktable");
    // A man on the bottola, and the singer on the stage at her microphone.
    onBottola(Math.PI, pickOf("m04", "m17"));
    at("stage", { x: SHOP.festival.mic.x - 0.1, z: SHOP.festival.mic.z - 0.5, turn: 0 }, pickOf("m15"), "talk", 0.8);
    // The cha seller with his flask at the university gate.
    at("university", { x: SHOP.gate.flask.x + 0.55, z: SHOP.gate.flask.z - 0.1, turn: -0.4 }, pickOf("m05"), "talk");
    // The pitha seller on her crate by the stoves, the fuchka-wala behind his cart.
    pithaSeller = near(VENDORS.pitha, -1.0, -0.5, 0.5, pickOf("f11"), "sit", "worker");
    // The fuchka-wala at his cart, now and then scratching where no customer should see.
    fuchkawala = near(VENDORS.fuchka, 0, -0.62, 0, pickOf("m04"), "work", "worker");
    if (fuchkawala) fuchkawala.after = scratcher(fuchkawala);
  }
  if (full) {
    at("painter", { x: 4.55, z: 2.95, turn: 2.23 }, pickOf("m17"), "work");
    at("depot", { x: SHOP.copy.counter.x, z: 0.3, turn: 0 }, pickOf("m05"), "talk");
    at("depot", { x: SHOP.copy.counter.x + 0.6, z: SHOP.copy.counter.z + 0.85, turn: Math.PI }, pickOf("f10", "f06"), "idle");
    at("archive", { x: SHOP.books.chair.x, z: SHOP.books.chair.z, turn: SHOP.books.chair.turn }, pickOf("m04"), "sit", 0, "worker");
    at("repair", { x: -6, z: 1.6, turn: 0.5 }, pickOf("f11"), "sit");
    at("school", { x: 7.45, z: 3.4, turn: -1.34 }, pickOf("m05"), "talk");
    at("stall", STALL.chairSitter, pickOf("f06"), "sit");
    // The rent-a-car man at his desk; a student reading the notices at the university gate.
    at("garage", SHOP.rent.chair, pickOf("m08", "m15"), "sit", 0, "worker");
    // Another on the bottola; someone on the ghat's wall; the audience; the evening batch.
    onBottola(Math.PI * 0.72, pickOf("m05"));
    atWorld(SHOP.ghat.x - (SHOP.ghat.w + 0.5) / 2, SHOP.ghat.z - 0.85, Math.PI, pickOf("f06"), "sit", 0.05);
    for (const c of SHOP.festival.chairs) at("stage", c, pickOf(c.x < 0 ? "f11" : "m17"), "sit");
    const { bench } = SHOP.coaching;
    for (const bx of [-0.45, 0.45]) {
      at("school", { x: bench.x + bx * Math.cos(bench.turn), z: bench.z - bx * Math.sin(bench.turn), turn: bench.turn }, pickOf(bx < 0 ? "m04" : "f11"), "sit");
    }
    at("university", { x: SHOP.gate.notice.x + 0.3, z: SHOP.gate.notice.z + 0.75, turn: Math.PI }, pickOf("f11"), "idle");
    at("school", { x: 3.7, z: 4.28, turn: Math.PI - 0.05 }, pickOf("f06"), "sit");
    at("garage", { x: -3.5, z: 3.1, turn: -Math.PI / 2 }, pickOf("m04"), "worktable");
    at("office", { x: 4.3, z: 1.05, turn: -0.3 }, pickOf("m17"), "sit", 0, "worker");
    // Two pairs chatting on the park side of the road, and someone eating pitha at the stall.
    const chat = (x: number, z: number, a: number, w1: Who, w2: Who) => {
      const dx = Math.sin(a) * 0.45;
      const dz = Math.cos(a) * 0.45;
      atWorld(x - dx, z - dz, a, w1, w1[0] === "m" ? "talk" : "idle", 0, "walker");
      atWorld(x + dx, z + dz, a + Math.PI, w2, w2[0] === "m" ? "talk" : "idle", 0, "walker");
    };
    chat(4.2, 30.3, 1.2, pickOf("m08", "m17"), pickOf("m15"));
    chat(-4.5, -30.5, -1.9, pickOf("f11"), pickOf("f16", "f06"));
    near(VENDORS.pitha, 0.4, 1.05, Math.PI, pickOf("m04"), "drink", "sitter");
    // Someone eating fuchka at the cart, and a puller resting in his parked rickshaw.
    near(VENDORS.fuchka, 0.55, 1.05, Math.PI, pickOf("m15"), "drink");
    const r = VENDORS.rickshaws[0];
    atWorld(r.x + SEAT.z * Math.sin(r.heading), r.z + SEAT.z * Math.cos(r.heading), r.heading, pickOf("m05"), "sit", SEAT.y, "puller");
  }
  // Umbrellas for most of the walkers, put up when it rains.
  const brollies: Brolly[] = walkers
    .filter((_, i) => i % 2 === 0)
    .map((walker, i) => {
      const { mesh, canopy, stick } = umbrellaMesh(BROLLY_COLOURS[i % BROLLY_COLOURS.length]);
      const p = walker.person.root;
      const b: Brolly = { person: walker.person, walker, dry: null, mesh, canopy, stick, open: 0, delay: rand() * 3, head: p.getObjectByName("Bip01_Head") ?? null, hand: p.getObjectByName("Bip01_R_Hand") ?? null, pause: 0 };
      walker.person.after = umbrellaArm(walker.person, () => b.open);
      return b;
    });
  // Some people standing about carry one too; everyone else out in the open runs for cover.
  const dashes = new Map<Person, Dash>();
  for (const w of walkers) if (!brollies.some((b) => b.person === w.person)) dashes.set(w.person, dashFor(w.person, { roams: true }));
  for (const person of still) {
    const role = person.street?.role;
    const clip = person.current ?? "idle";
    const open = !covered(person.root.position.x, person.root.position.z);
    if (open && role !== "worker" && (clip === "idle" || clip === "talk" || clip === "phone") && rand() < 0.4) {
      const { mesh, canopy, stick } = umbrellaMesh(BROLLY_COLOURS[brollies.length % BROLLY_COLOURS.length]);
      const r = person.root;
      brollies.push({ person, walker: null, dry: clip, mesh, canopy, stick, open: 0, delay: rand() * 3, head: r.getObjectByName("Bip01_Head") ?? null, hand: r.getObjectByName("Bip01_R_Hand") ?? null, pause: 0 });
      continue;
    }
    dashes.set(person, dashFor(person, { stays: role === "puller" ? true : undefined, cover: person === pithaSeller ? "pitha" : person === fuchkawala ? "fuchka" : undefined }));
  }
  return { walkers, still, cups, brollies, wasRaining: false, dashes };
}

const hand = new THREE.Vector3();
const finger = new THREE.Vector3();

/** Move everyone on by `dt`. Walkers step aside and slow down when the rickshaw comes close, as
 * people on a footpath do, and walk round whatever stands on their way (lamp posts, parked cars). */
function stepCrowd(crowd: CrowdState, dt: number) {
  PEOPLE_BODIES.length = 0;
  for (const w of crowd.walkers) {
    const dash = crowd.dashes.get(w.person);
    if (w.person.street?.borrowed) {
      if (dash) endDash(w.person, dash, false);
      continue;
    }
    if (dash && stepDash(w.person, dash, dt)) {
      w.person.tick(dt, dash.phase === "going" || dash.phase === "back");
      PEOPLE_BODIES.push({ x: w.person.root.position.x, z: w.person.root.position.z, r: 0.35 });
      continue;
    }
    const here = w.loop.at(w.d);
    // Away from the road (or the pond): the side to step to.
    const nx = Math.cos(here.heading);
    const nz = -Math.sin(here.heading);
    const out = nx * here.x + nz * here.z > 0 ? 1 : -1;
    const free = pushOut(here.x + nx * out * w.aside, here.z + nz * out * w.aside, 0.3, SOLIDS);
    const close = Math.hypot(rider.x - free.x, rider.z - free.z) < 3.6;
    w.aside += ((close ? 1.3 : 0) - w.aside) * Math.min(1, dt * 3);
    const halted = (w.halt ?? 0) > 0;
    if (halted) w.halt = (w.halt ?? 0) - dt;
    const speed = halted ? 0 : close ? w.speed * 0.35 : w.speed;
    w.d += w.dir * speed * dt;
    if (w.person.root.visible) footsteps(w, speed * dt, free.x, free.z);
    w.person.play(halted ? "idle" : "walk", 0.3);
    const walk = w.person.actions.get("walk");
    if (walk) walk.timeScale = speed / WALK_SPEED;
    w.person.root.position.set(free.x, 0, free.z);
    w.person.root.rotation.y = here.heading + (w.dir < 0 ? Math.PI : 0);
    w.person.tick(dt, true);
    PEOPLE_BODIES.push({ x: free.x, z: free.z, r: 0.35 });
  }
  for (const person of crowd.still) {
    const dash = crowd.dashes.get(person);
    if (person.street?.borrowed) {
      if (dash) endDash(person, dash, false);
      continue;
    }
    const away = dash ? stepDash(person, dash, dt) : false;
    person.tick(dt, away && (dash?.phase === "going" || dash?.phase === "back"));
    PEOPLE_BODIES.push({ x: person.root.position.x, z: person.root.position.z, r: 0.35 });
  }
  stepBrollies(crowd, dt);
  for (const cup of crowd.cups) {
    cup.mesh.visible = cup.person.root.visible;
    if (!cup.mesh.visible) continue;
    cup.hand.getWorldPosition(hand);
    cup.finger.getWorldPosition(finger);
    cup.mesh.position.lerpVectors(hand, finger, 0.75);
    cup.mesh.position.y -= 0.035;
  }
}

/** Everyone except the passenger. */
export function Crowd() {
  const assets = useAssets();
  const tier = initialTier();
  const group = useRef<THREE.Group>(null);
  const crowd = useRef<CrowdState | null>(null);

  useLayoutEffect(() => {
    const g = group.current;
    if (!g) return;
    const c = buildCrowd(assets, tier);
    for (const w of c.walkers) g.add(w.person.root);
    for (const person of c.still) g.add(person.root);
    for (const cup of c.cups) g.add(cup.mesh);
    for (const b of c.brollies) g.add(b.mesh);
    crowd.current = c;
    return () => {
      for (const w of c.walkers) g.remove(w.person.root);
      for (const person of c.still) g.remove(person.root);
      for (const cup of c.cups) g.remove(cup.mesh);
      for (const b of c.brollies) g.remove(b.mesh);
      for (const [person, dash] of c.dashes) endDash(person, dash);
      COVERS.pitha = COVERS.fuchka = 0;
      crowd.current = null;
      PEOPLE_BODIES.length = 0;
      STREET.length = 0;
    };
  }, [assets, tier]);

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

/** What the passenger controller remembers between frames. */
type Ride = {
  people: Person[];
  trip: Trip | null;
  person: Person | null;
  /** One of the passenger controller's own bodies (not someone borrowed from the street). */
  own: boolean;
  phase: Trip["phase"] | null;
  /** Seconds into the phase, and how far into climbing on (or down), 0 to 1, or -1. */
  t: number;
  climb: number;
  /** Which side of the rickshaw they get on and off (-1 left, 1 right), and where a move began. */
  side: number;
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** Passengers who have got down and are walking away (into the shop, or off along the street),
   * fading out as they go; and people from the street waiting to be back where they were, which
   * happens out of sight. */
  exits: Exit[];
  returning: { index: number; since: number }[];
};

type Exit = { person: Person; route: { x: number; z: number }[]; step: number; t: number; borrowed?: number; at?: { x: number; z: number }; blocked?: number };

/**
 * Where someone walks after getting down: through the door of the shop they came to (on the way in
 * they fade), or, if they did not go (or came to the pond or the tree), off along the street.
 */
function exitRoute(trip: Trip, from: THREE.Vector3) {
  const goal = trip.leaveTo ?? { x: trip.at.x, z: trip.at.z };
  const place = PLACES.find((q) => q.slug === trip.to);
  if (place && place.kind !== "pond" && place.kind !== "tree") {
    const door = { x: place.x + Math.sin(place.facing) * (place.d / 2 + 0.5), z: place.z + Math.cos(place.facing) * (place.d / 2 + 0.5) };
    if (Math.hypot(goal.x - door.x, goal.z - door.z) < 0.5) {
      return [goal, { x: goal.x - Math.sin(place.facing) * 2.2, z: goal.z - Math.cos(place.facing) * 2.2 }];
    }
  }
  // Away from the rickshaw, then on in the same direction.
  let dx = goal.x - from.x;
  let dz = goal.z - from.z;
  if (Math.hypot(dx, dz) < 0.5 || (place && (place.kind === "pond" || place.kind === "tree"))) {
    dx = from.x - rider.x;
    dz = from.z - rider.z;
  }
  const n = Math.hypot(dx, dz) || 1;
  const first = place && (place.kind === "pond" || place.kind === "tree") ? { x: from.x + (dx / n) * 3, z: from.z + (dz / n) * 3 } : goal;
  const free = pushOut(first.x, first.z, 0.3, SOLIDS);
  return [free, pushOut(free.x + (dx / n) * 9, free.z + (dz / n) * 9, 0.3, SOLIDS)];
}

const toThing = new THREE.Vector3();
const looking = new THREE.Vector3();

const tmpA = new THREE.Vector3();
const ease = (k: number) => k * k * (3 - 2 * k);

/** A point in the rickshaw's own space (x across, z forwards) in the street's. */
function onRickshaw(x: number, y: number, z: number, out: THREE.Vector3) {
  const c = Math.cos(rider.heading);
  const sn = Math.sin(rider.heading);
  return out.set(rider.x + x * c + z * sn, y, rider.z - x * sn + z * c);
}

/** Walk `p` towards (x, z) at walking pace; true when there. */
export function walkTo(p: Person, x: number, z: number, dt: number) {
  const pos = p.root.position;
  const dx = x - pos.x;
  const dz = z - pos.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.08) return true;
  const step = Math.min(d, WALK_SPEED * dt);
  pos.x += (dx / d) * step;
  pos.z += (dz / d) * step;
  pos.y = 0;
  turnTo(p, Math.atan2(dx, dz), dt);
  p.play("walk", 0.25);
  return false;
}

/** Turn `p` smoothly to face `heading`. */
export function turnTo(p: Person, heading: number, dt: number) {
  const r = p.root.rotation;
  r.y += Math.atan2(Math.sin(heading - r.y), Math.cos(heading - r.y)) * Math.min(1, dt * 6);
}

/**
 * The passenger: someone different each time (or someone asked on the street). They wave on the
 * footpath, turn to talk, walk to the rickshaw's side and climb onto the seat, ride, and at the end
 * step down and walk to the door.
 */
export function PassengerPerson() {
  const assets = useAssets();
  const group = useRef<THREE.Group>(null);
  const marker = useRef<THREE.Group>(null);
  const beacon = useRef<THREE.Mesh>(null);
  const beaconMat = useRef<THREE.MeshBasicMaterial>(null);
  const taka = useMemo(() => glyphTexture("৳", "#ffcf6e", "#00000000", 256), []);
  const glow = useMemo(() => glowTexture("#ffcf6e"), []);
  const beam = useMemo(() => beamTexture(), []);
  const state = useRef<Ride>({ people: [], trip: null, person: null, own: true, phase: null, t: 0, climb: -1, side: -1, from: new THREE.Vector3(), to: new THREE.Vector3(), exits: [], returning: [] });

  useLayoutEffect(() => {
    const g = group.current;
    if (!g) return;
    const people = cast().map((w, i) => new Person(assets, w, lookFor(w, 7 + i)));
    for (const person of people) {
      person.root.visible = false;
      person.root.matrixWorldAutoUpdate = false;
      g.add(person.root);
    }
    state.current.people = people;
    passengers.ready = true;
    return () => {
      passengers.ready = false;
      for (const person of people) g.remove(person.root);
    };
  }, [assets]);

  useFrame(({ clock, camera }, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const trip = getUi().trip;
    const s = state.current;
    const t = clock.elapsedTime;

    // Those who got down walk on, fading as they go through the door (or down the street).
    for (let i = s.exits.length - 1; i >= 0; i--) {
      const e = s.exits[i];
      const p = e.person;
      e.t += dt;
      const target = e.route[e.step];
      if (target && walkTo(p, target.x, target.z, dt)) e.step += 1;
      // Round benches and counters, not through them; someone who cannot get on, goes.
      const before = e.at ?? { x: p.root.position.x, z: p.root.position.z };
      const free = pushOut(p.root.position.x, p.root.position.z, 0.3, SOLIDS);
      p.root.position.x = free.x;
      p.root.position.z = free.z;
      e.blocked = Math.hypot(free.x - before.x, free.z - before.z) < dt * 0.3 ? (e.blocked ?? 0) + dt : 0;
      e.at = free;
      if (e.step >= e.route.length) p.play("idle", 0.3);
      // On the last stretch (or after long enough, or stuck), they go.
      p.fadeTo = e.step >= e.route.length - 1 || e.t > 12 || (e.blocked ?? 0) > 1 ? 0 : 1;
      const shown = p.fadeBy(dt, Math.hypot(p.root.position.x - rider.x, p.root.position.z - rider.z));
      p.root.visible = shown;
      p.root.matrixWorldAutoUpdate = shown;
      p.dirty = shown;
      if (shown) p.mixer.update(dt);
      if (p.fade > 0.01) continue;
      s.exits.splice(i, 1);
      p.fade = 1;
      p.fadeTo = 1;
      p.fadeU.value = 1;
      if (e.borrowed !== undefined) s.returning.push({ index: e.borrowed, since: t });
    }
    // Someone from the street is back at their stall or bench only where no one is looking.
    for (let i = s.returning.length - 1; i >= 0; i--) {
      const r = s.returning[i];
      const home = STREET[r.index]?.home;
      if (!home) {
        s.returning.splice(i, 1);
        continue;
      }
      camera.getWorldDirection(looking);
      toThing.set(home.x - camera.position.x, 0, home.z - camera.position.z);
      const unseen = toThing.length() > 30 || toThing.dot(looking) < 0;
      if (!unseen && t - r.since < 60) continue;
      s.returning.splice(i, 1);
      const person = STREET[r.index].person;
      giveBack(r.index);
      person.fade = 0;
      person.fadeTo = 1;
    }

    // A different passenger: a new waiting person (never the same body twice running), or someone
    // from the street.
    const same = trip && s.trip && trip.at === s.trip.at && trip.borrowed === s.trip.borrowed;
    if (!same) {
      const before = s.person;
      if (s.person && s.own) {
        s.person.root.visible = false;
        s.person.root.matrixWorldAutoUpdate = false;
      }
      s.person = null;
      if (trip?.borrowed !== undefined) {
        s.person = STREET[trip.borrowed]?.person ?? null;
        s.own = false;
      } else if (trip) {
        const others = s.people.filter((q) => q !== before && !s.exits.some((e) => e.person === q));
        s.person = others[Math.floor(Math.random() * others.length)] ?? s.people[0] ?? null;
        s.own = true;
        if (s.person) {
          s.person.root.position.set(trip.at.x, 0, trip.at.z);
          s.person.root.rotation.set(0, Math.atan2(-trip.at.nx, -trip.at.nz), 0);
          // Someone new on the street comes into view gradually, not all at once.
          s.person.fade = 0;
          s.person.fadeTo = 1;
        }
      }
      s.phase = null;
    }
    s.trip = trip;
    const p = s.person;

    // The phase has changed: remember where things started.
    if (trip && p && trip.phase !== s.phase) {
      s.phase = trip.phase;
      s.t = 0;
      s.climb = -1;
      if (trip.phase === "boarding") {
        // Get on from whichever side they are on.
        const c = Math.cos(rider.heading);
        const sn = Math.sin(rider.heading);
        const lx = (p.root.position.x - rider.x) * c - (p.root.position.z - rider.z) * sn;
        s.side = lx < 0 ? -1 : 1;
      }
      if (trip.phase === "leaving") {
        // Step down from wherever the seat is now, to that side, then walk off.
        if (p.root.position.y > 0.2) {
          s.from.copy(p.root.position);
          onRickshaw(s.side * 0.95, 0, SEAT.z, s.to);
          s.climb = 0;
        }
      }
    }
    s.t += dt;

    if (beacon.current) beacon.current.visible = !!trip && (trip.phase === "riding" || trip.phase === "boarding");
    if (marker.current) marker.current.visible = !!trip && trip.phase === "waiting";
    if (!trip || !p) return;
    p.root.visible = s.own ? p.fadeBy(dt, Math.hypot(p.root.position.x - rider.x, p.root.position.z - rider.z)) : true;
    p.root.matrixWorldAutoUpdate = true;
    p.dirty = true;
    const male = p.who[0] === "m";

    if (trip.phase === "waiting") {
      p.play("wave", 0.2);
      if (marker.current) marker.current.position.set(trip.at.x, 2.35 + Math.sin(t * 2.4) * 0.12, trip.at.z);
    } else if (trip.phase === "talking") {
      // Standing people turn to the rickshaw; someone sitting stays in their seat.
      if (p.current !== "sit") {
        turnTo(p, Math.atan2(rider.x - p.root.position.x, rider.z - p.root.position.z), dt);
        p.play(male ? "talk" : "idle", 0.3);
      }
    } else if (trip.phase === "boarding") {
      onRickshaw(s.side * 0.95, 0, SEAT.z, tmpA);
      if (s.climb < 0 && p.root.position.y > 0.01) {
        // Off a bench, a wall or a stage first.
        p.root.position.y = Math.max(0, p.root.position.y - dt * 1.1);
        p.play("idle", 0.3);
      } else if (s.climb < 0) {
        if (walkTo(p, tmpA.x, tmpA.z, dt)) {
          s.climb = 0;
          s.from.copy(p.root.position);
          p.play("sit", 0.35);
        }
      } else {
        // Climbing on: up and across onto the seat, turning to face forwards.
        s.climb = Math.min(1, s.climb + dt / 0.75);
        const k = ease(s.climb);
        onRickshaw(SEAT.x, SEAT.y, SEAT.z, s.to);
        p.root.position.lerpVectors(s.from, s.to, k);
        p.root.position.y = SEAT.y * Math.min(1, k * 1.4);
        turnTo(p, rider.heading, dt * 1.5);
        if (s.climb >= 1) setUi({ trip: { ...trip, phase: "riding" } });
      }
    } else if (trip.phase === "riding" || trip.phase === "arriving") {
      onRickshaw(SEAT.x, SEAT.y, SEAT.z, p.root.position);
      p.root.rotation.set(0, rider.heading, 0);
      p.play("sit", 0.25);
      const place = PLACES.find((q) => q.slug === trip.to);
      if (place && beacon.current && beaconMat.current) {
        beacon.current.position.set(place.anchor.x, 14, place.anchor.z);
        beaconMat.current.color.set(accentOf(place.slug));
        beaconMat.current.opacity = 0.42 + Math.sin(t * 2.2) * 0.12;
      }
    } else if (trip.phase === "leaving") {
      if (s.climb >= 0 && s.climb < 1) {
        // Stepping down off the seat to the side.
        s.climb = Math.min(1, s.climb + dt / 0.6);
        const k = ease(s.climb);
        p.root.position.lerpVectors(s.from, s.to, k);
        p.root.position.y = s.from.y * (1 - k);
        p.play("idle", 0.3);
      } else {
        // Down: the ride is over. They walk on by themselves, to the door (or away along the street).
        s.exits.push({ person: p, route: exitRoute(trip, p.root.position), step: 0, t: 0, borrowed: s.own ? undefined : trip.borrowed });
        s.person = null;
        setUi({ trip: null });
        return;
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
        <meshBasicMaterial ref={beaconMat} map={beam} transparent depthWrite={false} side={THREE.DoubleSide} forceSinglePass blending={THREE.AdditiveBlending} toneMapped={false} />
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
