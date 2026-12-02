/**
 * The street, in metres. x runs east, z runs south, y is up. A ring road goes round a park with
 * a lotus pond in the middle; the projects are shops and landmarks along it.
 */

export const RING = { halfX: 58, halfZ: 38, radius: 16, width: 11 };
export const BOUNDS = { x: 92, z: 70 };
export const POND = { rx: 21, rz: 12 };

export type PlaceKind =
  | "repair"
  | "stall"
  | "painter"
  | "depot"
  | "garage"
  | "archive"
  | "university"
  | "office"
  | "school"
  | "stage"
  | "tree"
  | "pond";

export type Place = {
  slug: string;
  kind: PlaceKind;
  /** Centre of the building or landmark. */
  x: number;
  z: number;
  /** Direction the front faces, in radians around y (0 faces south, towards +z). */
  facing: number;
  /** Footprint along the street and away from it. */
  w: number;
  d: number;
  h: number;
  colour: string;
  /** Short line on the sign and in the prompt. */
  sign: string;
  /** Where riding up counts as arriving, and how close you must be. */
  anchor: { x: number; z: number; r: number };
};

const north = (x: number, rest: Omit<Place, "x" | "z" | "facing" | "anchor">): Place => ({
  ...rest,
  x,
  z: -53,
  facing: 0,
  anchor: { x, z: -44, r: 10 },
});
const south = (x: number, rest: Omit<Place, "x" | "z" | "facing" | "anchor">): Place => ({
  ...rest,
  x,
  z: 53,
  facing: Math.PI,
  anchor: { x, z: 44, r: 10 },
});
const east = (z: number, rest: Omit<Place, "x" | "z" | "facing" | "anchor">): Place => ({
  ...rest,
  x: 74,
  z,
  facing: -Math.PI / 2,
  anchor: { x: 64, z, r: 10 },
});
const west = (z: number, rest: Omit<Place, "x" | "z" | "facing" | "anchor">): Place => ({
  ...rest,
  x: -74,
  z,
  facing: Math.PI / 2,
  anchor: { x: -64, z, r: 10 },
});

// Wall colours: Dhaka plaster, faded (off-white, ochre, dusty pink, pale green, sand).
export const PLACES: Place[] = [
  north(-34, { slug: "uddhar", kind: "repair", w: 18, d: 11, h: 11, colour: "#a9a497", sign: "uddhar · card rescue" }),
  north(0, { slug: "khichuri", kind: "stall", w: 16, d: 9, h: 6, colour: "#b98d62", sign: "khichuri খিচুড়ি" }),
  north(34, { slug: "jukto", kind: "painter", w: 18, d: 11, h: 13, colour: "#a49ab4", sign: "jukto যুক্ত" }),
  east(-14, { slug: "hypercopy", kind: "depot", w: 22, d: 12, h: 8, colour: "#98ab9e", sign: "HyperCopy · 3.4× faster" }),
  east(15, { slug: "roadledger", kind: "garage", w: 20, d: 12, h: 8, colour: "#c2ad83", sign: "RoadLedger · rent-a-car" }),
  south(34, { slug: "banglaguard", kind: "archive", w: 18, d: 11, h: 14, colour: "#b3877b", sign: "BanglaGuard" }),
  south(0, { slug: "advising-system", kind: "university", w: 22, d: 12, h: 12, colour: "#bfa384", sign: "University Advising" }),
  south(-34, { slug: "startsmart", kind: "office", w: 18, d: 11, h: 16, colour: "#8c9fae", sign: "StartSmart" }),
  west(-14, { slug: "compiler-lab-guide", kind: "school", w: 18, d: 11, h: 9, colour: "#a7b39a", sign: "CSE420 lab" }),
  west(15, { slug: "shared-traditions", kind: "stage", w: 16, d: 10, h: 5, colour: "#c09aa8", sign: "Shared Traditions" }),
  {
    slug: "yggdrasil",
    kind: "tree",
    x: -38,
    z: 0,
    facing: 0,
    w: 6,
    d: 6,
    h: 14,
    colour: "#1d4a3f",
    sign: "Personal Yggdrasil",
    anchor: { x: -38, z: 0, r: 11 },
  },
  {
    slug: "nishipoddo",
    kind: "pond",
    x: 0,
    z: 0,
    facing: 0,
    w: POND.rx * 2,
    d: POND.rz * 2,
    h: 0,
    colour: "#0f2a3a",
    sign: "নিশিপদ্ম",
    anchor: { x: 0, z: 0, r: 26 },
  },
];

/** The middle of a place's sign (or, for the tree and the pond, a point above them): where its
 * story grows out of when opened. */
export function signOf(p: Place) {
  if (p.kind === "tree") return { x: p.x, y: 7, z: p.z };
  if (p.kind === "pond") return { x: p.x, y: 2, z: p.z };
  const lz = p.d / 2 + 0.1;
  return { x: p.x + lz * Math.sin(p.facing), y: Math.min(p.h - 0.8, 4.4), z: p.z + lz * Math.cos(p.facing) };
}

/** Points along the middle of the ring road, clockwise from the north-west corner. */
export function ringPath(step = 4): { x: number; z: number }[] {
  const { halfX, halfZ, radius } = RING;
  const pts: { x: number; z: number }[] = [];
  const corner = (cx: number, cz: number, from: number) => {
    for (let a = 0; a <= 8; a++) {
      const t = from + (a / 8) * (Math.PI / 2);
      pts.push({ x: cx + Math.cos(t) * radius, z: cz + Math.sin(t) * radius });
    }
  };
  const ix = halfX - radius;
  const iz = halfZ - radius;
  const line = (x0: number, z0: number, x1: number, z1: number) => {
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step));
    for (let i = 1; i < n; i++) pts.push({ x: x0 + ((x1 - x0) * i) / n, z: z0 + ((z1 - z0) * i) / n });
  };
  corner(-ix, -iz, Math.PI);
  line(-ix, -halfZ, ix, -halfZ);
  corner(ix, -iz, -Math.PI / 2);
  line(halfX, -iz, halfX, iz);
  corner(ix, iz, 0);
  line(ix, halfZ, -ix, halfZ);
  corner(-ix, iz, Math.PI / 2);
  line(-halfX, iz, -halfX, -iz);
  return pts;
}


