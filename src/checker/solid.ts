/**
 * A part as a solid body: which stretches of a line lie inside it, and how far a point is from its
 * surface. LDraw meshes are drawn to be looked at: a stud has no bottom, faces run through the
 * inside of other shapes. So the inside is not found by counting crossings but from which way the
 * faces look, a rule that such leftovers do not upset. How it is used: docs/checker.md.
 */
import type { PartGeometry } from '../ldraw/geometry.ts';
import type { Vec3 } from '../transform.ts';

/** Alternating start and end along a line, in LDU from the line's origin, ascending. */
export type Intervals = readonly number[];

const LEAF = 4;
/** Gaps between two faces on the same spot, from rounding in the files. */
const SAME_SPOT = 1e-3;

export class Solid {
  readonly min: Vec3;
  readonly max: Vec3;
  /** Triangles in tree order, 9 numbers each. */
  readonly #t: Float64Array;
  /** Six numbers per node: min, then max. */
  readonly #boxes: Float64Array;
  /** Per node: for a leaf, its first triangle and the count; for the rest, the second child and 0. */
  readonly #first: Int32Array;
  readonly #count: Int32Array;
  readonly #hits: { s: number; enters: boolean }[] = [];
  readonly #stack = new Int32Array(128);

  constructor({ triangles, bounds }: Pick<PartGeometry, 'triangles' | 'bounds'>) {
    this.min = bounds.min;
    this.max = bounds.max;
    const n = triangles.length / 9;
    const order = Int32Array.from({ length: n }, (_, i) => i);
    const middle = new Float64Array(n * 3);
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) {
        middle[i * 3 + k] = (triangles[i * 9 + k]! + triangles[i * 9 + 3 + k]! + triangles[i * 9 + 6 + k]!) / 3;
      }
    }
    const boxes: number[] = [];
    const first: number[] = [];
    const count: number[] = [];
    const build = (from: number, to: number): void => {
      const node = first.length;
      const lo = [Infinity, Infinity, Infinity];
      const hi = [-Infinity, -Infinity, -Infinity];
      for (let i = from; i < to; i++) {
        for (let j = 0; j < 9; j++) {
          const v = triangles[order[i]! * 9 + j]!;
          if (v < lo[j % 3]!) lo[j % 3] = v;
          if (v > hi[j % 3]!) hi[j % 3] = v;
        }
      }
      boxes.push(...lo, ...hi);
      first.push(from);
      count.push(to - from);
      if (to - from <= LEAF) return;
      const size = [0, 1, 2].map((k) => hi[k]! - lo[k]!);
      const axis = size.indexOf(Math.max(...size));
      order.subarray(from, to).sort((a, b) => middle[a * 3 + axis]! - middle[b * 3 + axis]!);
      const half = (from + to) >> 1;
      count[node] = 0;
      build(from, half);
      first[node] = first.length;
      build(half, to);
    };
    if (n > 0) build(0, n);
    this.#boxes = Float64Array.from(boxes);
    this.#first = Int32Array.from(first);
    this.#count = Int32Array.from(count);
    this.#t = new Float64Array(n * 9);
    order.forEach((from, to) => this.#t.set(triangles.subarray(from * 9, from * 9 + 9), to * 9));
  }

  /**
   * The parts of the line through `o` along the unit vector `d` that are inside the solid. Between
   * two faces is inside, unless the line left through the first and enters through the second.
   */
  inside(o: Vec3, d: Vec3): Intervals {
    const hits = this.#hits;
    hits.length = 0;
    this.#cast(o, d);
    if (hits.length < 2) return [];
    // A line that brushes an edge goes in and out on one spot; "in" has to come first there.
    hits.sort((a, b) => (Math.abs(a.s - b.s) > SAME_SPOT ? a.s - b.s : Number(b.enters) - Number(a.enters)));
    const out: number[] = [];
    for (let i = 1; i < hits.length; i++) {
      const [a, b] = [hits[i - 1]!, hits[i]!];
      if (!a.enters && b.enters && b.s - a.s > SAME_SPOT) continue;
      if (out.length > 0 && out[out.length - 1] === a.s) out[out.length - 1] = b.s;
      else out.push(a.s, b.s);
    }
    return out;
  }

  #cast(o: Vec3, d: Vec3): void {
    if (this.#first.length === 0) return;
    const [ox, oy, oz] = o;
    const [dx, dy, dz] = d;
    const [ix, iy, iz] = [1 / dx, 1 / dy, 1 / dz];
    const boxes = this.#boxes;
    const t = this.#t;
    const stack = this.#stack;
    let top = 0;
    stack[top++] = 0;
    while (top > 0) {
      const node = stack[--top]!;
      const b = node * 6;
      let near = -Infinity;
      let far = Infinity;
      if (dx !== 0) {
        const [p, q] = [(boxes[b]! - ox) * ix, (boxes[b + 3]! - ox) * ix];
        near = Math.min(p, q);
        far = Math.max(p, q);
      } else if (ox < boxes[b]! || ox > boxes[b + 3]!) continue;
      if (dy !== 0) {
        const [p, q] = [(boxes[b + 1]! - oy) * iy, (boxes[b + 4]! - oy) * iy];
        near = Math.max(near, Math.min(p, q));
        far = Math.min(far, Math.max(p, q));
      } else if (oy < boxes[b + 1]! || oy > boxes[b + 4]!) continue;
      if (dz !== 0) {
        const [p, q] = [(boxes[b + 2]! - oz) * iz, (boxes[b + 5]! - oz) * iz];
        near = Math.max(near, Math.min(p, q));
        far = Math.min(far, Math.max(p, q));
      } else if (oz < boxes[b + 2]! || oz > boxes[b + 5]!) continue;
      if (near > far + 1e-9) continue;
      const count = this.#count[node]!;
      if (count === 0) {
        stack[top++] = this.#first[node]!;
        stack[top++] = node + 1;
        continue;
      }
      for (let i = this.#first[node]! * 9, end = i + count * 9; i < end; i += 9) {
        // Moller-Trumbore, a hair generous at the edges: a face hit twice does no harm, one missed does.
        const [ax, ay, az] = [t[i]!, t[i + 1]!, t[i + 2]!];
        const [ux, uy, uz] = [t[i + 3]! - ax, t[i + 4]! - ay, t[i + 5]! - az];
        const [vx, vy, vz] = [t[i + 6]! - ax, t[i + 7]! - ay, t[i + 8]! - az];
        const [px, py, pz] = [dy * vz - dz * vy, dz * vx - dx * vz, dx * vy - dy * vx];
        const det = ux * px + uy * py + uz * pz;
        if (Math.abs(det) < 1e-9) continue;
        const [wx, wy, wz] = [ox - ax, oy - ay, oz - az];
        const u = (wx * px + wy * py + wz * pz) / det;
        if (u < -1e-9 || u > 1 + 1e-9) continue;
        const [qx, qy, qz] = [wy * uz - wz * uy, wz * ux - wx * uz, wx * uy - wy * ux];
        const v = (dx * qx + dy * qy + dz * qz) / det;
        if (v < -1e-9 || u + v > 1 + 1e-9) continue;
        // Counter-clockwise from outside: the determinant is positive when the line goes in.
        this.#hits.push({ s: (vx * qx + vy * qy + vz * qz) / det, enters: det > 0 });
      }
    }
  }

  /** Distance from `p` to the nearest face, or `limit` when nothing is nearer than that. */
  distance(p: Vec3, limit: number): number {
    if (this.#first.length === 0) return limit;
    let best = limit * limit;
    const stack = this.#stack;
    let top = 0;
    stack[top++] = 0;
    while (top > 0) {
      const node = stack[--top]!;
      if (this.#boxDistance(node, p) >= best) continue;
      const count = this.#count[node]!;
      if (count === 0) {
        const [a, b] = [node + 1, this.#first[node]!];
        const nearer = this.#boxDistance(a, p) <= this.#boxDistance(b, p);
        stack[top++] = nearer ? b : a;
        stack[top++] = nearer ? a : b;
        continue;
      }
      for (let i = this.#first[node]!, end = i + count; i < end; i++) {
        best = Math.min(best, pointTriangle(p, this.#t, i * 9));
      }
    }
    return Math.sqrt(best);
  }

  #boxDistance(node: number, p: Vec3): number {
    let sum = 0;
    for (let k = 0; k < 3; k++) {
      const d = Math.max(this.#boxes[node * 6 + k]! - p[k]!, 0, p[k]! - this.#boxes[node * 6 + 3 + k]!);
      sum += d * d;
    }
    return sum;
  }
}

/** Squared distance from a point to the triangle at `i` (Ericson, Real-Time Collision Detection, 5.1.5). */
function pointTriangle(p: Vec3, t: Float64Array, i: number): number {
  const [ax, ay, az] = [t[i]!, t[i + 1]!, t[i + 2]!];
  const [abx, aby, abz] = [t[i + 3]! - ax, t[i + 4]! - ay, t[i + 5]! - az];
  const [acx, acy, acz] = [t[i + 6]! - ax, t[i + 7]! - ay, t[i + 8]! - az];
  const [apx, apy, apz] = [p[0] - ax, p[1] - ay, p[2] - az];
  const off = (v: number, w: number): number => {
    const [x, y, z] = [apx - v * abx - w * acx, apy - v * aby - w * acy, apz - v * abz - w * acz];
    return x * x + y * y + z * z;
  };
  const d1 = abx * apx + aby * apy + abz * apz;
  const d2 = acx * apx + acy * apy + acz * apz;
  if (d1 <= 0 && d2 <= 0) return off(0, 0);
  const abab = abx * abx + aby * aby + abz * abz;
  const abac = abx * acx + aby * acy + abz * acz;
  const acac = acx * acx + acy * acy + acz * acz;
  const d3 = d1 - abab;
  const d4 = d2 - abac;
  if (d3 >= 0 && d4 <= d3) return off(1, 0);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return off(d1 / (d1 - d3), 0);
  const d5 = d1 - abac;
  const d6 = d2 - acac;
  if (d6 >= 0 && d5 <= d6) return off(0, 1);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return off(0, d2 / (d2 - d6));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / (d4 - d3 + (d5 - d6));
    return off(1 - w, w);
  }
  const sum = va + vb + vc;
  return sum === 0 ? off(0, 0) : off(vb / sum, vc / sum);
}
