import { BufferAttribute, ExtrudeGeometry, Path, Shape, Vector2, type BufferGeometry } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The film's title in 3D, traced from the supplied artwork
 * (artwork/doomsday-title.png, 326 x 163 px). Every point below is a pixel of
 * that image: x to the right, y down. The mesh is built in those pixels,
 * centred, with +z toward the viewer; the component scales it to the screen.
 */

/** Extent of the traced letters, bevels included, in image pixels. */
export const TITLE = { left: 29, right: 301.2, top: 27.8, bottom: 129.7 } as const;
export const TITLE_SIZE = { width: TITLE.right - TITLE.left, height: TITLE.bottom - TITLE.top } as const;
const CX = (TITLE.left + TITLE.right) / 2;
const CY = (TITLE.top + TITLE.bottom) / 2;
export const TITLE_CENTER = { x: CX, y: CY } as const;

export const TITLE_PART = { steel: 0, green: 1, red: 2, white: 3 } as const;

/**
 * The supplied full-size artwork (artwork/doomsday-title-hd.png, cropped to
 * public/doomsday-art.webp) is projected onto the letters. Registered against the
 * traced image by correlation: art pixel = scale * traced pixel + (x, y).
 */
export const TITLE_ART = { src: "/doomsday-art.webp", scale: 4.642, x: 32.48, y: 38.94, width: 1600, height: 808 } as const;

type Pt = readonly [number, number];
type Poly = readonly Pt[];

// ---------------------------------------------------------------- AVENGERS

/** The A, its crossbar and arrowhead; the counter is the hole. */
const A_BODY: Poly = [
  [77.5, 29], [91.5, 29], [92, 85], [93.5, 92.5], [91.5, 99.5], [91, 105], [78, 105], [78, 97],
  [59.8, 97], [45.6, 128.5], [31.5, 128.5],
];
const A_COUNTER: Poly = [[78, 56.6], [78, 82.2], [66.5, 82.2]];

/** The ring is two circles fitted to the artwork; it is thicker at the top. */
const RING_OUTER = { x: 71.73, y: 80.11, r: 41.54 } as const;
const RING_INNER = { x: 71.84, y: 82.68, r: 33.54 } as const;

const AVENGERS: Poly[] = [
  // V
  [[94.5, 51], [105, 51], [105, 85], [115.5, 51], [127.5, 51], [112.5, 105], [94.5, 105]],
  // E
  [[129, 51], [152.5, 51], [149.5, 62.5], [139.5, 62.5], [137.5, 71], [147, 71], [140.5, 82.5], [133.5, 82.5], [131, 94], [141, 94], [137.5, 105], [116.5, 105]],
  // N
  [[156, 51], [166.5, 51], [167.5, 71], [172, 51], [182, 51], [167.5, 105], [158.5, 105], [157.5, 80], [151, 105], [141, 105]],
  // G, with the spur under it
  [
    [188, 51], [213, 51], [214.5, 54], [210.5, 68.5], [199.5, 68.5], [201, 63], [194, 63], [186, 93.5], [191, 94.5], [197, 76.5],
    [196.5, 73], [209, 73], [199.5, 105.5], [191, 105.5], [188.5, 111], [186.5, 105.5], [174.5, 105], [172, 101], [183, 57], [185, 53],
  ],
  // E
  [[219, 51], [240.5, 51], [237.5, 62.5], [228, 62.5], [226, 71], [235.5, 71], [228.5, 82], [221.5, 82], [219.5, 94], [229, 94], [226, 105], [205, 105], [216, 54]],
  // S
  [
    [277.5, 51], [298, 51], [300, 54], [297.5, 68.5], [288, 68.5], [290, 62.5], [282.5, 62.5], [280.5, 68], [293.5, 81.5], [289.5, 100.5],
    [286.5, 104], [283.5, 105], [265, 105], [262, 102], [266, 87], [275.5, 87], [274.5, 95], [282, 95], [283.5, 88.5], [270, 74.5], [273.5, 55],
  ],
];
const R_OUTER: Poly = [
  [243.5, 51], [267, 51], [270.5, 55], [266, 74], [263, 78], [259.5, 78.5], [263.5, 81], [258, 105], [245.5, 105], [252.5, 84],
  [252, 82.5], [246.5, 82.5], [241, 105], [229.5, 105],
];
const R_COUNTER: Poly = [[252.5, 62.5], [258, 62.5], [256, 72], [250.5, 72]];

