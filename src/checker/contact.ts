/** Where parts press on each other and on the table, how a peg is gripped, and what a part weighs. */
import { add, applyTransform, dot, scale, turn, type Transform, type Vec3 } from '../transform.ts';
import { AXES, gridPoint, inverse, OFFSET, placedBounds, UNITS, type Shape } from './overlap.ts';
import type { Intervals } from './solid.ts';
import { across } from './statics.ts';

/** Faces this close, LDU, press on each other. */
export const GAP = 0.5;
/** Lines across the longer side of a contact, at most; more would not change its outline much. */
const LINES = 80;

/** A point where the first part can push the second, along `way`. */
export interface Contact {
  readonly at: Vec3;
  readonly way: Vec3;
  /** One of the four corners; the others matter only for contacts that are not square. */
  readonly corner: boolean;
}

/**
 * The outline of every flat contact between two parts, in the frame of `a`. Only faces square to an
 * axis of either part are looked for: two slopes lying on each other are not found.
 */
export function findContacts(a: Shape, b: Shape, placed: Transform): Contact[] {
  const out = contactsAlongAxes(a, b, placed, 1);
  if (placed.rotation.every((e) => Math.abs(e) < 1e-3 || Math.abs(e) > 1 - 1e-3)) return out;
  // The faces of `b` lie at an angle to a's axes, so look again from its side.
  const back = contactsAlongAxes(b, a, inverse(placed), -1);
  return [...out, ...back.map((c) => ({ ...c, at: applyTransform(placed, c.at), way: turn(placed.rotation, c.way) }))];
}

function contactsAlongAxes(a: Shape, b: Shape, placed: Transform, sign: 1 | -1): Contact[] {
  const toB = inverse(placed);
  const [solidA, solidB] = [a.solid, b.solid];
  const box = placedBounds(solidB.min, solidB.max, placed);
  const min = AXES.map((k) => Math.max(solidA.min[k], box.min[k]) - GAP);
  const max = AXES.map((k) => Math.min(solidA.max[k], box.max[k]) + GAP);
  if (AXES.some((k) => max[k]! < min[k]!)) return [];

  const outlines = new Map<string, Outline>();
  for (const axis of AXES) {
    const [u, v] = [((axis + 1) % 3) as 0 | 1 | 2, ((axis + 2) % 3) as 0 | 1 | 2];
    const direction = turn(toB.rotation, UNITS[axis]);
    const lines = new Map<number, Intervals>();
    const lineOfB = (i: number, j: number): Intervals => {
      const key = i * 0x10_0000 + j;
      let found = lines.get(key);
      if (!found) lines.set(key, (found = solidB.inside(applyTransform(toB, gridPoint(axis, i, j, 0)), direction)));
      return found;
    };
    const [i0, i1] = [Math.ceil(min[u]! - OFFSET[u]), Math.floor(max[u]! - OFFSET[u])];
    const [j0, j1] = [Math.ceil(min[v]! - OFFSET[v]), Math.floor(max[v]! - OFFSET[v])];
    const step = Math.max(1, Math.ceil(Math.max(i1 - i0, j1 - j0) / LINES));
    for (const i of steps(i0, i1, step)) {
      for (const j of steps(j0, j1, step)) {
        const inA = a.line(axis, i, j);
        if (inA.length === 0) continue;
        const inB = lineOfB(i, j);
        // Along the axis `a` ends where `b` starts, or the other way around.
        for (const side of [1, 0] as const) {
          for (let p = side; p < inA.length; p += 2) {
            const s = inA[p]!;
            if (s < min[axis]! || s > max[axis]!) continue;
            for (let q = 1 - side; q < inB.length; q += 2) {
              if (Math.abs(inB[q]! - s) > GAP) continue;
              if (!flat((x, y) => a.line(axis, x, y), i, j, s, side) && !flat(lineOfB, i, j, inB[q]!, 1 - side)) continue;
              const key = `${axis} ${side} ${Math.round(s)}`;
              let outline = outlines.get(key);
              if (!outline) outlines.set(key, (outline = new Outline(scale(UNITS[axis], (side === 1 ? 1 : -1) * sign))));
              outline.add(gridPoint(axis, i, j, s), i, j);
            }
          }
        }
      }
    }
  }
  return [...outlines.values()].flatMap((o) => o.contacts());
}

