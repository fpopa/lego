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
  /** Most often the others do without it. Only for speed: nothing is said to fall without it. */
  readonly extra?: boolean;
}

/** The least and the most a force may be, in millinewton. */
export type Range = readonly [min: number, max: number];

/** How a body starts to move when it is let go. No unit: only the directions and which ones are 0 mean something. */
export interface Motion {
  readonly move: Vec3;
  readonly spin: Vec3;
}

export interface Balance {
  readonly holds: boolean;
  /** What each force is, as far as they balance: a start for a similar question. */
  readonly forces: Float64Array;
  /** Of every body; all zero when it holds. */
  readonly motions: readonly Motion[];
  /** When it does not hold: the same motion as numbers by row, which proves it. */
  readonly prices?: Float64Array;
}

/** An earlier answer to go on from. */
export type Start = Pick<Balance, 'holds' | 'forces' | 'prices'>;

/** Torques are counted per this many LDU, so that they are about as large as the forces. */
const LEVER = 10;
/** Millinewton that may be missing in all: a hundredth of what the lightest pieces weigh. */
const NOTHING = 1e-2;
/**
 * Millinewton: 10 kg. No forces above it are looked for, since without a limit the solver's numbers
 * grow until nothing is left of their precision.
 */
const HUGE = 1e5;
/** Of a price: what a motion may go against a force without limit. */
const ROUNDING = 1e-6;
/** How far around a change is looked at again, counted in joints, before all bodies are. */
const WIDTHS = [1, 2, 4];
/** Up to so many unbalanced bodies it is quick to try whether they fall. */
const FEW_FALL = 40;
/** So much of what is missing has to be proved before a motion is believed to be how it falls, and not only that it does. */
const NEARLY = 0.99;
const STILL: Motion = { move: [0, 0, 0], spin: [0, 0, 0] };

interface Limits {
  readonly lower: Float64Array;
  readonly upper: Float64Array;
  /** What the forces on each body have to add up to: 6 rows a body, 3 of force and 3 of torque. */
  readonly target: Float64Array;
}

interface Unbalanced {
  readonly forces: Float64Array;
  /** Millinewton in all. */
  readonly missing: number;
  /** The bodies where it is missing, with what is between them and the ground. */
  readonly near: ReadonlySet<number>;
  /** These, with what stands on the bodies where it is missing or hangs from them: that would come down too. */
  readonly falling: ReadonlySet<number>;
}

interface Found {
  readonly forces: Float64Array;
  /** By row; 0 for the bodies that were not looked at. */
  readonly prices: Float64Array;
}

/** Bodies with the forces that may act between them. */
export class Statics {
  readonly #bodies: readonly Body[];
  readonly #forces: readonly Force[];
  readonly #solve: Solver;
  readonly #few: number;
  /** By force: 6 numbers for what it does to `b`, then 6 for `a`. */
  readonly #effects: Float64Array;
  /** By body: the forces on it. */
  readonly #on: readonly (readonly number[])[];

  /** `few`: up to so many bodies, all of them are looked at right away. */
  constructor(bodies: readonly Body[], forces: readonly Force[], solve: Solver, few = 40) {
    this.#few = few;
    this.#bodies = bodies;
    this.#forces = forces;
    this.#solve = solve;
    this.#effects = new Float64Array(forces.length * 12);
    const on: number[][] = bodies.map(() => []);
    forces.forEach((f, j) => {
      [f.b, f.a].forEach((body, side) => {
        if (body === GROUND) return;
        on[body]!.push(j);
        const sign = side === 0 ? 1 : -1;
        const torque = cross(add(f.at, scale(bodies[body]!.center, -1)), f.way);
        for (const k of [0, 1, 2] as const) {
          this.#effects[j * 12 + side * 6 + k] = sign * f.way[k];
          this.#effects[j * 12 + side * 6 + 3 + k] = (sign * torque[k]) / LEVER;
        }
      });
    });
    this.#on = on;
  }

