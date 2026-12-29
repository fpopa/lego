/**
 * Whether bodies that press on and grip each other can stay at rest. Knows nothing about bricks:
 * what presses where, and how hard it may, comes from stability.ts. The method: docs/checker.md.
 */
import { add, dot, length, scale, type Vec3 } from '../transform.ts';
import type { Solver } from './solver.ts';

export interface Body {
  /** Millinewton, pulling along +y. */
  readonly weight: number;
  /** Center of gravity, LDU. */
  readonly center: Vec3;
}

/** The table, or the hand that holds a model: it takes any force. */
export const GROUND = -1;

/** A force that may act between two bodies: on `b` along `way`, and on `a` the other way. */
export interface Force {
  readonly a: number;
  readonly b: number;
  readonly at: Vec3;
  /** Length 1. */
  readonly way: Vec3;
  /** Millinewton. */
  readonly min: number;
  readonly max: number;
}

/** How a body starts to move when it is let go. No unit: only the directions and which ones are 0 mean something. */
export interface Motion {
  readonly move: Vec3;
  readonly spin: Vec3;
}

export interface Statics {
  readonly holds: boolean;
  /** Of every body; all zero when it holds. */
  readonly motions: readonly Motion[];
}

/** Torques are counted per this many LDU, so that they are about as large as the forces. */
const LEVER = 10;
/** Millinewton that may be missing: far less than the lightest piece weighs. */
const NOTHING = 1e-3;
const STILL: Motion = { move: [0, 0, 0], spin: [0, 0, 0] };

/**
 * Looks for forces within their limits that balance every body, in force and in torque. Extra
 * forces from nowhere are allowed at a cost, and the cheapest set is found: when it is empty the
 * bodies hold. When not, the prices of the balance equations are the motion of the collapse (the
 * dual of the static problem is the kinematic one).
 */
export function balance(bodies: readonly Body[], forces: readonly Force[], solve: Solver): Statics {
  const rows = bodies.length * 6;
  const columns = forces.length + 2 * rows;
  const cost = new Float64Array(columns).fill(1, forces.length);
  const lower = new Float64Array(columns);
  const upper = new Float64Array(columns).fill(Infinity);
  const target = new Float64Array(rows);
  const starts = new Int32Array(columns + 1);
  const at: number[] = [];
  const values: number[] = [];
  const put = (row: number, value: number): void => {
    if (Math.abs(value) < 1e-9) return;
    at.push(row);
    values.push(value);
  };

  bodies.forEach((body, i) => (target[i * 6 + 1] = -body.weight));
  forces.forEach((f, j) => {
    lower[j] = f.min;
    upper[j] = f.max;
    for (const [body, sign] of [[f.a, -1], [f.b, 1]] as const) {
      if (body === GROUND) continue;
      const torque = cross(add(f.at, scale(bodies[body]!.center, -1)), f.way);
      for (const k of [0, 1, 2] as const) put(body * 6 + k, sign * f.way[k]);
      for (const k of [0, 1, 2] as const) put(body * 6 + 3 + k, (sign * torque[k]) / LEVER);
    }
    starts[j + 1] = at.length;
  });
  for (let r = 0; r < rows; r++) {
    for (const [n, sign] of [[0, 1], [1, -1]] as const) {
      put(r, sign);
      starts[forces.length + 2 * r + n + 1] = at.length;
    }
  }

  const found = solve({ cost, lower, upper, target, starts, rows: Int32Array.from(at), values: Float64Array.from(values) });
  if (found.cost <= NOTHING) return { holds: true, motions: bodies.map(() => STILL) };
  const price = (r: number): number => -found.prices[r]!;
  return {
    holds: false,
    motions: bodies.map((_, i) => ({
      move: [price(i * 6), price(i * 6 + 1), price(i * 6 + 2)],
      spin: [price(i * 6 + 3) / LEVER, price(i * 6 + 4) / LEVER, price(i * 6 + 5) / LEVER],
    })),
  };
}

/** Which way a point of a moving body goes. */
export function velocity(body: Body, motion: Motion, at: Vec3): Vec3 {
  return add(motion.move, cross(motion.spin, add(at, scale(body.center, -1))));
}

export function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/** Two directions at right angles to `axis` and to each other. */
export function across(axis: Vec3): readonly [Vec3, Vec3] {
  const least = [0, 1, 2].reduce((p, k) => (Math.abs(axis[k]!) < Math.abs(axis[p]!) - 1e-6 ? k : p), 0);
  const unit = [0, 1, 2].map((k) => (k === least ? 1 : 0)) as unknown as Vec3;
  const u = add(unit, scale(axis, -dot(unit, axis)));
  const first = scale(u, 1 / length(u));
  return [first, cross(axis, first)];
}
