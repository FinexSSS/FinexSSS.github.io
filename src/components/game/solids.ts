/**
 * Everything the rickshaw cannot ride through: buildings, the things in front of them, parked
 * vehicles, lamp posts, electric poles, park trees and the pond. Shapes are circles and turned
 * boxes on the ground; the props' positions match Places.tsx, which draws them.
 */

import { seeded } from "./textures";
import { type Place, PLACES, POND, RING, ringPath, SHOP, STALL, VENDORS } from "./world";

export type Solid = { x: number; z: number; r: number } | { x: number; z: number; hw: number; hd: number; rot: number };

/** Points beside the road, `offset` metres out from its centre line, evenly spaced about every
 * `step` metres along the road and starting `phase` metres in, with the outward normal. */
export function roadside(step: number, offset: number, phase = 0) {
  const fine = ringPath(1);
  const cum = [0];
  for (let i = 1; i <= fine.length; i++) {
    const a = fine[i - 1];
    const b = fine[i % fine.length];
    cum.push(cum[i - 1] + Math.hypot(b.x - a.x, b.z - a.z));
  }
  const total = cum[fine.length];
  const n = Math.max(1, Math.round(total / step));
  const out: { x: number; z: number; nx: number; nz: number }[] = [];
  for (let k = 0; k < n; k++) {
    const d = (phase + (k * total) / n) % total;
    let i = 0;
    while (cum[i + 1] <= d) i++;
    const a = fine[i];
    const b = fine[(i + 1) % fine.length];
    const t = (d - cum[i]) / (cum[i + 1] - cum[i] || 1);
    const x = a.x + (b.x - a.x) * t;
    const z = a.z + (b.z - a.z) * t;
    let nx = b.z - a.z;
    let nz = -(b.x - a.x);
    const l = Math.hypot(nx, nz) || 1;
    nx /= l;
    nz /= l;
    if (nx * x + nz * z < 0) {
      nx = -nx;
      nz = -nz;
    }
    out.push({ x: x + nx * offset, z: z + nz * offset, nx, nz });
  }
  return out;
}

/** Street lamps: one every 30 m, halfway between the electric poles. */
export const LAMP_SPOTS = roadside(30, RING.width / 2 + 1.6, 15);
export const poleSpots = (every = 30) => roadside(every, RING.width / 2 + 3.4);

/** Trees round the park, avoiding the pond, the big tree and the paths. */
export const TREE_SPOTS = (() => {
  const rand = seeded(21);
  const out: { x: number; z: number; s: number }[] = [];
  const innerX = RING.halfX - RING.width / 2 - 3;
  const innerZ = RING.halfZ - RING.width / 2 - 3;
  while (out.length < 46) {
    const x = (rand() * 2 - 1) * innerX;
    const z = (rand() * 2 - 1) * innerZ;
    const inPond = (x / (POND.rx + 5)) ** 2 + (z / (POND.rz + 5)) ** 2 < 1;
    const nearTree = Math.hypot(x + 38, z) < 9;
    const onPath = Math.abs(z) < 2.5 || Math.abs(x) < 2.5;
    if (!inPond && !nearTree && !onPath) out.push({ x, z, s: 0.8 + rand() * 0.7 });
  }
  return out;
})();

/** A box at (lx, lz) in a place's own space (its +z faces the road), w wide and d deep, turned by `turn`. */
function localBox(p: Place, lx: number, lz: number, w: number, d: number, turn = 0): Solid {
  const c = Math.cos(p.facing);
  const s = Math.sin(p.facing);
  return { x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c, hw: w / 2, hd: d / 2, rot: p.facing + turn };
}

function localCircle(p: Place, lx: number, lz: number, r: number): Solid {
  const c = Math.cos(p.facing);
  const s = Math.sin(p.facing);
  return { x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c, r };
}