  /**
   * Looks for forces within their limits that balance every body, in force and in torque. Extra
   * forces from nowhere are allowed at a cost, and the cheapest set is found: when it is empty the
   * bodies hold. When not, the prices of the balance equations are the motion of the collapse (the
   * dual of the static problem is the kinematic one). A body that is away has no weight, and
   * `limits` has to keep its forces at 0.
   *
   * `starts`: answers for nearly the same bodies, or for smaller limits. Of the nearest one, only
   * what is around the difference is worked out again, and everything only if that does not decide it.
   *
   * The solver is not taken at its word: either answer is proved here from its numbers, over all
   * bodies. Undefined when neither can be.
   */
  balance(isHere: (body: number) => boolean, limits: (force: number) => Range, starts: readonly Start[] = []): Balance | undefined {
    const lower = new Float64Array(this.#forces.length);
    const upper = new Float64Array(this.#forces.length);
    const target = new Float64Array(this.#bodies.length * 6);
    this.#forces.forEach((_, j) => ([lower[j], upper[j]] = limits(j)));
    this.#bodies.forEach((body, i) => (target[i * 6 + 1] = isHere(i) ? -body.weight : 0));
    const all: Limits = { lower, upper, target };
    const here = this.#bodies.map((_, i) => i).filter(isHere);
    const nothing = new Float64Array(this.#forces.length);
    if (here.length > this.#few) {
      const nearest = starts
        .map((start) => ({ ...start, forces: start.forces.map((f, j) => Math.max(lower[j]!, Math.min(upper[j]!, f))) }))
        .reduce<Start | undefined>((p, q) => (p && this.#missing(all, p.forces) <= this.#missing(all, q.forces) ? p : q), undefined);
      const near = nearest && this.#goOn(all, here, nearest.forces, { extra: false, falls: !nearest.holds, before: nearest.prices });
      if (near) return near;
      const most = this.#solveFor(all, new Set(here), nothing, 'as it is', (j) => !this.#forces[j]!.extra);
      const settled = most && this.#goOn(all, here, most.forces, { extra: true, falls: true });
      if (settled) return settled;
    }
    const found = this.#solveFor(all, new Set(here), nothing, 'as it is', () => true);
    return found && this.#judge(all, here, found);
  }

  /**
   * Works out again only what is around the bodies that these forces leave unbalanced. Undefined when that does not
   * decide it. `falls`: some of them most likely do fall, so that is looked at first. `before`: how they fell the last
   * time, which often proves it again.
   */
  #goOn(all: Limits, here: readonly number[], forces: Float64Array, { extra, falls, before }: { extra: boolean; falls: boolean; before?: Float64Array | undefined }): Balance | undefined {
    let best = { forces, ...this.#unbalanced(all, here, forces) };
    if (best.missing <= NOTHING) return this.#holding(forces);
    // Whether that was tried from these forces already.
    let tried = false;
    const tryFall = (): Balance | undefined => {
      if (before && !tried && this.#leastMissing(all, before) >= NEARLY * best.missing) return this.#falling(here, best.forces, before);
      if (tried || best.falling.size > FEW_FALL) return undefined;
      tried = true;
      return this.#proveFall(all, here, best);
    };
    const first = falls ? tryFall() : undefined;
    if (first) return first;
    for (const width of WIDTHS) {
      const some = this.#widen(all, best.near, width);
      if (some.size > here.length / 2) return undefined;
      const mended = this.#solveFor(all, some, best.forces, 'as it is', (j) => extra || !this.#forces[j]!.extra || best.forces[j] !== 0)?.forces;
      const next = mended && { forces: mended, ...this.#unbalanced(all, here, mended) };
      if (next && next.missing <= NOTHING) return this.#holding(next.forces);
      if (next && next.missing < 0.99 * best.missing) {
        best = next;
        tried = false;
      }
      const fall = tryFall();
      if (fall) return fall;
    }
    return undefined;
  }

  /** If the unbalanced bodies fall even when nothing around them can give way, they fall. */
  #proveFall(all: Limits, here: readonly number[], { forces, missing, falling: bodies }: Unbalanced): Balance | undefined {
    const falling = this.#solveFor(all, this.#widen(all, bodies, 1), forces, 'rigid', () => true);
    const least = falling ? this.#leastMissing(all, falling.prices) : 0;
    return least > NOTHING && least >= NEARLY * missing ? this.#falling(here, forces, falling!.prices) : undefined;
  }

  /** The worst bodies, until what the others miss is next to nothing, with what is between them and the ground. */
  #unbalanced(all: Limits, here: readonly number[], forces: Float64Array): Omit<Unbalanced, 'forces'> {
    const left = this.#left(all, forces);
    const missing = sum(left);
    const worst = here.map((i) => ({ i, off: sum(left.subarray(i * 6, i * 6 + 6)) })).sort((p, q) => q.off - p.off);
    const bodies: number[] = [];
    let rest = missing;
    for (const { i, off } of worst) {
      if (rest <= Math.max(NOTHING / 2, missing / 100)) break;
      bodies.push(i);
      rest -= off;
    }
    const below = this.#supports(all);
    const near = new Set<number>();
    for (const start of bodies) for (let i: number | undefined = start; i !== undefined && i !== GROUND && !near.has(i); i = below.get(i)) near.add(i);
    const above = new Set(bodies);
    // From the ground up, so what carries a body has been looked at before it.
    for (const [body, support] of below) if (above.has(support)) above.add(body);
    return { missing, near, falling: new Set([...near, ...above]) };
  }

  /** What these numbers prove about all bodies. */
  #judge(all: Limits, here: readonly number[], { forces, prices }: Found): Balance | undefined {
    if (this.#missing(all, forces) <= NOTHING) return this.#holding(forces);
    return this.#leastMissing(all, prices) > NOTHING ? this.#falling(here, forces, prices) : undefined;
  }

  #holding(forces: Float64Array): Balance {
    return { holds: true, forces, motions: this.#bodies.map(() => STILL) };
  }

  #missing(all: Limits, forces: Float64Array): number {
    return sum(this.#left(all, forces));
  }

  #falling(here: readonly number[], forces: Float64Array, prices: Float64Array): Balance {
    const motions = this.#bodies.map(() => STILL);
    for (const i of here) {
      const [a, b, c, d, e, f] = Array.from(prices.subarray(i * 6, i * 6 + 6), (p) => -p) as [number, number, number, number, number, number];
      motions[i] = { move: [a, b, c], spin: [d / LEVER, e / LEVER, f / LEVER] };
    }
    return { holds: false, forces, motions, prices };
  }

  /**
   * Solves for the forces that are `used` among some of the bodies, and between them and the ground.
   * What is around them: the forces across the edge stay as they are, which finds forces that are
   * right for all if there are any. Or it is as rigid as the ground, which can only help: a motion
   * that is found then is one of the whole.
   */
  #solveFor(
    { lower, upper, target }: Limits,
    some: ReadonlySet<number>,
    forces: Float64Array,
    around: 'as it is' | 'rigid',
    used: (force: number) => boolean,
  ): Found | undefined {
    const row = new Map([...some].map((body, n) => [body, n * 6]));
    const height = some.size * 6;
    const wanted = new Float64Array(height);
    for (const [body, r] of row) wanted.set(target.subarray(body * 6, body * 6 + 6), r);
    const free: number[] = [];
    const starts = [0];
    const rows: number[] = [];
    const values: number[] = [];
    const seen = new Set<number>();
    for (const body of some) {
      for (const j of this.#on[body]!) {
        if (seen.has(j) || !used(j) || (lower[j] === 0 && upper[j] === 0)) continue;
        seen.add(j);
        const sides = [this.#forces[j]!.b, this.#forces[j]!.a];
        const isFree = around === 'rigid' || sides.every((s) => s === GROUND || row.has(s));
        sides.forEach((s, side) => {
          const r = row.get(s);
          if (r === undefined) return;
          for (let k = 0; k < 6; k++) {
            const value = this.#effects[j * 12 + side * 6 + k]!;
            if (Math.abs(value) < 1e-9) continue;
            if (!isFree) wanted[r + k]! -= value * forces[j]!;
            else {
              rows.push(r + k);
              values.push(value);
            }
          }
        });
        if (!isFree) continue;
        free.push(j);
        starts.push(rows.length);
      }
    }
    // Forces from nowhere, up and down each row.
    for (let r = 0; r < height; r++) {
      for (const sign of [1, -1]) {
        rows.push(r);
        values.push(sign);
        starts.push(rows.length);
      }
    }
    const columns = free.length + 2 * height;
    const found = this.#solve({
      cost: new Float64Array(columns).fill(1, free.length),
      starts: Int32Array.from(starts),
      rows: Int32Array.from(rows),
      values: Float64Array.from(values),
      lower: new Float64Array(columns).map((_, n) => (n < free.length ? Math.max(-HUGE, lower[free[n]!]!) : 0)),
      upper: new Float64Array(columns).map((_, n) => (n < free.length ? Math.min(HUGE, upper[free[n]!]!) : Infinity)),
      target: wanted,
    });
    if (!found) return undefined;
    const mended = forces.slice();
    free.forEach((j, n) => (mended[j] = Math.max(lower[j]!, Math.min(upper[j]!, found.values[n]!))));
    const prices = new Float64Array(target.length);
    for (const [body, r] of row) prices.set(found.prices.subarray(r, r + 6), body * 6);
    return { forces: mended, prices };
  }

  /** What these forces leave unbalanced, by row. */
  #left({ target }: Limits, forces: Float64Array): Float64Array {
    const left = target.slice();
    this.#forces.forEach(({ a, b }, j) => {
      const force = forces[j]!;
      if (force === 0) return;
      for (let k = 0; k < 6; k++) {
        if (b !== GROUND) left[b * 6 + k]! -= this.#effects[j * 12 + k]! * force;
        if (a !== GROUND) left[a * 6 + k]! -= this.#effects[j * 12 + 6 + k]! * force;
      }
    });
    return left;
  }

