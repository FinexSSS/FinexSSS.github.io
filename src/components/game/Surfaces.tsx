"use client";

/**
 * Real surfaces from Poly Haven (CC0), made small by scripts/optimize-textures.mjs: cracked road,
 * dirty concrete footpaths, plaster walls, shop shutters, rusty tin. Phones and weak devices load
 * only the colour, because the bump and shine maps are what cost there.
 */

import { useLoader } from "@react-three/fiber";
import * as THREE from "three";

import { initialTier, isPhone, settingsFor } from "./quality";

export type SurfaceName =
  | "road_damaged"
  | "dirty_concrete"
  | "painted_plaster_wall"
  | "peeling_painted_wall"
  | "damaged_plaster"
  | "painted_metal_shutter"
  | "rusted_shutter"
  | "rusty_corrugated_iron";

/** Which maps exist for each surface (see the optimiser). */
const HAS_ROUGH: Partial<Record<SurfaceName, boolean>> = { road_damaged: true, dirty_concrete: true };

export type Surface = { color: THREE.Texture; normal?: THREE.Texture; rough?: THREE.Texture };

const detail = () => !isPhone() && !settingsFor(initialTier()).simpleMaterials;

const ready = new WeakSet<THREE.Texture>();

function setUp(t: THREE.Texture, colour: boolean, repeat: [number, number]) {
  if (ready.has(t)) return;
  ready.add(t);
  t.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = isPhone() ? 2 : 8;
  t.needsUpdate = true;
}

/** Load a surface. `repeat` is how many times it tiles across the texture coordinates' unit. */
export function useSurface(name: SurfaceName, repeat: [number, number] = [1, 1]): Surface {
  const maps = detail() ? ["color", "normal", ...(HAS_ROUGH[name] ? ["rough"] : [])] : ["color"];
  const textures = useLoader(
    THREE.TextureLoader,
    maps.map((m) => `/textures/${name}-${m}.webp`),
  );
  textures.forEach((t, i) => setUp(t, maps[i] === "color", repeat));
  return { color: textures[0], normal: textures[1], rough: textures[2] };
}
