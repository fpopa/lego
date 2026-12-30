/**
 * What judges of a build keep naming, found in plain code: narrow gaps, plain walls, bare studs. These inform and never
 * decide: a gap can be a window and a stud can be meant. `docs/designing.md` says how far they agree with judges.
 */
import { VIEWS, type View } from '../render/views.ts';
import { add, applyTransform, dot, length, scale, turn, type Vec3 } from '../transform.ts';
import { facing, HEIGHT, look, Model, NOTHING, WIDTH, type Seen } from './view.ts';

/** One place on a build. */
export interface Spot {
  readonly size: number;
  /** Indices into the model's pieces, the ones with most to do with it first. */
  readonly pieces: readonly number[];
  /** The points to mark, by the name of the side. */
  readonly marks: ReadonlyMap<string, readonly number[]>;
  readonly note: string;
}

export interface Measure {
  readonly name: 'gaps' | 'walls' | 'studs';
  readonly title: string;
  readonly unit: string;
  /** The largest first. */
  readonly spots: readonly Spot[];
}

export interface Side extends Seen {
  readonly name: string;
  /** By point; undefined where nothing is. */
  readonly normals: readonly (Vec3 | undefined)[];
  readonly colors: Int32Array;
  /** Which stud of its piece a point is on, or -1. */
  readonly studs: Int32Array;
}

/** The sides that are judged. Nobody looks at the underside. */
const { bottom: _, ...JUDGED } = VIEWS;

const SIZE = WIDTH * HEIGHT;
/** LDU. A gap is at most so wide, at least so deep behind both its edges, and so long. */
const [NARROW, DEEP, LONG] = [14, 10, 24];
/** Its two edges are about as far away as each other, or it is only one thing in front of another. */
const LEVEL = 24;
/** Studs squared: a wall of 3 x 4 is where one begins to look plain. */
const LARGE = 12;
/** Fewer points than this of a stud are not seen as one. */
const STUD_POINTS = 12;
/** Fewer bare studs together than this are part of any build. */
const STUDS = 4;

export function lookAt(model: Model): { sides: readonly Side[]; measures: readonly Measure[] } {
  const sides = seenFrom(model, JUDGED);
  // People, animals and plants are full of small gaps and studs of their own.
  const alive = model.pieces.map((p) => /^(?:Minifig|Figure|Animal|Plant)/.test(model.library.info(p.part).name));
  return {
    sides,
    measures: [
      { name: 'gaps', title: 'Narrow gaps', unit: 'LDU long', spots: merge(sides.flatMap((s) => gaps(s, alive))) },
      { name: 'walls', title: 'Plain walls', unit: 'studs squared', spots: merge(sides.flatMap((s) => walls(model, s))) },
      { name: 'studs', title: 'Bare studs', unit: 'studs', spots: bareStuds(model, sides, alive) },
    ],
  };
}

function seenFrom(model: Model, views: Readonly<Record<string, View>>): Side[] {
  const known = new Map<string, Vec3>();
  return Object.entries(views).map(([name, view]) => {
    const seen = look(model, view);
    const colors = new Int32Array(SIZE).fill(NOTHING);
    const studs = new Int32Array(SIZE).fill(NOTHING);
    const normals = new Array<Vec3 | undefined>(SIZE).fill(undefined);
    for (let i = 0; i < SIZE; i++) {
      const [p, f] = [seen.piece[i]!, seen.face[i]!];
      if (p === NOTHING) continue;
      let normal = known.get(`${p} ${f}`);
      if (!normal) known.set(`${p} ${f}`, (normal = facing(model, p, f)));
      normals[i] = normal;
      colors[i] = model.colorOf(p, f);
      studs[i] = model.shapes[p]!.studs[f]!;
    }
    return { ...seen, name, normals, colors, studs };
  });
}

