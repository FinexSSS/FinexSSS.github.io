"use client";

/**
 * Passengers, as in Dhaka. Someone waits on the footpath, waving; stop beside them and they ask
 * "ভাই, যাবেন?". Ask where, name a fare, haggle if you like; then they walk over and climb in.
 * Stop at their project and they pay, step down and walk off. Anyone else on the street can be
 * asked too: some say yes, most have their reasons. Every line is in Bangla with English below.
 * Passengers prefer places not found yet, so carrying them is also a way round the portfolio.
 */

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";

import { bySlug } from "@/content/projects";

import { giveBack, nearestAskable, passengers, type Role } from "./People";
import { pushOut, roadside, SOLIDS } from "./solids";
import { deliver, type Dialog, getUi, type Line, rider, setUi, type Trip } from "./state";
import { PLACES, RING } from "./world";

/** Where people wait: on the footpath between the shops, and across the road at the park's edge
 * (facing the road either way), away from the shops' doors and clear of stalls, poles and trees. */
const SPOTS = [
  ...roadside(6, RING.width / 2 + 2.6),
  ...roadside(9, -(RING.width / 2 + 2.6), 4).map((s) => ({ ...s, nx: -s.nx, nz: -s.nz })),
].filter((s) => PLACES.every((p) => Math.hypot(s.x - p.anchor.x, s.z - p.anchor.z) > p.anchor.r + 4) && !pushOut(s.x, s.z, 0.45, SOLIDS).hit);

export type TripEvents = { board: () => void; paid: () => void };

const them = (bn: string, en: string): Line => ({ who: "them", bn, en });
const you = (bn: string, en: string): Line => ({ who: "you", bn, en });
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const taka = (n: number) => n.toLocaleString("bn-BD");
const roundFare = (n: number) => Math.max(40, Math.round(n / 10) * 10);

/** A place as a passenger would say it: its Bangla name if it has one. */
function nameOf(slug: string) {
  const p = bySlug(slug);
  return { bn: p?.nameBn ?? p?.name ?? slug, en: p?.name ?? slug };
}

/** The fair fare from (x, z) to a place: about forty taka, more the further it is. */
function fareTo(x: number, z: number, slug: string) {
  const to = PLACES.find((p) => p.slug === slug);
  return to ? roundFare(30 + Math.hypot(x - to.anchor.x, z - to.anchor.z) * 0.4) : 40;
}

/** Where someone would like to go: a place not found yet if there is one, not where they are. */
function destination(x: number, z: number) {
  const ui = getUi();
  const far = PLACES.filter((p) => Math.hypot(p.anchor.x - x, p.anchor.z - z) > 40);
  const unfound = far.filter((p) => !ui.found.includes(p.slug));
  return pick(unfound.length ? unfound : far.length ? far : PLACES).slug;
}

/** Why someone on the street does not want a rickshaw, by what they are doing. */
const NO: Record<Role, Line[]> = {
  walker: [them("না ভাই, কাছেই যাবো।", "No, brother, I'm going close by."), them("হেঁটেই যাই।", "I'll walk."), them("একটু পরে, ভাই।", "A bit later, brother.")],
  worker: [them("দোকান রেখে যাবো কোথায়?", "Where would I go, leaving the shop?"), them("কাজ আছে, ভাই।", "I'm working, brother.")],
  sitter: [them("চা টা শেষ করি আগে।", "Let me finish my tea first."), them("বসে আছি, ভাই।", "Just sitting here, brother.")],
  puller: [them("আমিও তো রিকশাওয়ালা!", "I'm a rickshaw-wallah myself!")],
};
/** How likely each would say yes. */
const YES: Record<Role, number> = { walker: 0.55, worker: 0, sitter: 0.35, puller: 0 };

/** The fare question, after they have said where. */
function fareStep(trip: Trip, at: Dialog["at"], lines: Line[]): Dialog {
  const high = roundFare(trip.fare * 1.8);
  return {
    step: "fare",
    at,
    lines,
    options: [
      { id: "fair", bn: `${taka(trip.fare)} টাকা`, en: `${trip.fare} taka` },
      { id: "high", bn: `${taka(high)} টাকা`, en: `${high} taka` },
      { id: "any", bn: "যা দেন", en: "Whatever you give" },
    ],
  };
}

let closeTimer: ReturnType<typeof setTimeout> | undefined;

/** Show their last word for a moment, then close the conversation (and maybe change the trip). */
function finish(dialog: Dialog, line: Line, trip: Trip | null | undefined) {
  clearTimeout(closeTimer);
  setUi({ dialog: { ...dialog, step: "done", lines: [...dialog.lines.slice(-1), line], options: [] }, ...(trip !== undefined ? { trip } : {}) });
  closeTimer = setTimeout(() => setUi({ dialog: null }), 1600);
}