  /**
   * What any forces within the limits leave unbalanced at least: when the bodies start to move this
   * way, the weights do more work than all forces that resist can take up. True of any motion in
   * which no price is above 1.
   */
  #leastMissing({ lower, upper, target }: Limits, prices: Float64Array): number {
    const most = prices.reduce((m, p) => Math.max(m, Math.abs(p)), 1);
    let work = 0;
    target.forEach((t, r) => (work += (t * prices[r]!) / most));
    for (let j = 0; j < this.#forces.length; j++) {
      if (lower[j] === 0 && upper[j] === 0) continue;
      const { a, b } = this.#forces[j]!;
      let along = 0;
      for (let k = 0; k < 6; k++) {
        if (b !== GROUND) along += (this.#effects[j * 12 + k]! * prices[b * 6 + k]!) / most;
        if (a !== GROUND) along += (this.#effects[j * 12 + 6 + k]! * prices[a * 6 + k]!) / most;
      }
      const limit = along > 0 ? upper[j]! : lower[j]!;
      // A force without limit cannot be moved against at all. What is left of that is rounding, if it is small.
      if (Number.isFinite(limit)) work -= along * limit;
      else if (Math.abs(along) > ROUNDING) return 0;
    }
    return work;
  }

  /** For each body the next one on its shortest way to the ground, or the ground itself. Nearest to the ground first. */
  #supports(limits: Limits): Map<number, number> {
    const below = new Map<number, number>();
    this.#forces.forEach(({ a, b }, j) => {
      if (a === GROUND && acts(limits, j)) below.set(b, GROUND);
    });
    // A map is walked in the order things are added, also while it grows.
    for (const [body] of below) for (const other of this.#beside(limits, body)) if (!below.has(other)) below.set(other, body);
    return below;
  }

  #widen(limits: Limits, bodies: ReadonlySet<number>, width: number): Set<number> {
    const out = new Set(bodies);
    let edge = [...bodies];
    for (let n = 0; n < width; n++) {
      edge = edge.flatMap((i) => this.#beside(limits, i)).filter((i) => !out.has(i) && out.add(i));
    }
    return out;
  }

  #beside(limits: Limits, body: number): number[] {
    const out = new Set<number>();
    for (const j of this.#on[body]!) {
      const { a, b } = this.#forces[j]!;
      const other = a === body ? b : a;
      if (other !== GROUND && acts(limits, j)) out.add(other);
    }
    return [...out];
  }
}

function acts({ lower, upper }: Limits, force: number): boolean {
  return lower[force] !== 0 || upper[force] !== 0;
}

function sum(values: Float64Array): number {
  return values.reduce((s, v) => s + Math.abs(v), 0);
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