/** Points with something much nearer close by on both sides, across or up and down. */
function gaps(s: Side, alive: readonly boolean[]): Spot[] {
  const inGap = new Uint8Array(SIZE);
  const scan = (first: number, step: number, count: number): void => {
    for (let a = 1; a < count - 1; a++) {
      const i = first + a * step;
      const d = s.depth[i]!;
      if (s.piece[i] !== NOTHING && alive[s.piece[i]!]) continue;
      const edge = (way: 1 | -1): number => {
        for (let k = 1; a + way * k >= 0 && a + way * k < count; k++) {
          const j = i + way * k * step;
          const e = s.depth[j]!;
          if (e === Infinity) {
            // With nothing there, the distance of what is around it is not known yet.
            if (k > 60) return NOTHING;
            continue;
          }
          if (k * e * s.step > NARROW) return NOTHING;
          if (e <= d - DEEP) return s.studs[j] !== NOTHING || alive[s.piece[j]!] ? NOTHING : j;
        }
        return NOTHING;
      };
      const before = edge(-1);
      if (before === NOTHING) continue;
      const after = edge(1);
      if (after === NOTHING) continue;
      const [e, f] = [s.depth[before]!, s.depth[after]!];
      if (Math.abs(e - f) <= LEVEL && ((after - before) / step - 1) * Math.min(e, f) * s.step <= NARROW) inGap[i] = 1;
    }
  };
  for (let y = 0; y < HEIGHT; y++) scan(y * WIDTH, 1, WIDTH);
  for (let x = 0; x < WIDTH; x++) scan(x, WIDTH, HEIGHT);

  const out: Spot[] = [];
  for (const points of patches((i) => inGap[i] === 1, () => true)) {
    const inside = new Set(points);
    const around = new Map<number, number>();
    let [near, through] = [Infinity, 0];
    let [left, right, top, low] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const i of points) {
      const [x, y] = [i % WIDTH, Math.floor(i / WIDTH)];
      [left, right, top, low] = [Math.min(left, x), Math.max(right, x), Math.min(top, y), Math.max(low, y)];
      if (s.depth[i] === Infinity) through++;
      for (const j of neighbors(i)) {
        const p = s.piece[j]!;
        if (inside.has(j) || p === NOTHING) continue;
        around.set(p, (around.get(p) ?? 0) + 1);
        near = Math.min(near, s.depth[j]!);
      }
    }
    const long = Math.hypot(right - left + 1, low - top + 1) * near * s.step;
    if (long < LONG || long === Infinity) continue;
    const wide = (points.length * (near * s.step) ** 2) / long;
    out.push({
      size: long,
      pieces: [...around].sort((a, b) => b[1] - a[1]).map(([p]) => p),
      marks: new Map([[s.name, points]]),
      note: `about ${wide.toFixed(1)} wide${through > points.length / 2 ? ', and one sees through' : ''}`,
    });
  }
  return out;
}

/** Upright flat faces of one color. Floors, roads and roofs are left out: they are the largest of all, and few mind. */
function walls(model: Model, s: Side): Spot[] {
  const toward = lineOfSight(s.view);
  const slant = (i: number): number => dot(s.normals[i]!, toward);
  const inside = (i: number): boolean => s.piece[i] !== NOTHING && s.studs[i] === NOTHING && Math.abs(s.normals[i]![1]) < 0.3 && slant(i) > 0.3;
  const out: Spot[] = [];
  for (const points of patches(inside, (a, b) => s.colors[a] === s.colors[b] && flush(s, a, b))) {
    let area = 0;
    const by = new Map<number, number>();
    for (const i of points) {
      area += (s.depth[i]! * s.step) ** 2 / slant(i) / 400;
      by.set(s.piece[i]!, (by.get(s.piece[i]!) ?? 0) + 1);
    }
    if (area < LARGE) continue;
    out.push({ size: area, pieces: [...by].sort((a, b) => b[1] - a[1]).map(([p]) => p), marks: new Map([[s.name, points]]), note: nameOf(model, s.colors[points[0]!]!) });
  }
  return out;
}

