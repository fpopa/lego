/**
 * What of a build is seen from a side: for every point of a small picture the piece, how far away it is, and which of
 * its faces. Worked out in plain code, so that it runs without a browser and gives the same numbers everywhere.
 */
import type { PlacedPart } from '../format/build.ts';
import { connectionLength } from '../ldraw/connections.ts';
import { MAIN_COLOR } from '../ldraw/geometry.ts';
import type { Library } from '../ldraw/library.ts';
import { hasStud } from '../checker/mate.ts';
import { FOV } from '../render/lens.ts';
import { frame, type View } from '../render/views.ts';
import { add, applyTransform, dot, length, scale, turn, type Transform, type Vec3 } from '../transform.ts';

export const WIDTH = 800;
export const HEIGHT = 600;
/** In `piece` and `face`: nothing is there. */
export const NOTHING = -1;

/** A part's faces, with what is the same wherever it is put. */
interface Shape {
  readonly corners: Float64Array;
  /** By face: a color code, or `MAIN_COLOR` for that of the piece. */
  readonly colors: Int32Array;
  /** By face: which of the part's studs it belongs to, or -1. */
  readonly studs: Int32Array;
  readonly studPlaces: readonly Vec3[];
  readonly studAxes: readonly Vec3[];
  readonly min: Vec3;
  readonly max: Vec3;
}

export class Model {
  readonly pieces: readonly PlacedPart[];
  readonly shapes: readonly Shape[];
  readonly library: Library;

  constructor(pieces: readonly PlacedPart[], library: Library) {
    const known = new Map<string, Shape>();
    this.pieces = pieces;
    this.library = library;
    this.shapes = pieces.map(({ part }) => {
      let shape = known.get(part);
      if (!shape) known.set(part, (shape = shapeOf(part, library)));
      return shape;
    });
  }

  isClear(code: number): boolean {
    return (this.library.colors.get(code)?.opacity ?? 1) < 1;
  }

  colorOf(piece: number, face: number): number {
    const own = this.shapes[piece]!.colors[face]!;
    return own === MAIN_COLOR ? this.pieces[piece]!.color : own;
  }
}

function shapeOf(part: string, library: Library): Shape {
  const { triangles, triangleColors, bounds } = library.geometry(part);
  const pegs = library.connections(part).filter(hasStud);
  const bases = pegs.map((c) => add(c.position, scale(c.axis, connectionLength(c) - 4)));
  const studs = new Int32Array(triangleColors.length).fill(-1);
  for (let i = 0; i < studs.length; i++) {
    const corners = [0, 3, 6].map((k): Vec3 => [triangles[i * 9 + k]!, triangles[i * 9 + k + 1]!, triangles[i * 9 + k + 2]!]);
    studs[i] = pegs.findIndex((c, n) =>
      corners.every((p) => {
        const r = add(p, scale(bases[n]!, -1));
        const up = dot(r, c.axis);
        return up > -0.1 && up < 4.5 && length(add(r, scale(c.axis, -up))) < 6.5;
      }) && corners.some((p) => dot(add(p, scale(bases[n]!, -1)), c.axis) > 0.5),
    );
  }
  return { corners: triangles, colors: triangleColors, studs, studPlaces: bases, studAxes: pegs.map((c) => c.axis), min: bounds.min, max: bounds.max };
}

/** One side of a build, as a picture of numbers, row by row from the top. */
export interface Seen {
  readonly view: View;
  /** Index of the solid piece at each point, or `NOTHING`. */
  readonly piece: Int32Array;
  readonly face: Int32Array;
  /** Distance along the line of sight, LDU. Infinity where there is nothing. */
  readonly depth: Float64Array;
  /** The nearest clear piece in front of that, or `NOTHING`. */
  readonly clear: Int32Array;
  /** LDU that one point is wide, at a distance of 1. */
  readonly step: number;
  /** Where a point is, in the build's frame. */
  at(i: number): Vec3;
}

