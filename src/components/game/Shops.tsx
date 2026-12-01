"use client";

/**
 * Shop fronts as they are in Dhaka, each with the things its people work with (the people are in
 * People.tsx; solids.ts makes the same things solid): a photocopy and binding shop, a book stall,
 * a mobile servicing counter. Positions are measured from the shop's wall: x along it, z out to
 * the road (see SHOP in world.ts).
 */

import { useFrame } from "@react-three/fiber";
import { Suspense, useMemo, useRef } from "react";
import * as THREE from "three";

import { type Item, LightPool, Many, Nearby } from "./Bits";
import { Placed } from "./Models";
import { boardTexture, glowTexture, rickshawArtTexture, seeded } from "./textures";
import { type Place, SHOP } from "./world";

const unit = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cylinder: new THREE.CylinderGeometry(1, 1, 1, 12),
  plane: new THREE.PlaneGeometry(1, 1),
  sphere: new THREE.SphereGeometry(1, 8, 6),
};
const plain = new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.75 });
const lit = new THREE.MeshBasicMaterial({ color: "#ffffff", toneMapped: false });
const glass = new THREE.MeshStandardMaterial({ color: "#dcefff", transparent: true, opacity: 0.2, roughness: 0.05, depthWrite: false });

/** A wooden counter with a lighter top and a painted board on its front. */
function Counter({ x, z, w, d, h, board }: { x: number; z: number; w: number; d: number; h: number; board: THREE.Texture }) {
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, h / 2 - 0.02, 0]} scale={[w, h - 0.04, d]} geometry={unit.box}>
        <meshStandardMaterial color="#5a3a22" roughness={0.9} />
      </mesh>
      <mesh position={[0, h - 0.02, 0.02]} scale={[w + 0.1, 0.05, d + 0.08]} geometry={unit.box}>
        <meshStandardMaterial color="#8b6a45" roughness={0.8} />
      </mesh>
      <mesh position={[0, h * 0.5, d / 2 + 0.011]}>
        <planeGeometry args={[w * 0.84, w * 0.84 * 0.3125]} />
        <meshStandardMaterial map={board} roughness={0.8} emissiveMap={board} emissive="#ffffff" emissiveIntensity={0.18} />
      </mesh>
    </group>
  );
}

/** A bare tube light (or bulb) and the pool of light it throws. */
function TubeLight({ x, y, z, length = 1.2, colour = "#e8f4ff" }: { x: number; y: number; z: number; length?: number; colour?: string }) {
  const glow = useMemo(() => glowTexture(colour), [colour]);
  return (
    <group>
      <mesh position={[x, y, z]} rotation={[0, 0, Math.PI / 2]} scale={[0.025, length, 0.025]} geometry={unit.cylinder} material={lit} />
      <sprite position={[x, y, z + 0.02]} scale={[length * 2, 0.7, 1]}>
        <spriteMaterial map={glow} transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <LightPool x={x} z={z + 1.3} size={length * 6} colour={colour} opacity={0.38} />
    </group>
  );
}

const SHEETS = 6;

/**
 * HyperCopy: a photocopy, print and binding shop, as round every university in Dhaka and all
 * along Nilkhet. The copier's scan light sweeps and copies fly out into its tray, one after
 * another, as fast as it can go.
 */