/** Studs with nothing on them, together where they are neighbors on one face and of one color. */
function bareStuds(model: Model, sides: readonly Side[], alive: readonly boolean[]): Spot[] {
  const seen = new Map<string, { piece: number; at: Vec3; axis: Vec3; points: number; marks: Map<string, number[]> }>();
  for (const s of sides) {
    for (let i = 0; i < SIZE; i++) {
      const [p, n] = [s.piece[i]!, s.studs[i]!];
      if (n === NOTHING || alive[p]) continue;
      let stud = seen.get(`${p} ${n}`);
      if (!stud) seen.set(`${p} ${n}`, (stud = { piece: p, at: applyTransform(model.pieces[p]!, model.shapes[p]!.studPlaces[n]!), axis: turn(model.pieces[p]!.rotation, model.shapes[p]!.studAxes[n]!), points: 0, marks: new Map() }));
      stud.points++;
      const marks = stud.marks.get(s.name);
      if (marks) marks.push(i);
      else stud.marks.set(s.name, [i]);
    }
  }
  const left = new Set([...seen.values()].filter((v) => v.points >= STUD_POINTS));
  const out: Spot[] = [];
  for (const first of left) {
    const color = model.pieces[first.piece]!.color;
    const group = [first];
    left.delete(first);
    for (const a of group) {
      for (const b of left) {
        const apart = add(a.at, scale(b.at, -1));
        if (model.pieces[b.piece]!.color !== color || dot(a.axis, b.axis) < 0.99 || Math.abs(dot(apart, a.axis)) > 1 || length(apart) > 21) continue;
        left.delete(b);
        group.push(b);
      }
    }
    if (group.length < STUDS) continue;
    const marks = new Map<string, number[]>();
    for (const stud of group) for (const [side, points] of stud.marks) marks.set(side, [...(marks.get(side) ?? []), ...points]);
    out.push({ size: group.length, pieces: [...new Set(group.map((g) => g.piece))], marks, note: nameOf(model, color) });
  }
  return out.sort((a, b) => b.size - a.size);
}

/** One place seen from several sides is listed once. It is the same when two of its pieces are, or its only one. */
function merge(spots: readonly Spot[]): Spot[] {
  const out: { spot: Spot; marks: Map<string, readonly number[]> }[] = [];
  for (const spot of [...spots].sort((a, b) => b.size - a.size)) {
    const same = out.find(({ spot: o }) => spot.pieces.filter((p) => o.pieces.includes(p)).length >= Math.min(2, spot.pieces.length, o.pieces.length));
    if (!same) out.push({ spot, marks: new Map(spot.marks) });
    else for (const [side, points] of spot.marks) same.marks.set(side, [...(same.marks.get(side) ?? []), ...points]);
  }
  return out.map(({ spot, marks }) => ({ ...spot, marks }));
}

/** Points that hang together. */
function* patches(inside: (i: number) => boolean, same: (a: number, b: number) => boolean): Generator<number[]> {
  const done = new Uint8Array(SIZE);
  for (let i = 0; i < SIZE; i++) {
    if (done[i] || !inside(i)) continue;
    const points = [i];
    done[i] = 1;
    for (const a of points) {
      for (const b of neighbors(a)) {
        if (done[b] || !inside(b) || !same(a, b)) continue;
        done[b] = 1;
        points.push(b);
      }
    }
    yield points;
  }
}

function neighbors(i: number): number[] {
  const x = i % WIDTH;
  const out: number[] = [];
  if (x > 0) out.push(i - 1);
  if (x < WIDTH - 1) out.push(i + 1);
  if (i >= WIDTH) out.push(i - WIDTH);
  if (i < SIZE - WIDTH) out.push(i + WIDTH);
  return out;
}

/** Whether two points lie on one plane. */
function flush(s: Side, a: number, b: number): boolean {
  const n = s.normals[a]!;
  return dot(n, s.normals[b]!) > 0.995 && Math.abs(dot(add(s.at(a), scale(s.at(b), -1)), n)) < 1.5;
}

/** From the build toward the camera, in the build's frame. */
function lineOfSight({ azimuth, elevation }: View): Vec3 {
  const [az, el] = [(azimuth * Math.PI) / 180, (elevation * Math.PI) / 180];
  return [Math.sin(az) * Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el)];
}

function nameOf(model: Model, color: number): string {
  return (model.library.colors.get(color)?.name ?? `color ${color}`).replaceAll('_', ' ');
}