/** The props in front of each kind of place, matching Places.tsx. */
function propsOf(p: Place): Solid[] {
  const front = p.d / 2;
  switch (p.kind) {
    case "stall": {
      const { chula, counter, bench, table, chairs, poles, lpg, pulsar } = STALL;
      return [
        localBox(p, counter.x, front + counter.z, counter.w + 0.1, counter.d + 0.1),
        localCircle(p, chula.x, front + chula.z, chula.r + 0.05),
        localBox(p, bench.x, front + bench.z, bench.w, 0.4),
        localCircle(p, table.x, front + table.z, 0.45),
        ...chairs.map((c) => localCircle(p, c.x, front + c.z, 0.42)),
        ...poles.map((pl) => localCircle(p, pl.x, front + pl.z, 0.12)),
        localCircle(p, lpg.x, front + lpg.z, 0.3),
        localBox(p, pulsar.x, front + pulsar.z, 0.8, 2.0, pulsar.turn),
      ];
    }
    case "repair":
      return [
        localCircle(p, -6, front + 1.6, 0.42),
        localCircle(p, -4.9, front + 2.3, 0.35),
        localBox(p, SHOP.phone.counter.x, front + SHOP.phone.counter.z, SHOP.phone.counter.w + 0.1, SHOP.phone.counter.d + 0.1),
      ];
    case "office":
      return [localCircle(p, 4.3, front + 1.05, 0.42), ...SHOP.office.plants.map((pl) => localCircle(p, pl.x, front + pl.z, 0.4))];
    case "university": {
      const { pillars, notice, flask } = SHOP.gate;
      return [
        ...pillars.map((pl) => localBox(p, pl.x, front + pl.z, 0.55, 0.55)),
        localBox(p, notice.x, front + notice.z, notice.w, 0.25),
        localCircle(p, flask.x, front + flask.z, 0.3),
      ];
    }
    case "painter":
      return [
        localCircle(p, 5.5, front + 2.2, 0.9),
        localCircle(p, 8, front + 2.2, 0.9),
        localBox(p, SHOP.paint.tins.x + 0.45, front + SHOP.paint.tins.z + 0.25, 1.4, 0.9),
      ];
    case "depot": {
      const { counter, copier, reams } = SHOP.copy;
      return [
        localBox(p, counter.x, front + counter.z, counter.w + 0.1, counter.d + 0.1),
        localBox(p, copier.x + 0.25, front + copier.z, copier.w + 0.6, copier.d + 0.1),
        localBox(p, reams.x, front + reams.z, 0.75, 0.3),
      ];
    }
    case "garage":
      return [
        localBox(p, -5, front + 3.4, 2.0, 4.7, 0.15),
        localBox(p, 1.5, front + 3.6, 2.1, 4.8, -0.1),
        localCircle(p, 7.2, front + 2, 0.4),
        localCircle(p, 8.4, front + 0.35, 0.35),
        localBox(p, SHOP.rent.desk.x, front + SHOP.rent.desk.z, SHOP.rent.desk.w + 0.1, SHOP.rent.desk.d + 0.1),
        localCircle(p, SHOP.rent.chair.x, front + SHOP.rent.chair.z, 0.4),
        localCircle(p, SHOP.rent.drum.x, front + SHOP.rent.drum.z, 0.32),
      ];
    case "archive": {
      const { tables, shelf, chair } = SHOP.books;
      return [
        ...tables.map((t) => localBox(p, t.x, front + t.z, t.w, t.d)),
        localBox(p, shelf.x, front + 0.24, shelf.w + 0.1, 0.5),
        localCircle(p, chair.x, front + chair.z, 0.42),
      ];
    }
    case "school":
      // The board, then the two chairs in front of it (in the board's turned frame).
      return [
        localBox(p, 5, front + 2.4, 4.6, 0.4, -0.2),
        localCircle(p, 3.7, front + 4.28, 0.42),
        localCircle(p, 5.44, front + 4.74, 0.42),
        localBox(p, SHOP.coaching.bench.x, front + SHOP.coaching.bench.z, SHOP.coaching.bench.w, 0.4, SHOP.coaching.bench.turn),
      ];
    case "stage":
      return [localBox(p, 0, front + 1, 10, 4), ...SHOP.festival.chairs.map((c) => localCircle(p, c.x, front + c.z, 0.42))];
    default:
      return [];
  }
}