/** Hairlines above and below DOOMSDAY; the upper one parts for the G's spur. */
const RULES: Poly[] = [
  [[107.7, 107.4], [182.3, 107.4], [182, 108.6], [106.5, 108.6]],
  [[202.5, 107.4], [286.8, 107.4], [286.8, 108.6], [202, 108.6]],
  [[100.2, 127.4], [281.8, 127.4], [281.6, 128.6], [99.8, 128.6]],
];

// ---------------------------------------------------------------- DOOMSDAY

/** Wide italic capitals: drawn upright on a baseline, then slanted like the artwork. */
const BASELINE = 125;
const SLANT = 3 / 13.5;
const CAP = 13.5;

type Glyph = { outer: Poly; holes?: Poly[] };

/** Rounded rectangle in glyph space (v up), radii bottom-left, bottom-right, top-right, top-left. */
function roundRect(u0: number, v0: number, u1: number, v1: number, [bl, br, tr, tl]: readonly number[]): Pt[] {
  const pts: Pt[] = [];
  const corner = (cu: number, cv: number, r: number, from: number) => {
    for (let i = 0; i <= 4; i++) {
      const a = from + (i / 4) * (Math.PI / 2);
      pts.push([cu + Math.cos(a) * r, cv + Math.sin(a) * r]);
    }
  };
  // Corners in order, counter-clockwise from the bottom-left.
  if (bl > 0) corner(u0 + bl, v0 + bl, bl, Math.PI);
  else pts.push([u0, v0]);
  if (br > 0) corner(u1 - br, v0 + br, br, -Math.PI / 2);
  else pts.push([u1, v0]);
  if (tr > 0) corner(u1 - tr, v1 - tr, tr, 0);
  else pts.push([u1, v1]);
  if (tl > 0) corner(u0 + tl, v1 - tl, tl, Math.PI / 2);
  else pts.push([u0, v1]);
  return pts;
}

const D: Glyph = { outer: roundRect(0, 0, 14.5, CAP, [0.5, 3, 3, 0.5]), holes: [roundRect(3.7, 3, 10.4, 10.5, [0.3, 1, 1, 0.3])] };
const O: Glyph = { outer: roundRect(0, 0, 14.5, CAP, [3, 3, 3, 3]), holes: [roundRect(3.9, 3, 10.4, 10.5, [1, 1, 1, 1])] };
const M: Glyph = { outer: [[0, 0], [0, CAP], [5, CAP], [9, 8.5], [13, CAP], [18, CAP], [18, 0], [14.2, 0], [14.2, 8], [9, 3], [3.8, 8], [3.8, 0]] };
const S: Glyph = {
  outer: [[0, 0], [11.5, 0], [14.2, 2.2], [14.2, 8.5], [4.5, 8.5], [4.5, 10], [14.6, 10], [14.6, CAP], [2.6, CAP], [0.4, 11.3], [0.4, 5], [10.4, 5], [10.4, 3.6], [0, 3.6]],
};
const A: Glyph = {
  outer: [[0, 0], [7.5, CAP], [10.5, CAP], [16.3, 0], [12.5, 0], [11.4, 2.5], [5.1, 2.5], [3.7, 0]],
  holes: [[[6.3, 4.7], [10.4, 4.7], [8.6, 8.8]]],
};
const Y: Glyph = {
  outer: [[0, CAP], [3.7, CAP], [3.7, 8.7], [10, 8.7], [10, CAP], [13.7, CAP], [13.7, 7], [12.2, 5.2], [8.5, 5.2], [8.5, 0], [4.8, 0], [4.8, 5.2], [1.6, 5.2], [0, 6.8]],
};

/** Where each letter's lower-left corner sits on the baseline. */
const DOOMSDAY: [Glyph, number][] = [[D, 100.5], [O, 124.5], [O, 148.75], [M, 173], [S, 199.5], [D, 223.25], [A, 245.5], [Y, 269]];

const italic = (poly: Poly, x0: number): Poly => poly.map(([u, v]) => [x0 + u + SLANT * v, BASELINE - v] as const);

