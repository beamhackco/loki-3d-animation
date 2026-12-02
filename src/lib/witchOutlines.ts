/**
 * The three witches, traced in pixels of the supplied poster
 * (artwork/witches-poster.png, 1320 x 1682): each edge is [row, x] stops from
 * the tip of the hood down to the hem. Pure data, so the script that cuts the
 * artwork (scripts/witches-art.mts) can read it too.
 *
 * In the poster the outer two stand behind the red one, so the side of each
 * that it hides is the mirror of the side that shows.
 */

export type EdgeStops = ReadonlyArray<readonly [row: number, x: number]>;

export interface WitchTrace {
  id: "green" | "red" | "blue";
  /** Centre line of the figure. */
  axis: number;
  top: number;
  /** Where the cloak meets the floor; the poster fades to black well above it. */
  hem: number;
  left: EdgeStops;
  right: EdgeStops;
  /** The metal mask: centre and half size. */
  mask: { x: number; y: number; w: number; h: number };
  /** The side the red witch hides in the poster, filled from its mirror. */
  hidden?: "left" | "right";
}

const mirror = (axis: number, edge: EdgeStops): EdgeStops => edge.map(([row, x]) => [row, 2 * axis - x] as const);

const GREEN_LEFT: EdgeStops = [
  [309, 428], [325, 398], [351, 380], [386, 372], [420, 363], [464, 354], [507, 337], [533, 320], [551, 285], [568, 259],
  [600, 262], [725, 242], [850, 217], [975, 199], [1100, 186], [1250, 170], [1400, 155], [1550, 140], [1640, 130],
];
const BLUE_RIGHT: EdgeStops = [
  [312, 878], [316, 902], [338, 924], [377, 941], [420, 950], [473, 959], [516, 967], [542, 985], [560, 1010], [577, 1040],
  [603, 1068], [725, 1090], [850, 1112], [975, 1130], [1100, 1142], [1250, 1158], [1400, 1172], [1550, 1186], [1640, 1196],
];

export const WITCHES: readonly WitchTrace[] = [
  {
    id: "green",
    axis: 428,
    top: 309,
    hem: 1640,
    left: GREEN_LEFT,
    // The hood shows on both sides; below the shoulder the right is the mirror of the left.
    right: [[309, 428], [316, 454], [333, 476], [368, 493], [412, 502], [464, 506], [516, 511], ...mirror(428, GREEN_LEFT.filter(([row]) => row >= 551))],
    mask: { x: 434, y: 418, w: 56, h: 80 },
    hidden: "right",
  },
  {
    id: "red",
    axis: 655,
    top: 318,
    hem: 1682,
    left: [
      [318, 650], [333, 615], [368, 593], [412, 580], [464, 572], [507, 559], [530, 540], [555, 500], [580, 470], [610, 460],
      [650, 452], [725, 417], [850, 392], [975, 380], [1100, 374], [1250, 345], [1400, 310], [1550, 270], [1682, 230],
    ],
    right: [
      [318, 662], [329, 685], [360, 711], [403, 724], [455, 733], [507, 741], [542, 754], [568, 780], [590, 806], [650, 835],
      [725, 862], [850, 895], [975, 917], [1100, 930], [1250, 960], [1400, 990], [1550, 1030], [1682, 1070],
    ],
    mask: { x: 650, y: 444, w: 57, h: 89 },
  },
  {
    id: "blue",
    axis: 880,
    top: 312,
    hem: 1640,
    left: [[312, 878], [325, 850], [360, 834], [403, 828], [455, 824], [507, 820], ...mirror(880, BLUE_RIGHT.filter(([row]) => row >= 542))],
    right: BLUE_RIGHT,
    mask: { x: 882, y: 420, w: 55, h: 83 },
    hidden: "left",
  },
];

/** Lettering across the bottom of the poster, painted out of the robes. */
export const POSTER_TEXT = { x0: 220, x1: 1090, y0: 1435, y1: 1552 } as const;

/**
 * The cut-outs side by side in one texture (public/witches-art.webp), at
 * ATLAS_SCALE of the poster's size: atlas pixel = (poster pixel - cell origin) * scale + cell offset.
 */
export const ATLAS_SCALE = 0.75;
const PAD = 10;
const GAP = 4;

export interface AtlasCell {
  /** Poster rectangle the cut-out covers. */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Where it sits in the atlas, in atlas pixels. */
  ax: number;
  ay: number;
}

const edgeMin = (e: EdgeStops) => Math.min(...e.map(([, x]) => x));
const edgeMax = (e: EdgeStops) => Math.max(...e.map(([, x]) => x));

function layout(): { cells: AtlasCell[]; width: number; height: number } {
  let ax = 0;
  let height = 0;
  const cells = WITCHES.map((w) => {
    const x0 = Math.max(0, Math.floor(edgeMin(w.left) - PAD));
    const x1 = Math.min(1320, Math.ceil(edgeMax(w.right) + PAD));
    const y0 = Math.max(0, w.top - PAD);
    const y1 = Math.min(1682, w.hem);
    const cell = { x0, y0, x1, y1, ax, ay: 0 };
    ax += Math.ceil((x1 - x0) * ATLAS_SCALE) + GAP;
    height = Math.max(height, Math.ceil((y1 - y0) * ATLAS_SCALE));
    return cell;
  });
  return { cells, width: ax - GAP, height };
}

export const ATLAS = layout();
