/**
 * Cover from the rain, and who has taken it. A tin awning over each shop's pulled-down shutter
 * (the khichuri stall has its tarp), and on the park side the trees. When it rains, people without
 * an umbrella run to the nearest free place under cover on their own side of the road, and stand
 * there till it stops (People.tsx, Life.tsx).
 */

import { pushOut, roadside, SOLIDS, TREE_SPOTS } from "./solids";
import { type Place, PLACES, RING, SHOP } from "./world";

/** The tin awning over each shop's shutter, in the shop's own space (x along the wall, z out from
 * it): from its height at the wall, sloping down `drop` to its front edge `depth` out. */
export const AWNING = { x: -3.05, w: 3.1, depth: 1.55, drop: 0.32 };
/** Under the flex board over the shutter; at the coaching centre, above its banner. */
export const awningHeight = (p: Place) => (p.kind === "school" ? 3.08 : 2.62);
/** Every shop front but the khichuri stall's (its tarp is over the shutter). */
export const AWNED = PLACES.filter((p) => p.kind !== "pond" && p.kind !== "tree" && p.kind !== "stall");

/** A point in a place's own space (x along its front, z out from its wall) in the street's. */
export function fromWall(p: Place, x: number, z: number) {
  const c = Math.cos(p.facing);
  const s = Math.sin(p.facing);
  const lz = p.d / 2 + z;
  return { x: p.x + x * c + lz * s, z: p.z - x * s + lz * c };
}

/** The other way: a point in the street's space in a place's own (z out from its wall). */
function toWall(p: Place, x: number, z: number) {
  const dx = x - p.x;
  const dz = z - p.z;
  const c = Math.cos(p.facing);
  const s = Math.sin(p.facing);
  return { x: dx * c - dz * s, z: dx * s + dz * c - p.d / 2 };
}

/** Inside the ring road (the park, the pond) rather than on the shops' side of it. */
export function parkSide(x: number, z: number) {
  const { halfX, halfZ, radius } = RING;
  const qx = Math.abs(x) - (halfX - radius);
  const qz = Math.abs(z) - (halfZ - radius);
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - radius < 0;
}

const stall = PLACES.find((p) => p.kind === "stall");
const tree = PLACES.find((p) => p.kind === "tree");

/** Whether rain falls on (x, z): not under an awning, the tarp, a tree, nor in a shop's doorway. */
export function covered(x: number, z: number) {
  for (const p of PLACES) {
    if (p.kind === "pond" || p.kind === "tree") continue;
    if (Math.abs(x - p.x) > p.w / 2 + 6 || Math.abs(z - p.z) > p.w / 2 + 6) continue;
    const l = toWall(p, x, z);
    // In the doorway, at the counter: inside the shop, as good as.
    if (Math.abs(l.x) < p.w / 2 && l.z < 0.75) return true;
    if (p.kind === "stall" ? l.x > -4.2 && l.x < 4.6 && l.z < 2.9 : Math.abs(l.x - AWNING.x) < AWNING.w / 2 && l.z < AWNING.depth) return true;
  }
  if (tree && Math.hypot(x - tree.x, z - tree.z) < SHOP.bottola.r + 2) return true;
  for (const t of TREE_SPOTS) if (Math.abs(x - t.x) < 2 && Math.abs(z - t.z) < 2 && Math.hypot(x - t.x, z - t.z) < 1.25 * t.s) return true;
  return false;
}

/** A place to stand out of the rain, facing out at it, and whether someone has it. */
export type Shelter = { x: number; z: number; heading: number; park: boolean; taken: boolean };

