/** Whether one part can leave past another in a straight line. */
import { add, applyTransform, dot, scale, turn, type Transform, type Vec3 } from '../transform.ts';
import { inverse, type Shape } from './overlap.ts';
import type { Intervals, Solid } from './solid.ts';
import { across } from './statics.ts';

/** Distance between the lines that are tried, LDU. Walls and studs are wider. */
const SPACING = 2;

/**
 * Whether `b`, at `placed` in the frame of `a`, is in the way when `a` leaves along `way`. Lines
 * run along the way: `a` sweeps over everything beyond it on its lines, so there is no need to try
 * places on the path. Brushing past by up to `tolerance` is allowed. `distance`: how far it goes.
 */
export function isInTheWay(a: Shape, b: Shape, placed: Transform, way: Vec3, tolerance: number, distance = Infinity): boolean {
  const toB = inverse(placed);
  const [solidA, solidB] = [a.solid, b.solid];
  const reach = (direction: Vec3): { a: [number, number]; b: [number, number] } => ({
    a: extent(solidA, direction, 0),
    b: extent(solidB, turn(toB.rotation, direction), dot(placed.position, direction)),
  });
  const ahead = reach(way);
  if (ahead.b[1] <= ahead.a[0] + tolerance || ahead.b[0] - ahead.a[1] >= distance) return false;
  const [u, v] = across(way);
  const [ru, rv] = [reach(u), reach(v)];
  const [u0, u1] = [Math.max(ru.a[0], ru.b[0]), Math.min(ru.a[1], ru.b[1])];
  const [v0, v1] = [Math.max(rv.a[0], rv.b[0]), Math.min(rv.a[1], rv.b[1])];
  if (u1 - u0 <= tolerance || v1 - v0 <= tolerance) return false;

  const wayInB = turn(toB.rotation, way);
  const lines = (from: number, to: number): number[] => {
    const n = Math.max(2, Math.ceil((to - from) / SPACING));
    // Off the middle and off the edges, where faces of many parts lie.
    return Array.from({ length: n }, (_, i) => from + ((i + 0.487) * (to - from)) / n);
  };
  const vs = lines(v0, v1);
  for (const x of lines(u0, u1)) {
    for (const y of vs) {
      const o = add(scale(u, x), scale(v, y));
      const inA = solidA.inside(o, way);
      if (inA.length === 0) continue;
      const q = applyTransform(toB, o);
      const inB = solidB.inside(q, wayInB);
      for (let j = 0; j < inB.length; j += 2) {
        const middleB = (inB[j]! + inB[j + 1]!) / 2;
        for (let i = 0; i < inA.length; i += 2) {
          if (middleB <= (inA[i]! + inA[i + 1]!) / 2 || inB[j]! - inA[i + 1]! >= distance) continue;
          if (isThick(solidA, o, way, inA, i, tolerance) && isThick(solidB, q, wayInB, inB, j, tolerance)) return true;
        }
      }
    }
  }
  return false;
}

/** Whether a line goes through more than the skin of a body somewhere on a stretch. */
function isThick(solid: Solid, o: Vec3, way: Vec3, inside: Intervals, i: number, tolerance: number): boolean {
  const [from, to] = [inside[i]!, inside[i + 1]!];
  return [0.5, 0.25, 0.75].some((t) => 2 * solid.distance(add(o, scale(way, from + t * (to - from))), tolerance) > tolerance);
}

/** How far a body reaches along a direction, both ways. */
function extent({ min, max }: Solid, d: Vec3, shift: number): [number, number] {
  let [lo, hi] = [shift, shift];
  for (const k of [0, 1, 2] as const) {
    lo += Math.min(d[k] * min[k], d[k] * max[k]);
    hi += Math.max(d[k] * min[k], d[k] * max[k]);
  }
  return [lo, hi];
}
