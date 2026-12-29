/** Rule 3: the build stands and holds together by itself, when finished and after each step. The method: docs/checker.md. */
import { add, dot, length, scale, type Vec3 } from '../transform.ts';
import { Groups, type Link } from './connection.ts';
import { GAP, gripSpots, isUpright, ring, type Contact } from './contact.ts';
import { hasStud } from './mate.ts';
import { list, report, show, type Finding, type RuleReport } from './report.ts';
import type { Pair, Piece, Scene } from './scene.ts';
import type { Solver } from './solver.ts';
import type { Stages } from './stages.ts';
import { across, cross, GROUND, Statics, velocity, type Balance, type Body, type Force, type Motion } from './statics.ts';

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
  /** Left out of the first, quick look. */
  readonly extra?: boolean;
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

/** After this many steps that do not hold, the rest is left for the next time. */
const ENOUGH = 3;

export function checkStability(all: readonly Stages[], open: Solver): RuleReport {
  const findings: Finding[] = [];
  const skipped: string[] = [];
  let count = 0;
  for (const stages of all) {
    const model = new Model(stages, open);
    const last = stages.steps.length - 1;
    const inHand = stages.assembly !== undefined;
    const told = new Set<string>();
    const check = (step: number): number => {
      count++;
      const found = model.check(step, nameOf(stages, step, last), inHand).filter((f) => !f.pieces.some((p) => told.has(p)));
      found.forEach((f) => f.pieces.forEach((p) => told.add(p)));
      findings.push(...found);
      return found.length;
    };
    // The finished model first: while it does not hold there is no use in the steps towards it.
    let wrong = check(last) > 0 && last > 0 ? ENOUGH : 0;
    let step = 0;
    for (; step < last && wrong < ENOUGH; step++) if (check(step) > 0) wrong++;
    if (step < last) skipped.push(`${inHand ? `assembly "${stages.assembly}"` : 'the build'} from step ${step + 1} on`);
    model.close();
  }
  const scene = all.at(-1)!.scene;
  const grams = scene.pieces.reduce((sum, p) => sum + scene.mass(p).grams, 0);
  const rest = skipped.length > 0 ? `; not looked at until the rest is mended: ${skipped.join(', ')}` : '';
  return report('stability', `${scene.pieces.length} pieces, about ${show(grams)} g; ${count} stages of building looked at${rest}`, findings);
}

function nameOf({ assembly }: Stages, step: number, last: number): string {
  if (assembly !== undefined) return `In assembly "${assembly}" after its step ${step + 1}`;
  return step === last ? 'When finished' : `After step ${step + 1}`;
}

