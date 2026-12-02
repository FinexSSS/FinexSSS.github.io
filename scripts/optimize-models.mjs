// Turns the downloaded Sketchfab models in assets-src/unpacked/ into small web-ready .glb files in
// public/models/: real-world size, standing on y = 0, centred, textures shrunk to WebP, flat-colour
// textures folded into plain material colours, meshes simplified and meshopt-compressed.
//
//   node scripts/optimize-models.mjs            (all models)
//   node scripts/optimize-models.mjs rickshaw   (one model)

import { mkdir, stat } from "node:fs/promises";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { compactPrimitive, dedup, flatten, getBounds, join, meshopt, palette, prune, resample, simplify, textureCompress, transformPrimitive, weld } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";
import sharp from "sharp";

// size: real-world metres along the model's longest horizontal side (or `height`).
// turn: quarter turns about y so the front faces +z (the TATA sits 33.5° off its axis in the source). drop: material names to remove.
// tex / detail: largest colour / other texture side. bumps: false drops normal maps.
// Shine (metal/roughness) textures always become one value per material; at night nobody can tell.
const MODELS = {
  rickshaw: {
    src: "rickshaw", size: 2.7, turn: -1, ratio: 0.06, error: 0.012, tex: 512, detail: 256,
    // The chain is modelled link by link and the nails one by one: a third of the mesh, invisible in the game.
    drop: /^(chain|Design_nail)$/,
    // Moving parts, kept apart and centred on their axles so the game can spin them.
    parts: {
      wheel_front: /^(Tire|Rim|spike|Spike middle support)_/,
      wheel_rear: /^(Tire|Rim|spike|Spike middle support)\.001_/,
      crank: /^(padel|padel holder|Rim support folt\.003|chain teeth)_/,
    },
  },
  human: { src: "human", height: 1.65, ratio: 0.3, error: 0.01, tex: 512, detail: 256, skinned: true },
  // Lighter copies for low-end phones (see src/components/game/quality.ts).
  "rickshaw-lo": {
    src: "rickshaw", size: 2.7, turn: -1, ratio: 0.03, error: 0.03, tex: 256, detail: 128, bumps: false, flat: true,
    drop: /^(chain|chain_teeth|bolt|Bolt_black|Design_nail)$/,
    parts: {
      wheel_front: /^(Tire|Rim|spike|Spike middle support)_/,
      wheel_rear: /^(Tire|Rim|spike|Spike middle support)\.001_/,
      crank: /^(padel|padel holder)_/,
    },
  },
  // Rickshaws parked by the road: never move, so no separate wheels, and far fewer triangles.
  "rickshaw-park": {
    src: "rickshaw", size: 2.7, turn: -1, ratio: 0.012, error: 0.6, tex: 256, detail: 128, bumps: false, flat: true,
    // Spokes too: hundreds of thin cylinders that simplifying cannot thin out.
    drop: /^(chain|chain_teeth|bolt|Bolt_black|Design_nail|spike.*)$/i,
  },
  "human-lo": { src: "human", height: 1.65, ratio: 0.12, error: 0.03, tex: 256, detail: 128, bumps: false, skinned: true },
  "cng-lo": { src: "cng", size: 2.65, turn: -1, ratio: 0.06, error: 0.05, tex: 128, bumps: false, flat: true },
  "pole-lo": { src: "electric_pole", height: 10, ratio: 0.2, error: 0.03, tex: 128, bumps: false, flat: true },
  "corolla-lo": { src: "2014_toyota_corolla_e180_eu_with_interior", size: 4.6, ratio: 0.3, error: 0.02, tex: 128, bumps: false, flat: true, drop: /steering|dashboard|fabric/i },
  // Poly Haven props (CC0), already in metres.
  chair: { path: "polyhaven/plastic_monobloc_chair_01/plastic_monobloc_chair_01.gltf", keepScale: true, ratio: 0.5, tex: 256, bumps: false },
  lpg: { path: "polyhaven/small_lpg_tank/small_lpg_tank.gltf", keepScale: true, ratio: 0.5, tex: 256, bumps: false },
  brasspot: { path: "polyhaven/brass_pot_01/brass_pot_01.gltf", keepScale: true, ratio: 0.5, tex: 256, bumps: false },
  enamelpot: { path: "polyhaven/pot_enamel_01/pot_enamel_01.gltf", keepScale: true, ratio: 0.5, tex: 256, bumps: false },
  tyre: { path: "polyhaven/old_tyre/old_tyre.gltf", keepScale: true, ratio: 0.4, tex: 256, bumps: false },
  stool: { path: "polyhaven/folding_wooden_stool/folding_wooden_stool.gltf", keepScale: true, ratio: 0.5, tex: 256, bumps: false },
  // People from Microsoft Rocketbox (MIT), converted from FBX in the browser (see scripts/rocketbox/README.md).
  "person-m04": { path: "rocketbox/glb/Male_Adult_04.glb", height: 1.76, ratio: 1, tex: 512, bumps: false, skinned: true },
  "person-m05": { path: "rocketbox/glb/Male_Adult_05.glb", height: 1.72, ratio: 1, tex: 512, bumps: false, skinned: true },
  "person-m15": { path: "rocketbox/glb/Male_Adult_15.glb", height: 1.74, ratio: 1, tex: 512, bumps: false, skinned: true },
  "person-m17": { path: "rocketbox/glb/Male_Adult_17.glb", height: 1.75, ratio: 1, tex: 512, bumps: false, skinned: true },
  "person-f06": { path: "rocketbox/glb/Female_Adult_06.glb", height: 1.6, ratio: 1, tex: 512, bumps: false, skinned: true },
  "person-f11": { path: "rocketbox/glb/Female_Adult_11.glb", height: 1.62, ratio: 1, tex: 512, bumps: false, skinned: true },
  // A woman in a black burqa, one in a blue one, and a man in an office shirt.
  "person-f10": { path: "rocketbox/glb/Female_Adult_10.glb", height: 1.6, ratio: 1, tex: 512, bumps: false, skinned: true },
  "person-f16": { path: "rocketbox/glb/Female_Adult_16.glb", height: 1.6, ratio: 1, tex: 512, bumps: false, skinned: true },
  "person-m08": { path: "rocketbox/glb/Male_Adult_08.glb", height: 1.72, ratio: 1, tex: 512, bumps: false, skinned: true },
  // Children: a boy of about seven and a girl of about eight.
  "person-cm01": { path: "rocketbox/glb/Male_Child_01.glb", height: 1.22, ratio: 1, tex: 512, bumps: false, skinned: true },
  "person-cf01": { path: "rocketbox/glb/Female_Child_01.glb", height: 1.26, ratio: 1, tex: 512, bumps: false, skinned: true },
  // A street dog (Quaternius, CC0), with its walk and idle; coloured in the game.
  dog: { path: "Dog.glb", size: 0.95, turn: -1, ratio: 1, tex: 64, bumps: false, skinned: true },
  // Their animations, shared by everyone of the same build (children too); long ones trimmed to 10 s.
  "anims-m": { path: "rocketbox/glb/anims-m.glb", animOnly: true, trim: 10 },
  "anims-f": { path: "rocketbox/glb/anims-f.glb", animOnly: true, trim: 10 },
  cng: { src: "cng", size: 2.65, turn: -1, ratio: 0.12, error: 0.015, tex: 256, bumps: false },
  corolla: { src: "2014_toyota_corolla_e180_eu_with_interior", size: 4.6, ratio: 0.35, tex: 256, bumps: false, drop: /steering|dashboard|fabric/i },
  hiace: { src: "2005_toyota_hiace", size: 4.7, turn: -1, ratio: 1, tex: 256, bumps: false, skinned: true },
  lorry: { src: "ashok_leyland", size: 8.2, ratio: 0.08, error: 0.03, tex: 256, bumps: false },
  truck: { src: "tata_2515", size: 7.5, turn: 0.6273, ratio: 0.6, tex: 256, bumps: false },
  pulsar: { src: "pulsar_135_ls", size: 2.0, turn: 2, ratio: 0.5, tex: 256, bumps: false },
  pole: { src: "electric_pole", height: 10, ratio: 1, tex: 256, bumps: false },
  tank: { src: "overhead_water_tank", height: 1.3, ratio: 1, tex: 256, detail: 256 },
  boiler: { src: "vintage_copper_tea_boiler_indian_style", height: 0.75, ratio: 1, tex: 256, bumps: false },
};