export function CopyShop({ place }: { place: Place }) {
  const { counter, copier, reams } = SHOP.copy;
  const board = useMemo(() => boardTexture("ফটোকপি · প্রিন্ট", "বাঁধাই · কম্পোজ · স্পাইরাল", "#f4fbff", "#0b5394", "#e0a800"), []);
  const scan = useRef<THREE.Mesh>(null);
  const sheets = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3(0.21, 0.3, 1) }), []);
  const shown = useRef(true);
  useFrame(({ clock }) => {
    if (!shown.current) return;
    const t = clock.elapsedTime;
    if (scan.current) scan.current.position.x = Math.sin(t * 5) * 0.45;
    const mesh = sheets.current;
    if (!mesh) return;
    for (let i = 0; i < SHEETS; i++) {
      // Each copy slides out of the machine and drops into the tray.
      const k = (t * 1.4 + i / SHEETS) % 1;
      tmp.p.set(copier.w / 2 + k * 0.42, 0.66 + Math.sin(k * Math.PI) * 0.08 - k * 0.07, 0);
      tmp.q.setFromEuler(tmp.e.set(-Math.PI / 2, 0, -0.15 + k * 0.15));
      mesh.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s));
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  const items = useMemo(() => {
    const rand = seeded(41);
    return {
      // Reams of paper by the copier, and printed stacks on the counter.
      paper: [
        ...Array.from({ length: 12 }, (_, i): Item => ({
          p: [(i % 2) * 0.36 - 0.18, 0.04 + Math.floor(i / 2) * 0.075, 0],
          s: [0.33, 0.07, 0.23],
          r: [0, (rand() - 0.5) * 0.15, 0],
          c: i % 3 === 0 ? "#e9f1f7" : "#f6f3ea",
        })),
      ],
      stacks: [0, 1, 2].map((i): Item => ({ p: [counter.x - 0.9 + i * 0.32, counter.h + 0.03 + i * 0.01, counter.z + 0.08], s: [0.22, 0.06 + i * 0.02, 0.3], c: "#f8f6f0" })),
    };
  }, [counter]);
  return (
    <Nearby x={place.x} z={place.z} onShown={(near) => (shown.current = near)} position={[0, 0, place.d / 2]}>
      <TubeLight x={-0.6} y={2.75} z={0.1} length={1.4} />
      <Counter {...counter} board={board} />
      <Many geometry={unit.box} material={plain} items={items.stacks} />
      {/* A spiral binding machine on the counter. */}
      <mesh position={[counter.x + 0.85, counter.h + 0.07, counter.z - 0.05]} scale={[0.36, 0.12, 0.26]} geometry={unit.box}>
        <meshStandardMaterial color="#1d2126" roughness={0.5} />
      </mesh>
      {/* The copier: a grey body, a dark lid with the scan light sweeping under it, a lit panel, a tray. */}
      <group position={[copier.x, 0, copier.z]}>
        <mesh position={[0, 0.42, 0]} scale={[copier.w, 0.84, copier.d]} geometry={unit.box}>
          <meshStandardMaterial color="#d6d9dc" roughness={0.45} />
        </mesh>
        {[0.18, 0.42].map((y) => (
          <mesh key={y} position={[0, y, copier.d / 2 + 0.003]} scale={[copier.w * 0.86, 0.008, 1]} geometry={unit.plane}>
            <meshBasicMaterial color="#8a9096" />
          </mesh>
        ))}
        <mesh position={[0, 0.9, 0]} scale={[copier.w, 0.1, copier.d]} geometry={unit.box}>
          <meshStandardMaterial color="#4b5158" roughness={0.4} />
        </mesh>
        <mesh ref={scan} position={[0, 0.845, 0]} scale={[0.05, 0.015, copier.d * 0.85]} geometry={unit.box}>
          <meshBasicMaterial color="#9dffc4" toneMapped={false} />
        </mesh>
        <mesh position={[copier.w * 0.3, 0.952, copier.d / 2 - 0.12]} rotation={[-0.5, 0, 0]} scale={[0.3, 0.14, 1]} geometry={unit.plane}>
          <meshBasicMaterial color="#5fd0ff" toneMapped={false} />
        </mesh>
        <mesh position={[copier.w / 2 + 0.24, 0.58, 0]} rotation={[0, 0, -0.15]} scale={[0.5, 0.02, 0.36]} geometry={unit.box}>
          <meshStandardMaterial color="#8d939a" roughness={0.5} />
        </mesh>
        <instancedMesh ref={sheets} args={[unit.plane, lit, SHEETS]} />
      </group>
      <group position={[reams.x, 0, reams.z]}>
        <Many geometry={unit.box} material={plain} items={items.paper} />
      </group>
    </Nearby>
  );
}

const COVERS = ["#7b1e1e", "#1f3a6b", "#c08a2b", "#2f5d3a", "#e9dfc6", "#1b1b1b", "#8c4a2f", "#4b2a5e", "#b8b2a2"];
const LABELS = ["#3ddc97", "#ffb020", "#ff5a4a", "#7cc8ff"];

/**
 * BanglaGuard: a book stall in the Nilkhet manner, new and second-hand books in piles on low
 * tables and on a shelf against the wall, under a bare bulb. Some piles carry coloured slips, the
 * way a labelled dataset carries its labels.
 */