export const SOLIDS: Solid[] = (() => {
  const out: Solid[] = [];
  for (const p of PLACES) {
    if (p.kind === "pond") {
      // The pond's stone edge: an ellipse of circles.
      for (let a = 0; a < 20; a++) {
        const t = (a / 20) * Math.PI * 2;
        out.push({ x: Math.cos(t) * (POND.rx - 3.5), z: Math.sin(t) * (POND.rz - 3.5), r: 4.6 });
      }
      out.push({ x: 0, z: 0, r: POND.rz - 1 });
      out.push({ x: SHOP.ghat.x, z: SHOP.ghat.z - 0.85, hw: SHOP.ghat.w / 2 + 0.55, hd: 1.35, rot: 0 });
      continue;
    }
    if (p.kind === "tree") {
      // The bottola's brick platform round the trunk.
      out.push({ x: p.x, z: p.z, r: SHOP.bottola.r + 0.05 });
      continue;
    }
    out.push(localBox(p, 0, 0, p.w + 0.4, p.d + 0.4), ...propsOf(p));
  }
  const { pitha, fuchka } = VENDORS;
  out.push({ x: pitha.x + 0.1, z: pitha.z - 0.05, hw: 1.7, hd: 0.95, rot: pitha.facing });
  out.push({ x: fuchka.x, z: fuchka.z, hw: 0.78, hd: 0.5, rot: fuchka.facing });
  for (const l of LAMP_SPOTS) out.push({ x: l.x, z: l.z, r: 0.22 });
  for (const s of poleSpots()) out.push({ x: s.x, z: s.z, r: 0.3 });
  for (const t of TREE_SPOTS) out.push({ x: t.x, z: t.z, r: 0.35 * t.s });
  return out;
})();

/** Make things solid only while they are drawn (some are left out on weak devices). Returns a
 * function that takes them away again. */
export function addSolids(list: Solid[]) {
  SOLIDS.push(...list);
  return () => {
    for (const s of list) {
      const i = SOLIDS.indexOf(s);
      if (i >= 0) SOLIDS.splice(i, 1);
    }
  };
}

/** Push a circle (x, z, radius r) out of every solid it overlaps. Returns the new centre and whether it hit. */
export function pushOut(x: number, z: number, r: number, solids: readonly Solid[]) {
  let hit = false;
  for (const o of solids) {
    if ("r" in o) {
      const dx = x - o.x;
      const dz = z - o.z;
      const min = o.r + r;
      const d2 = dx * dx + dz * dz;
      if (d2 < min * min) {
        const d = Math.sqrt(d2) || 1e-4;
        x = o.x + (dx / d) * min;
        z = o.z + (dz / d) * min;
        hit = true;
      }
      continue;
    }
    // Into the box's own space, find the nearest point on it, and step back out.
    const dx = x - o.x;
    const dz = z - o.z;
    if (Math.abs(dx) > o.hw + o.hd + r || Math.abs(dz) > o.hw + o.hd + r) continue;
    const c = Math.cos(o.rot);
    const s = Math.sin(o.rot);
    let lx = dx * c - dz * s;
    let lz = dx * s + dz * c;
    const qx = Math.max(-o.hw, Math.min(o.hw, lx));
    const qz = Math.max(-o.hd, Math.min(o.hd, lz));
    const ex = lx - qx;
    const ez = lz - qz;
    const d2 = ex * ex + ez * ez;
    if (d2 >= r * r) continue;
    hit = true;
    if (d2 > 1e-8) {
      const d = Math.sqrt(d2);
      lx = qx + (ex / d) * r;
      lz = qz + (ez / d) * r;
    } else {
      // Centre inside the box: leave by the nearest side.
      const px = o.hw - Math.abs(lx);
      const pz = o.hd - Math.abs(lz);
      if (px < pz) lx = Math.sign(lx || 1) * (o.hw + r);
      else lz = Math.sign(lz || 1) * (o.hd + r);
    }
    x = o.x + lx * c + lz * s;
    z = o.z - lx * s + lz * c;
  }
  return { x, z, hit };
}
