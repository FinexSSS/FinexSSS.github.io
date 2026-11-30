/**
 * How much the street draws, by device. The starting tier is a guess from memory, cores, GPU and
 * screen. Phones never run full-screen effects or moving lights, whatever their tier, because
 * filling a phone's many pixels is what makes it stutter. While riding, the resolution scales down
 * (and back up a little) to hold the frame rate, and the tier steps down if that is not enough.
 */

import { useSyncExternalStore } from "react";

export type Tier = "low" | "mid" | "high";

type Settings = {
  /** Highest pixel ratio to render at; the lowest is 0.7 of it. */
  dpr: number;
  ao: boolean;
  bloom: boolean;
  msaa: number;
  /** The rickshaw's headlamp and the light that rides along: real lights cost every pixel. */
  lights: boolean;
  /** Simpler lighting maths on every model: much cheaper on weak GPUs. */
  simpleMaterials: boolean;
  fleet: number;
  rain: number;
  lightModels: boolean;
};

export const SETTINGS: Record<Tier, Settings> = {
  high: { dpr: 2, ao: true, bloom: true, msaa: 4, lights: true, simpleMaterials: false, fleet: 9, rain: 2400, lightModels: false },
  mid: { dpr: 1.5, ao: false, bloom: true, msaa: 0, lights: true, simpleMaterials: false, fleet: 6, rain: 1300, lightModels: false },
  low: { dpr: 1.15, ao: false, bloom: false, msaa: 0, lights: false, simpleMaterials: true, fleet: 4, rain: 600, lightModels: true },
};

const ORDER: Tier[] = ["low", "mid", "high"];

let phone = false;

/** Whether this is a touch device: no full-screen effects, no moving lights, at most 1.3x pixels. */
export const isPhone = () => phone;

/** The settings for a tier, with the phone limits applied. */
export function settingsFor(t: Tier): Settings {
  const s = SETTINGS[t];
  return phone ? { ...s, ao: false, bloom: false, msaa: 0, lights: false, dpr: Math.min(s.dpr, 1.3) } : s;
}

/** A first guess at what this device can draw smoothly. */
export function guessTier(): Tier {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const memory = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 4;
  phone = window.matchMedia("(pointer: coarse)").matches;
  const small = Math.min(window.screen.width, window.screen.height) < 600;
  let gpu = "";
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    gpu = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  } catch {
    // Unknown GPU: decide from the rest.
  }
  const weakGpu = /mali-[4t]|mali-g(31|51|52|57|68)\b|adreno.{0,6}\b[3-6]\d\d\b|powervr|intel.{0,8}hd graphics [2-5]\d{3}|swiftshader|llvmpipe|software/i.test(gpu);
  if (nav.connection?.saveData || memory <= 3 || cores <= 4 || weakGpu) return "low";
  // Phones: only clear flagships get the full models; the rest get the light ones.
  if (phone || small) return memory >= 8 && cores >= 8 ? "mid" : "low";
  if (memory <= 6) return "mid";
  return "high";
}

let tier: Tier = "mid";
let first: Tier = "mid";
const listeners = new Set<() => void>();

/** Set once when the street starts; lighter models are chosen from this and never swapped mid-ride. */
export function startTier(t: Tier) {
  tier = t;
  first = t;
  listeners.forEach((l) => l());
}

export const initialTier = () => first;
export const getTier = () => tier;

/** Step down one tier, if there is one below. */
export function stepDown() {
  const i = ORDER.indexOf(tier);
  if (i <= 0) return false;
  tier = ORDER[i - 1];
  listeners.forEach((l) => l());
  return true;
}

export function useTier() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => tier,
    () => tier,
  );
}
