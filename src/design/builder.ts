/**
 * Writes a build by joining parts: a part is dropped on the studs of a surface, or one of its
 * connection points is joined to a point of a part that is already there. How to use it: docs/designing.md.
 */
import { isFigurePart } from '../checker/inventory.ts';
import type { Build, Placement, Step, Yours } from '../format/build.ts';
import { connectionLength, type Connection } from '../ldraw/connections.ts';
import type { Library } from '../ldraw/library.ts';
import {
  add, applyTransform, column, compose, dot, IDENTITY, length, multiply, scale, squared, turn,
  type Mat3, type Transform, type Vec3,
} from '../transform.ts';
import type { JoinedAt, Live, PutAt } from './live.ts';
import type { Stock } from './stock.ts';

export const STUD = 20;
export const PLATE = 8;
export const BRICK = 24;

/** A flat side to build on. `x` and `z` run along it in studs, and its own `-y` points out of it. */
export interface Surface extends Transform {
  readonly name?: string;
}

export interface Placed extends Transform {
  readonly id: string;
  readonly part: string;
  readonly color: number;
}

export interface PutOptions {
  /** Quarter turns, clockwise seen from above. */
  readonly turn?: number;
  /** Plates above the surface's zero. Left out: the part comes down until it meets studs. */
  readonly level?: number;
  readonly on?: Surface;
  readonly id?: string;
  readonly yours?: Named;
  /** Set by `course`: the cell of its first letter, so that trouble is told by row and letter. */
  readonly drawing?: { readonly x: number; readonly z: number };
}

/** What `put` and `join` know of a piece beyond its place. */
interface How {
  readonly id?: string | undefined;
  readonly yours?: Named | undefined;
  readonly put?: PutAt;
  readonly joined?: JoinedAt;
}

/** A torso, legs or a head whose print LDraw lacks: the catalog's number, and what one sees on it, to follow "Yours has". */
export type Named = Omit<Yours, 'arms' | 'hands'>;

/** Picks a connection of a part, such as `isStud`; the first that fits is taken unless `nth` says otherwise. */
export type Pick = (c: Connection, i: number) => boolean;

export interface JoinOptions {
  /** Degrees around the shared axis. */
  readonly turn?: number;
  /** LDU along the axis, away from the usual place. */
  readonly slide?: number;
  /** Points the part the other way along the axis. */
  readonly flip?: boolean;
  readonly id?: string;
  readonly yours?: Named;
}

export const isStud: Pick = (c) =>
  c.kind === 'cylinder' && c.gender === 'male' && Math.abs(c.sections.at(-1)!.radius - 6) < 0.3 && c.sections.at(-1)!.length === 4;
export const isStudHole: Pick = (c) =>
  c.kind === 'cylinder' && c.gender === 'female' && c.group === undefined && !c.closed.start
  && c.sections[0]!.shape !== 'axle' && c.sections[0]!.radius === 6;
export const isClip: Pick = (c) => c.kind === 'clip';
export const isBar: Pick = (c) =>
  c.kind === 'cylinder' && c.gender === 'male' && c.sections.some((s) => s.shape === 'round' && s.radius === 4 && s.length >= 6);
export const isBarHole: Pick = (c) =>
  c.kind === 'cylinder' && c.gender === 'female' && c.sections.some((s) => s.shape === 'round' && s.radius === 4);
/** The n-th that fits, counted from 0. */
export const nth = (pick: Pick, n: number): Pick => {
  let seen = -1;
  return (c, i) => {
    if (i === 0) seen = -1;
    return pick(c, i) && ++seen === n;
  };
};
/** Those that point some way in the part's own frame, such as [0, 0, -1] for its front. */
export const facing = (pick: Pick, axis: Vec3): Pick => (c, i) => pick(c, i) && dot(c.axis, axis) > 0.99;

const QUARTERS: readonly Mat3[] = [
  IDENTITY,
  [0, 0, -1, 0, 1, 0, 1, 0, 0],
  [-1, 0, 0, 0, 1, 0, 0, 0, -1],
  [0, 0, 1, 0, 1, 0, -1, 0, 0],
];
export const GROUND: Surface = { position: [0, 0, 0], rotation: IDENTITY };

