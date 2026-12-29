/** Rule 4: every piece can be brought to its place when its step comes, and joins something there. */
import { dot, scale, type Vec3 } from '../transform.ts';
import { TOLERANCE, JOINT_TOLERANCE } from './collision.ts';
import { DIRECTIONS, linkOf, type Link } from './connection.ts';
import { list, report, show, type Finding, type RuleReport } from './report.ts';
import type { Pair, Piece, Scene } from './scene.ts';
import { stepName, type Item, type Stages } from './stages.ts';

/** Room for the lip of a pin or the ridge of a bar, LDU: it is squeezed on the way in. */
const SQUEEZE = 2.5;
/** Joints that snap or bend open: how they go together says nothing about a rigid path. */
const SNAPS: ReadonlySet<string> = new Set(['clip on bar', 'hinge', 'ball in socket', 'matching halves']);

type Steps = readonly (readonly Item[])[];

export function checkOrder(all: readonly Stages[]): RuleReport {
  const findings: Finding[] = [];
  let count = 0;
  for (const stages of all) {
    const order = new Order(stages);
    for (let i = 0; i < stages.steps.length; i++) findings.push(...order.check(i));
    count += stages.steps.length;
  }
  return report('order', `${count} steps${all.length > 1 ? `, ${all.length - 1} assemblies built on their own` : ''}`, findings);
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

  check(i: number): Finding[] {
    const { steps } = this.#stages;
    const name = stepName(this.#stages, i);
    const findings: Finding[] = [];
    const loose = this.#loose(steps, i);
    for (const { item, maybe } of loose) {
      const pieces = item.pieces.map((p) => p.path);
      if (maybe) {
        findings.push({ verdict: 'unknown', pieces, message: `${name}: it cannot be told whether "${item.path}" joins anything that is there: ${maybe}.` });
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
          `${name}: "${item.path}" cannot be brought to its place in a straight line; ` +
          `the least blocked way, moving along ${show(scale(way, -1))}, is barred by ${list(by.map((b) => b.path))}.${this.#whenFree(item, by, i)}`,
      });
    }
    return findings;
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

  /**
   * Items of a step that cannot go in. Found by taking the step apart: whatever can leave goes, and
   * since that only makes room for the others, the order in which they are tried does not matter.
   */
  #blocked(steps: Steps, i: number): Blocked[] {
    const standing = steps.slice(0, i).flat();
    let left = [...steps[i]!];
    if (standing.length === 0 && left.length === 1) return [];
    for (;;) {
      const stuck: Blocked[] = [];
      const gone = new Set<Item>();
      for (const item of left) {
        const others = [...standing, ...left.filter((x) => x !== item && !gone.has(x))];
        const barred = this.#wayOut(item, others);
        if (barred) stuck.push({ item, ...barred });
        else gone.add(item);
      }
      if (gone.size === 0 || stuck.length === 0) return stuck;
      left = left.filter((x) => !gone.has(x));
    }
  }

  /** Undefined when there is a free way; otherwise what bars the best one. */
  #wayOut(item: Item, others: readonly Item[]): { by: Item[]; way: Vec3 } | undefined {
    let best: { by: Item[]; way: Vec3 } | undefined;
    for (const way of this.#ways(item, new Set(others))) {
      const by: Item[] = [];
      for (const other of others) {
        if (best && by.length >= best.by.length) break;
        if (other.pieces.some((q) => item.pieces.some((p) => this.#bars(q, p, way)))) by.push(other);
      }
      if (by.length === 0) return undefined;
      if (!best || by.length < best.by.length) best = { by, way };
    }
    return best;
  }

  /** Directions to try: along the item's own joints first, then the 26 of a cube. */
  #ways(item: Item, others: ReadonlySet<Item>): Vec3[] {
    const ways: Vec3[] = [];
    const put = (d: Vec3): void => {
      if (!ways.some((w) => dot(w, d) > 0.9999)) ways.push(d);
    };
    for (const p of item.pieces) {
      for (const q of this.#near.get(p)!) {
        if (!others.has(this.#owner.get(q)!)) continue;
        for (const { axis } of this.#pair(p, q)!.mates) {
          // Upwards first: most pieces are put on from above.
          const up = axis[1] <= 0 ? axis : scale(axis, -1);
          put(up);
          put(scale(up, -1));
        }
      }
    }
    DIRECTIONS.forEach(put);
    return ways;
  }

  #bars(other: Piece, piece: Piece, way: Vec3): boolean {
    if (farthest(other, way) <= -farthest(piece, scale(way, -1)) + TOLERANCE) return false;
    const pair = this.#pair(piece, other);
    let tolerance = TOLERANCE;
    if (pair && pair.mates.length > 0) {
      if (pair.mates.some((m) => SNAPS.has(m.name))) return false;
      tolerance = pair.mates.every((m) => m.name === 'stud in hole') ? JOINT_TOLERANCE : SQUEEZE;
    }
    // They run into each other where they stand: that is the collision rule's to tell.
    if (pair && this.#scene.overlap(pair.a, pair.b, tolerance)) return false;
    if (!this.#scene.blocks(other, piece, way, tolerance)) return false;
    // Locked by shape alone, as a tire on its rim, or not described: it bends or snaps in a way nobody wrote down.
    return pair === undefined || pair.mates.length > 0 || this.#link(piece, other) === undefined;
  }

  /** Advice for an item that joins nothing yet: the step in which it would. */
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
    if (moved[from]!.length === 0) return false;
    for (let k = Math.min(from, to); k <= Math.max(from, to); k++) {
      const wrong = (s: Steps): Set<Item> => new Set([...this.#loose(s, k), ...this.#blocked(s, k)].map((x) => x.item));
      const before = wrong(steps);
      if ([...wrong(moved)].some((x) => x === item || !before.has(x))) return false;
    }
    return true;
  }
}

/** The farthest a piece's box reaches in a direction. */
function farthest({ box }: Piece, way: Vec3): number {
  return [0, 1, 2].reduce((sum, k) => sum + Math.max(way[k]! * box.min[k]!, way[k]! * box.max[k]!), 0);
}