/** They have agreed: from here they walk over and climb in. */
function agreed(dialog: Dialog, trip: Trip, fare: number, line: Line) {
  finish(dialog, line, { ...trip, phase: "boarding", agreed: fare });
}

/** They will not go after all: they walk away (a waiting passenger), or carry on (anyone else). */
function refused(dialog: Dialog, trip: Trip, line: Line) {
  const leaveTo = { x: trip.at.x - trip.at.nz * 6, z: trip.at.z + trip.at.nx * 6 };
  finish(dialog, line, trip.borrowed !== undefined ? null : { ...trip, phase: "leaving", leaveTo });
  if (trip.borrowed !== undefined) giveBack(trip.borrowed);
}

/** Conversations started by someone else (Encounters.tsx): their steps begin "<name>:", and their
 * answers go to the handler registered under that name. */
export const conversations: Record<string, (id: string, d: Dialog) => void> = {};

/** An answer chosen in the conversation (a button, or the keys 1 to 4, or Esc for "no"). */
export function choose(id: string) {
  const ui = getUi();
  const d = ui.dialog;
  const trip = ui.trip;
  if (!d) return;
  if (d.step === "done") return;
  const other = conversations[d.step.split(":")[0]];
  if (d.step.includes(":") && other) {
    other(id, d);
    return;
  }
  if (d.step === "arrive") {
    finish(d, them("আল্লাহ হাফেজ।", "Goodbye."), undefined);
    return;
  }
  if (d.step === "declined") {
    setUi({ dialog: null });
    return;
  }
  if (!trip) return setUi({ dialog: null });
  const to = nameOf(trip.to);
  if (d.step === "hello") {
    if (id === "where") {
      setUi({ dialog: fareStep(trip, d.at, [you("কোথায় যাবেন?", "Where to?"), them(`${to.bn}। কত নিবেন?`, `${to.en}. How much?`)]) });
    } else refused(d, trip, them("আচ্ছা।", "All right."));
    return;
  }
  if (d.step === "fare") {
    if (id === "fair") agreed(d, trip, trip.fare, them("চলেন।", "Let's go."));
    else if (id === "any") agreed(d, trip, trip.fare + pick([0, 0, 10, 20]), them("আচ্ছা, চলেন।", "All right, let's go."));
    else if (id === "high") {
      const offer = trip.fare + 10;
      setUi({
        dialog: {
          step: "haggle",
          at: d.at,
          lines: [you(`${taka(roundFare(trip.fare * 1.8))} টাকা।`, `${roundFare(trip.fare * 1.8)} taka.`), them(`এত! ${taka(offer)} দিই?`, `That much! I'll give ${offer}?`)],
          options: [
            { id: "ok", bn: "আচ্ছা, উঠেন", en: "All right, get on" },
            { id: "firm", bn: "এর কমে হবে না", en: "Not a taka less" },
          ],
        },
      });
    } else refused(d, trip, them("আচ্ছা।", "All right."));
    return;
  }
  if (d.step === "haggle") {
    if (id === "ok") agreed(d, trip, trip.fare + 10, them("চলেন তাহলে।", "Let's go, then."));
    else if (id === "firm" && Math.random() < 0.45) agreed(d, trip, roundFare(trip.fare * 1.8), them("আচ্ছা, চলেন। দেরি হয়ে যাচ্ছে।", "Fine, let's go. I'm running late."));
    else refused(d, trip, them("থাক, অন্য রিকশা দেখি।", "Never mind, I'll find another rickshaw."));
  }
}

/** Ask whoever is closest whether they want a rickshaw (the T key, or the button). */
export function askNearby() {
  const ui = getUi();
  if ((ui.trip && ui.trip.phase !== "waiting") || ui.dialog || ui.open || Math.abs(rider.speed) >= 1.2 || !passengers.ready) return;
  const found = nearestAskable(rider.x, rider.z);
  if (!found) return;
  const { index, entry } = found;
  entry.askedAt = performance.now() / 1000;
  const p = entry.person.root.position;
  const at = { x: p.x, y: p.y + 1.75, z: p.z };
  const question = you("যাবেন নাকি?", "Need a rickshaw?");
  if (Math.random() >= YES[entry.role]) {
    setUi({ dialog: { step: "declined", at, lines: [question, pick(NO[entry.role])], options: [{ id: "ok", bn: "আচ্ছা", en: "All right" }] } });
    return;
  }
  // Yes: they stop what they are doing and talk the fare over.
  entry.borrowed = true;
  const to = destination(p.x, p.z);
  const fare = fareTo(p.x, p.z, to);
  const trip: Trip = { phase: "talking", at: { x: p.x, z: p.z, nx: 0, nz: 0 }, to, fare, agreed: fare, borrowed: index };
  const name = nameOf(to);
  setUi({ trip, dialog: fareStep(trip, at, [question, them(`হ্যাঁ, ${name.bn} যাবো। কত?`, `Yes, to ${name.en}. How much?`)]) });
}

