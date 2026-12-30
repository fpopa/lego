/** Rule 4: every piece can be brought to its place when its step comes, and joins something there. */
import { add, column, dot, length, scale, type Vec3 } from '../transform.ts';
import { TOLERANCE, JOINT_TOLERANCE } from './collision.ts';
import { GAP } from './contact.ts';
import { DIRECTIONS, linkOf, type Link } from './connection.ts';
import { clipMouth, type Mate } from './mate.ts';
import { list, report, show, type Accepted, type Finding, type RuleReport } from './report.ts';
import type { Box, Pair, Piece, Scene } from './scene.ts';
import { across } from './statics.ts';
import { stepName, type Item, type Stages } from './stages.ts';

/** Room for the lip of a pin or the ridge of a bar, LDU: it is squeezed on the way in. */
const SQUEEZE = 2.5;
/** Height of a stud, LDU, with the tolerance. */
const STUD = 4.5;
/** Joints that snap or bend open: how they go together says nothing about a rigid path. */
const SNAPS: ReadonlySet<string> = new Set(['clip on bar', 'hinge', 'ball in socket', 'matching halves']);
/** Closer to the middle than this is in the middle, as for a pane in its frame, LDU. */
const BESIDE = 4;

type Steps = readonly (readonly Item[])[];

export function checkOrder(all: readonly Stages[]): RuleReport {
  const findings: Finding[] = [];
  const accepted: Accepted[] = [];
  let count = 0;
  for (const stages of all) {
    const order = new Order(stages);
    for (let i = 0; i < stages.steps.length; i++) findings.push(...order.check(i, accepted));
    count += stages.steps.length;
  }
  return report('order', `${count} steps${all.length > 1 ? `, ${all.length - 1} assemblies built on their own` : ''}`, findings, accepted);
}

/** How a piece or a sub-assembly goes on: for showing it. */
export interface WayIn {
  /** The sub-assembly whose steps these are; undefined for the build itself. */
  readonly assembly?: string;
  /** Index of the step in that list. */
  readonly step: number;
  readonly path: string;
  /**
   * The direction it moves in as it goes on, length 1, in the build's frame or the assembly's.
   * Undefined when there is no way in.
   */
  readonly way?: Vec3;
  /** How far it goes that way, LDU. Before that it is clear of everything it goes past. */
  readonly distance: number;
  /** Set when something bars the way further back: from there it has to come in along this direction. */
  readonly before?: Vec3;
}

/** The way in of every item, in an order in which the items of a step can go on. */
export function findWaysIn(all: readonly Stages[]): WayIn[] {
  return all.flatMap((stages) => {
    const order = new Order(stages);
    return stages.steps.flatMap((_, step) =>
      order.waysIn(step).map((w) => ({ ...(stages.assembly !== undefined && { assembly: stages.assembly }), step, ...w })),
    );
  });
}

interface WayOut {
  readonly way: Vec3;
  readonly distance: number;
  /** The direction from there on. */
  readonly then?: Vec3;
}

interface Blocked {
  readonly item: Item;
  /** Along the way that is the least blocked. */
  readonly by: readonly Item[];
  readonly way: Vec3;
}

class Order {
  readonly #stages: Stages;
  readonly #scene: Scene;
  readonly #pairs = new Map<string, Pair>();
  readonly #links = new Map<Pair, Link | undefined>();
  readonly #near: Map<Piece, Piece[]>;
  readonly #owner = new Map<Piece, Item>();
  readonly #collisions = new Map<string, boolean>();
  readonly #blocking = new Map<string, boolean>();
  /** By step: the items that have something wrong with them as the build is. */
  readonly #wrong = new Map<number, ReadonlySet<Item>>();
  #main: ReadonlySet<Item> | undefined;

  constructor(stages: Stages) {
    this.#stages = stages;
    this.#scene = stages.scene;
    this.#near = new Map(this.#scene.pieces.map((p) => [p, []]));
    for (const pair of this.#scene.pairs) {
      this.#pairs.set(`${pair.a.index} ${pair.b.index}`, pair);
      this.#near.get(pair.a)!.push(pair.b);
      this.#near.get(pair.b)!.push(pair.a);
    }
    for (const item of stages.steps.flat()) for (const p of item.pieces) this.#owner.set(p, item);
  }