/** Hidden fireflies to catch: in alleys between shops, in the park and behind the pond. */
export const FIREFLIES: { x: number; z: number }[] = [
  { x: -17, z: -47 },
  { x: 17, z: -47 },
  { x: 66, z: 0 },
  { x: 17, z: 47 },
  { x: -17, z: 47 },
  { x: -66, z: 0 },
  { x: 30, z: -8 },
  { x: -24, z: 16 },
];

// On the south road, heading east (forward is (sin heading, cos heading)).
export const START = { x: -46, z: 38, heading: Math.PI / 2 };

/** The other shop fronts, measured like STALL (Shops.tsx draws them). */
export const SHOP = {
  copy: {
    counter: { x: 1.0, z: 1.0, w: 3.0, d: 0.7, h: 1.0 },
    copier: { x: -2.4, z: 0.6, w: 1.2, d: 0.8 },
    reams: { x: -4.3, z: 0.5 },
  },
  books: {
    tables: [
      { x: 2.6, z: 1.5, w: 3.0, d: 1.0 },
      { x: 6.4, z: 1.5, w: 2.6, d: 1.0 },
    ],
    shelf: { x: -6.5, w: 3.0 },
    chair: { x: 8.9, z: 1.0, turn: -0.9 },
  },
  phone: { counter: { x: 2.2, z: 1.15, w: 2.2, d: 0.6, h: 1.0 } },
  rent: { desk: { x: 4.2, z: 1.0, w: 1.2, d: 0.6 }, chair: { x: 4.2, z: 0.35, turn: 0 }, drum: { x: 5.6, z: 0.45 } },
  paint: {
    tins: { x: 1.6, z: 0.35 },
    boards: [
      { x: -1.3, z: 0.18 },
      { x: 0.4, z: 0.18 },
      { x: -8.2, z: 0.25 },
    ],
  },
  office: {
    screen: { x: -6.6, y: 2.2 },
    plants: [
      { x: -2.1, z: 0.4 },
      { x: 2.1, z: 0.4 },
    ],
  },
  gate: {
    pillars: [
      { x: -2.0, z: 0.45 },
      { x: 2.0, z: 0.45 },
    ],
    notice: { x: -4.6, z: 1.3, w: 2.2 },
    flask: { x: 3.9, z: 1.4 },
  },
  festival: {
    alpana: { x: 0, z: 4.25 },
    mic: { x: 0.35, z: 2.5 },
    chairs: [
      { x: -6.2, z: 3.6, turn: 1.82 },
      { x: 6.2, z: 3.6, turn: -1.82 },
    ],
  },
  coaching: { banner: { x: -3.0, y: 2.4 }, bench: { x: 1.6, z: 3.9, w: 2.0, turn: 1.99 } },
  /** Round Yggdrasil's trunk (in the tree's own place, not from a wall). */
  bottola: { r: 2.4, h: 0.45 },
  /** At the pond's south shore, in the street's own coordinates. */
  ghat: { x: 0, z: 13.6, w: 3.0 },
};

/**
 * On the park side of the road, where there are no lamps or poles: a winter pitha stall, a fuchka
 * cart, and rickshaws parked for the night. `facing` and `heading` as for places (0 faces +z).
 */
export const VENDORS = {
  pitha: { x: -15, z: 30.6, facing: 0 },
  fuchka: { x: 12, z: -30.6, facing: Math.PI },
  rickshaws: [
    { x: 12.5, z: 30.4, heading: 0.55 },
    { x: 14.7, z: 30.4, heading: 0.55 },
  ],
};

/**
 * The khichuri and cha stall, measured from the shop's wall: x along it, z out towards the road
 * (Places.tsx draws it, solids.ts makes it solid, People.tsx puts the people in it). A cook
 * stirs a big pot of khichuri on a clay stove; the cha-wala stands behind a counter of biscuit
 * jars, with bananas and bread hanging from the tarp; customers sit on a bench or stand with a cup.
 */
export const STALL = {
  chula: { x: -2.3, z: 1.25, r: 0.62 },
  counter: { x: 1.0, z: 1.15, w: 3.2, d: 0.75, h: 0.95 },
  bench: { x: 0.9, z: 2.75, w: 2.4 },
  table: { x: -5.4, z: 2.4 },
  chairs: [
    { x: -6.25, z: 2.25, turn: 1.4 },
    { x: -4.6, z: 2.95, turn: -2.3 },
  ],
  poles: [
    { x: -3.9, z: 2.65 },
    { x: 4.3, z: 2.65 },
  ],
  lpg: { x: -0.95, z: 0.45 },
  pulsar: { x: 5.75, z: 3.5, turn: -1.25 },
  /** Who is where, and which way they face (turned from the shop's own facing; 0 faces the road). */
  cook: { x: -2.3, z: 0.42, turn: 0 },
  chawala: { x: 1.2, z: 0.4, turn: 0.15 },
  benchSitters: [
    { x: 0.35, z: 2.75, turn: Math.PI },
    { x: 1.55, z: 2.75, turn: Math.PI },
  ],
  drinker: { x: 3.1, z: 1.85, turn: -2.2 },
  chairSitter: { x: -6.25, z: 2.25, turn: 1.4 },
};
