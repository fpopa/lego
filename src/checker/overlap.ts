/** Where two placed parts take up the same space, and how much of it. */
import { add, applyTransform, multiply, scale, turn, type Mat3, type Transform, type Vec3 } from '../transform.ts';
import type { Intervals, Solid } from './solid.ts';

/** Distance between the lines that are tried, LDU. An overlap narrower than this both ways can slip through. */
const SPACING = 1;
/** Off the round numbers parts are drawn on, so that lines do not run along faces and edges. */
export const OFFSET = [0.4871, 0.5237, 0.5113] as const;

/** A solid with its own grid of lines, each cast once: most parts are used, and compared, many times. */
export class Shape {
  readonly solid: Solid;
  readonly #lines: [Map<number, Intervals>, Map<number, Intervals>, Map<number, Intervals>] = [new Map(), new Map(), new Map()];

  constructor(solid: Solid) {
    this.solid = solid;
  }

  /** The inside along grid line (i, j) of an axis; i and j count along the two axes after it. */
  line(axis: Axis, i: number, j: number): Intervals {
    const key = i * 0x10_0000 + j;
    let found = this.#lines[axis].get(key);
    if (!found) this.#lines[axis].set(key, (found = this.solid.inside(gridPoint(axis, i, j, 0), UNITS[axis])));
    return found;
  }
}

type Axis = 0 | 1 | 2;
export const AXES = [0, 1, 2] as const;
export const UNITS: readonly [Vec3, Vec3, Vec3] = [
  [1, 0, 0],
  [0, 1, 0],
  [0, 0, 1],
];

export function gridPoint(axis: Axis, i: number, j: number, along: number): Vec3 {
  const p: [number, number, number] = [0, 0, 0];
  const [u, v] = [((axis + 1) % 3) as Axis, ((axis + 2) % 3) as Axis];
  p[axis] = along;
  p[u] = (i + OFFSET[u]) * SPACING;
  p[v] = (j + OFFSET[v]) * SPACING;
  return p;
}

export interface Overlap {
  /** Twice the distance from the deepest point found to the nearest face of either part, LDU. */
  readonly thickness: number;
  /** That point, in the frame of the first part. */
  readonly at: Vec3;
  /** The box around all points found, in the frame of the first part. */
  readonly min: Vec3;
  readonly max: Vec3;
  /**
   * True when lines in different directions disagree about every such point: a shape has faces
   * missing there, and what looks shared may be empty.
   */
  readonly doubtful: boolean;
}

