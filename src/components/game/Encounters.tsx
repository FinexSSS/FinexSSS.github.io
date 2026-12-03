"use client";

/**
 * Stop for long on a Dhaka road and someone comes to the rickshaw. An old beggar ("তিনদিন ধইরা ভাত
 * খাইনা বাবা..."), who takes ten taka as an insult; two hijras clapping their flat-palmed clap, who
 * bless you if you give and tease you if you don't; a little girl with a garland of flowers, who
 * hangs it on your handlebar if you buy it. They walk up, ask, take what you give (out of your
 * fares), answer, and walk on.
 */

import { useFrame } from "@react-three/fiber";
import { Suspense, useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

import { clapAt, voiceAt } from "./audio";
import { useKids } from "./Life";
import { conversations } from "./Passenger";
import { type Assets, type Body, cast, type Clip, type Look, lookFor, Person, turnTo, useAssets, walkTo, type Who } from "./People";
import { initialTier, type Tier } from "./quality";
import { roadOffset } from "./Road";
import { pushOut, SOLIDS } from "./solids";
import { type Dialog, getUi, type Line, rider, setUi, spend } from "./state";
import { RING } from "./world";

type Kind = "beggar" | "hijra" | "flowers";

const them = (bn: string, en: string): Line => ({ who: "them", bn, en });
const you = (bn: string, en: string): Line => ({ who: "you", bn, en });
const taka = (n: number) => n.toLocaleString("bn-BD");

/** What each asks, what you can answer (by amount; 0 is no), and what they say back. */
const ASK: Record<Kind, { line: Line; amounts: number[]; clip: Clip; voice: "man" | "woman" | "child" }> = {
  beggar: { line: them("তিনদিন ধইরা ভাত খাইনা বাবা, কিছু ট্যাকা দ্যেও।", "Haven't eaten rice in three days, son. Give me a few taka."), amounts: [10, 20, 50], clip: "sad", voice: "man" },
  hijra: { line: them("এই যে ভাইয়া, কিছু দিয়া যান! দোয়া করি।", "Hey brother, give us something! We'll bless you."), amounts: [20, 50], clip: "clap", voice: "woman" },
  flowers: { line: them("ভাইয়া, একটা মালা নেন! বিশ টাকা।", "Bhaiya, buy a garland! Twenty taka."), amounts: [20], clip: "talk", voice: "child" },
};

function reply(kind: Kind, amount: number): Line {
  if (kind === "beggar") {
    if (amount === 10) return them("ফকিরের ঘরের ফকির! এর থেকে বেশি তো আমি দান করি।", "A beggar born of beggars! I give away more than that myself.");
    if (amount === 20) return them("আল্লাহ তোমার ভালো করুক, বাবা।", "May Allah be good to you, son.");
    if (amount >= 50) return them("আল্লাহ তোমারে অনেক বড় করবো, বাবা! তোমার রিকশা সোনার হোক!", "Allah will make you great, son! May your rickshaw turn to gold!");
    return them("আইচ্ছা, যাও। আল্লাহ দেখবো।", "Fine, go. Allah is watching.");
  }
  if (kind === "hijra") {
    if (amount >= 50) return them("দোয়া করি ভাইয়া, রাজা হও!", "Bless you, brother, may you be a king!");
    if (amount > 0) return them("দোয়া করি, সুখে থাকো!", "Bless you, be happy!");
    return them("কিপটা কোথাকার! যাও, তাও দোয়া করি।", "What a miser! Go on, we bless you anyway.");
  }
  if (amount > 0) return them("থ্যাংক ইউ ভাইয়া! হ্যান্ডেলে ঝুলায় দিলাম।", "Thank you, bhaiya! I've hung it on your handlebar.");
  return them("নেন না ভাইয়া, আপার জন্য!", "Oh, take one, for your sister!");
}

function answer(kind: Kind, amount: number): Line {
  if (amount === 0) return kind === "flowers" ? you("না, লাগবে না।", "No, I don't need one.") : you("মাফ করেন।", "Sorry, not today.");
  if (kind === "flowers") return you("আচ্ছা, দাও একটা।", "All right, give me one.");
  return you(`এই নেন, ${taka(amount)} টাকা।`, `Here, ${amount} taka.`);
}

/** How each looks: an old man in a faded shirt and lungi; two hijras in bright colours with ornas;
 * a girl in a frock. */
function looks(kind: Kind, who: Body, n: number): Look {
  const base = lookFor(who, 60 + n);
  if (kind === "beggar") return { ...base, cloth: new THREE.Color("#6e675a"), lungi: new THREE.Color("#3a3833"), tupi: true, gamcha: "#7a5a3a", skin: base.skin.clone().multiplyScalar(0.85) };
  if (kind === "hijra") {
    const cloth = new THREE.Color(n === 0 ? "#c2185b" : "#e0a800");
    return { ...base, cloth, lungi: null, tupi: false, gamcha: null, orna: n === 0 ? "#ffcc33" : "#b0124c" };
  }
  return { ...base, cloth: new THREE.Color("#6a1b9a"), lungi: null, tupi: false, gamcha: null, orna: null };
}

/** A garland of beli and marigold, as a ring of little flowers. */
function garlandGeometry(r = 0.11) {
  const geos: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const g = new THREE.IcosahedronGeometry(0.022, 0).toNonIndexed();
    g.translate(Math.cos(a) * r, Math.sin(a) * r * 1.5, 0);
    c.set(i % 3 === 0 ? "#f39c12" : "#f7f3e8");
    const col = new Float32Array(g.attributes.position.count * 3);
    for (let k = 0; k < col.length; k += 3) col.set([c.r, c.g, c.b], k);
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    g.deleteAttribute("uv");
    geos.push(g);
  }
  return mergeGeometries(geos);
}
export const GARLAND = { geometry: null as THREE.BufferGeometry | null, material: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, emissive: new THREE.Color("#2a2a22") }) };
export function garland() {
  GARLAND.geometry ??= garlandGeometry();
  return GARLAND.geometry;
}