export function BookStall({ place }: { place: Place }) {
  const { tables, shelf, chair } = SHOP.books;
  const board = useMemo(() => boardTexture("বই · নতুন ও পুরনো", "পাঠ্য · উপন্যাস · অভিধান", "#fff5dc", "#7b1e1e", "#2f5d3a"), []);
  const bulb = useMemo(() => glowTexture("#ffd28a"), []);
  const items = useMemo(() => {
    const rand = seeded(57);
    const books: Item[] = [];
    const slips: Item[] = [];
    for (const t of tables) {
      for (let gx = 0; gx < Math.floor(t.w / 0.42); gx++) {
        for (let gz = 0; gz < 2; gz++) {
          const px = t.x - t.w / 2 + 0.24 + gx * 0.42;
          const pz = t.z - 0.22 + gz * 0.44;
          const n = 2 + Math.floor(rand() * 6);
          let y = 0.72;
          for (let k = 0; k < n; k++) {
            const h = 0.025 + rand() * 0.035;
            books.push({ p: [px + (rand() - 0.5) * 0.03, y + h / 2, pz], s: [0.24 + rand() * 0.08, h, 0.17 + rand() * 0.06], r: [0, (rand() - 0.5) * 0.3, 0], c: COVERS[Math.floor(rand() * COVERS.length)] });
            y += h;
          }
          if (rand() < 0.45) slips.push({ p: [px + 0.08, y + 0.04, pz], s: [0.05, 0.09, 0.004], c: LABELS[Math.floor(rand() * LABELS.length)] });
        }
      }
    }
    // Spines on the shelf's four boards.
    for (let row = 0; row < 4; row++) {
      let x = shelf.x - shelf.w / 2 + 0.06;
      while (x < shelf.x + shelf.w / 2 - 0.08) {
        const w = 0.03 + rand() * 0.04;
        const h = 0.2 + rand() * 0.12;
        books.push({ p: [x + w / 2, 0.32 + row * 0.5 + h / 2, 0.24], s: [w, h, 0.2], r: [0, 0, rand() < 0.08 ? 0.25 : 0], c: COVERS[Math.floor(rand() * COVERS.length)] });
        x += w + 0.004;
      }
    }
    return { books, slips };
  }, [tables, shelf]);
  return (
    <Nearby x={place.x} z={place.z} position={[0, 0, place.d / 2]}>
      {tables.map((t, i) => (
        <group key={i} position={[t.x, 0, t.z]}>
          <mesh position={[0, 0.69, 0]} scale={[t.w, 0.05, t.d]} geometry={unit.box}>
            <meshStandardMaterial color="#6e4f30" roughness={0.9} />
          </mesh>
          {[-1, 1].map((sx) =>
            [-1, 1].map((sz) => (
              <mesh key={`${sx}${sz}`} position={[sx * (t.w / 2 - 0.08), 0.33, sz * (t.d / 2 - 0.08)]} scale={[0.05, 0.66, 0.05]} geometry={unit.box}>
                <meshStandardMaterial color="#4a3320" roughness={0.9} />
              </mesh>
            )),
          )}
        </group>
      ))}
      {/* The shelf: a back, two sides and four boards. */}
      <group position={[shelf.x, 0, 0]}>
        <mesh position={[0, 1.15, 0.05]} scale={[shelf.w, 2.3, 0.04]} geometry={unit.box}>
          <meshStandardMaterial color="#4a3320" roughness={0.9} />
        </mesh>
        {[0, 1, 2, 3].map((row) => (
          <mesh key={row} position={[0, 0.3 + row * 0.5, 0.24]} scale={[shelf.w, 0.03, 0.42]} geometry={unit.box}>
            <meshStandardMaterial color="#6e4f30" roughness={0.9} />
          </mesh>
        ))}
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[(sx * shelf.w) / 2, 1.15, 0.24]} scale={[0.04, 2.3, 0.44]} geometry={unit.box}>
            <meshStandardMaterial color="#4a3320" roughness={0.9} />
          </mesh>
        ))}
      </group>
      <Many geometry={unit.box} material={plain} items={items.books} />
      <Many geometry={unit.box} material={lit} items={items.slips} />
      {/* The painted board leaning on the first table, and a bare bulb on its wire. */}
      <mesh position={[tables[0].x - tables[0].w / 2 + 0.6, 0.42, tables[0].z + tables[0].d / 2 + 0.06]} rotation={[-0.12, 0, 0]}>
        <planeGeometry args={[1.1, 0.34]} />
        <meshStandardMaterial map={board} roughness={0.8} emissiveMap={board} emissive="#ffffff" emissiveIntensity={0.2} />
      </mesh>
      <mesh position={[(tables[0].x + tables[1].x) / 2, 2.7, 1.5]} scale={[0.006, 0.6, 0.006]} geometry={unit.box} material={plain} />
      <mesh position={[(tables[0].x + tables[1].x) / 2, 2.38, 1.5]} scale={[0.05, 0.05, 0.05]} geometry={unit.cylinder}>
        <meshBasicMaterial color="#fff1c9" toneMapped={false} />
      </mesh>
      <sprite position={[(tables[0].x + tables[1].x) / 2, 2.36, 1.5]} scale={[1.2, 1.2, 1.2]}>
        <spriteMaterial map={bulb} transparent opacity={0.75} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <LightPool x={(tables[0].x + tables[1].x) / 2} z={1.8} size={7} colour="#ffcf86" opacity={0.42} />
      <Suspense fallback={null}>
        <Placed name="chair" position={[chair.x, 0, chair.z]} turn={chair.turn} shadow={[0.7, 0.7]} />
      </Suspense>
    </Nearby>
  );
}