  check(i: number, accepted: Accepted[]): Finding[] {
    const { steps } = this.#stages;
    const name = stepName(this.#stages, i);
    const findings: Finding[] = [];
    const loose = this.#loose(steps, i);
    for (const { item, maybe } of loose) {
      const pieces = item.pieces.map((p) => p.path);
      if (maybe) {
        findings.push({ verdict: 'unknown', pieces, message: `${name}: it cannot be told whether "${item.path}" joins anything that is there: ${maybe}.` });
        continue;
      }
      const later = this.#liesOnTable(item, i) ? this.#joinedLater(item, i) : undefined;
      if (later !== undefined) {
        const hint = later === i + 1 ? '' : ` Joining it sooner would keep it from sliding away: until then it lies loose for ${later - i} steps.`;
        accepted.push({ pieces, message: `${name}: "${item.path}" lies on the table until step ${later + 1} joins it to the rest.${hint}` });
      } else {
        const what = i === 0 ? 'the other pieces of this step' : 'anything that is there';
        findings.push({ verdict: 'fail', pieces, message: `${name}: "${item.path}" does not join ${what}.${this.#whenJoined(item, i)}` });
      }
    }
    for (const { item, by, way } of this.#blocked(steps, i)) {
      findings.push({
        verdict: 'fail',
        pieces: item.pieces.map((p) => p.path),
        message:
          `${name}: "${item.path}" cannot be brought to its place, neither straight nor with one turn; ` +
          `the least blocked way, moving along ${show(flip(way))}, is barred by ${list(by.map((b) => b.path))}.${this.#whenFree(item, by, i)}`,
      });
    }
    return findings;
  }

  #liesOnTable(item: Item, i: number): boolean {
    const standing = this.#stages.steps.slice(0, i + 1).flatMap((s) => s.flatMap((x) => x.pieces));
    const table = this.#scene.table(standing);
    return item.pieces.some((p) => p.box.max[1] >= table - GAP && this.#scene.footprint(p).level >= table - GAP);
  }

  /**
   * The first later step after which an item hangs together with the rest: with the pieces that are
   * there and end up in the build's main part, or, if there are none, with anything. Pieces that
   * nothing ever joins to the main part are no reason to refuse the others.
   */
  #joinedLater(item: Item, i: number): number | undefined {
    const { steps } = this.#stages;
    this.#main ??= this.#findMain();
    if (!this.#main.has(item)) return undefined;
    const rest = new Set(steps.slice(0, i + 1).flat().filter((x) => x !== item && this.#main!.has(x)));
    for (let k = i + 1; k < steps.length; k++) {
      const present = new Set(steps.slice(0, k + 1).flat());
      const reached = new Set([item]);
      // A set is walked in the order things are added, also while it grows.
      for (const x of reached) {
        for (const own of x.pieces) {
          for (const other of this.#near.get(own)!) {
            const owner = this.#owner.get(other)!;
            if (!present.has(owner) || reached.has(owner)) continue;
            const link = this.#link(own, other);
            if (!link || link.basis === 'possible') continue;
            if (rest.size === 0 || rest.has(owner)) return k;
            reached.add(owner);
          }
        }
      }
    }
    return undefined;
  }

  /** The items that hang together in the finished build; of several such groups the largest. */
  #findMain(): ReadonlySet<Item> {
    const left = new Set(this.#stages.steps.flat());
    let main = new Set<Item>();
    for (const start of left) {
      const group = new Set([start]);
      for (const x of group) {
        left.delete(x);
        for (const own of x.pieces) {
          for (const other of this.#near.get(own)!) {
            const link = this.#link(own, other);
            if (link && link.basis !== 'possible') group.add(this.#owner.get(other)!);
          }
        }
      }
      if (group.size > main.size) main = group;
    }
    return main;
  }

  /** New items that nothing holds: neither what stands nor another item of the step. */
  #loose(steps: Steps, i: number): { item: Item; maybe?: string }[] {
    const present = new Set(steps.slice(0, i + 1).flat());
    if (present.size === 1) return [];
    return steps[i]!.flatMap((item) => {
      const { joined, maybe } = this.#joins(item, present);
      return joined ? [] : [{ item, ...(maybe !== undefined && { maybe }) }];
    });
  }

  #joins(item: Item, present: ReadonlySet<Item>): { joined?: Item; maybe?: string } {
    let maybe: string | undefined;
    for (const own of item.pieces) {
      for (const other of this.#near.get(own)!) {
        const owner = this.#owner.get(other)!;
        if (owner === item || !present.has(owner)) continue;
        const link = this.#link(own, other);
        if (link && link.basis !== 'possible') return { joined: owner };
        maybe ??= link?.how;
      }
    }
    return maybe === undefined ? {} : { maybe };
  }

  #pair(p: Piece, q: Piece): Pair | undefined {
    return this.#pairs.get(p.index < q.index ? `${p.index} ${q.index}` : `${q.index} ${p.index}`);
  }

  #link(p: Piece, q: Piece): Link | undefined {
    const pair = this.#pair(p, q);
    if (!pair) return undefined;
    if (!this.#links.has(pair)) this.#links.set(pair, linkOf(this.#scene, pair));
    return this.#links.get(pair);
  }

  waysIn(i: number): Omit<WayIn, 'assembly' | 'step'>[] {
    const { free, stuck } = this.#takeApart(this.#stages.steps, i);
    return [
      ...stuck.map((item) => ({ path: item.path, distance: 0 })),
      // Taken off last, put on first.
      ...free.toReversed().map(({ item, out }) => ({
        path: item.path,
        way: flip(out.way),
        distance: out.distance,
        ...(out.then && { before: flip(out.then) }),
      })),
    ];
  }

  /** Items of a step that cannot go in. */
  #blocked(steps: Steps, i: number): Blocked[] {
    const { stuck } = this.#takeApart(steps, i);
    const standing = steps.slice(0, i).flat();
    return stuck.map((item) => {
      const others = [...standing, ...stuck.filter((x) => x !== item)];
      const tries = this.#ways(item, new Set(others)).map((way) => ({ item, way, by: others.filter((o) => this.#stops(o, item, way)) }));
      return tries.reduce((best, t) => (t.by.length < best.by.length ? t : best));
    });
  }