type Phase = "away" | "coming" | "asking" | "answered" | "going";
type Visitor = { kind: Kind; people: Person[]; gift: THREE.Mesh | null };
type Run = {
  visitors: Visitor[];
  next: number;
  turn: number;
  current: Visitor | null;
  phase: Phase;
  t: number;
  still: number;
  clapAt: number;
  goal: THREE.Vector3;
  away: THREE.Vector3;
};

/** Which way is out (to the shops) and along the road, at (x, z). */
function frame(x: number, z: number) {
  const e = 0.1;
  const gx = roadOffset(x + e, z) - roadOffset(x - e, z);
  const gz = roadOffset(x, z + e) - roadOffset(x, z - e);
  const l = Math.hypot(gx, gz) || 1;
  return { nx: gx / l, nz: gz / l };
}

const tmp = new THREE.Vector3();

function closeOurs() {
  const d = getUi().dialog;
  if (d?.step.startsWith("enc:")) setUi({ dialog: null });
}

function step(run: Run, dt: number, t: number) {
  const ui = getUi();
  const v = run.current;
  if (!v) {
    // Someone comes when the rickshaw has stood on the road a while, with nothing else going on.
    run.still = Math.abs(rider.speed) < 0.4 ? run.still + dt : 0;
    const off = roadOffset(rider.x, rider.z);
    const busyTrip = ui.trip && (ui.trip.phase !== "waiting" || Math.hypot(rider.x - ui.trip.at.x, rider.z - ui.trip.at.z) < 12);
    // Nobody comes out to the rickshaw in the rain: they are all under cover.
    if (!ui.started || ui.rain || ui.dialog || ui.open || ui.near || busyTrip || run.still < 2.5 || t < run.next || Math.abs(off) > RING.width / 2) return;
    const visitor = run.visitors[run.turn % run.visitors.length];
    run.turn += 1;
    run.current = visitor;
    // From the nearer footpath, a few steps back along the road, to beside the rickshaw.
    const { nx, nz } = frame(rider.x, rider.z);
    const side = off >= 0 ? 1 : -1;
    const walkOff = side * (RING.width / 2 + 1.4);
    const back = -Math.sign(Math.sin(rider.heading) * nz - Math.cos(rider.heading) * nx || 1);
    const sx = rider.x + nx * (walkOff - off) + nz * 6 * back;
    const sz = rider.z + nz * (walkOff - off) - nx * 6 * back;
    const start = pushOut(sx, sz, 0.35, SOLIDS);
    const beside = pushOut(rider.x + nx * side * 1.25, rider.z + nz * side * 1.25, 0.3, SOLIDS);
    run.goal.set(beside.x, 0, beside.z);
    const awayP = pushOut(rider.x + nx * (walkOff - off) - nz * 8 * back, rider.z + nz * (walkOff - off) + nx * 8 * back, 0.35, SOLIDS);
    run.away.set(awayP.x, 0, awayP.z);
    visitor.people.forEach((p, i) => {
      p.root.position.set(start.x + nz * 0.7 * i, 0, start.z - nx * 0.7 * i);
      p.root.rotation.y = Math.atan2(beside.x - start.x, beside.z - start.z);
      p.fade = 0;
      p.fadeTo = 1;
      p.root.visible = true;
    });
    run.phase = "coming";
    run.t = 0;
    return;
  }
  run.t += dt;
  const lead = v.people[0];
  const far = Math.hypot(rider.x - lead.root.position.x, rider.z - lead.root.position.z);
  // Ridden away from: they give up.
  if ((run.phase === "coming" || run.phase === "asking") && far > 9) {
    closeOurs();
    run.phase = "going";
    run.t = 0;
  }
  if (v.kind === "hijra" && (run.phase === "coming" || run.phase === "asking") && t - run.clapAt > 2.6) {
    run.clapAt = t;
    clapAt(lead.root.position.x, lead.root.position.z);
  }
  if (run.phase === "coming") {
    let there = true;
    v.people.forEach((p, i) => {
      const gx = run.goal.x + Math.cos(rider.heading) * 0.75 * i;
      const gz = run.goal.z - Math.sin(rider.heading) * 0.75 * i;
      if (!walkTo(p, gx, gz, dt)) there = false;
    });
    if (there || run.t > 9) {
      run.phase = "asking";
      run.t = 0;
      const ask = ASK[v.kind];
      for (const p of v.people) p.play(ask.clip, 0.3);
      const earned = getUi().earned;
      const can = ask.amounts.filter((a) => a <= earned);
      const options = [
        ...can.map((a) => (v.kind === "flowers" ? { id: String(a), bn: "আচ্ছা, দাও একটা", en: `Buy one (${a} taka)` } : { id: String(a), bn: `${taka(a)} টাকা`, en: `${a} taka` })),
        { id: "0", bn: can.length || v.kind === "flowers" ? (v.kind === "flowers" ? "না, লাগবে না" : "মাফ করেন") : "ভাংতি নাই, মাফ করেন", en: can.length ? "No" : "No change, sorry" },
      ];
      const head = lead.root.position;
      const dialog: Dialog = { step: `enc:${v.kind}`, at: { x: head.x, y: v.kind === "flowers" ? 1.5 : 1.95, z: head.z }, lines: [ask.line], options };
      setUi({ dialog });
      voiceAt(ask.voice, v.kind !== "beggar", head.x, v.kind === "flowers" ? 1.1 : 1.5, head.z);
    }
  } else if (run.phase === "asking") {
    for (const p of v.people) turnTo(p, Math.atan2(rider.x - p.root.position.x, rider.z - p.root.position.z), dt);
    // Closed some other way (another conversation, a story): they go.
    if (!getUi().dialog?.step.startsWith(`enc:${v.kind}`)) {
      run.phase = "going";
      run.t = 0;
    }
  } else if (run.phase === "answered") {
    if (run.t > 2.4) {
      closeOurs();
      run.phase = "going";
      run.t = 0;
    }
  } else if (run.phase === "going") {
    let gone = true;
    v.people.forEach((p, i) => {
      const there = walkTo(p, run.away.x + Math.cos(rider.heading) * 0.75 * i, run.away.z - Math.sin(rider.heading) * 0.75 * i, dt);
      p.fadeTo = there || run.t > 5 ? 0 : 1;
      if (p.fade > 0.01) gone = false;
    });
    if (gone || run.t > 12) {
      for (const p of v.people) {
        p.root.visible = false;
        p.root.matrixWorldAutoUpdate = false;
        p.fade = 1;
        p.fadeTo = 1;
        p.fadeU.value = 1;
      }
      run.current = null;
      run.phase = "away";
      run.next = t + 45 + Math.random() * 35;
    }
  }
  for (const p of v.people) {
    if (run.current) p.tick(dt, p.current === "walk");
    p.dirty = true;
  }
  // The garland follows the girl's hand.
  if (v.gift && run.current) {
    const hand = v.people[0].root.getObjectByName("Bip02_R_Hand");
    if (hand) {
      hand.getWorldPosition(tmp);
      v.gift.position.set(tmp.x, tmp.y - 0.12, tmp.z);
      v.gift.rotation.y = v.people[0].root.rotation.y;
    }
    v.gift.visible = v.people[0].root.visible && run.phase !== "answered" && run.phase !== "going";
  }
}