export function inverse(t: Transform): Transform {
  const m = t.rotation;
  const rotation: Mat3 = [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
  return { rotation, position: scale(turn(rotation, t.position), -1) };
}

/** Bounds of a box after placing it. */
export function placedBounds(min: Vec3, max: Vec3, t: Transform): { min: Vec3; max: Vec3 } {
  const m = t.rotation;
  const lo: [number, number, number] = [...t.position];
  const hi: [number, number, number] = [...t.position];
  for (const row of AXES) {
    for (const k of AXES) {
      const e = m[row * 3 + k]!;
      lo[row] += e > 0 ? e * min[k] : e * max[k];
      hi[row] += e > 0 ? e * max[k] : e * min[k];
    }
  }
  return { min: lo, max: hi };
}

/** Where `b` is, seen from `a`. */
export function relative(a: Transform, b: Transform): Transform {
  const toA = inverse(a);
  return { position: add(turn(toA.rotation, b.position), toA.position), rotation: snap(multiply(toA.rotation, b.rotation)) };
}

/**
 * The space two parts share, when it is thicker than `tolerance` somewhere; undefined otherwise.
 * `placed` is where `b` is in the frame of `a`; the answer is in that frame too. With `first`, the
 * first point that proves an overlap ends the search: enough to know whether there is one.
 */
export function findOverlap(a: Shape, b: Shape, placed: Transform, tolerance: number, first = false): Overlap | undefined {
  const toB = inverse(placed);
  const [solidA, solidB] = [a.solid, b.solid];
  const box = placedBounds(solidB.min, solidB.max, placed);
  const min = AXES.map((k) => Math.max(solidA.min[k], box.min[k])) as unknown as Vec3;
  const max = AXES.map((k) => Math.min(solidA.max[k], box.max[k])) as unknown as Vec3;
  if (AXES.some((k) => max[k] - min[k] <= tolerance)) return undefined;

  const sure = new Deepest();
  const doubtful = new Deepest();
  const tryPoint = (p: Vec3, axis: Axis): void => {
    const q = applyTransform(toB, p);
    const thickness = 2 * Math.min(solidA.distance(p, FAR), solidB.distance(q, FAR));
    if (thickness <= tolerance) return;
    // One line can be misled by a face that is missing; the other two directions have to agree.
    const agreed = AXES.every(
      (k) =>
        k === axis ||
        (contains(solidA.inside(p, UNITS[k]), 0) && contains(solidB.inside(q, turn(toB.rotation, UNITS[k])), 0)),
    );
    (agreed ? sure : doubtful).add(p, thickness);
  };

  for (const axis of AXES) {
    const [u, v] = [((axis + 1) % 3) as Axis, ((axis + 2) % 3) as Axis];
    const direction = turn(toB.rotation, UNITS[axis]);
    const [i0, i1] = [Math.ceil(min[u] / SPACING - OFFSET[u]), Math.floor(max[u] / SPACING - OFFSET[u])];
    const [j0, j1] = [Math.ceil(min[v] / SPACING - OFFSET[v]), Math.floor(max[v] / SPACING - OFFSET[v])];
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const inA = a.line(axis, i, j);
        if (!meets(inA, min[axis], max[axis], tolerance)) continue;
        const inB = solidB.inside(applyTransform(toB, gridPoint(axis, i, j, 0)), direction);
        forEachShared(inA, inB, tolerance, (from, to) => {
          const tries = Math.max(1, Math.round((to - from) / 6));
          for (let n = 0; n < tries && !(first && sure.found); n++) {
            tryPoint(gridPoint(axis, i, j, from + ((n + 0.5) * (to - from)) / tries), axis);
          }
        });
        if (first && sure.found) return sure.result(false);
      }
    }
  }
  return sure.result(false) ?? (doubtful.isBroad() ? doubtful.result(true) : undefined);
}

/** Overlaps thicker than twice this are all reported as that thick. */
const FAR = 50;

class Deepest {
  #thickness = 0;
  #at: Vec3 = [0, 0, 0];
  readonly #min: [number, number, number] = [Infinity, Infinity, Infinity];
  readonly #max: [number, number, number] = [-Infinity, -Infinity, -Infinity];

  get found(): boolean {
    return this.#thickness > 0;
  }

  add(p: Vec3, thickness: number): void {
    for (const k of AXES) {
      this.#min[k] = Math.min(this.#min[k], p[k]);
      this.#max[k] = Math.max(this.#max[k], p[k]);
    }
    if (thickness > this.#thickness) [this.#thickness, this.#at] = [thickness, p];
  }

  /** At least 2 LDU across two ways. Less is a line that went astray at an edge, not a missing face. */
  isBroad(): boolean {
    return AXES.filter((k) => this.#max[k] - this.#min[k] >= 2).length >= 2;
  }

  result(doubtful: boolean): Overlap | undefined {
    if (!this.found) return undefined;
    return { thickness: this.#thickness, at: this.#at, min: this.#min, max: this.#max, doubtful };
  }
}

export function contains(intervals: Intervals, s: number): boolean {
  for (let i = 0; i < intervals.length; i += 2) if (intervals[i]! <= s && s <= intervals[i + 1]!) return true;
  return false;
}

function meets(intervals: Intervals, from: number, to: number, atLeast: number): boolean {
  for (let i = 0; i < intervals.length; i += 2) {
    if (Math.min(intervals[i + 1]!, to) - Math.max(intervals[i]!, from) > atLeast) return true;
  }
  return false;
}

function forEachShared(a: Intervals, b: Intervals, atLeast: number, visit: (from: number, to: number) => void): void {
  for (let i = 0, j = 0; i < a.length && j < b.length; ) {
    const from = Math.max(a[i]!, b[j]!);
    const to = Math.min(a[i + 1]!, b[j + 1]!);
    if (to - from > atLeast) visit(from, to);
    if (a[i + 1]! < b[j + 1]!) i += 2;
    else j += 2;
  }
}

/** Removes rounding noise, so that parts at right angles stay exactly so. */
function snap(m: Mat3): Mat3 {
  return m.map((e) => (Math.abs(e) < 1e-6 ? 0 : Math.abs(Math.abs(e) - 1) < 1e-9 ? Math.sign(e) : e)) as unknown as Mat3;
}