  /**
   * Finds the ways in by taking a step apart: whatever can leave goes, and since that only makes
   * room for the others, the order in which they are tried does not matter.
   */
  #takeApart(steps: Steps, i: number): { free: { item: Item; out: WayOut }[]; stuck: Item[] } {
    const standing = steps.slice(0, i).flat().reverse();
    const free: { item: Item; out: WayOut }[] = [];
    // What went on last is the likeliest to be free, and to be in the way of the rest.
    let left = [...steps[i]!].reverse();
    for (let before = Infinity; left.length > 0 && left.length < before; ) {
      before = left.length;
      for (const item of [...left]) {
        const out = this.#wayOut(item, [...left.filter((x) => x !== item), ...standing]);
        if (!out) continue;
        free.push({ item, out });
        left = left.filter((x) => x !== item);
      }
    }
    return { free, stuck: left };
  }

  /** Straight out; or straight off what it is joined to, and from there straight out another way. */
  #wayOut(item: Item, others: readonly Item[]): WayOut | undefined {
    const ways = this.#ways(item, new Set(others));
    const way = ways.find((w) => !others.some((o) => this.#stops(o, item, w)));
    if (way) return { way, distance: Math.ceil(clearance(item, others, way)) };
    const joined = others.filter((o) => this.#isJoined(item, o));
    for (const first of this.#axes(item, new Set(others))) {
      const distance = Math.ceil(clearance(item, joined, first)) + 1;
      if (others.some((o) => this.#stops(o, item, first, distance))) continue;
      const away: Item = { ...item, pieces: item.pieces.map((p) => moved(p, scale(first, distance))) };
      const then = DIRECTIONS.find((w) => !others.some((o) => this.#stops(o, away, w)));
      if (then) return { way: first, distance, then };
    }
    return undefined;
  }

  #isJoined(item: Item, other: Item): boolean {
    return item.pieces.some((p) => other.pieces.some((q) => (this.#pair(p, q)?.mates.length ?? 0) > 0));
  }

  /** Whether one item is in the way when another leaves. */
  #stops(other: Item, item: Item, way: Vec3, distance?: number): boolean {
    // Two that run into each other where they stand are the collision rule's to tell.
    return other.pieces.some((q) => item.pieces.some((p) => this.#bars(q, p, way, distance))) && !this.#collide(item, other);
  }

  /** Directions to try: along the item's own joints first, then the 26 of a cube. */
  #ways(item: Item, others: ReadonlySet<Item>): Vec3[] {
    return distinct([...this.#axes(item, others), ...DIRECTIONS]);
  }

  /** Along the item's joints, the way it comes off those that snap, and up. */
  #axes(item: Item, others: ReadonlySet<Item>): Vec3[] {
    const [firm, snapping, along]: [Vec3[], Vec3[], Vec3[]] = [[], [], []];
    for (const piece of item.pieces) {
      for (const other of this.#near.get(piece)!) {
        if (!others.has(this.#owner.get(other)!)) continue;
        const pair = this.#pair(piece, other)!;
        for (const mate of pair.mates) {
          const snaps = SNAPS.has(mate.name);
          // Upwards first: most pieces are put on from above.
          (snaps ? along : firm).push(...(mate.axis[1] <= 0 ? [mate.axis, flip(mate.axis)] : [flip(mate.axis), mate.axis]));
          if (snaps) snapping.push(...this.#offSnap(pair, mate, piece, other));
        }
      }
    }
    return distinct([...firm, ...snapping, ...along, [0, -1, 0]]);
  }

  /** The ways in which a piece comes off a joint that snaps, the likeliest first. */
  #offSnap(pair: Pair, mate: Mate, piece: Piece, other: Piece): Vec3[] {
    const [own, its] = pair.a === piece ? [mate.a, mate.b] : [mate.b, mate.a];
    const clip = [piece.connections[own]!.connection, other.connections[its]!.connection].find((c) => c.kind === 'clip');
    if (clip) {
      const mouth = clipMouth(clip);
      return [clip === piece.connections[own]!.connection ? flip(mouth) : mouth];
    }
    // Where the joint sits off the other piece's middle, the piece comes off on that side; else on
    // the side where its own middle is.
    const middle = ({ box: { min, max } }: Piece): Vec3 => scale(add(min, max), 0.5);
    const across = (v: Vec3): Vec3 => (mate.name === 'ball in socket' ? v : add(v, scale(mate.axis, -dot(v, mate.axis))));
    const side = [mate.at, middle(piece)].map((at) => across(add(at, flip(middle(other))))).find((v) => length(v) > BESIDE);
    const sides = ([1, 0, 2] as const).flatMap((k) => [flip(column(other.rotation, k)), column(other.rotation, k)]);
    if (side) return [sides.reduce((best, way) => (dot(way, side) > dot(best, side) ? way : best))];
    // One in the other: out through the open side. Elsewhere this rule lets the halves pass through each other.
    return sides.filter((way) => !this.#scene.blocks(other, piece, way, SQUEEZE));
  }

  #collide(item: Item, other: Item): boolean {
    const key = `${item.path} ${other.path}`;
    let found = this.#collisions.get(key);
    if (found === undefined) {
      const inside = new Set(other.pieces.map((q) => q.index));
      found = item.pieces.some((p) =>
        this.#near.get(this.#scene.pieces[p.index]!)!.some((q) => {
          if (!inside.has(q.index)) return false;
          const pair = this.#pair(p, q)!;
          return this.#scene.overlap(pair.a, pair.b, pair.mates.length > 0 ? SQUEEZE : TOLERANCE) !== undefined;
        }),
      );
      this.#collisions.set(key, found);
    }
    return found;
  }

  /** `piece` may have been moved away from its place; then it is joined to nothing any more. */
  #bars(other: Piece, piece: Piece, way: Vec3, distance = Infinity): boolean {
    const ahead = farthest(other, way) + farthest(piece, flip(way));
    if (ahead <= TOLERANCE) return false;
    const pair = piece === this.#scene.pieces[piece.index] ? this.#pair(piece, other) : undefined;
    let tolerance = TOLERANCE;
    if (pair && pair.mates.length > 0) {
      if (pair.mates.some((m) => SNAPS.has(m.name))) return false;
      // A peg leaves its hole along its axis and no other way.
      if (pair.mates.some((m) => Math.abs(dot(m.axis, way)) < 0.999)) return true;
      const studs = pair.mates.every((m) => m.name === 'stud in hole');
      // Straight off studs that are all that sticks out: the everyday case, and it is free.
      if (studs && ahead <= STUD) return false;
      tolerance = studs ? JOINT_TOLERANCE : SQUEEZE;
    }
    if (!sweepsOver(piece.box, other.box, way) || !this.#blocks(other, piece, way, tolerance, distance)) return false;
    // Locked by shape alone, as a tire on its rim, or not described: it bends or snaps in a way nobody wrote down.
    return pair === undefined || pair.mates.length > 0 || this.#link(piece, other) === undefined;
  }

  /** Advice for an item that joins nothing yet: the step in which it would. */
  /** The scene's answer. For pieces in their places it is kept by number, since looking it up by place takes longer than most else here. */
  #blocks(other: Piece, piece: Piece, way: Vec3, tolerance: number, distance: number): boolean {
    if (piece !== this.#scene.pieces[piece.index]) return this.#scene.blocks(other, piece, way, tolerance, distance);
    const key = `${piece.index} ${other.index} ${tolerance} ${distance} ${way[0]} ${way[1]} ${way[2]}`;
    let found = this.#blocking.get(key);
    if (found === undefined) this.#blocking.set(key, (found = this.#scene.blocks(other, piece, way, tolerance, distance)));
    return found;
  }

  #whenJoined(item: Item, i: number): string {
    const { steps } = this.#stages;
    for (let k = i + 1; k < steps.length; k++) {
      const { joined } = this.#joins(item, new Set(steps[k]!));
      if (!joined) continue;
      if (this.#works(item, i, k)) return ` Move it to step ${k + 1}, which adds "${joined.path}", which it joins.`;
      if (this.#works(joined, k, i)) return ` Put "${joined.path}", which it joins, into this step too, instead of step ${k + 1}.`;
      return ` The first piece it joins is "${joined.path}", in step ${k + 1}.`;
    }
    return ' Nothing in a later step joins it either.';
  }

  /** Advice for an item that cannot get in: the step in which it could, or which others should wait for it. */
  #whenFree(item: Item, by: readonly Item[], i: number): string {
    const first = Math.min(...by.map((b) => b.step));
    for (let k = first; k >= 0 && k < i; k--) {
      if (this.#works(item, i, k)) return ` Move it to step ${k + 1}${k === first ? `, before "${by.find((b) => b.step === first)!.path}" goes on` : ''}.`;
    }
    const [only] = by;
    if (by.length === 1 && only!.step < i && this.#works(only!, only!.step, i)) {
      return ` Move "${only!.path}" from step ${only!.step + 1} to this step, to go on after it.`;
    }
    return ' No other step for it was found: its place is closed in, so change the design there.';
  }

  /** Whether moving an item from one step to another gives it a way in and a joint, and spoils nothing in between. */
  #works(item: Item, from: number, to: number): boolean {
    const { steps } = this.#stages;
    const moved = steps.map((s, k) => (k === from ? s.filter((x) => x !== item) : k === to ? [...s, item] : s));
    for (let k = Math.min(from, to); k <= Math.max(from, to); k++) {
      const wrong = (s: Steps): Set<Item> => new Set([...this.#loose(s, k), ...this.#blocked(s, k)].map((x) => x.item));
      const before = this.#wrong.get(k) ?? wrong(steps);
      this.#wrong.set(k, before);
      if ([...wrong(moved)].some((x) => x === item || !before.has(x))) return false;
    }
    return true;
  }
}

/** How far an item has to go until its box has passed those of the pieces it passes. */
function clearance(item: Item, others: readonly Item[], way: Vec3): number {
  const sides = across(way);
  let most = 0;
  for (const p of item.pieces) {
    for (const q of others.flatMap((o) => o.pieces)) {
      const passes = sides.every((s) => farthest(p, s) > -farthest(q, flip(s)) && farthest(q, s) > -farthest(p, flip(s)));
      if (passes) most = Math.max(most, farthest(q, way) + farthest(p, flip(way)));
    }
  }
  return most;
}

function distinct(ways: readonly Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  for (const d of ways) if (!out.some((w) => dot(w, d) > 0.9999)) out.push(d);
  return out;
}

function moved(piece: Piece, by: Vec3): Piece {
  return { ...piece, position: add(piece.position, by), box: { min: add(piece.box.min, by), max: add(piece.box.max, by) } };
}

function flip([x, y, z]: Vec3): Vec3 {
  return [0 - x, 0 - y, 0 - z];
}

/** The farthest a piece's box reaches in a direction. */
function farthest({ box }: Piece, way: Vec3): number {
  return [0, 1, 2].reduce((sum, k) => sum + Math.max(way[k]! * box.min[k]!, way[k]! * box.max[k]!), 0);
}

/** Whether a box that leaves along `way` can meet another at all: seen along the way, they have to cover each other. */
function sweepsOver(a: Box, b: Box, way: Vec3): boolean {
  return across(way).every((side) => {
    const [p, q] = [reach(a, side), reach(b, side)];
    return p[0] < q[1] && q[0] < p[1];
  });
}

function reach({ min, max }: Box, d: Vec3): [number, number] {
  const ends = ([0, 1, 2] as const).map((k) => [d[k] * min[k], d[k] * max[k]] as const);
  return [ends.reduce((sum, [p, q]) => sum + Math.min(p, q), 0), ends.reduce((sum, [p, q]) => sum + Math.max(p, q), 0)];
}