const only = process.argv[2];
await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
await MeshoptSimplifier.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.encoder": MeshoptEncoder, "meshopt.decoder": MeshoptDecoder });
await mkdir("public/models", { recursive: true });

const linear = (c) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};

/** Textures that are one flat colour become a material factor instead, which costs nothing to load.
 * Metal/roughness textures always become their average; normal maps go when `bumps` is false. */
function foldFlatTextures(cfg) {
  return async (doc) => {
    const stats = new Map();
    const read = async (tex) => {
      if (!stats.has(tex)) {
        const s = await sharp(Buffer.from(tex.getImage())).stats();
        const ch = s.channels;
        const rgb = ch.length >= 3 ? ch.slice(0, 3) : [ch[0], ch[0], ch[0]];
        const alpha = ch.length === 4 ? ch[3] : ch.length === 2 ? ch[1] : null;
        // `flat` models (for phones) take every texture as its average colour.
        stats.set(tex, { flat: cfg.flat || ch.every((c) => c.stdev < 3), rgb: rgb.map((c) => c.mean), alpha: alpha ? alpha.mean / 255 : 1 });
      }
      return stats.get(tex);
    };
    for (const m of doc.getRoot().listMaterials()) {
      let t = m.getBaseColorTexture();
      if (t) {
        const s = await read(t);
        if (s.flat) {
          const f = m.getBaseColorFactor();
          m.setBaseColorFactor([f[0] * linear(s.rgb[0]), f[1] * linear(s.rgb[1]), f[2] * linear(s.rgb[2]), f[3] * s.alpha]);
          m.setBaseColorTexture(null);
        }
      }
      if (cfg.bumps === false) m.setNormalTexture(null);
      t = m.getMetallicRoughnessTexture();
      if (t) {
        const s = await read(t);
        {
          m.setRoughnessFactor(m.getRoughnessFactor() * (s.rgb[1] / 255));
          m.setMetallicFactor(m.getMetallicFactor() * (s.rgb[2] / 255));
          m.setMetallicRoughnessTexture(null);
        }
      }
      for (const [get, set] of [
        ["getNormalTexture", "setNormalTexture"],
        ["getOcclusionTexture", "setOcclusionTexture"],
      ]) {
        const tex = m[get]();
        if (tex && (await read(tex)).flat) m[set](null);
      }
      t = m.getEmissiveTexture();
      if (t) {
        const s = await read(t);
        if (s.flat) {
          const f = m.getEmissiveFactor();
          m.setEmissiveFactor([f[0] * linear(s.rgb[0]), f[1] * linear(s.rgb[1]), f[2] * linear(s.rgb[2])]);
          m.setEmissiveTexture(null);
        }
      }
    }
  };
}