/** The answer to an encounter: pay (or not), hear what they say, and they go. */
function answered(run: Run) {
  return (id: string, d: Dialog) => {
    const v = run.current;
    if (!v || run.phase !== "asking" || !d.step.startsWith("enc:") || d.step.endsWith(":done")) return;
    const amount = id === "no" ? 0 : Number(id) || 0;
    if (amount > 0) spend(amount);
    if (v.kind === "flowers" && amount > 0) setUi({ garland: true });
    const back = reply(v.kind, amount);
    setUi({ dialog: { ...d, step: `enc:${v.kind}:done`, lines: [answer(v.kind, amount), back], options: [] } });
    const head = v.people[0].root.position;
    voiceAt(ASK[v.kind].voice, v.kind !== "beggar" || amount === 10, head.x, v.kind === "flowers" ? 1.1 : 1.5, head.z);
    if (v.kind === "hijra") clapAt(head.x, head.z);
    run.phase = "answered";
    run.t = 0;
  };
}

function Visitors({ tier, kids }: { tier: Tier; kids: Assets | null }) {
  const adults = useAssets();
  const group = useRef<THREE.Group>(null);
  const run = useRef<Run | null>(null);
  useLayoutEffect(() => {
    const g = group.current;
    if (!g) return;
    const who = cast();
    const pickOf = (...prefs: Who[]) => prefs.find((w) => who.includes(w)) ?? who[0];
    const person = (a: Assets, kind: Kind, w: Body, n: number) => {
      const p = new Person(a, w, looks(kind, w, n));
      p.root.visible = false;
      // Out of sight until they come: three.js need not work out their bones' places.
      p.root.matrixWorldAutoUpdate = false;
      g.add(p.root);
      return p;
    };
    const visitors: Visitor[] = [{ kind: "beggar", people: [person(adults, "beggar", pickOf("m05", "m17"), 0)], gift: null }];
    if (tier !== "low") {
      visitors.push({ kind: "hijra", people: [person(adults, "hijra", pickOf("f11"), 0), person(adults, "hijra", pickOf("f11"), 1)], gift: null });
    }
    if (kids) {
      const girl = person(kids, "flowers", "fk1", 0);
      const gift = new THREE.Mesh(garland(), GARLAND.material);
      gift.visible = false;
      g.add(gift);
      visitors.splice(1, 0, { kind: "flowers", people: [girl], gift });
    }
    for (const v of visitors) for (const p of v.people) p.play("walk", 0, Math.random());
    run.current = { visitors, next: 25, turn: 0, current: null, phase: "away", t: 0, still: 0, clapAt: 0, goal: new THREE.Vector3(), away: new THREE.Vector3() };
    conversations.enc = answered(run.current);
    return () => {
      delete conversations.enc;
      for (const v of visitors) {
        for (const p of v.people) g.remove(p.root);
        if (v.gift) g.remove(v.gift);
      }
      run.current = null;
    };
  }, [adults, tier, kids]);
  useFrame(({ clock }, rawDt) => {
    if (run.current) step(run.current, Math.min(rawDt, 0.05), clock.elapsedTime);
  });
  return <group ref={group} />;
}

function WithKids({ tier }: { tier: Tier }) {
  const adults = useAssets();
  const kids = useKids(adults);
  return <Visitors tier={tier} kids={kids} />;
}

export default function Encounters() {
  const tier = initialTier();
  return <Suspense fallback={null}>{tier === "low" ? <Visitors tier={tier} kids={null} /> : <WithKids tier={tier} />}</Suspense>;
}
