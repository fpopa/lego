/** Rule 3: the build stands and holds together by itself, when finished and after each step. The method: docs/checker.md. */
import { add, dot, length, scale, type Vec3 } from '../transform.ts';
import { Groups, type Link } from './connection.ts';
import { gripSpots, isUpright, ring } from './contact.ts';
import { hasStud } from './mate.ts';
import { list, report, show, type Finding, type RuleReport } from './report.ts';
import type { Pair, Piece, Scene } from './scene.ts';
import type { Solver } from './solver.ts';
import type { Stages } from './stages.ts';
import { across, balance, cross, GROUND, velocity, type Body, type Force, type Motion } from './statics.ts';

/** Millinewton that friction holds at one spot where a brick touches a stud: measured, arXiv 2505.05469 and 2402.10711. */
export const STUD_GRIP = 980;
const GRAVITY = 9.81;

/**
 * Nobody has measured the rest, and bricks differ. So a build passes only if it holds with little
 * grip, and fails only if it does not hold with much; in between the answer is unknown.
 */
const LEVELS = {
  little: { stud: 0.8 * STUD_GRIP, other: 0.1 * STUD_GRIP },
  much: { stud: 1.25 * STUD_GRIP, other: 2 * STUD_GRIP },
} as const;
type Level = keyof typeof LEVELS;

/** `push`: only away from the first piece. `fixed`: any force. The other two hold up to their grip. */
type Kind = 'push' | 'fixed' | 'stud' | 'other';

interface Hold {
  readonly at: Vec3;
  readonly way: Vec3;
  readonly kind: Kind;
  /** Of the grip: less where one spot has to hold two ways at once. */
  readonly share: number;
}

/** Everything through which two pieces act on each other. */
interface Joint {
  readonly a: Piece;
  readonly b: Piece;
  readonly holds: readonly Hold[];
  readonly studs: number;
  /** Clips, pins, hinges: joints whose grip nobody has measured, by name. */
  readonly others: readonly string[];
  /** Set when it is not known to hold at all, with the reason. */
  readonly doubt?: string;
}

export function checkStability(all: readonly Stages[], solve: Solver): RuleReport {
  const findings: Finding[] = [];
  let count = 0;
  for (const stages of all) {
    const joints = findJoints(stages.scene, stages.links);
    const last = stages.steps.length - 1;
    const told = new Set<string>();
    // The finished model first: what is wrong there is not told again for every step on the way.
    for (const step of [last, ...Array.from({ length: last }, (_, i) => i)]) {
      count++;
      const pieces = stages.steps.slice(0, step + 1).flatMap((s) => s.flatMap((item) => item.pieces));
      const stage = new Stage(stages.scene, joints, pieces, solve);
      const when = nameOf(stages, step, last);
      for (const f of stage.check(when, stages.assembly !== undefined)) {
        if (step !== last && f.pieces.some((p) => told.has(p))) continue;
        f.pieces.forEach((p) => told.add(p));
        findings.push(f);
      }
    }
  }
  const scene = all.at(-1)!.scene;
  const grams = scene.pieces.reduce((sum, p) => sum + scene.mass(p).grams, 0);
  return report('stability', `${scene.pieces.length} pieces, about ${show(grams)} g; ${count} stages of building looked at`, findings);
}

function nameOf({ assembly }: Stages, step: number, last: number): string {
  if (assembly !== undefined) return `In assembly "${assembly}" after its step ${step + 1}`;
  return step === last ? 'When finished' : `After step ${step + 1}`;
}

function findJoints(scene: Scene, links: readonly Link[]): Joint[] {
  const byPair = new Map(links.map((l) => [`${l.a.index} ${l.b.index}`, l]));
  return scene.pairs.flatMap((pair): Joint[] => {
    const link = byPair.get(`${pair.a.index} ${pair.b.index}`);
    const holds: Hold[] = scene.contacts(pair.a, pair.b).map(({ at, way }) => ({ at, way, kind: 'push', share: 1 }));
    const others: string[] = [];
    const studs = holdStuds(pair, link, holds);
    for (const mate of pair.mates) {
      if (mate.name === 'stud in hole') continue;
      others.push(mate.name);
      holdOther(mate, mate.name === 'ball in socket', holds);
    }
    if (link?.basis === 'shape') {
      if (link.peg && !link.peg.isStud) {
        others.push(link.how);
        holdOther(link.peg, false, holds);
      } else if (!link.peg) weld(add(scale(add(pair.a.box.min, pair.a.box.max), 0.25), scale(add(pair.b.box.min, pair.b.box.max), 0.25)), holds);
    }
    if (link?.basis === 'possible') weld(scale(add(pair.b.box.min, pair.b.box.max), 0.5), holds);
    if (holds.length === 0) return [];
    return [{ a: pair.a, b: pair.b, holds, studs, others, ...(link?.basis === 'possible' && { doubt: link.how }) }];
  });
}