/** Remove cameras, lights and any parts whose material name matches `drop`. */
function strip(drop) {
  return (doc) => {
    for (const n of doc.getRoot().listNodes()) n.setCamera(null);
    for (const ext of doc.getRoot().listExtensionsUsed()) if (ext.extensionName === "KHR_lights_punctual") ext.dispose();
    if (!drop) return;
    for (const mesh of doc.getRoot().listMeshes()) {
      for (const p of mesh.listPrimitives()) if (drop.test(p.getMaterial()?.getName() ?? "")) p.dispose();
    }
  };
}

/** Move the meshes whose node names match each pattern into one node per part, with the node at
 * the part's centre (its axle), so it can be rotated in place. Each part gets its own parent so
 * join() cannot merge it into the body. Runs after flatten(), when node transforms are world. */
function groupParts(parts) {
  return (doc) => {
    if (!parts) return;
    const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
    for (const [name, pattern] of Object.entries(parts)) {
      const nodes = doc.getRoot().listNodes().filter((n) => n.getMesh() && pattern.test(n.getName()));
      if (!nodes.length) throw new Error(`part ${name}: no nodes match ${pattern}`);
      const min = [Infinity, Infinity, Infinity];
      const max = [-Infinity, -Infinity, -Infinity];
      for (const n of nodes) {
        const b = getBounds(n);
        for (let i = 0; i < 3; i++) {
          min[i] = Math.min(min[i], b.min[i]);
          max[i] = Math.max(max[i], b.max[i]);
        }
      }
      const c = min.map((v, i) => (v + max[i]) / 2);
      const mesh = doc.createMesh(name);
      for (const n of nodes) {
        const m = n.getWorldMatrix().slice();
        m[12] -= c[0];
        m[13] -= c[1];
        m[14] -= c[2];
        for (const prim of n.getMesh().listPrimitives()) {
          const own = compactPrimitive(prim);
          transformPrimitive(own, m);
          mesh.addPrimitive(own);
        }
        n.setMesh(null);
      }
      const holder = doc.createNode(`${name}_holder`);
      holder.addChild(doc.createNode(name).setMesh(mesh).setTranslation(c));
      scene.addChild(holder);
    }
  };
}