/**
 * uddhar: a mobile servicing counter, its glass case of phones lit up, a lamp over the bench
 * where phones are opened, and a board offering memory-card data recovery.
 */
export function PhoneCounter({ place }: { place: Place }) {
  const { counter } = SHOP.phone;
  const board = useMemo(() => boardTexture("মোবাইল সার্ভিসিং", "মেমোরি কার্ড · ডাটা রিকভারি", "#fff8e7", "#1f6f5c", "#c2185b"), []);
  const lamp = useMemo(() => glowTexture("#fff1c9"), []);
  const phones = useMemo(() => {
    const rand = seeded(63);
    const SCREENS = ["#5fd0ff", "#9dffc4", "#ffd28a", "#ff9ec7", "#c9b8ff"];
    const bodies: Item[] = [];
    const screens: Item[] = [];
    for (let i = 0; i < 10; i++) {
      const x = counter.x - counter.w / 2 + 0.18 + (i % 5) * ((counter.w - 0.36) / 4);
      const z = counter.z - 0.12 + Math.floor(i / 5) * 0.24;
      const turn = (rand() - 0.5) * 0.3;
      bodies.push({ p: [x, counter.h + 0.012, z], s: [0.075, 0.01, 0.15], r: [0, turn, 0], c: "#15181c" });
      if (rand() < 0.7) screens.push({ p: [x, counter.h + 0.018, z], s: [0.066, 0.002, 0.135], r: [0, turn, 0], c: SCREENS[i % SCREENS.length] });
    }
    return { bodies, screens };
  }, [counter]);
  return (
    <Nearby x={place.x} z={place.z} position={[0, 0, place.d / 2]}>
      <Counter {...counter} board={board} />
      <Many geometry={unit.box} material={plain} items={phones.bodies} />
      <Many geometry={unit.box} material={lit} items={phones.screens} />
      {/* The glass case over the phones. */}
      <mesh position={[counter.x, counter.h + 0.12, counter.z]} scale={[counter.w - 0.06, 0.22, counter.d - 0.06]} geometry={unit.box} material={glass} />
      {/* The lamp: a stem, a hot bulb, its glow and the pool on the pavement. */}
      <mesh position={[counter.x + counter.w / 2 - 0.15, counter.h + 0.44, counter.z - 0.2]} scale={[0.012, 0.42, 0.012]} geometry={unit.cylinder}>
        <meshStandardMaterial color="#2b2b2b" />
      </mesh>
      <mesh position={[counter.x + counter.w / 2 - 0.25, counter.h + 0.63, counter.z - 0.14]} scale={[0.04, 0.04, 0.04]} geometry={unit.cylinder}>
        <meshBasicMaterial color="#fff6dd" toneMapped={false} />
      </mesh>
      <sprite position={[counter.x + counter.w / 2 - 0.25, counter.h + 0.63, counter.z - 0.14]} scale={[0.7, 0.7, 0.7]}>
        <spriteMaterial map={lamp} transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
      </sprite>
      <LightPool x={counter.x} z={counter.z + 1.1} size={4} colour="#ffe2a8" opacity={0.45} />
    </Nearby>
  );
}

/**
 * RoadLedger: the rent-a-car desk at the garage door, the hire ledger open on it, a board with
 * the rates, an oil drum by the wall. (The cars and tyres are in Places.tsx.)
 */
