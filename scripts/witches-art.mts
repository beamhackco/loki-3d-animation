/**
 * Cuts the three witches out of the supplied poster into one texture:
 *   node --experimental-strip-types scripts/witches-art.mts
 * Reads artwork/witches-poster.png and the traced outlines in
 * src/lib/witchOutlines.ts; writes public/witches-art.webp.
 *
 * The lettering is painted out of the robes, and the side of each outer witch
 * that the red one hides in the poster is filled with the mirror of the side that shows.
 */
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { ATLAS, ATLAS_SCALE, POSTER_TEXT, WITCHES, type EdgeStops, type WitchTrace } from "../src/lib/witchOutlines.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(root, "package.json"));
const sharp = require("sharp");

const SRC = path.join(root, "artwork/witches-poster.png");
const OUT = path.join(root, "public/witches-art.webp");

const { data: poster, info } = await sharp(SRC).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const W: number = info.width;
const H: number = info.height;
const at = (x: number, y: number) => (Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 3;

// Paint the lettering out: each column blends from just above it to just below it.
const { x0: tx0, x1: tx1, y0: ty0, y1: ty1 } = POSTER_TEXT;
for (let x = tx0; x <= tx1; x++) {
  const a = at(x, ty0 - 3);
  const b = at(x, ty1 + 3);
  for (let y = ty0; y <= ty1; y++) {
    const t = (y - ty0) / (ty1 - ty0);
    const i = at(x, y);
    for (let c = 0; c < 3; c++) poster[i + c] = Math.round(poster[a + c] * (1 - t) + poster[b + c] * t);
  }
}

/** x of a traced edge at a row, by straight lines between the stops. */
const edgeAt = (e: EdgeStops, row: number) => {
  if (row <= e[0][0]) return e[0][1];
  for (let i = 1; i < e.length; i++) {
    if (row <= e[i][0]) {
      const [r0, x0] = e[i - 1];
      const [r1, x1] = e[i];
      return x0 + ((x1 - x0) * (row - r0)) / (r1 - r0);
    }
  }
  return e[e.length - 1][1];
};
const outline = (w: WitchTrace) => [...w.left.map(([r, x]) => [x, r]), ...[...w.right].reverse().map(([r, x]) => [x, r])];

/** Antialiased mask of a witch, pulled in a little from the traced edge and softened. */
async function maskOf(w: WitchTrace, inset: number, blur: number): Promise<Uint8Array> {
  const pts = outline(w).map(([x, y]) => `${x},${y}`).join(" ");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="black"/><polygon points="${pts}" fill="white" stroke="black" stroke-width="${inset * 2}" stroke-linejoin="round"/></svg>`;
  let img = sharp(Buffer.from(svg)).greyscale();
  if (blur > 0) img = img.blur(blur);
  return new Uint8Array(await img.raw().toBuffer());
}

const red = WITCHES.find((w) => w.id === "red")!;
// Where the red witch covers the others in the poster, generously.
const GROW = 8;
const covered = await maskOf(red, -GROW, 0);
const isCovered = (x: number, y: number) => covered[Math.min(H - 1, y) * W + Math.min(W - 1, Math.max(0, x))] > 127;

/**
 * Where an outer witch's pixel comes from. The side the red witch hides is the
 * mirror of the side that shows; what she still covers near the middle is
 * reflected back across her cloak's edge, out of the outer witch's own robe.
 */
function source(w: WitchTrace, x: number, y: number): number {
  if (!w.hidden || !isCovered(x, y)) return x;
  const toward = w.hidden === "right" ? 1 : -1;
  let sx = toward * (x - w.axis) > 0 ? 2 * w.axis - x : x;
  if (isCovered(sx, y)) {
    const edge = w.hidden === "right" ? edgeAt(red.left, y) - GROW : edgeAt(red.right, y) + GROW;
    sx = Math.round(2 * edge - sx - toward * 3);
  }
  return sx;
}

const atlas = Buffer.alloc(ATLAS.width * ATLAS.height * 4);
for (const [k, w] of WITCHES.entries()) {
  const cell = ATLAS.cells[k];
  const alpha = await maskOf(w, 2.5, 1.2);
  const cw = Math.ceil((cell.x1 - cell.x0) * ATLAS_SCALE);
  const ch = Math.ceil((cell.y1 - cell.y0) * ATLAS_SCALE);
  // Cut out at full size, then scale into the atlas.
  const fw = cell.x1 - cell.x0;
  const fh = cell.y1 - cell.y0;
  const cut = Buffer.alloc(fw * fh * 4);
  for (let y = cell.y0; y < cell.y1; y++) {
    for (let x = cell.x0; x < cell.x1; x++) {
      const s = at(source(w, x, y), y);
      const o = ((y - cell.y0) * fw + (x - cell.x0)) * 4;
      cut[o] = poster[s];
      cut[o + 1] = poster[s + 1];
      cut[o + 2] = poster[s + 2];
      cut[o + 3] = alpha[y * W + x];
    }
  }
  const scaled = await sharp(cut, { raw: { width: fw, height: fh, channels: 4 } }).resize(cw, ch, { kernel: "lanczos3" }).raw().toBuffer();
  for (let y = 0; y < ch; y++) scaled.copy(atlas, ((cell.ay + y) * ATLAS.width + cell.ax) * 4, y * cw * 4, (y + 1) * cw * 4);
  console.log(`${w.id}: poster ${cell.x0}..${cell.x1} x ${cell.y0}..${cell.y1} -> atlas ${cell.ax},${cell.ay} ${cw}x${ch}`);
}

await sharp(atlas, { raw: { width: ATLAS.width, height: ATLAS.height, channels: 4 } }).webp({ quality: 88, alphaQuality: 90, effort: 6 }).toFile(OUT);
console.log(`wrote ${path.relative(root, OUT)} ${ATLAS.width}x${ATLAS.height}`);
