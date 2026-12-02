/**
 * State shared by the 3D scene and the HTML overlay.
 *
 * Things that change every frame (input, the rickshaw's position) are plain mutable objects read
 * inside the render loop. Things the overlay shows (what was found, which panel is open) go
 * through a tiny store with subscriptions, so React re-renders only when they change.
 */

import { useSyncExternalStore } from "react";

import { FIREFLIES, PLACES, START } from "./world";

/** Where a point in the street is on the screen, in CSS pixels; set by the scene once it runs. */
export const view: { toScreen: ((x: number, y: number, z: number) => { x: number; y: number } | null) | null } = { toScreen: null };

/** Something someone says out loud near the rickshaw (not to you): shown over their head for a
 * few seconds, in Bangla with English below. `at` says where their head is now (null: gone). */
export type Said = { id: number; bn: string; en: string; until: number; at: () => { x: number; y: number; z: number } | null };
export const said: Said[] = [];
let saidCount = 0;

/** Say a line out loud from `at`, for `seconds`. The newest three are shown. */
export function say(bn: string, en: string, at: Said["at"], seconds = 3.4) {
  said.push({ id: ++saidCount, bn, en, until: performance.now() / 1000 + seconds, at });
  if (said.length > 3) said.splice(0, said.length - 3);
}

/** A fixed camera for close-up screenshots while developing; only switched on with ?photo in the URL. */
export const photo = { on: false, x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0, spin: null as number | null };

export const input = {
  keys: new Set<string>(),
  /** Touch joystick, each from -1 to 1: x steers, y throttles (up is forward). */
  stick: { x: 0, y: 0 },
};

/** `rider.startedAt` before the ride begins. */
export const NOT_STARTED = -1e9;

export const rider = {
  x: START.x,
  z: START.z,
  heading: START.heading,
  speed: 0,
  distance: 0,
  /** When set, the rickshaw rides itself along these points. */
  route: [] as { x: number; z: number }[],
  /** Set by the bell, read by the scene for a little bounce. */
  bellAt: 0,
  /** Current steering, -1 to 1, so the body leans into turns. */
  lean: 0,
  /** Speeding up (positive) or braking (negative), -1 to 1, so the body tips back or forward. */
  pitch: 0,
  /** How hard the last knock was, 0 to 1, fading: shakes the camera. */
  bump: 0,
  /** When the ride began (seconds, performance clock), for the opening camera move; NOT_STARTED
   * before that. (It can be negative: reduced motion skips the move by starting it in the past.) */
  startedAt: -1e9,
};

export type Achievement = { id: string; title: string; text: string };

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first", title: "First stop", text: "You found your first project. There are 12 along this street." },
  { id: "half", title: "Halfway", text: "6 of 12 found. The rest are round the ring and in the park." },
  { id: "all", title: "Night owl", text: "You found everything. Thank you for riding all the way round." },
  { id: "bell", title: "Tring tring", text: "Every rickshaw has a bell. Press H or tap the bell to ring it." },
  { id: "fireflies", title: "জোনাকি", text: `You caught all ${FIREFLIES.length} fireflies hiding in the alleys and the park.` },
  { id: "distance", title: "Long ride", text: "One kilometre on a rickshaw. The puller would like a cup of tea." },
  { id: "fare", title: "First fare", text: "You carried your first passenger. Others are waiting round the ring." },
  { id: "rush", title: "Rush hour", text: "Five passengers carried. Dhaka runs on rickshaws." },
  { id: "rain", title: "বৃষ্টি", text: "Riding in the monsoon rain. Mind the puddles." },
];

/**
 * A passenger. They wait at the roadside (or were asked on the street), talk the fare over, walk
 * to the rickshaw and climb in, ride to a project, and at the end pay, step down and walk off.
 */
export type Trip = {
  phase: "waiting" | "talking" | "boarding" | "riding" | "arriving" | "leaving";
  /** Where they wait, on the footpath, and which way the road is from there. */
  at: { x: number; z: number; nx: number; nz: number };
  /** The project they want to go to. */
  to: string;
  /** The fair fare for the distance, and what was agreed. */
  fare: number;
  agreed: number;
  /** Someone from the street (an index into People.tsx's STREET) instead of a waiting passenger. */
  borrowed?: number;
  /** Paid and stepping down: they walk off towards here. */
  leaveTo?: { x: number; z: number };
};

/** One line of a conversation: in Bangla, with English for those who do not read it. */
export type Line = { who: "you" | "them"; bn: string; en: string };

/** A conversation on screen: what has been said, the answers to choose from, and who is talking. */
export type Dialog = {
  step: string;
  lines: Line[];
  options: { id: string; bn: string; en: string }[];
  /** The person's head, to place the speech bubble by. */
  at: { x: number; y: number; z: number };
};

