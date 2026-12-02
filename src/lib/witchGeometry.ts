import type { BufferGeometry, Vector3 } from "three";
import { Sculptor, type SurfaceOptions } from "./sculptor";
import { lerp, sampleStops, smoothstep } from "./space";
import type { WitchTrace } from "./witchOutlines";

/**
 * The three witches, sculpted from their outlines in the poster
 * (src/lib/witchOutlines.ts) in local units: hem at y = 0, facing +z. The
 * poster is projected onto them from the front, so the sculpt only has to
 * give the light something to turn on: the hood, the mask in it, the cloak.
 */

export const WITCH_PART = { cloth: 0, mask: 1 } as const;

/** Hood tip to hem, in local units: Doom's height, so the three read as his equals. */
export const WITCH_HEIGHT = 2.45;

const TAU = Math.PI * 2;
const gauss = (x: number, w: number) => Math.exp(-(x * x) / (w * w));

/** Local units per poster pixel for a witch. */
export const witchUnit = (w: WitchTrace) => WITCH_HEIGHT / (w.hem - w.top);

type Motion = { breath?: number; cloth?: (v: number) => number };
const motion = (m: Motion): Pick<SurfaceOptions, "billow"> => ({
  billow: (_, v, out) => out.set(0, m.breath ?? 0, m.cloth?.(v) ?? 0),
});

export function createWitchGeometry(w: WitchTrace): BufferGeometry {
  const S = witchUnit(w);
  const P = (x: number, row: number, z: number, out: Vector3) => out.set((x - w.axis) * S, (w.hem - row) * S, z);
  const left = (row: number) => sampleStops(w.left, row);
  const right = (row: number) => sampleStops(w.right, row);
  /** Where the hood gives way to the shoulders and cloak. */
  const shoulder = w.top + 250;
  const { mask } = w;
  const s = new Sculptor();

  // Hood and cloak in one closed loft, tip to hem. The front sits forward of
  // the back; the face opening is pushed in so the mask stands inside it.
  s.surface(
    72,
    120,
    (u, v, out) => {
      const row = lerp(w.top, w.hem, Math.pow(v, 0.85));
      const a = u * TAU;
      const half = Math.max(0.5, (right(row) - left(row)) / 2);
      const x = (left(row) + right(row)) / 2 + Math.sin(a) * half;
      const front = Math.cos(a) > 0;
      const hood = 1 - smoothstep(shoulder - 40, shoulder + 60, row);
      let d = half * S * (front ? lerp(0.42, 0.8, hood) : lerp(0.34, 0.72, hood));
      // A few soft folds down the cloak, deepening toward the hem.
      const t = (row - shoulder) / (w.hem - shoulder);
      d *= 1 + (1 - hood) * 0.05 * smoothstep(0, 1, t) * Math.sin(a * 9 + t * 3);
      if (front) {
        const q = (x - mask.x) / (mask.w * 1.15);
        const r = (row - mask.y) / (mask.h * 1.1);
        d *= 1 - 0.55 * smoothstep(1.0, 0.6, Math.hypot(q, r));
      }
      P(x, row, Math.cos(a) * d, out);
    },
    {
      part: WITCH_PART.cloth,
      closed: true,
      fold: (u, v) => Math.sin(u * TAU * 9 + v * 3) * smoothstep(0.2, 0.6, v),
      ...motion({ breath: 0.6, cloth: (v) => Math.pow(smoothstep(0.25, 1, v), 1.5) }),
    },
  );

  // The mask: a shallow dome with a brow, a nose ridge and sunken eyes.
  const faceZ = (row: number) => ((right(row) - left(row)) / 2) * S * 0.8 * 0.45;
  s.surface(
    40,
    52,
    (u, v, out) => {
      const r = v * 2 - 1;
      const row = mask.y + r * mask.h;
      const across = Math.sqrt(Math.max(0, 1 - r * r));
      const q = u * 2 - 1;
      const x = mask.x + q * mask.w * across;
      const dome = Math.sqrt(Math.max(0, 1 - q * q)) * across;
      let z = faceZ(row) + mask.w * S * (0.15 + 0.5 * dome);
      z += mask.w * S * 0.12 * gauss(q, 0.12) * smoothstep(-0.35, -0.1, r) * (1 - smoothstep(0.2, 0.35, r));
      z -= mask.w * S * 0.1 * gauss(Math.abs(q) - 0.42, 0.2) * gauss(r + 0.18, 0.12);
      P(x, row, z, out);
    },
    { part: WITCH_PART.mask, front: true, ...motion({ breath: 1 }) },
  );

  return s.build();
}
