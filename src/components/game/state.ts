/**
 * State shared by the 3D scene and the HTML overlay.
 *
 * Things that change every frame (input, the rickshaw's position) are plain mutable objects read
 * inside the render loop. Things the overlay shows (what was found, which panel is open) go
 * through a tiny store with subscriptions, so React re-renders only when they change.
 */

import { useSyncExternalStore } from "react";

import { FIREFLIES, PLACES, START } from "./world";

/** A fixed camera for close-up screenshots while developing; only switched on with ?photo in the URL. */
export const photo = { on: false, x: 0, y: 0, z: 0, lx: 0, ly: 0, lz: 0 };

export const input = {
  keys: new Set<string>(),
  /** Touch joystick, each from -1 to 1: x steers, y throttles (up is forward). */
  stick: { x: 0, y: 0 },
};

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
};

export type Achievement = { id: string; title: string; text: string };

export const ACHIEVEMENTS: Achievement[] = [
  { id: "first", title: "First stop", text: "You found your first project. There are 12 along this street." },
  { id: "half", title: "Halfway", text: "6 of 12 found. The rest are round the ring and in the park." },
  { id: "all", title: "Night owl", text: "You found everything. Thank you for riding all the way round." },
  { id: "bell", title: "Tring tring", text: "Every rickshaw has a bell. Press H or tap the bell to ring it." },
  { id: "fireflies", title: "জোনাকি", text: `You caught all ${FIREFLIES.length} fireflies hiding in the alleys and the park.` },
  { id: "distance", title: "Long ride", text: "One kilometre on a rickshaw. The puller would like a cup of tea." },
];

type Progress = { found: string[]; fireflies: number[]; achievements: string[] };

type UiState = Progress & {
  started: boolean;
  near: string | null;
  open: string | null;
  toast: Achievement | null;
  sound: boolean;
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
      };
    }
  } catch {
    // Private mode or a broken value: start fresh.
  }
  return { found: [], fireflies: [], achievements: [] };
}

let state: UiState = { ...load(), started: false, near: null, open: null, toast: null, sound: true };
const listeners = new Set<() => void>();
let toastTimer: ReturnType<typeof setTimeout> | undefined;
const queue: Achievement[] = [];

function emit() {
  for (const l of listeners) l();
}

function persist() {
  try {
    const { found, fireflies, achievements } = state;
    window.localStorage.setItem(STORAGE, JSON.stringify({ found, fireflies, achievements }));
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

export function resetProgress() {
  state = { ...state, found: [], fireflies: [], achievements: [], toast: null };
  queue.length = 0;
  persist();
  emit();
}