/** Studs in their holes. Returns how many there are. */
function holdStuds({ a, b, mates }: Pair, link: Link | undefined, holds: Hold[]): number {
  const studs = mates
    .filter((m) => m.name === 'stud in hole')
    .map((m) => ({ ...m, other: hasStud(a.connections[m.a]!.connection) ? b : a }));
  if (link?.peg?.isStud) studs.push({ ...link.peg, name: '', a: 0, b: 0, other: link.peg.owner === a ? b : a });
  const [first] = studs;
  if (!first) return 0;
  for (const stud of studs) {
    const upright = isUpright(stud.axis);
    for (const at of gripSpots(stud, stud.other)) {
      holds.push({ at, way: stud.axis, kind: 'stud', share: upright ? 1 : Math.SQRT1_2 });
      // Weight can only twist a brick around a stud that points sideways.
      if (!upright) holds.push({ at, way: around(stud, at), kind: 'stud', share: Math.SQRT1_2 });
    }
  }
  // Sideways a stud holds like a peg. Two of them, far apart, already stop every sliding and turning.
  const far = studs.reduce((p, q) => (apart(first, q) > apart(first, p) ? q : p));
  for (const stud of new Set([first, far])) {
    for (const way of across(stud.axis)) holds.push({ at: stud.at, way, kind: 'fixed', share: 1 });
  }
  return studs.length;
}

/** A pin, bar, axle, clip, hinge or ball: it cannot leave sideways; sliding and turning are held by friction. */
function holdOther(joint: { at: Vec3; axis: Vec3; radius: number; length: number }, ball: boolean, holds: Hold[]): void {
  const { at, axis, length: long } = joint;
  const radius = Math.max(2, joint.radius);
  const ends = long < 2 ? [at] : [-0.5, 0.5].map((s) => add(at, scale(axis, s * long)));
  for (const end of ends) {
    for (const way of across(axis)) holds.push({ at: end, way, kind: 'fixed', share: 1 });
    for (const spot of ring({ at: end, axis, radius }, 4)) {
      holds.push({ at: spot, way: axis, kind: 'other', share: Math.SQRT1_2 });
      holds.push({ at: spot, way: around(joint, spot), kind: 'other', share: Math.SQRT1_2 });
    }
  }
  if (ball) holds.push({ at, way: axis, kind: 'fixed', share: 1 });
}