/** Decides when a passenger appears, when the talk starts, and when they have arrived. */
export function TripDirector({ events }: { events: TripEvents }) {
  const nextAt = useRef(9);
  const last = useRef<{ phase: Trip["phase"] | null; ask: string | null; stuckPhase: Trip["phase"] | null; since: number }>({ phase: null, ask: null, stuckPhase: null, since: 0 });
  useFrame(({ clock }) => {
    const ui = getUi();
    if (!ui.started) return;
    const t = clock.elapsedTime;
    const trip = ui.trip;
    const stopped = Math.abs(rider.speed) < 1.2;

    // Sounds for the moments that matter.
    const phase = trip?.phase ?? null;
    if (phase !== last.current.phase) {
      if (phase === "riding") events.board();
      if (phase === null) nextAt.current = Math.max(nextAt.current, t + 8);
      last.current.phase = phase;
    }

    // Someone to ask, when the rickshaw is free and standing.
    let ask: string | null = null;
    if ((!trip || trip.phase === "waiting") && !ui.dialog && !ui.open && stopped && passengers.ready) {
      const found = nearestAskable(rider.x, rider.z);
      if (found) ask = found.entry.role === "puller" ? "the rickshaw-wallah" : found.entry.role === "worker" ? "the shopkeeper" : "them";
    }
    if (ask !== last.current.ask) {
      last.current.ask = ask;
      setUi({ ask });
    }

    // A phase that only the passenger's body can end (climbing on, walking off), if that never
    // happens (the models failed to load): carry on without them.
    if (trip && trip.phase !== last.current.stuckPhase) {
      last.current.stuckPhase = trip.phase;
      last.current.since = t;
    }
    if (trip?.phase === "boarding" && t - last.current.since > 7) setUi({ trip: { ...trip, phase: "riding" } });
    if (trip?.phase === "leaving" && t - last.current.since > 10) {
      if (trip.borrowed !== undefined) giveBack(trip.borrowed);
      setUi({ trip: null });
    }

    if (!trip) {
      if (t < nextAt.current || ui.dialog || !passengers.ready) return;
      const to = destination(rider.x, rider.z);
      const target = PLACES.find((p) => p.slug === to);
      const far = (s: { x: number; z: number }, x: number, z: number) => Math.hypot(s.x - x, s.z - z);
      const near = SPOTS.filter((s) => {
        const d = far(s, rider.x, rider.z);
        return d > 25 && d < 120 && (!target || far(s, target.anchor.x, target.anchor.z) > 40);
      });
      // Never where the rickshaw is standing (someone new appearing beside it): if no spot is at a
      // good distance, the farthest one.
      const at = near.length ? pick(near) : SPOTS.reduce((b, s) => (far(s, rider.x, rider.z) > far(b, rider.x, rider.z) ? s : b));
      const fare = fareTo(at.x, at.z, to);
      setUi({ trip: { phase: "waiting", at, to, fare, agreed: fare } });
      return;
    }

    if (trip.phase === "waiting" && !ui.dialog && stopped && Math.hypot(rider.x - trip.at.x, rider.z - trip.at.z) < 5) {
      setUi({
        trip: { ...trip, phase: "talking" },
        dialog: {
          step: "hello",
          at: { x: trip.at.x, y: 1.75, z: trip.at.z },
          lines: [them("ভাই, যাবেন?", "Brother, will you go?")],
          options: [
            { id: "where", bn: "কোথায়?", en: "Where to?" },
            { id: "no", bn: "না, যাবো না", en: "No, I'm not going" },
          ],
        },
      });
      return;
    }

    // Arrived and stopped: they pay, then step down and walk to the door.
    if (trip.phase === "riding" && ui.near === trip.to && Math.abs(rider.speed) < 1) {
      const place = PLACES.find((p) => p.slug === trip.to);
      const door = place ? { x: place.x + Math.sin(place.facing) * (place.d / 2 + 0.5), z: place.z + Math.cos(place.facing) * (place.d / 2 + 0.5) } : { x: rider.x, z: rider.z };
      deliver(trip.agreed);
      events.paid();
      nextAt.current = t + 8;
      setUi({
        trip: { ...trip, phase: "arriving", leaveTo: door },
        dialog: {
          step: "arrive",
          at: { x: rider.x, y: 1.9, z: rider.z },
          lines: [them(`এই যে, এখানেই। নেন, ${taka(trip.agreed)} টাকা।`, `Right here. Here's ${trip.agreed} taka.`)],
          options: [{ id: "thanks", bn: "ধন্যবাদ", en: "Thank you" }],
        },
      });
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        const now = getUi();
        if (now.dialog?.step === "arrive") choose("thanks");
      }, 3500);
      return;
    }

    // The goodbye has been said (or the conversation closed): step down.
    if (trip.phase === "arriving" && !ui.dialog) setUi({ trip: { ...trip, phase: "leaving" } });
  });
  return null;
}