export class Builder {
  readonly #library: Library;
  readonly #stock: Stock;
  #steps: { title: string; add: Placement[] }[] = [];
  readonly #assemblies: Record<string, { title: string; steps: Step[] }> = {};
  readonly #pieces: Placed[] = [];
  /** Studs and where they start, by a rough place, so that looking one up is quick. */
  readonly #studs = new Map<string, { at: Vec3; axis: Vec3; piece: Placed }[]>();
  readonly #live: Live | undefined;
  #count = 0;

  /** With `live`, every piece is checked as it is placed. */
  constructor(library: Library, stock: Stock, live?: Live) {
    this.#library = library;
    this.#stock = stock;
    this.#live = live;
  }

  get pieces(): readonly Placed[] {
    return this.#pieces;
  }

  get stock(): Stock {
    return this.#stock;
  }

  step(title: string): void {
    this.#steps.push({ title, add: [] });
  }

  /** For a rough sketch: of what `make` places, nothing is told while the design runs. The checker still finds it. */
  loosely(make: () => void): void {
    if (this.#live) this.#live.loosely(make);
    else make();
  }

  /**
   * What `make` places is built on its own and then goes on as one, in the step that was running.
   * Places are the same as outside, so its pieces can be joined to, and join, what is there.
   * With `at` it has a frame of its own, which goes there, such as a head that is tilted on its hinge: then places
   * inside are not those outside, and nothing outside may be put on its studs or joined to its pieces.
   */
  assembly(key: string, title: string, make: () => void, at?: Transform): void {
    if (this.#assemblies[key]) throw new Error(`There is an assembly "${key}" already`);
    const outer = this.#steps;
    if (outer.length === 0) this.step(title);
    this.#steps = [];
    this.#live?.open(key, at !== undefined);
    make();
    this.#live?.close(at && { position: tidy(at.position), rotation: tidy(at.rotation) });
    this.#assemblies[key] = { title, steps: this.#steps.filter((s) => s.add.length > 0) };
    this.#steps = outer;
    this.#steps.at(-1)!.add.push({ id: key, assembly: key, position: at ? [...tidy(at.position)] : [0, 0, 0], ...(at && { rotation: [...tidy(at.rotation)] }) });
  }

  /**
   * Puts a part on a surface. `x` and `z` name the cell of its corner nearest to zero, after turning.
   * Without a level it comes down on the highest studs under it.
   */
  put(part: string, color: number, x: number, z: number, options: PutOptions = {}): Placed {
    const on = options.on ?? GROUND;
    const foot = this.#foot(part, options.turn ?? 0);
    const y = options.level !== undefined ? -options.level * PLATE - foot.bottom : this.#rest(foot, x, z, on);
    if (y === undefined) {
      throw new Error(`${part} at ${x}, ${z}: no stud below it.${this.#nearStuds(foot, x, z, on)} Name a level to let it hang from what comes later`);
    }
    const at = (p: string, cx: number, cz: number, level: number, turned: number): Transform => {
      const f = this.#foot(p, turned);
      return compose(on, { position: [cx * STUD - f.min[0], -level * PLATE - f.bottom, cz * STUD - f.min[1]], rotation: f.rotation });
    };
    return this.#add(part, color, compose(on, { position: [x * STUD - foot.min[0], y, z * STUD - foot.min[1]], rotation: foot.rotation }), {
      ...options,
      put: { x, z, level: -(y + foot.bottom) / PLATE, turn: options.turn ?? 0, on, ground: on === GROUND, drawing: options.drawing, at },
    });
  }

  /** How high a part comes to rest on the studs under it, if there are any. */
  #rest(foot: Foot, x: number, z: number, on: Surface): number | undefined {
    let best = Infinity;
    for (const hole of foot.holes) {
      const place = applyTransform(on, [x * STUD - foot.min[0] + hole[0], 0, z * STUD - foot.min[1] + hole[2]]);
      for (const stud of this.#studsAlong(place, on)) best = Math.min(best, stud - hole[1]);
    }
    return best === Infinity ? undefined : best;
  }