export function RentDesk({ place }: { place: Place }) {
  const { desk, chair, drum } = SHOP.rent;
  const board = useMemo(() => boardTexture("রেন্ট-এ-কার", "গাড়ি ভাড়া · দিন / ঘণ্টা", "#fffbe8", "#8a1c1c", "#1d4e89"), []);
  return (
    <Nearby x={place.x} z={place.z} position={[0, 0, place.d / 2]}>
      <group position={[desk.x, 0, desk.z]}>
        <mesh position={[0, 0.74, 0]} scale={[desk.w, 0.04, desk.d]} geometry={unit.box}>
          <meshStandardMaterial color="#6e4f30" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.37, desk.d / 2 - 0.02]} scale={[desk.w, 0.7, 0.03]} geometry={unit.box}>
          <meshStandardMaterial color="#4a3320" roughness={0.9} />
        </mesh>
        <mesh position={[0, 0.4, desk.d / 2 + 0.002]}>
          <planeGeometry args={[desk.w * 0.9, desk.w * 0.9 * 0.3125]} />
          <meshStandardMaterial map={board} roughness={0.8} emissiveMap={board} emissive="#ffffff" emissiveIntensity={0.2} />
        </mesh>
        {/* The ledger, open: two pages. */}
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * 0.13, 0.775, 0.02]} rotation={[-Math.PI / 2, 0, side * 0.06]} scale={[0.25, 0.34, 1]} geometry={unit.plane}>
            <meshStandardMaterial color="#f3ead2" roughness={0.9} emissive="#3a3020" emissiveIntensity={0.15} />
          </mesh>
        ))}
        <mesh position={[0.42, 0.77, -0.1]} scale={[0.09, 0.015, 0.14]} geometry={unit.box}>
          <meshStandardMaterial color="#2b2f33" />
        </mesh>
      </group>
      <mesh position={[drum.x, 0.45, drum.z]} scale={[0.29, 0.9, 0.29]} geometry={unit.cylinder}>
        <meshStandardMaterial color="#2a5d8f" metalness={0.4} roughness={0.55} />
      </mesh>
      <TubeLight x={desk.x} y={2.75} z={0.1} length={1.0} colour="#fff1d6" />
      <Suspense fallback={null}>
        <Placed name="chair" position={[chair.x, 0, chair.z]} turn={chair.turn} shadow={[0.7, 0.7]} />
      </Suspense>
    </Nearby>
  );
}

const TINS = ["#e63946", "#ffd23f", "#2a9d8f", "#3d7fff", "#f4f1ea", "#1b1b1b", "#ff7a6b"];

/**
 * jukto: the sign painter's yard. Tins of paint and a jar of brushes on the ground, finished
 * boards of conjunct letters leaning on the wall, a rickshaw panel half done. (The big letter on
 * the wall and the easels are in Places.tsx.)
 */
export function PaintYard({ place }: { place: Place }) {
  const { tins, boards } = SHOP.paint;
  const art = useMemo(() => rickshawArtTexture(), []);
  const signs = useMemo(
    () => [
      boardTexture("যুক্তাক্ষর", "ক্ষ · জ্ঞ · ন্ত · ঙ্গ", "#fff4d6", "#3d2f4f", "#ff7a6b"),
      boardTexture("স্বাগতম", "হাতে আঁকা সাইনবোর্ড", "#e8f6ff", "#1d4e89", "#ffd23f"),
    ],
    [],
  );
  const items = useMemo(() => {
    const rand = seeded(71);
    return Array.from({ length: 9 }, (_, i): Item => ({
      p: [tins.x + (i % 3) * 0.3 + (rand() - 0.5) * 0.05, 0.11, tins.z + Math.floor(i / 3) * 0.28],
      s: [0.11, 0.22, 0.11],
      c: TINS[i % TINS.length],
    }));
  }, [tins]);
  return (
    <Nearby x={place.x} z={place.z} position={[0, 0, place.d / 2]}>
      <Many geometry={unit.cylinder} material={plain} items={items} />
      {/* Brushes standing in a jar. */}
      <mesh position={[tins.x + 1.0, 0.1, tins.z + 0.1]} scale={[0.07, 0.2, 0.07]} geometry={unit.cylinder} material={glass} />
      {[-0.03, 0, 0.03].map((dx, i) => (
        <mesh key={i} position={[tins.x + 1.0 + dx, 0.27, tins.z + 0.1]} rotation={[0, 0, dx * 4]} scale={[0.008, 0.32, 0.008]} geometry={unit.cylinder}>
          <meshStandardMaterial color="#8b5a2b" />
        </mesh>
      ))}
      {/* Boards leaning on the wall: two signs of conjuncts, one rickshaw panel. */}
      {boards.map((b, i) => (
        <mesh key={i} position={[b.x, 0.62, b.z]} rotation={[-0.18, 0, 0]}>
          <planeGeometry args={[1.6, i === 2 ? 0.8 : 0.5]} />
          <meshStandardMaterial map={i === 2 ? art : signs[i]} roughness={0.8} emissiveMap={i === 2 ? art : signs[i]} emissive="#ffffff" emissiveIntensity={0.22} />
        </mesh>
      ))}
      <TubeLight x={4.5} y={2.75} z={0.1} length={1.2} colour="#fff6e0" />
    </Nearby>
  );
}

/**
 * StartSmart: a startup's door, with two plants and a screen on the wall where the planning
 * figures keep moving. (The night guard and his chair are in People.tsx and Places.tsx.)
 */