// ---------------------------------------------------------------- MARVEL STUDIOS

const PLATE: Poly = [[157, 34], [183.25, 34], [183.25, 46.25], [157, 46.25]];

function marvel(): Glyph[] {
  const w = 3.6, h = 8.9, t = 1.25;
  return [
    { outer: [[0, 0], [0, h], [1.35, h], [w / 2, h - 3.4], [w - 1.35, h], [w, h], [w, 0], [w - t, 0], [w - t, h - 3.9], [w / 2, h - 6.3], [t, h - 3.9], [t, 0]] },
    {
      outer: [[0, 0], [1.05, h], [2.55, h], [w, 0], [w - t, 0], [w - t - 0.15, 1.8], [t + 0.15, 1.8], [t, 0]],
      holes: [[[t + 0.35, 3], [w - t - 0.35, 3], [w / 2 + 0.12, h - 1.9], [w / 2 - 0.12, h - 1.9]]],
    },
    {
      outer: [[0, 0], [0, h], [w - 0.7, h], [w, h - 0.7], [w, 4.7], [w - 0.55, 4.2], [w, 3.7], [w, 0], [w - t, 0], [w - t, 3.4], [t, 3.4], [t, 0]],
      holes: [[[t, 4.65], [w - t, 4.65], [w - t, h - t], [t, h - t]]],
    },
    { outer: [[0, h], [t, h], [w / 2, 2], [w - t, h], [w, h], [w / 2 + 0.85, 0], [w / 2 - 0.85, 0]] },
    { outer: [[0, 0], [0, h], [w, h], [w, h - t], [t, h - t], [t, h / 2 + t / 2], [w - 0.35, h / 2 + t / 2], [w - 0.35, h / 2 - t / 2], [t, h / 2 - t / 2], [t, t], [w, t], [w, 0]] },
    { outer: [[0, 0], [0, h], [t, h], [t, t], [w, t], [w, 0]] },
  ];
}

function studios(): { glyph: Glyph; width: number }[] {
  const w = 2.9, h = 10.3, t = 0.95;
  const s: Glyph = { outer: [[0, 0], [w, 0], [w, h / 2 + t / 2], [t, h / 2 + t / 2], [t, h - t], [w, h - t], [w, h], [0, h], [0, h / 2 - t / 2], [w - t, h / 2 - t / 2], [w - t, t], [0, t]] };
  const box = (u0: number, v0: number, u1: number, v1: number): Pt[] => [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  return [
    { glyph: s, width: w },
    { glyph: { outer: [[0, h], [w, h], [w, h - t], [w / 2 + t / 2, h - t], [w / 2 + t / 2, 0], [w / 2 - t / 2, 0], [w / 2 - t / 2, h - t], [0, h - t]] }, width: w },
    { glyph: { outer: [[0, h], [t, h], [t, t], [w - t, t], [w - t, h], [w, h], [w, 0], [0, 0]] }, width: w },
    { glyph: { outer: [[0, 0], [0, h], [w - 0.7, h], [w, h - 0.7], [w, 0.7], [w - 0.7, 0]], holes: [box(t, t, w - t, h - t)] }, width: w },
    { glyph: { outer: box(0, 0, t, h) }, width: t },
    { glyph: { outer: box(0, 0, w, h), holes: [box(t, t, w - t, h - t)] }, width: w },
    { glyph: s, width: w },
  ];
}

/** A row of upright glyphs from x0, bottom at y, as image-pixel polygons. */
function setRow(glyphs: { glyph: Glyph; width: number }[], x0: number, y: number, gap: number): Glyph[] {
  let x = x0;
  return glyphs.map(({ glyph, width }) => {
    const place = (p: Poly): Poly => p.map(([u, v]) => [x + u, y - v] as const);
    const out = { outer: place(glyph.outer), holes: glyph.holes?.map(place) };
    x += width + gap;
    return out;
  });
}

// ---------------------------------------------------------------- mesh

const toVec = (poly: Poly) => poly.map(([x, y]) => new Vector2(x - CX, CY - y));

function shapeOf(outer: Poly, holes: Poly[] = []): Shape {
  const shape = new Shape(toVec(outer));
  for (const hole of holes) shape.holes.push(new Path(toVec(hole)));
  return shape;
}

/** Closed outline of the ring, from under the A's top round the left to its tapered point. */
function ringShape(): Shape {
  const start = (-68 * Math.PI) / 180;
  const end = ((41 - 360) * Math.PI) / 180;
  const taper = ((-298) * Math.PI) / 180;
  const n = 120;
  const outer: Pt[] = [];
  const inner: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = start + ((end - start) * i) / n;
    const o: Pt = [RING_OUTER.x + Math.cos(a) * RING_OUTER.r, RING_OUTER.y + Math.sin(a) * RING_OUTER.r];
    const k = Math.min(1, Math.max(0, (a - end) / (taper - end)));
    const s = k * k * (3 - 2 * k);
    const ip: Pt = [RING_INNER.x + Math.cos(a) * RING_INNER.r, RING_INNER.y + Math.sin(a) * RING_INNER.r];
    outer.push(o);
    // Toward the point the inner edge runs out to meet the outer one.
    inner.push([o[0] + (ip[0] - o[0]) * s, o[1] + (ip[1] - o[1]) * s]);
  }
  // The point itself is shared, so drop the inner copy of it.
  inner.pop();
  return shapeOf([...outer, ...inner.reverse()]);
}