  /** Where it would have found some. */
  #nearStuds(foot: Foot, x: number, z: number, on: Surface): string {
    const near = [];
    for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) near.push([dx, dz] as const);
    near.sort(([a, b], [c, d]) => Math.hypot(a, b) - Math.hypot(c, d));
    const found = near.find(([dx, dz]) => this.#rest(foot, x + dx, z + dz, on) !== undefined);
    return found ? ` The nearest are under it at ${x + found[0]}, ${z + found[1]}.` : ' There are none within 6 studs.';
  }

  /** Joins a point of a new part to a point of a part that is there: bar in clip, pin in hole, stud in hole. */
  join(part: string, color: number, own: Pick, to: Placed, theirs: Pick, options: JoinOptions = {}): Placed {
    const mine = this.#pick(part, own);
    const other = this.#pick(to.part, theirs);
    const target: Transform = compose(to, { position: other.position, rotation: other.rotation });
    const flip: Mat3 = options.flip ? [1, 0, 0, 0, -1, 0, 0, 0, -1] : IDENTITY;
    // Studs and pins meet their holes at the start; what slides or turns meets in the middle.
    const start = (c: Connection): boolean => c.kind === 'cylinder' && !c.slides;
    const along = (c: Connection): number => (start(mine) && start(other) ? 0 : connectionLength(c) / 2);
    const at = (degrees: number, slide: number): Transform => {
      const a = (degrees * Math.PI) / 180;
      const around: Mat3 = [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
      // The directions of a part's connections are rounded in the library, such as those of a hand.
      const rotation = squared(multiply(multiply(multiply(target.rotation, around), flip), transpose(mine.rotation)));
      const meet = add(target.position, turn(target.rotation, [0, -along(other) - slide, 0]));
      const point = add(mine.position, scale(mine.axis, along(mine)));
      return { rotation, position: add(meet, scale(turn(rotation, point), -1)) };
    };
    const joined = { turn: options.turn ?? 0, slide: options.slide ?? 0, at };
    return this.#add(part, color, at(joined.turn, joined.slide), { ...options, joined });
  }

  /** The side of a part that a stud points out of. Cell 0, 0 is that stud's; `z` runs up when the side is upright. */
  surface(of: Placed, stud: Pick): Surface {
    const c = this.#pick(of.part, stud);
    const out = turn(of.rotation, c.axis);
    const down = scale(out, -1);
    const up: Vec3 = Math.abs(out[1]) > 0.9 ? [0, 0, 1] : [0, -1, 0];
    const z = unit(add(up, scale(out, -dot(up, out))));
    const x = cross(down, z);
    const middle = applyTransform(of, c.position);
    return {
      rotation: [x[0], down[0], z[0], x[1], down[1], z[1], x[2], down[2], z[2]],
      position: add(middle, scale(add(x, z), -STUD / 2)),
    };
  }

  /** The way out of both: a place worked out by the caller. For shapes that nobody described. */
  place(part: string, color: number, at: Transform, { id, yours }: { readonly id?: string | undefined; readonly yours?: Named | undefined } = {}): Placed {
    return this.#add(part, color, at, { id, yours });
  }

  #add(part: string, color: number, at: Transform, { id, yours, put, joined }: How): Placed {
    if (this.#steps.length === 0) this.step('Start');
    const placed: Placed = { id: id ?? `p${++this.#count}`, part, color, position: tidy(at.position), rotation: tidy(at.rotation) };
    this.#pieces.push(placed);
    const real = yours && this.#real(part, color, yours);
    if (!real) this.#stock.use(part, color);
    this.#steps.at(-1)!.add.push({
      id: placed.id, part, color, ...(real && { yours: real }), position: [...placed.position],
      ...(placed.rotation.some((v, i) => v !== IDENTITY[i]) && { rotation: [...placed.rotation] }),
    });
    this.#points(part).forEach((c, i) => {
      if (!isStud(c, i)) return;
      const top = add(c.position, scale(c.axis, connectionLength(c) - 4));
      const at = applyTransform(placed, top);
      const k = cell(at);
      this.#studs.set(k, [...(this.#studs.get(k) ?? []), { at, axis: turn(placed.rotation, c.axis), piece: placed }]);
    });
    this.#live?.placed({ ...placed, step: this.#steps.at(-1)!.title, counted: !real, put, joined });
    return placed;
  }

  #real(part: string, color: number, { part: number, look }: Named): Yours {
    if (!isFigurePart(this.#library.info(part).name)) throw new Error(`${part} is not a torso, legs or a head: only those may stand for a piece that looks different`);
    const { arms, hands } = this.#stock.real(part, color, number);
    return { part: number, ...(look !== undefined && { look }), ...(arms !== undefined && { arms }), ...(hands !== undefined && { hands }) };
  }

  /** The part whose stud stands at a cell of a surface, at a level in plates. */
  under(x: number, z: number, level: number, on: Surface = GROUND): Placed | undefined {
    const at = applyTransform(on, [(x + 0.5) * STUD, -level * PLATE, (z + 0.5) * STUD]);
    return this.#near(at).find((s) => distance(s.at, at) < 0.6)?.piece;
  }

  build(title: string, description: string): Build {
    return {
      format: 'brick-build', version: 1, title, description,
      steps: this.#steps.filter((s) => s.add.length > 0),
      ...(Object.keys(this.#assemblies).length > 0 && { assemblies: this.#assemblies }),
    };
  }

  /** Heights, in the surface's frame, of the studs that point out of it on the line through a place. */
  #studsAlong(place: Vec3, on: Surface): number[] {
    const out = scale(column(on.rotation, 1), -1);
    const heights: number[] = [];
    for (const list of this.#studs.values()) {
      for (const s of list) {
        if (dot(s.axis, out) < 0.999) continue;
        const r = add(s.at, scale(place, -1));
        const h = dot(r, out);
        if (length(add(r, scale(out, -h))) < 0.6) heights.push(-h);
      }
    }
    return heights;
  }

  #near(at: Vec3): { at: Vec3; axis: Vec3; piece: Placed }[] {
    const out = [];
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) for (const dz of [-1, 0, 1]) {
      out.push(...(this.#studs.get(cell(add(at, [dx, dy, dz]))) ?? []));
    }
    return [...new Set(out)];
  }

  /** A part's connections, with every hole described from its opening. A few parts have it from the bottom. */
  #points(part: string): readonly Connection[] {
    return this.#library.connections(part).map((c) =>
      c.kind === 'cylinder' && c.gender === 'female' && c.closed.start && !c.closed.end
        ? {
            ...c, sections: [...c.sections].reverse(), closed: { start: false, end: true }, axis: scale(c.axis, -1),
            position: add(c.position, scale(c.axis, connectionLength(c))),
            rotation: multiply(c.rotation, [1, 0, 0, 0, -1, 0, 0, 0, -1]),
          }
        : c);
  }

  #pick(part: string, pick: Pick): Connection {
    const found = this.#points(part).find(pick);
    if (!found) throw new Error(`${part} has no such connection point. It has ${this.#pointsOf(part)}`);
    return found;
  }

  #pointsOf(part: string): string {
    const kinds = { isStud, isStudHole, isClip, isBar, isBarHole };
    const points = this.#points(part);
    const counts = Object.entries(kinds).map(([name, pick]) => [points.filter(pick).length, name] as const).filter(([n]) => n > 0);
    return `${points.length} in all${counts.length > 0 ? `: ${counts.map(([n, name]) => `${n} ${name}`).join(', ')}` : ''}`;
  }

  /** The cells a part covers once turned: its stud holes and the studs on its top. */
  #foot(part: string, quarters: number): Foot {
    const rotation = QUARTERS[((quarters % 4) + 4) % 4]!;
    const holes: Vec3[] = [];
    const cells: Vec3[] = [];
    this.#points(part).forEach((c, i) => {
      const at = turn(rotation, c.position);
      if (isStudHole(c, i) && c.axis[1] < -0.99) {
        holes.push(at);
        cells.push(at);
      } else if (isStud(c, i) && c.axis[1] < -0.99) cells.push(at);
    });
    if (holes.length === 0) throw new Error(`${part} has no holes for studs: use join`);
    return {
      rotation, holes,
      bottom: Math.max(...holes.map((h) => h[1])),
      min: [Math.min(...cells.map((c) => c[0])) - STUD / 2, Math.min(...cells.map((c) => c[2])) - STUD / 2],
    };
  }
}

interface Foot {
  readonly min: readonly [number, number];
  readonly bottom: number;
  readonly holes: readonly Vec3[];
  readonly rotation: Mat3;
}

const cell = (v: Vec3): string => v.map((n) => Math.round(n)).join(' ');
const distance = (a: Vec3, b: Vec3): number => length(add(a, scale(b, -1)));
const unit = (v: Vec3): Vec3 => scale(v, 1 / length(v));
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const transpose = (m: Mat3): Mat3 => [m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]];
const tidy = <T extends readonly number[]>(v: T): T => v.map((n) => Math.round(n * 1e7) / 1e7 + 0) as unknown as T;