type Progress = { found: string[]; fireflies: number[]; achievements: string[]; earned: number; rides: number };

type UiState = Progress & {
  started: boolean;
  near: string | null;
  open: string | null;
  toast: Achievement | null;
  sound: boolean;
  rain: boolean;
  trip: Trip | null;
  /** The last fare, shown briefly. */
  paid: number | null;
  /** A conversation with a passenger or someone on the street, if one is going on. */
  dialog: Dialog | null;
  /** Someone close enough to ask for a ride (what to call them), when the rickshaw is free. */
  ask: string | null;
  /** A flower garland bought from a girl on the street, hung on the handlebar. */
  garland: boolean;
};

const STORAGE = "nightride:v1";

function load(): Progress {
  try {
    const raw = typeof window === "undefined" ? null : window.localStorage.getItem(STORAGE);
    if (raw) {
      const p = JSON.parse(raw) as Partial<Progress>;
      const slugs = new Set(PLACES.map((pl) => pl.slug));
      return {
        found: (p.found ?? []).filter((s) => slugs.has(s)),
        fireflies: (p.fireflies ?? []).filter((i) => i >= 0 && i < FIREFLIES.length),
        achievements: p.achievements ?? [],
        earned: Number(p.earned) || 0,
        rides: Number(p.rides) || 0,
      };
    }
  } catch {
    // Private mode or a broken value: start fresh.
  }
  return { found: [], fireflies: [], achievements: [], earned: 0, rides: 0 };
}

let state: UiState = { ...load(), started: false, near: null, open: null, toast: null, sound: true, rain: false, trip: null, paid: null, dialog: null, ask: null, garland: false };
const listeners = new Set<() => void>();
let toastTimer: ReturnType<typeof setTimeout> | undefined;
const queue: Achievement[] = [];

function emit() {
  for (const l of listeners) l();
}

function persist() {
  try {
    const { found, fireflies, achievements, earned, rides } = state;
    window.localStorage.setItem(STORAGE, JSON.stringify({ found, fireflies, achievements, earned, rides }));
  } catch {
    // Nothing to do: progress just will not survive a reload.
  }
}

export function setUi(patch: Partial<UiState>) {
  state = { ...state, ...patch };
  emit();
}

export function getUi(): UiState {
  return state;
}

export function useUi(): UiState {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state,
  );
}

function showNextToast() {
  const next = queue.shift() ?? null;
  setUi({ toast: next });
  if (next) {
    clearTimeout(toastTimer);
    toastTimer = setTimeout(showNextToast, 4200);
  }
}

export function unlock(id: string) {
  if (state.achievements.includes(id)) return;
  const a = ACHIEVEMENTS.find((x) => x.id === id);
  if (!a) return;
  state = { ...state, achievements: [...state.achievements, id] };
  persist();
  queue.push(a);
  if (!state.toast) showNextToast();
  else emit();
  onUnlock?.(id);
}

/** Set by the overlay to play a sound when something unlocks. */
export let onUnlock: ((id: string) => void) | undefined;
export function setOnUnlock(fn: (id: string) => void) {
  onUnlock = fn;
}

export function markFound(slug: string) {
  if (state.found.includes(slug)) return false;
  state = { ...state, found: [...state.found, slug] };
  persist();
  emit();
  const n = state.found.length;
  if (n >= 1) unlock("first");
  if (n >= 6) unlock("half");
  if (n >= PLACES.length) unlock("all");
  return true;
}

export function catchFirefly(i: number) {
  if (state.fireflies.includes(i)) return false;
  state = { ...state, fireflies: [...state.fireflies, i] };
  persist();
  emit();
  if (state.fireflies.length >= FIREFLIES.length) unlock("fireflies");
  return true;
}

/** Money given away (to a beggar, for a garland): out of what the fares have earned. */
export function spend(taka: number) {
  state = { ...state, earned: Math.max(0, state.earned - taka) };
  persist();
  emit();
}

let paidTimer: ReturnType<typeof setTimeout> | undefined;

/** A passenger has arrived: count the fare and the ride. */
export function deliver(fare: number) {
  state = { ...state, earned: state.earned + fare, rides: state.rides + 1, paid: fare };
  persist();
  emit();
  clearTimeout(paidTimer);
  paidTimer = setTimeout(() => setUi({ paid: null }), 3200);
  unlock("fare");
  if (state.rides >= 5) unlock("rush");
}

export function resetProgress() {
  state = { ...state, found: [], fireflies: [], achievements: [], earned: 0, rides: 0, toast: null };
  queue.length = 0;
  persist();
  emit();
}