export function OfficeFront({ place }: { place: Place }) {
  const { screen, plants } = SHOP.office;
  const bars = useRef<THREE.InstancedMesh>(null);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), p: new THREE.Vector3(), s: new THREE.Vector3() }), []);
  const shown = useRef(true);
  useFrame(({ clock }) => {
    if (!shown.current) return;
    const t = clock.elapsedTime;
    const mesh = bars.current;
    if (!mesh) return;
    for (let i = 0; i < 6; i++) {
      const v = 0.25 + i * 0.17 + Math.sin(t * 0.9 + i * 1.3) * 0.08;
      tmp.p.set(-1.1 + i * 0.44, -0.62 + v / 2, 0.02);
      mesh.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s.set(0.3, v, 0.02)));
    }
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <Nearby x={place.x} z={place.z} onShown={(near) => (shown.current = near)} position={[0, 0, place.d / 2]}>
      <group position={[screen.x, screen.y, 0.06]}>
        <mesh scale={[3.0, 1.7, 0.06]} geometry={unit.box}>
          <meshStandardMaterial color="#0d141c" roughness={0.3} metalness={0.3} />
        </mesh>
        <mesh position={[0, 0, 0.032]} scale={[2.8, 1.5, 1]} geometry={unit.plane}>
          <meshBasicMaterial color="#0f2533" toneMapped={false} />
        </mesh>
        <mesh position={[0, -0.63, 0.04]} scale={[2.6, 0.012, 1]} geometry={unit.plane} material={lit} />
        <instancedMesh ref={bars} args={[unit.box, undefined, 6]} position={[0, 0, 0.04]}>
          <meshBasicMaterial color="#5fe0ff" toneMapped={false} />
        </instancedMesh>
      </group>
      {plants.map((pl, i) => (
        <group key={i} position={[pl.x, 0, pl.z]}>
          <mesh position={[0, 0.25, 0]} scale={[0.22, 0.5, 0.22]} geometry={unit.cylinder}>
            <meshStandardMaterial color="#d9d4cb" roughness={0.6} />
          </mesh>
          <mesh position={[0, 0.85, 0]} scale={[0.42, 0.55, 0.42]}>
            <icosahedronGeometry args={[1, 0]} />
            <meshStandardMaterial color="#2f6b3a" roughness={0.9} flatShading />
          </mesh>
        </group>
      ))}
      <LightPool x={0} z={1.4} size={6} colour="#d8f0ff" opacity={0.35} />
    </Nearby>
  );
}

/**
 * The university's gate: two pillars and a beam with the gate's name, a notice board crowded with
 * papers, and a man selling cha from a flask (the students are in People.tsx).
 */
export function UniversityGate({ place }: { place: Place }) {
  const { pillars, notice, flask } = SHOP.gate;
  const name = useMemo(() => boardTexture("প্রধান ফটক", "ছাত্র উপদেশ কেন্দ্র", "#f3ead7", "#5b4a3a", "#8c4a2f"), []);
  const papers = useMemo(() => {
    const rand = seeded(83);
    const COLOURS = ["#fffdf5", "#fff1a8", "#cfe8ff", "#ffd1dc", "#e2f7d4"];
    return Array.from({ length: 16 }, (_, i): Item => ({
      p: [-notice.w / 2 + 0.25 + (i % 6) * ((notice.w - 0.5) / 5) + (rand() - 0.5) * 0.08, 1.35 + Math.floor(i / 6) * 0.32 + (rand() - 0.5) * 0.06, 0.035],
      s: [0.21, 0.27, 1],
      r: [0, 0, (rand() - 0.5) * 0.25],
      c: COLOURS[Math.floor(rand() * COLOURS.length)],
    }));
  }, [notice.w]);
  // Low enough that the beam and its board stay below the university's own sign.
  const beamY = 2.6;
  return (
    <Nearby x={place.x} z={place.z} position={[0, 0, place.d / 2]}>
      {pillars.map((pl, i) => (
        <mesh key={i} position={[pl.x, beamY / 2, pl.z]} scale={[0.5, beamY, 0.5]} geometry={unit.box}>
          <meshStandardMaterial color="#b9a587" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, beamY + 0.2, pillars[0].z]} scale={[pillars[1].x - pillars[0].x + 0.7, 0.45, 0.5]} geometry={unit.box}>
        <meshStandardMaterial color="#9c8a6d" roughness={0.9} />
      </mesh>
      <mesh position={[0, beamY + 0.2, pillars[0].z + 0.26]}>
        <planeGeometry args={[2.6, 0.42]} />
        <meshStandardMaterial map={name} roughness={0.8} emissiveMap={name} emissive="#ffffff" emissiveIntensity={0.35} />
      </mesh>
      {/* The notice board on its legs. */}
      <group position={[notice.x, 0, notice.z]}>
        <mesh position={[0, 1.65, 0]} scale={[notice.w, 1.1, 0.06]} geometry={unit.box}>
          <meshStandardMaterial color="#a8754a" roughness={1} />
        </mesh>
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[(sx * notice.w) / 2.3, 0.6, 0]} scale={[0.06, 1.2, 0.06]} geometry={unit.box}>
            <meshStandardMaterial color="#4a3320" />
          </mesh>
        ))}
        <Many geometry={unit.plane} material={plain} items={papers} />
      </group>
      {/* The cha seller's flask and cups on a little stool. */}
      <group position={[flask.x, 0, flask.z]}>
        <mesh position={[0, 0.22, 0]} scale={[0.3, 0.44, 0.3]} geometry={unit.box}>
          <meshStandardMaterial color="#7d5a36" roughness={0.9} />
        </mesh>
        <mesh position={[-0.05, 0.6, 0]} scale={[0.08, 0.32, 0.08]} geometry={unit.cylinder}>
          <meshStandardMaterial color="#b0b6bc" metalness={0.7} roughness={0.3} />
        </mesh>
        {[0.07, 0.12].map((dx, i) => (
          <mesh key={i} position={[dx, 0.48, 0.05 * i]} scale={[0.035, 0.07, 0.035]} geometry={unit.cylinder}>
            <meshStandardMaterial color="#f4efe6" />
          </mesh>
        ))}
      </group>
      <LightPool x={0} z={1.6} size={7} colour="#ffd9a0" opacity={0.3} />
    </Nearby>
  );
}