/** Makes one body of two pieces. */
function weld(at: Vec3, holds: Hold[]): void {
  for (const from of [[0, 0, 0], [10, 0, 0], [0, 10, 10]] as const) {
    for (const way of [[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const) holds.push({ at: add(at, from), way, kind: 'fixed', share: 1 });
  }
}

function around({ at, axis }: { at: Vec3; axis: Vec3 }, spot: Vec3): Vec3 {
  const t = cross(axis, add(spot, scale(at, -1)));
  return scale(t, 1 / length(t));
}

function apart(p: { at: Vec3 }, q: { at: Vec3 }): number {
  return length(add(p.at, scale(q.at, -1)));
}

/** Slower than this, in the solver's own measure, is standing still. */
const STILL = 1e-5;

/** The pieces that are there at one moment of building. */
class Stage {
  readonly #scene: Scene;
  readonly #pieces: readonly Piece[];
  readonly #joints: readonly Joint[];
  readonly #bodies: readonly Body[];
  /** By piece index: its place among the bodies. */
  readonly #place: ReadonlyMap<number, number>;
  readonly #feet: readonly { readonly body: number; readonly at: Vec3 }[];
  readonly #solve: Solver;

  constructor(scene: Scene, joints: readonly Joint[], pieces: readonly Piece[], solve: Solver) {
    this.#scene = scene;
    this.#pieces = pieces;
    this.#solve = solve;
    this.#place = new Map(pieces.map((p, i) => [p.index, i]));
    this.#joints = joints.filter((j) => this.#place.has(j.a.index) && this.#place.has(j.b.index));
    this.#bodies = pieces.map((p) => {
      const { grams, center } = scene.mass(p);
      return { weight: grams * GRAVITY, center };
    });
    let table = -Infinity;
    for (const p of [...pieces].sort((p, q) => q.box.max[1] - p.box.max[1])) {
      if (p.box.max[1] <= table) break;
      table = Math.max(table, scene.footprint(p).level);
    }
    this.#feet = pieces.flatMap((p, body) => {
      if (p.box.max[1] < table - 0.5) return [];
      return scene.footprint(p).points.filter((at) => at[1] >= table - 0.5).map((at) => ({ body, at }));
    });
  }

  /** `inHand`: a sub-assembly can be held while it is built, so it need not stand. */
  check(when: string, inHand: boolean): Finding[] {
    const [onTable, careful] = this.#balance('little', false);
    if (onTable) return [];
    if (!inHand) {
      const [holds, motions] = this.#balance('much', false);
      return this.#explain(when, holds ? 'unknown' : 'fail', holds ? careful : motions);
    }
    const [held, inHandCareful] = this.#balance('little', true);
    if (held) return [];
    const [holds, motions] = this.#balance('much', true);
    return this.#explain(when, holds ? 'unknown' : 'fail', holds ? inHandCareful : motions);
  }

  #balance(level: Level, inHand: boolean): [holds: boolean, motions: readonly Motion[]] {
    const forces: Force[] = [];
    for (const { a, b, holds, doubt } of this.#joints) {
      const [i, j] = [this.#place.get(a.index)!, this.#place.get(b.index)!];
      for (const { at, way, kind, share } of holds) {
        if (doubt !== undefined && level === 'little' && kind !== 'push') continue;
        const most = kind === 'push' || kind === 'fixed' ? Infinity : LEVELS[level][kind] * share;
        forces.push({ a: i, b: j, at, way, min: kind === 'push' ? 0 : -most, max: most });
      }
    }
    if (inHand) {
      const heaviest = this.#bodies.reduce((p, b, i) => (b.weight > this.#bodies[p]!.weight ? i : p), 0);
      const grip: Hold[] = [];
      weld(this.#bodies[heaviest]!.center, grip);
      for (const { at, way } of grip) forces.push({ a: GROUND, b: heaviest, at, way, min: -Infinity, max: Infinity });
    } else {
      for (const { body, at } of this.#feet) forces.push({ a: GROUND, b: body, at, way: [0, -1, 0], min: 0, max: Infinity });
    }
    const { holds, motions } = balance(this.#bodies, forces, this.#solve);
    return [holds, motions];
  }

  /** From how the pieces start to move: which ones come down together, and what gives way. */
  #explain(when: string, verdict: 'fail' | 'unknown', motions: readonly Motion[]): Finding[] {
    const speed = (i: number, at: Vec3): Vec3 => velocity(this.#bodies[i]!, motions[i]!, at);
    const moves = motions.map((m) => length(m.move) > STILL || length(m.spin) > STILL);
    const together = new Groups(this.#pieces.length);
    const rigid = new Groups(this.#pieces.length);
    const giving: { joint: Joint; i: number; j: number }[] = [];
    for (const joint of this.#joints) {
      const [i, j] = [this.#place.get(joint.a.index)!, this.#place.get(joint.b.index)!];
      if (!moves[i] && !moves[j]) continue;
      const gives = joint.holds.some(({ at }) => length(add(speed(i, at), scale(speed(j, at), -1))) > STILL);
      if (gives) giving.push({ joint, i, j });
      else rigid.unite(i, j);
      if (moves[i] && moves[j]) together.unite(i, j);
    }
    const findings: Finding[] = [];
    const moving = this.#pieces.map((_, i) => i).filter((i) => moves[i]);
    for (const group of Map.groupBy(moving, (i) => together.of(i)).values()) {
      const falls = group.reduce((sum, i) => sum + this.#bodies[i]!.weight * motions[i]!.move[1], 0);
      if (falls <= STILL) continue;
      const inside = new Set(group);
      const gives = giving.filter(({ i, j }) => inside.has(i) || inside.has(j));
      const whole = group.length === this.#pieces.length && gives.every(({ joint }) => joint.studs + joint.others.length === 0);
      const message = whole ? this.#tips(when, verdict, group) : this.#comesOff(when, verdict, group, gives);
      findings.push({ verdict, pieces: group.map((i) => this.#pieces[i]!.path), message });
    }
    if (findings.length > 0) return findings;
    // Never expected; but a stage that does not hold must not pass because nobody could say why.
    return [{ verdict, pieces: this.#pieces.map((p) => p.path), message: `${when}, the build does not hold, and what gives way could not be told.` }];
  }

  #weight(group: readonly number[]): { grams: number; center: Vec3 } {
    const weight = group.reduce((sum, i) => sum + this.#bodies[i]!.weight, 0);
    const center = group.reduce<Vec3>((sum, i) => add(sum, scale(this.#bodies[i]!.center, this.#bodies[i]!.weight / weight)), [0, 0, 0]);
    return { grams: weight / GRAVITY, center };
  }

  #tips(when: string, verdict: 'fail' | 'unknown', group: readonly number[]): string {
    const { grams, center } = this.#weight(group);
    const out = beyond(center, this.#feet.map((f) => f.at));
    const how = verdict === 'fail' ? 'the build tips over' : 'the build may tip over';
    return (
      `${when}, ${how}: its center of gravity (${show(grams)} g at ${show(center)}) lies ${show(length(out))} LDU outside the area it stands on. ` +
      `Widen the base by at least that much in the direction ${show(scale(out, 1 / Math.max(1e-9, length(out))))}, or move weight the other way.`
    );
  }

  #comesOff(when: string, verdict: 'fail' | 'unknown', group: readonly number[], gives: readonly { joint: Joint; i: number; j: number }[]): string {
    const names = list(group.map((i) => this.#pieces[i]!.path));
    const { grams, center } = this.#weight(group);
    const holding = gives.filter(({ joint }) => joint.studs + joint.others.length > 0 || joint.doubt !== undefined);
    const inside = new Set(group);
    const lies = `about ${show(grams)} g with the center of gravity at ${show(center)}`;
    if (holding.length === 0) {
      return `${when}, nothing holds ${names} up (${lies}). Put something under it, or join it to what stands.`;
    }
    const joints = holding.slice(0, 3).map(({ joint, i, j }) => {
      const pair = inside.has(i) && !inside.has(j) ? [joint.a, joint.b] : [joint.b, joint.a];
      return `"${pair[0]!.path}" from "${pair[1]!.path}" (${this.#means(joint)})`;
    });
    const more = holding.length > 3 ? ` and ${holding.length - 3} more` : '';
    if (verdict === 'fail') {
      return (
        `${when}, ${names} cannot hold: ${lies}. What gives way: ${joints.join(', ')}${more}. ` +
        `Support that side from below, move the joint nearer to the weight, or join it by more studs.`
      );
    }
    return `${when}, it cannot be told whether ${names} will hold: ${lies}. It hangs on ${joints.join(', ')}${more}. ${why(holding.map((h) => h.joint))}`;
  }

  #means({ studs, others, doubt }: Joint): string {
    const parts = [...(studs > 0 ? [`${studs} ${studs === 1 ? 'stud' : 'studs'}`] : []), ...new Set(others)];
    return doubt ?? parts.join(', ');
  }
}

function why(joints: readonly Joint[]): string {
  if (joints.some((j) => j.doubt !== undefined)) return 'Nobody has described one of these joints.';
  if (joints.some((j) => j.others.length > 0)) return 'How stiff such a joint is has not been measured; studs would be sure.';
  return 'The load is within a quarter of what studs can hold; one more stud or a support would settle it.';
}

/** How far, and which way, a point lies outside the area around `feet`, seen from above. */
function beyond(point: Vec3, feet: readonly Vec3[]): Vec3 {
  const flat = (v: Vec3): Vec3 => [v[0], 0, v[2]];
  const p = flat(point);
  let best: Vec3 | undefined;
  for (const a of feet) {
    for (const b of feet) {
      const [from, side] = [flat(a), add(flat(b), scale(flat(a), -1))];
      const t = Math.max(0, Math.min(1, dot(add(p, scale(from, -1)), side) / Math.max(1e-9, dot(side, side))));
      const out = add(p, scale(add(from, scale(side, t)), -1));
      if (!best || length(out) < length(best)) best = out;
    }
  }
  return best ?? [0, 0, 0];
}
