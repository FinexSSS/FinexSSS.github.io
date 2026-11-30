/**
 * How much the street draws, by device. The starting tier is a guess from memory, cores, GPU and
 * screen; while riding, the tier steps down (never up) if the frame rate stays low.
 */

import { useSyncExternalStore } from "react";

export type Tier = "low" | "mid" | "high";

export const SETTINGS: Record<
  Tier,
  { dpr: number; ao: boolean; bloom: boolean; msaa: number; fleet: number; poleEvery: number; rain: number; lightModels: boolean }
> = {
  high: { dpr: 2, ao: true, bloom: true, msaa: 4, fleet: 9, poleEvery: 30, rain: 2400, lightModels: false },
  mid: { dpr: 1.5, ao: false, bloom: true, msaa: 0, fleet: 6, poleEvery: 30, rain: 1300, lightModels: false },
  low: { dpr: 1, ao: false, bloom: false, msaa: 0, fleet: 4, poleEvery: 45, rain: 600, lightModels: true },
};

const ORDER: Tier[] = ["low", "mid", "high"];

/** A first guess at what this device can draw smoothly. */
export function guessTier(): Tier {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  const memory = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 4;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const small = Math.min(window.screen.width, window.screen.height) < 600;
  let gpu = "";
  try {
    const gl = document.createElement("canvas").getContext("webgl");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    gpu = gl && info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "";
  } catch {
    // Unknown GPU: decide from the rest.
  }
  const weakGpu = /mali-[4t]|mali-g(31|51|52|57)\b|adreno.{0,6}\b[3-5]\d\d\b|powervr|intel.{0,8}hd graphics [2-5]\d{3}|swiftshader|llvmpipe|software/i.test(gpu);
  if (nav.connection?.saveData || memory <= 3 || cores <= 4 || weakGpu) return "low";
  if (coarse || small || memory <= 6) return "mid";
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