/** Alpana: the white rice-paste patterns painted on the ground for a festival, with red dots. */
function alpanaTexture() {
  const s = 512;
  const c = document.createElement("canvas");
  c.width = s;
  c.height = s;
  const ctx = c.getContext("2d");
  if (ctx) {
    ctx.translate(s / 2, s / 2);
    ctx.strokeStyle = "#fbf6ea";
    ctx.fillStyle = "#fbf6ea";
    ctx.lineWidth = 7;
    for (const r of [70, 150, 235]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Lotus petals between the rings, and smaller ones outside.
    for (const [r, n, len] of [
      [72, 8, 70],
      [152, 16, 70],
    ] as const) {
      for (let i = 0; i < n; i++) {
        ctx.save();
        ctx.rotate((i / n) * Math.PI * 2);
        ctx.beginPath();
        ctx.moveTo(0, r);
        ctx.quadraticCurveTo(len * 0.45, r + len * 0.5, 0, r + len);
        ctx.quadraticCurveTo(-len * 0.45, r + len * 0.5, 0, r);
        ctx.fill();
        ctx.restore();
      }
    }
    ctx.fillStyle = "#d32f2f";
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 205, Math.sin(a) * 205, 7, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 22, 0, Math.PI * 2);
    ctx.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Shared Traditions: a cultural evening on the stage. Marigold garlands along its edge, an alpana
 * painted on the ground in front, a banner, a microphone for the singer, and chairs for the
 * audience (the singer and audience are in People.tsx).
 */
export function Festival({ place }: { place: Place }) {
  const { alpana, chairs, mic } = SHOP.festival;
  const art = useMemo(() => alpanaTexture(), []);
  const banner = useMemo(() => boardTexture("সাংস্কৃতিক সন্ধ্যা", "গান · কবিতা · নাচ", "#fff1d6", "#b3261e", "#e0a800"), []);
  const marigolds = useMemo(() => {
    const marigolds: Item[] = [];
    // Garlands hang in loops along the stage's front edge.
    for (let i = 0; i < 60; i++) {
      const u = i / 59;
      const x = -4.9 + u * 9.8;
      const sag = Math.abs(Math.sin(u * Math.PI * 5)) * 0.28;
      marigolds.push({ p: [x, 0.78 - sag, 3.04], s: [0.07, 0.07, 0.07], c: i % 3 === 0 ? "#ffcc33" : "#ff8c1a" });
    }
    return marigolds;
  }, []);
  return (
    <Nearby x={place.x} z={place.z} position={[0, 0, place.d / 2]}>
      <Many geometry={unit.sphere} material={plain} items={marigolds} />
      {/* The banner on the wall behind the stage. */}
      <mesh position={[0, 2.3, 0.09]}>
        <planeGeometry args={[3.6, 1.125]} />
        <meshStandardMaterial map={banner} roughness={0.8} emissiveMap={banner} emissive="#ffffff" emissiveIntensity={0.3} />
      </mesh>
      {/* The microphone on its stand. */}
      <group position={[mic.x, 0.8, mic.z]}>
        <mesh position={[0, 0.7, 0]} scale={[0.012, 1.4, 0.012]} geometry={unit.cylinder}>
          <meshStandardMaterial color="#222" metalness={0.6} />
        </mesh>
        <mesh position={[0, 1.42, 0.04]} scale={[0.03, 0.03, 0.03]} geometry={unit.sphere}>
          <meshStandardMaterial color="#555" metalness={0.5} />
        </mesh>
      </group>
      <mesh position={[alpana.x, 0.035, alpana.z]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[2.4, 2.4]} />
        <meshStandardMaterial map={art} transparent roughness={0.9} emissiveMap={art} emissive="#ffffff" emissiveIntensity={0.25} depthWrite={false} />
      </mesh>
      <Suspense fallback={null}>
        {chairs.map((c, i) => (
          <Placed key={i} name="chair" position={[c.x, 0, c.z]} turn={c.turn} shadow={[0.7, 0.7]} />
        ))}
      </Suspense>
    </Nearby>
  );
}

/** CSE420: the coaching centre's banner on the wall and a bench for the evening batch. */
export function Coaching({ place }: { place: Place }) {
  const { banner, bench } = SHOP.coaching;
  const board = useMemo(() => boardTexture("কম্পাইলার ল্যাব", "কোচিং · সন্ধ্যা ৭টা", "#f2fbf3", "#24452f", "#3d7fff"), []);
  return (
    <Nearby x={place.x} z={place.z} position={[0, 0, place.d / 2]}>
      <mesh position={[banner.x, banner.y, 0.09]}>
        <planeGeometry args={[3.2, 1.0]} />
        <meshStandardMaterial map={board} roughness={0.8} emissiveMap={board} emissive="#ffffff" emissiveIntensity={0.3} />
      </mesh>
      <group position={[bench.x, 0, bench.z]} rotation={[0, bench.turn, 0]}>
        <mesh position={[0, 0.43, 0]} scale={[bench.w, 0.05, 0.36]} geometry={unit.box}>
          <meshStandardMaterial color="#7a5533" roughness={0.9} />
        </mesh>
        {[-1, 1].map((sx) => (
          <mesh key={sx} position={[sx * (bench.w / 2 - 0.12), 0.2, 0]} scale={[0.06, 0.41, 0.3]} geometry={unit.box}>
            <meshStandardMaterial color="#5e4026" roughness={0.9} />
          </mesh>
        ))}
      </group>
    </Nearby>
  );
}

/** Yggdrasil as a bottola: a round brick platform about the trunk where people sit and talk. */
export function Bottola() {
  const { r, h } = SHOP.bottola;
  const roots = useMemo(() => {
    const rand = seeded(91);
    return Array.from({ length: 22 }, (_, i): Item => {
      const a = (i / 22) * Math.PI * 2 + rand() * 0.2;
      const rr = 2.6 + rand() * 1.6;
      const len = 1.5 + rand() * 2.2;
      return { p: [Math.cos(a) * rr, 5.4 - len / 2, Math.sin(a) * rr], s: [0.025, len, 0.025], c: "#2b2018" };
    });
  }, []);
  return (
    <group>
      <mesh position={[0, h / 2, 0]} scale={[r, h, r]} geometry={unit.cylinder}>
        <meshStandardMaterial color="#8d4f33" roughness={1} />
      </mesh>
      <mesh position={[0, h + 0.02, 0]} scale={[r + 0.06, 0.05, r + 0.06]} geometry={unit.cylinder}>
        <meshStandardMaterial color="#b98a6a" roughness={0.95} />
      </mesh>
      {/* Hanging roots, as a banyan grows. */}
      <Many geometry={unit.cylinder} material={plain} items={roots} />
    </group>
  );
}

/** Nishipoddo's ghat: brick steps down into the water between two low walls to sit on. */
export function Ghat() {
  const { x, z, w } = SHOP.ghat;
  const steps = [0.42, 0.3, 0.18, 0.06];
  return (
    <group position={[x, 0, z]}>
      {steps.map((h, i) => (
        <mesh key={i} position={[0, h / 2 - 0.02, -i * 0.55]} scale={[w, h + 0.04, 0.56]} geometry={unit.box}>
          <meshStandardMaterial color={i % 2 ? "#a8796a" : "#b88a76"} roughness={1} />
        </mesh>
      ))}
      {[-1, 1].map((sx) => (
        <mesh key={sx} position={[(sx * (w + 0.5)) / 2, 0.25, -0.85]} scale={[0.5, 0.5, 2.6]} geometry={unit.box}>
          <meshStandardMaterial color="#9c6e5e" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}
