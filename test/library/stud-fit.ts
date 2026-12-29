/**
 * Where a stud could be held under a part, found from the part's surface alone. It knows nothing of
 * connection data, so the two can be checked against each other.
 */
import type { PartGeometry } from '../../src/ldraw/geometry.ts';

type Point = readonly [x: number, z: number, height: number];
export interface Place {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

const STUD = 6;
const TALL = 4;
/** Studs are drawn slightly too wide for some holes. */
const FREE = 5.4;
/** Surfaces this near to a stud's side touch it. */
const TOUCH = 6.6;
const REACH = 9;
const STEP = 10;

export class Underside {
  readonly #columns = new Map<string, Point[][]>();
  readonly #geometry: PartGeometry;

  constructor(geometry: PartGeometry) {
    this.#geometry = geometry;
    const { triangles, bounds } = geometry;
    for (let i = 0; i < triangles.length; i += 9) {
      const p = [0, 3, 6].map((k): Point => [triangles[i + k]!, triangles[i + k + 2]!, -triangles[i + k + 1]!]);
      const range = (axis: 0 | 1, from: number, to: number): number[] => {
        const v = p.map((q) => q[axis]);
        const lo = Math.max(Math.ceil(from / STEP), Math.ceil((Math.min(...v) - REACH) / STEP));
        const hi = Math.min(Math.floor(to / STEP), Math.floor((Math.max(...v) + REACH) / STEP));
        return Array.from({ length: Math.max(0, hi - lo + 1) }, (_, n) => (lo + n) * STEP);
      };
      for (const x of range(0, bounds.min[0], bounds.max[0])) {
        for (const z of range(1, bounds.min[2], bounds.max[2])) {
          const key = `${x} ${z}`;
          let column = this.#columns.get(key);
          if (!column) this.#columns.set(key, (column = []));
          column.push(p.map(([a, b, h]): Point => [a - x, b - z, h]));
        }
      }
    }
  }

  /**
   * How a stud that enters at (x, y, z) from below fits: the free radius, and the widest angle, in
   * degrees, without a surface that touches its side. 360 when nothing touches it.
   */
  fit({ x, y, z }: Place): { free: number; gap: number } {
    const column = this.#columns.get(`${x} ${z}`) ?? this.#around(x, z);
    let free = Infinity;
    const angles: number[] = [];
    for (const triangle of column) {
      if (triangle.every((p) => p[2] < -y - 3.5) || triangle.every((p) => p[2] > -y + TALL)) continue;
      const inside = between(triangle, -y - 3.5, -y + TALL - 0.3);
      if (inside.length > 1) free = Math.min(free, nearest(inside).distance);
      const beside = between(triangle, -y + 0.4, -y + TALL - 0.4);
      if (beside.length < 2) continue;
      const { distance, angle } = nearest(beside);
      if (distance <= FREE - 0.1 || distance >= TOUCH) continue;
      const [nx, nz, n] = normal(triangle);
      if (!this.#geometry.windingKnown || (nx * Math.cos(angle) + nz * Math.sin(angle)) / n < -0.2) angles.push(angle);
    }
    angles.sort((a, b) => a - b);
    let gap = angles.length ? 0 : 2 * Math.PI;
    angles.forEach((a, i) => (gap = Math.max(gap, (angles[i + 1] ?? angles[0]! + 2 * Math.PI) - a)));
    return { free, gap: (gap * 180) / Math.PI };
  }

  /** The lowest place in every column, 10 LDU apart, where a stud is held from at least two sides. */
  held(): Place[] {
    const out: Place[] = [];
    for (const [key, column] of this.#columns) {
      const [x, z] = key.split(' ').map(Number) as [number, number];
      const levels = new Set(column.flatMap((t) => t.map(([, , h]) => Math.round(h * 10) / 10)));
      const y = [...levels]
        .sort((a, b) => a - b)
        .map((h) => -h)
        .find((y) => {
          // Quick to see for most: something is in the way.
          if (column.some((t) => t.some(([a, b, h]) => a * a + b * b < 25 && h > -y - 3 && h < -y + 3))) return false;
          const { free, gap } = this.fit({ x, y, z });
          return free > FREE && gap <= 185;
        });
      if (y !== undefined) out.push({ x, y: y + 0, z });
    }
    return out;
  }

  #around(x: number, z: number): Point[][] {
    const t = this.#geometry.triangles;
    const out: Point[][] = [];
    for (let i = 0; i < t.length; i += 9) {
      const p = [0, 3, 6].map((k): Point => [t[i + k]! - x, t[i + k + 2]! - z, -t[i + k + 1]!]);
      const far = (axis: 0 | 1): boolean => p.every((q) => q[axis] > REACH) || p.every((q) => q[axis] < -REACH);
      if (!far(0) && !far(1)) out.push(p);
    }
    return out;
  }
}

/** The part of a flat shape between two heights. */
function between(points: readonly Point[], low: number, high: number): Point[] {
  return cut(cut(points, low, 1), high, -1);
}

function cut(points: readonly Point[], height: number, side: 1 | -1): Point[] {
  return points.flatMap((a, i) => {
    const b = points[(i + 1) % points.length]!;
    const [da, db] = [(a[2] - height) * side, (b[2] - height) * side];
    const out = da >= 0 ? [a] : [];
    if (da * db < 0) {
      const k = da / (da - db);
      out.push([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1]), height]);
    }
    return out;
  });
}

/** From the stud's middle line to a flat shape seen from above. */
function nearest(points: readonly Point[]): { distance: number; angle: number } {
  let best = { distance: Infinity, angle: 0 };
  const turns: number[] = [];
  let area = 0;
  points.forEach((a, i) => {
    const b = points[(i + 1) % points.length]!;
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const size = dx * dx + dz * dz;
    const k = size < 1e-12 ? 0 : Math.max(0, Math.min(1, -(a[0] * dx + a[1] * dz) / size));
    const [x, z] = [a[0] + k * dx, a[1] + k * dz];
    const distance = Math.hypot(x, z);
    if (distance < best.distance) best = { distance, angle: Math.atan2(z, x) };
    const cross = a[0] * b[1] - a[1] * b[0];
    area += cross;
    if (Math.abs(cross) > 1e-9) turns.push(Math.sign(cross));
  });
  const around = turns.length > 0 && turns.every((t) => t === turns[0]) && Math.abs(area) > 1e-6;
  return around ? { distance: 0, angle: 0 } : best;
}

function normal(points: readonly Point[]): [x: number, z: number, length: number] {
  const [a, b, c] = points as [Point, Point, Point];
  const [u, v] = [b, c].map((p) => [p[0] - a[0], p[1] - a[1], p[2] - a[2]]) as [number[], number[]];
  // Its axes are x, z and up: a right-handed frame, so the winding keeps its meaning.
  const n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!];
  return [n[0]!, n[1]!, Math.hypot(...n) || 1];
}

export const STUD_SIZE = { radius: STUD, length: TALL } as const;