function findJoints(scene: Scene, links: readonly Link[]): Joint[] {
  const byPair = new Map(links.map((l) => [`${l.a.index} ${l.b.index}`, l]));
  return scene.pairs.flatMap((pair): Joint[] => {
    const link = byPair.get(`${pair.a.index} ${pair.b.index}`);
    const holds: Hold[] = scene.contacts(pair.a, pair.b).filter((c) => !isBesideStud(c, pair)).map(({ at, way, corner }) => ({ at, way, kind: 'push', share: 1, extra: !corner || Math.abs(way[1]) < 0.7 }));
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

/**
 * A push on the side of a stud, in its own hole. Taken at face value, two of them would be a lever
 * without limit that keeps a brick level on one stud. A stud's sideways hold is counted once, in `holdStuds`.
 */
function isBesideStud({ at, way }: Contact, { mates }: Pair): boolean {
  return mates.some((m) => {
    if (m.name !== 'stud in hole' || Math.abs(dot(way, m.axis)) > 0.5) return false;
    const off = add(at, scale(m.at, -1));
    const along = dot(off, m.axis);
    return Math.abs(along) <= m.length / 2 + 1 && length(add(off, scale(m.axis, -along))) <= m.radius + 2;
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
  // Sideways a stud holds like a peg. Two of them, far apart, already stop every sliding and turning.
  const far = studs.reduce((p, q) => (apart(first, q) > apart(first, p) ? q : p));
  for (const stud of studs) {
    const upright = isUpright(stud.axis);
    const extra = stud !== first && stud !== far;
    for (const at of gripSpots(stud, stud.other)) {
      holds.push({ at, way: stud.axis, kind: 'stud', share: upright ? 1 : Math.SQRT1_2, extra });
      // Weight can only twist a brick around a stud that points sideways.
      if (!upright) holds.push({ at, way: around(stud, at), kind: 'stud', share: Math.SQRT1_2, extra });
    }
  }
  for (const stud of new Set([first, far])) {
    for (const way of across(stud.axis)) holds.push({ at: stud.at, way, kind: 'fixed', share: 1, extra: isUpright(stud.axis) });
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

/** A center of gravity this close to the edge of the base, LDU, is too close to call. */
const EDGE = 2;
/** Slower than this, in the solver's own measure, is standing still. */
const STILL = 1e-5;

interface Acting extends Force {
  readonly hold: Hold;
  /** Only in this stage: what stands on the table, and what a hand holds, changes. */
  readonly step?: number;
  readonly by?: 'table' | 'hand';
  /** Of a joint that may not hold at all. */
  readonly doubtful: boolean;
}

/** One list of steps: all its pieces, with every force that may act at some stage. */
class Model {
  readonly #scene: Scene;
  readonly #pieces: readonly Piece[];
  readonly #joints: readonly Joint[];
  readonly #bodies: readonly Body[];
  /** The step that adds each piece. */
  readonly #since: readonly number[];
  readonly #feet: readonly (readonly { readonly body: number; readonly at: Vec3 }[])[];
  readonly #forces: readonly Acting[];
  readonly #open: Solver;
  readonly #quick: { readonly forces: readonly Acting[]; readonly statics: Statics };
  #full: Statics | undefined;

  constructor({ scene, links, steps }: Stages, open: Solver) {
    this.#scene = scene;
    this.#open = open;
    this.#pieces = scene.pieces;
    this.#joints = findJoints(scene, links);
    this.#bodies = scene.pieces.map((p) => {
      const { grams, center } = scene.mass(p);
      return { weight: grams * GRAVITY, center };
    });
    const since = new Map(steps.flat().flatMap((item) => item.pieces.map((p) => [p.index, item.step])));
    this.#since = scene.pieces.map((p) => since.get(p.index)!);
    this.#feet = steps.map((_, step) => feet(scene, scene.pieces.filter((p) => this.#isHere(p.index, step))));

    const forces: Acting[] = this.#joints.flatMap(({ a, b, holds, doubt }) =>
      holds.map((hold) => ({ a: a.index, b: b.index, at: hold.at, way: hold.way, hold, doubtful: doubt !== undefined && hold.kind !== 'push' })),
    );
    steps.forEach((_, step) => {
      for (const { body, at } of this.#feet[step]!) {
        const hold: Hold = { at, way: [0, -1, 0], kind: 'push', share: 1 };
        forces.push({ a: GROUND, b: body, at, way: hold.way, hold, step, by: 'table', doubtful: false });
      }
      const heaviest = this.#bodies.reduce((p, b, i) => (this.#isHere(i, step) && (p < 0 || b.weight > this.#bodies[p]!.weight) ? i : p), -1);
      const grip: Hold[] = [];
      weld(this.#bodies[heaviest]!.center, grip);
      for (const hold of grip) forces.push({ a: GROUND, b: heaviest, at: hold.at, way: hold.way, hold, step, by: 'hand', doubtful: false });
    });
    this.#forces = forces;
    const few = forces.filter((f) => !f.hold.extra && f.by !== 'hand');
    this.#quick = { forces: few, statics: new Statics(this.#bodies, few, open) };
  }

  close(): void {
    this.#quick.statics.close();
    this.#full?.close();
  }

  #isHere(piece: number, step: number): boolean {
    return this.#since[piece]! <= step;
  }

  /** `inHand`: a sub-assembly can be held while it is built, so it need not stand. */
  check(step: number, when: string, inHand: boolean): Finding[] {
    // Forces that balance without the rest being looked at balance with them too.
    if (this.#balance(this.#quick.statics, this.#quick.forces, step, 'little', 'table')?.holds) return [];
    this.#full ??= new Statics(this.#bodies, this.#forces, this.#open);
    const ask = (level: Level, by: 'table' | 'hand'): Balance | undefined => this.#balance(this.#full!, this.#forces, step, level, by);
    let careful = ask('little', 'table');
    if (careful?.holds) return [];
    if (inHand) careful = ask('little', 'hand');
    if (careful?.holds) return [];
    const hopeful = ask('much', inHand ? 'hand' : 'table');
    if (!careful || !hopeful) return [this.#noAnswer(step, when)];
    return this.#explain(step, when, hopeful.holds ? 'unknown' : 'fail', (hopeful.holds ? careful : hopeful).motions);
  }

  #noAnswer(step: number, when: string): Finding {
    const pieces = this.#pieces.filter((p) => this.#isHere(p.index, step)).map((p) => p.path);
    return { verdict: 'unknown', pieces, message: `${when}, it could not be worked out whether the build holds.` };
  }

  #balance(statics: Statics, forces: readonly Acting[], step: number, level: Level, by: 'table' | 'hand'): Balance | undefined {
    const isHere = (i: number): boolean => i === GROUND || this.#isHere(i, step);
    return statics.balance(isHere, (j) => {
      const f = forces[j]!;
      const { kind, share } = f.hold;
      const acts = f.by ? f.by === by && f.step === step : isHere(f.a) && isHere(f.b) && !(f.doubtful && level === 'little');
      if (!acts) return [0, 0];
      if (kind === 'push') return [0, Infinity];
      const most = kind === 'fixed' ? Infinity : LEVELS[level][kind] * share;
      return [-most, most];
    });
  }

  /** From how the pieces start to move: which ones come down together, and what gives way. */
  #explain(step: number, when: string, verdict: 'fail' | 'unknown', motions: readonly Motion[]): Finding[] {
    const speed = (i: number, at: Vec3): Vec3 => velocity(this.#bodies[i]!, motions[i]!, at);
    // Falling or tilting. Sliding over the table and turning on it cost nothing, so they come and go in the answer.
    const moves = motions.map(({ move, spin }) => [move[1], spin[0], spin[2]].some((v) => Math.abs(v) > STILL));
    const together = new Groups(this.#pieces.length);
    const giving: { joint: Joint; i: number; j: number }[] = [];
    for (const joint of this.#joints) {
      const [i, j] = [joint.a.index, joint.b.index];
      if (!this.#isHere(i, step) || !this.#isHere(j, step)) continue;
      if (!moves[i] && !moves[j]) continue;
      const gives = joint.holds.some(({ at }) => length(add(speed(i, at), scale(speed(j, at), -1))) > STILL);
      if (gives) giving.push({ joint, i, j });
      if (moves[i] && moves[j]) together.unite(i, j);
    }
    const findings: Finding[] = [];
    const here = this.#pieces.map((_, i) => i).filter((i) => this.#isHere(i, step));
    const moving = here.filter((i) => moves[i]);
    for (const group of Map.groupBy(moving, (i) => together.of(i)).values()) {
      const falls = group.reduce((sum, i) => sum + this.#bodies[i]!.weight * motions[i]!.move[1], 0);
      if (falls <= STILL) continue;
      const inside = new Set(group);
      const gives = giving.filter(({ i, j }) => inside.has(i) || inside.has(j));
      const whole = group.length === here.length && gives.every(({ joint }) => joint.studs + joint.others.length === 0);
      const pieces = group.map((i) => this.#pieces[i]!.path);
      findings.push(whole ? { pieces, ...this.#tips(step, when, group) } : { verdict, pieces, message: this.#comesOff(when, verdict, group, gives) });
    }
    return findings.length > 0 ? findings : [this.#noAnswer(step, when)];
  }

  #weight(group: readonly number[]): { grams: number; center: Vec3 } {
    const weight = group.reduce((sum, i) => sum + this.#bodies[i]!.weight, 0);
    const center = group.reduce<Vec3>((sum, i) => add(sum, scale(this.#bodies[i]!.center, this.#bodies[i]!.weight / weight)), [0, 0, 0]);
    return { grams: weight / GRAVITY, center };
  }

  #tips(step: number, when: string, group: readonly number[]): Pick<Finding, 'verdict' | 'message'> {
    const { grams, center } = this.#weight(group);
    const out = beyond(center, this.#feet[step]!.map((f) => f.at));
    const far = length(out);
    const sure = far >= EDGE;
    return {
      verdict: sure ? 'fail' : 'unknown',
      message:
        `${when}, the build ${sure ? 'tips' : 'may tip'} over: its center of gravity (${show(grams)} g at ${show(center)}) lies ${show(far)} LDU outside the area it stands on` +
        `${sure ? '' : ', closer to its edge than weights are known'}. ` +
        `Widen the base by at least that much in the direction ${show(scale(out, 1 / Math.max(1e-9, far)))}, or move weight the other way.`,
    };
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

/** What stands on the table when only these pieces are there: the points of the lowest ones. */
function feet(scene: Scene, pieces: readonly Piece[]): { body: number; at: Vec3 }[] {
  let table = -Infinity;
  for (const p of [...pieces].sort((p, q) => q.box.max[1] - p.box.max[1])) {
    if (p.box.max[1] <= table) break;
    table = Math.max(table, scene.footprint(p).level);
  }
  const low = pieces.filter((p) => p.box.max[1] >= table - GAP);
  return low.flatMap((p) => scene.footprint(p).points.filter((at) => at[1] >= table - GAP).map((at) => ({ body: p.index, at })));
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