interface Extrusion {
  depth: number;
  bevel: number;
  thickness: number;
  /** Where the back of the extrusion sits. */
  z: number;
}

const BIG: Extrusion = { depth: 5, bevel: 1.1, thickness: 1.6, z: 0 };
const RING: Extrusion = { depth: 3, bevel: 1.1, thickness: 1.4, z: -2.4 };
const RULE: Extrusion = { depth: 2, bevel: 0.45, thickness: 0.6, z: 0 };
const SMALL: Extrusion = { depth: 2.4, bevel: 0.5, thickness: 0.7, z: 0.4 };
const PLATE_EX: Extrusion = { depth: 1.4, bevel: 0.35, thickness: 0.35, z: 0 };
const MARK: Extrusion = { depth: 0.7, bevel: 0, thickness: 0, z: 1.6 };
const FINE: Extrusion = { depth: 1.6, bevel: 0.18, thickness: 0.25, z: 0 };

function extrude(shapes: Shape[], ex: Extrusion, part: number): BufferGeometry {
  const g = new ExtrudeGeometry(shapes, {
    depth: ex.depth,
    steps: 1,
    curveSegments: 1,
    bevelEnabled: ex.bevel > 0,
    bevelSize: ex.bevel,
    bevelThickness: ex.thickness,
    bevelOffset: 0,
    bevelSegments: 2,
  });
  g.translate(0, 0, ex.z + ex.thickness);
  g.deleteAttribute("uv");
  g.setAttribute("aPart", new BufferAttribute(new Float32Array(g.getAttribute("position").count).fill(part), 1));
  return g;
}

export function createTitleGeometry(): BufferGeometry {
  const big = [shapeOf(A_BODY, [A_COUNTER]), ...AVENGERS.map((p) => shapeOf(p)), shapeOf(R_OUTER, [R_COUNTER])];
  const doomsday = DOOMSDAY.map(([g, x0]) => shapeOf(italic(g.outer, x0), g.holes?.map((h) => italic(h, x0))));
  const marks = setRow(marvel().map((glyph) => ({ glyph, width: 3.6 })), 158.07, 44.6, 0.5);
  const fine = setRow(studios(), 184.55, 45.3, 0.94);

  const parts = [
    extrude(big, BIG, TITLE_PART.steel),
    extrude([ringShape()], RING, TITLE_PART.steel),
    extrude(RULES.map((p) => shapeOf(p)), RULE, TITLE_PART.steel),
    extrude(doomsday, SMALL, TITLE_PART.green),
    extrude([shapeOf(PLATE)], PLATE_EX, TITLE_PART.red),
    extrude(marks.map((g) => shapeOf(g.outer, g.holes)), MARK, TITLE_PART.white),
    extrude(fine.map((g) => shapeOf(g.outer, g.holes)), FINE, TITLE_PART.steel),
  ];
  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  if (!merged) throw new Error("Title geometry failed to merge.");
  merged.computeBoundingSphere();
  return merged;
}
