// Turns the Poly Haven texture sets in assets-src/polyhaven/<name>/{color,normal,rough}.jpg into
// small WebP files in public/textures/, sized by how much of the screen each one covers.
//
//   node scripts/optimize-textures.mjs

import { mkdir, stat } from "node:fs/promises";
import sharp from "sharp";

// name: [colour size, normal size, roughness size or 0 to skip]
const SETS = {
  road_damaged: [1024, 512, 512],
  dirty_concrete: [512, 512, 256],
  painted_plaster_wall: [512, 512, 0],
  peeling_painted_wall: [512, 512, 0],
  damaged_plaster: [512, 512, 0],
  painted_metal_shutter: [512, 256, 0],
  rusted_shutter: [512, 256, 0],
  rusty_corrugated_iron: [512, 256, 0],
};

await mkdir("public/textures", { recursive: true });
for (const [name, sizes] of Object.entries(SETS)) {
  const out = [];
  for (const [map, size] of [["color", sizes[0]], ["normal", sizes[1]], ["rough", sizes[2]]]) {
    if (!size) continue;
    const file = `public/textures/${name}-${map}.webp`;
    await sharp(`assets-src/polyhaven/${name}/${map}.jpg`).resize(size, size).webp({ quality: map === "color" ? 74 : 80 }).toFile(file);
    out.push(`${map} ${size} ${Math.round((await stat(file)).size / 1024)} KB`);
  }
  console.log(name.padEnd(24), out.join(" · "));
}