/** Whether the face at `s` goes on at the same height beside the line, both ways: if not it is a curve's or an edge's. */
function flat(line: (i: number, j: number) => Intervals, i: number, j: number, s: number, side: number): boolean {
  const same = (x: number, y: number): boolean => {
    const other = line(x, y);
    for (let p = side; p < other.length; p += 2) if (Math.abs(other[p]! - s) < 0.15) return true;
    return false;
  };
  return (same(i + 1, j) || same(i - 1, j)) && (same(i, j + 1) || same(i, j - 1));
}

function* steps(from: number, to: number, step: number): Generator<number> {
  for (let i = from; i < to; i += step) yield i;
  if (to >= from) yield to;
}

/** Of many points in a plane, the farthest in eight directions: a force anywhere between them is a mix of forces there. */
class Outline {
  readonly #way: Vec3;
  readonly #best: { far: number; at: Vec3 }[] = [];

  constructor(way: Vec3) {
    this.#way = way;
  }

  add(at: Vec3, u: number, v: number): void {
    [u + v, u - v, v - u, -u - v, u, -u, v, -v].forEach((far, k) => {
      if (!this.#best[k] || far > this.#best[k].far) this.#best[k] = { far, at };
    });
  }

  contacts(): Contact[] {
    const corners = new Set(this.#best.slice(0, 4).map((b) => b.at));
    return [...new Set(this.#best.map((b) => b.at))].map((at) => ({ at, way: this.#way, corner: corners.has(at) }));
  }
}

export interface Footprint {
  /** The largest y of the piece: the bottom, since -y is up. */
  readonly level: number;
  /** The outline of what is within GAP of it. */
  readonly points: readonly Vec3[];
}

/** What a placed part would stand on if a table came up from below, in the build's frame. */
export function footprint(shape: Shape, placed: Transform, box: { min: Vec3; max: Vec3 }): Footprint {
  const toPart = inverse(placed);
  const down = turn(toPart.rotation, [0, 1, 0]);
  const bottoms: { at: Vec3; u: number; v: number }[] = [];
  const along = (k: 0 | 2): number[] => {
    const size = box.max[k] - box.min[k];
    const n = Math.max(2, Math.min(LINES, Math.ceil(size)));
    // Up to the very edge: how far a foot reaches decides whether a model tips over.
    return Array.from({ length: n + 1 }, (_, i) => box.min[k] + 0.13 + (i * (size - 0.26)) / n);
  };
  const zs = along(2);
  for (const x of along(0)) {
    for (const z of zs) {
      const end = shape.solid.inside(applyTransform(toPart, [x, 0, z]), down).at(-1);
      if (end !== undefined) bottoms.push({ at: [x, end, z], u: x, v: z });
    }
  }
  const level = bottoms.reduce((most, b) => Math.max(most, b.at[1]), -Infinity);
  const outline = new Outline([0, -1, 0]);
  for (const { at, u, v } of bottoms) if (at[1] >= level - GAP) outline.add(at, u, v);
  return { level, points: outline.contacts().map((c) => c.at) };
}

const SAMPLES = 16;

/**
 * Where the other part touches a peg around its side, in the build's frame: the brick on a stud
 * grips it at three or four spots. A hole that is round all the way counts as four. Where the
 * drawing shows fewer than three, three are taken, evenly spaced: the least that real bricks have.
 */
export function gripSpots(peg: { at: Vec3; axis: Vec3; radius: number }, other: { shape: Shape } & Transform): Vec3[] {
  const toOther = inverse(other);
  const [u, v] = across(peg.axis);
  const spot = (angle: number): Vec3 =>
    add(peg.at, add(scale(u, peg.radius * Math.cos(angle)), scale(v, peg.radius * Math.sin(angle))));
  const turnOf = (i: number): number => (2 * Math.PI * i) / SAMPLES;
  const near = Array.from({ length: SAMPLES }, (_, i) => other.shape.solid.distance(applyTransform(toOther, spot(turnOf(i))), 0.5) < 0.4);
  const start = near.indexOf(false);
  if (start < 0) return [0, 4, 8, 12].map((i) => spot(turnOf(i)));
  const spots: Vec3[] = [];
  for (let i = 1, from = -1; i <= SAMPLES; i++) {
    const here = near[(start + i) % SAMPLES]!;
    if (here && from < 0) from = i;
    if (here || from < 0) continue;
    spots.push(spot(turnOf(start + (from + i - 1) / 2)));
    from = -1;
  }
  return spots.length >= 3 ? spots : ring(peg, 3);
}

/** Points spaced evenly around an axis. */
export function ring({ at, axis, radius }: { at: Vec3; axis: Vec3; radius: number }, count: number): Vec3[] {
  const [u, v] = across(axis);
  return Array.from({ length: count }, (_, i) => {
    const angle = (2 * Math.PI * i) / count;
    return add(at, add(scale(u, radius * Math.cos(angle)), scale(v, radius * Math.sin(angle))));
  });
}

export interface Mass {
  /** Gram. */
  readonly grams: number;
  /** Center of gravity, in the part's frame. */
  readonly center: Vec3;
}

/**
 * Gram per cm³ of a part as LDraw draws it. ABS itself is 1.05, but the drawings are a little too
 * solid. This is the average over the eight bricks that arXiv 2402.10711, table I, weighed.
 */
const DENSITY = 0.91;
const CM3_PER_LDU3 = 0.04 ** 3;

/** Weighs a part from its shape, along each axis; the middle answer counts, as missing faces can spoil one. */
export function weigh(shape: Shape): Mass {
  const { solid } = shape;
  const tries = AXES.map((axis) => {
    const [u, v] = [((axis + 1) % 3) as 0 | 1 | 2, ((axis + 2) % 3) as 0 | 1 | 2];
    const step = (k: 0 | 1 | 2): number => (solid.max[k] - solid.min[k]) / Math.min(LINES, Math.max(4, Math.ceil(solid.max[k] - solid.min[k])));
    const [du, dv] = [step(u), step(v)];
    let volume = 0;
    let sum: Vec3 = [0, 0, 0];
    // Half a step in, and a hair off the middle, where many parts have an edge.
    for (let x = solid.min[u] + 0.507 * du; x < solid.max[u]; x += du) {
      for (let y = solid.min[v] + 0.493 * dv; y < solid.max[v]; y += dv) {
        const o: [number, number, number] = [0, 0, 0];
        [o[u], o[v]] = [x, y];
        const inside = solid.inside(o, UNITS[axis]);
        for (let k = 0; k < inside.length; k += 2) {
          const size = (inside[k + 1]! - inside[k]!) * du * dv;
          volume += size;
          sum = add(sum, scale(add(o, scale(UNITS[axis], (inside[k]! + inside[k + 1]!) / 2)), size));
        }
      }
    }
    return { volume, center: volume > 0 ? scale(sum, 1 / volume) : scale(add(solid.min, solid.max), 0.5) };
  }).sort((p, q) => p.volume - q.volume);
  const { volume, center } = tries[1]!;
  return { grams: volume * CM3_PER_LDU3 * DENSITY, center };
}

/** Whether an axis runs up and down. */
export function isUpright(axis: Vec3): boolean {
  return Math.abs(dot(axis, [0, 1, 0])) > 0.999;
}