export function look(model: Model, view: View): Seen {
  const corners = model.pieces.flatMap((p, i) => boxCorners(model.shapes[i]!, p));
  const { position, right, up, back } = frame(corners, view, FOV, WIDTH / HEIGHT);
  const focal = HEIGHT / 2 / Math.tan((FOV * Math.PI) / 360);
  const size = WIDTH * HEIGHT;
  const [piece, face, clear] = [NOTHING, NOTHING, NOTHING].map((v) => new Int32Array(size).fill(v)) as [Int32Array, Int32Array, Int32Array];
  /** One over the distance: along a flat face it is even across the picture. */
  const near = new Float64Array(size);
  const nearClear = new Float64Array(size);
  const s = new Float64Array(9);
  model.pieces.forEach((p, n) => {
    const shape = model.shapes[n]!;
    const { rotation: m, position: at } = p;
    for (let t = 0; t < shape.colors.length; t++) {
      for (let k = 0; k < 9; k += 3) {
        const [x, y, z] = [shape.corners[t * 9 + k]!, shape.corners[t * 9 + k + 1]!, shape.corners[t * 9 + k + 2]!];
        // Into the scene's frame, where y is up and the front is toward +z.
        const wx = m[0] * x + m[1] * y + m[2] * z + at[0] - position[0];
        const wy = -(m[3] * x + m[4] * y + m[5] * z + at[1]) - position[1];
        const wz = -(m[6] * x + m[7] * y + m[8] * z + at[2]) - position[2];
        const far = -(wx * back[0] + wy * back[1] + wz * back[2]);
        s[k] = WIDTH / 2 + ((wx * right[0] + wy * right[1] + wz * right[2]) / far) * focal;
        s[k + 1] = HEIGHT / 2 - ((wx * up[0] + wy * up[1] + wz * up[2]) / far) * focal;
        s[k + 2] = 1 / far;
      }
      const isClear = model.isClear(model.colorOf(n, t));
      fill(s, isClear ? nearClear : near, (i) => {
        if (isClear) clear[i] = n;
        else {
          piece[i] = n;
          face[i] = t;
        }
      });
    }
  });
  const depth = near.map((v) => (v === 0 ? Infinity : 1 / v));
  for (let i = 0; i < size; i++) if (nearClear[i]! <= near[i]!) clear[i] = NOTHING;
  return {
    view, piece, face, depth, clear, step: 1 / focal,
    at(i) {
      const d = depth[i]!;
      const x = (((i % WIDTH) + 0.5 - WIDTH / 2) / focal) * d;
      const y = ((HEIGHT / 2 - (Math.floor(i / WIDTH) + 0.5)) / focal) * d;
      const p = add(add(position, scale(right, x)), add(scale(up, y), scale(back, -d)));
      return [p[0], -p[1], -p[2]];
    },
  };
}

/** Marks each point whose middle is in a triangle and nearer than what is there. */
function fill(s: Float64Array, near: Float64Array, mark: (i: number) => void): void {
  const [ax, ay, az, bx, by, bz, cx, cy, cz] = s as unknown as [number, number, number, number, number, number, number, number, number];
  const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (Math.abs(area) < 1e-9) return;
  const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
  const x1 = Math.min(WIDTH - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
  const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5));
  const y1 = Math.min(HEIGHT - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const [px, py] = [x + 0.5, y + 0.5];
      const u = ((bx - px) * (cy - py) - (by - py) * (cx - px)) / area;
      const v = ((cx - px) * (ay - py) - (cy - py) * (ax - px)) / area;
      const w = 1 - u - v;
      if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue;
      const i = y * WIDTH + x;
      const d = u * az + v * bz + w * cz;
      if (d <= near[i]!) continue;
      near[i] = d;
      mark(i);
    }
  }
}

function boxCorners({ min, max }: Shape, at: Transform): Vec3[] {
  return [min[0], max[0]].flatMap((x) => [min[1], max[1]].flatMap((y) => [min[2], max[2]].map((z): Vec3 => {
    const p = applyTransform(at, [x, y, z]);
    return [p[0], -p[1], -p[2]];
  })));
}

/** Which way a face looks, in the build's frame. */
export function facing(model: Model, piece: number, face: number): Vec3 {
  const { corners } = model.shapes[piece]!;
  const p = [0, 3, 6].map((k): Vec3 => [corners[face * 9 + k]!, corners[face * 9 + k + 1]!, corners[face * 9 + k + 2]!]) as [Vec3, Vec3, Vec3];
  const [a, b] = [add(p[1], scale(p[0], -1)), add(p[2], scale(p[0], -1))];
  const n: Vec3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return turn(model.pieces[piece]!.rotation, scale(n, 1 / (length(n) || 1)));
}