export const SHELTERS: Shelter[] = (() => {
  const out: Shelter[] = [];
  const add = (x: number, z: number, heading: number) => {
    // Not inside anything; and still under cover once moved clear of it.
    const free = pushOut(x, z, 0.28, SOLIDS);
    if (covered(free.x, free.z)) out.push({ x: free.x, z: free.z, heading, park: parkSide(free.x, free.z), taken: false });
  };
  for (const p of AWNED) {
    // Three along the shutter, two more in front of them: as many as will fit.
    for (const [x, z] of [
      [-1.0, 0.45],
      [0, 0.42],
      [1.0, 0.45],
      [-0.5, 1.05],
      [0.5, 1.05],
    ]) {
      const at = fromWall(p, AWNING.x + x, z);
      add(at.x, at.z, p.facing + x * 0.15);
    }
  }
  if (stall) {
    for (const [x, z] of [
      [3.6, 0.6],
      [4.0, 1.6],
      [-3.6, 0.7],
      [-1.0, 2.25],
      [2.7, 2.5],
    ]) {
      const at = fromWall(stall, x, z);
      add(at.x, at.z, stall.facing);
    }
  }
  // Round the bottola, under Yggdrasil's crown, facing out.
  if (tree) {
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      add(tree.x + Math.cos(a) * (SHOP.bottola.r + 0.45), tree.z + Math.sin(a) * (SHOP.bottola.r + 0.45), Math.atan2(Math.cos(a), Math.sin(a)));
    }
  }
  // Two under each tree in the park, close to the trunk, on the side towards the road.
  for (const t of TREE_SPOTS) {
    const out0 = Math.atan2(t.x / RING.halfX, t.z / RING.halfZ);
    for (const turn of [-0.9, 0.9]) {
      const a = out0 + turn;
      add(t.x + Math.sin(a) * (0.35 * t.s + 0.45), t.z + Math.cos(a) * (0.35 * t.s + 0.45), a);
    }
  }
  return out;
})();

/** The nearest free cover on the same side of the road as (x, z), within `within` metres; taken. */
export function claimShelter(x: number, z: number, within = 45) {
  const park = parkSide(x, z);
  let best: Shelter | null = null;
  let bestD = within;
  for (const s of SHELTERS) {
    if (s.taken || s.park !== park) continue;
    const d = Math.hypot(s.x - x, s.z - z);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  if (best) best.taken = true;
  return best;
}

export function releaseShelter(s: Shelter | null) {
  if (s) s.taken = false;
}

/** The edges people keep to (the footpath by the shops, the park's edge): where to walk along. */
const EDGES = { shops: roadside(1, RING.width / 2 + 0.75), park: roadside(1, -(RING.width / 2 + 1.2)) };

/** The nearest point on the edge of the road on (x, z)'s side. */
function onEdge(x: number, z: number) {
  const list = parkSide(x, z) ? EDGES.park : EDGES.shops;
  let best = list[0];
  let bestD = Infinity;
  for (const q of list) {
    const d = (q.x - x) ** 2 + (q.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  }
  return { x: best.x, z: best.z, d: Math.sqrt(bestD) };
}

/** The way from (x, z) to `s`: out to the footpath (or the park's edge) first if far from it, along
 * it, and in. On the park side the trees stand in the open, so straight there. */
export function routeTo(x: number, z: number, s: Shelter) {
  if (s.park) return [{ x: s.x, z: s.z }];
  const route: { x: number; z: number }[] = [];
  const a = onEdge(x, z);
  const b = onEdge(s.x, s.z);
  if (a.d > 2) route.push({ x: a.x, z: a.z });
  if (b.d > 2 && Math.hypot(b.x - a.x, b.z - a.z) > 1) route.push({ x: b.x, z: b.z });
  route.push({ x: s.x, z: s.z });
  return route;
}

/** How far each vendor's goods are under their plastic sheet (0 to 1): thrown over before they run
 * for cover, taken off when they are back (People.tsx and Life.tsx move it, the stalls show it). */
export const COVERS = { pitha: 0, fuchka: 0, jhalmuri: 0, van: 0 };
export type Cover = keyof typeof COVERS;

/** How much each vendor's fire or lamp burns (0 out, 1 alight): out in the rain, quickly; caught
 * again slowly once it has stopped and their goods are uncovered. */
export const FLAMES = { pitha: 1, fuchka: 1, jhalmuri: 1, van: 1 };

export function stepFlames(dt: number, raining: boolean) {
  for (const k of Object.keys(FLAMES) as Cover[]) {
    const want = !raining && COVERS[k] < 0.05 ? 1 : 0;
    FLAMES[k] += Math.sign(want - FLAMES[k]) * Math.min(Math.abs(want - FLAMES[k]), dt / (want ? 4 : 2.5));
  }
}