/** Cut every animation after `limit` seconds (inputs shared between channels are handled once). */
function trimAnimations(limit) {
  return (doc) => {
    if (!limit) return;
    for (const anim of doc.getRoot().listAnimations()) {
      const keepOf = new Map();
      for (const sampler of anim.listSamplers()) {
        const input = sampler.getInput();
        if (keepOf.has(input)) continue;
        const times = input.getArray();
        let keep = times.length;
        for (let i = 0; i < times.length; i++) if (times[i] > limit) { keep = i; break; }
        keepOf.set(input, keep);
      }
      for (const sampler of anim.listSamplers()) {
        const keep = keepOf.get(sampler.getInput());
        const out = sampler.getOutput();
        // Cubic splines store an in-tangent, the value and an out-tangent per key.
        const perKey = sampler.getInterpolation() === "CUBICSPLINE" ? 3 : 1;
        const size = out.getElementSize() * perKey;
        if (out.getCount() > keep * perKey) out.setArray(out.getArray().slice(0, keep * size));
      }
      for (const [input, keep] of keepOf) if (input.getCount() > keep) input.setArray(input.getArray().slice(0, keep));
    }
  };
}

/** Scale to real size, centre on x/z, stand on y = 0, and turn to face +z. */
function normalise(cfg) {
  return (doc) => {
    const scene = doc.getRoot().getDefaultScene() ?? doc.getRoot().listScenes()[0];
    const b = getBounds(scene);
    const dx = b.max[0] - b.min[0];
    const dy = b.max[1] - b.min[1];
    const dz = b.max[2] - b.min[2];
    const s = cfg.keepScale ? 1 : cfg.height ? cfg.height / dy : cfg.size / Math.max(dx, dz);
    const turn = cfg.turn ?? 0;
    const wrap = doc.createNode("model");
    for (const child of scene.listChildren()) wrap.addChild(child);
    scene.addChild(wrap);
    const a = (turn * Math.PI) / 2;
    const q = [0, Math.sin(a / 2), 0, Math.cos(a / 2)];
    const cx = (b.min[0] + b.max[0]) / 2;
    const cz = (b.min[2] + b.max[2]) / 2;
    // Translation is applied after rotation and scale, so rotate the centring offset too.
    const ox = -cx * s;
    const oz = -cz * s;
    wrap.setScale([s, s, s]);
    wrap.setRotation(q);
    wrap.setTranslation([ox * Math.cos(a) + oz * Math.sin(a), -b.min[1] * s, -ox * Math.sin(a) + oz * Math.cos(a)]);
  };
}

for (const [name, cfg] of Object.entries(MODELS)) {
  if (only && name !== only) continue;
  const doc = await io.read(cfg.path ? `assets-src/${cfg.path}` : `assets-src/unpacked/${cfg.src}/scene.gltf`);
  if (cfg.animOnly) {
    await doc.transform(trimAnimations(cfg.trim), resample(), prune(), meshopt({ encoder: MeshoptEncoder, level: "high" }));
    await io.write(`public/models/${name}.glb`, doc);
    const anims = doc.getRoot().listAnimations().map((a) => a.getName());
    console.log(`${name.padEnd(9)} animations ${anims.join(", ")}  ${((await stat(`public/models/${name}.glb`)).size / 1024).toFixed(0)} KB`);
    continue;
  }
  // Without textures, unused texture coordinates go too, so the simplifier is not held back by seams.
  const steps = [strip(cfg.drop), foldFlatTextures(cfg), ...(cfg.flat ? [prune()] : []), dedup()];
  if (!cfg.skinned) steps.push(palette({ min: 3 }), flatten(), groupParts(cfg.parts), join());
  steps.push(weld());
  if (cfg.ratio < 1) steps.push(simplify({ simplifier: MeshoptSimplifier, ratio: cfg.ratio, error: cfg.error ?? 0.004 }));
  steps.push(
    prune(),
    dedup(),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [cfg.tex, cfg.tex], quality: 78, slots: /baseColor|emissive/ }),
    textureCompress({ encoder: sharp, targetFormat: "webp", resize: [cfg.detail ?? cfg.tex, cfg.detail ?? cfg.tex], quality: 78, slots: /^(?!baseColor|emissive)/ }),
    normalise(cfg),
    meshopt({ encoder: MeshoptEncoder, level: "high" }),
  );
  await doc.transform(...steps);
  const out = `public/models/${name}.glb`;
  await io.write(out, doc);
  const root = doc.getRoot();
  let tris = 0;
  for (const mesh of root.listMeshes()) for (const p of mesh.listPrimitives()) tris += (p.getIndices()?.getCount() ?? p.getAttribute("POSITION").getCount()) / 3;
  const kb = (await stat(out)).size / 1024;
  const texKb = root.listTextures().reduce((t, x) => t + (x.getImage()?.byteLength ?? 0), 0) / 1024;
  console.log(`${name.padEnd(9)} ${String(Math.round(tris)).padStart(7)} tris  ${String(root.listMaterials().length).padStart(3)} materials  ${String(root.listTextures().length).padStart(3)} textures  ${kb.toFixed(0).padStart(6)} KB (textures ${texKb.toFixed(0)} KB)`);
}
