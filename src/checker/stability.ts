/** Rule 3: the build stands and holds together by itself, when finished and after each step. The method: docs/checker.md. */
import { add, dot, length, scale, type Vec3 } from '../transform.ts';
import { Groups, type Link } from './connection.ts';
import { GAP, gripSpots, isUpright, ring, type Contact } from './contact.ts';
import { hasStud } from './mate.ts';
import { list, report, show, type Finding, type RuleReport, type Verdict } from './report.ts';
import type { Held, Memory } from './memory.ts';
import { placeKey, type Pair, type Piece, type Scene } from './scene.ts';
import type { Solver } from './solver.ts';
import type { Stages } from './stages.ts';
import { across, cross, GROUND, Statics, velocity, type Balance, type Body, type Force, type Motion, type Range, type Start } from './statics.ts';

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
  /** See `Force`. */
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

/** After this many steps that fail, the rest is left for the next time. */
const ENOUGH = 3;

/** Of a remembered force: enough to balance without working anything out again. */
const DIGITS = 10;

const RESTING: Motion = { move: [0, 0, 0], spin: [0, 0, 0] };
const FALLING: Motion = { move: [0, 1, 0], spin: [0, 0, 0] };

export function checkStability(all: readonly Stages[], solve: Solver, memory: Memory): RuleReport {
  const findings: Finding[] = [];
  const skipped: string[] = [];
  let count = 0;
  for (const stages of all) {
    const model = new Model(stages, solve, memory.held.get(stages.assembly ?? ''));
    const last = stages.steps.length - 1;
    const inHand = stages.assembly !== undefined;
    const told = new Map<string, Verdict>();
    /** Whether something fails in this stage. What was said of a piece is said once, unless it gets worse. */
    const check = (step: number): boolean => {
      count++;
      const found = model.check(step, nameOf(stages, step, last), inHand);
      const fresh = found.filter((f) => !f.pieces.some((p) => told.get(p) === 'fail' || told.get(p) === f.verdict));
      fresh.forEach((f) => f.pieces.forEach((p) => told.set(p, f.verdict)));
      findings.push(...fresh);
      return fresh.some((f) => f.verdict === 'fail');
    };
    // The finished model first: while it falls there is no use in the steps towards it.
    let wrong = check(last) && last > 0 ? ENOUGH : 0;
    let step = 0;
    for (; step < last && wrong < ENOUGH; step++) if (check(step)) wrong++;
    memory.held.set(stages.assembly ?? '', model.held());
    if (step < last) skipped.push(`${inHand ? `assembly "${stages.assembly}"` : 'the build'} from step ${step + 1} on`);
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
    const holds: Hold[] = scene
      .contacts(pair.a, pair.b)
      .filter((c) => !isBesideStud(c, pair))
      .map(({ at, way, corner }) => ({ at, way, kind: 'push', share: 1, extra: !corner || Math.abs(way[1]) < 0.7 }));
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
      } else if (!link.peg) {
        weld(middle(pair.b), holds);
      }
    }
    if (link?.basis === 'possible') weld(middle(pair.b), holds);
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

function middle({ box }: Piece): Vec3 {
  return scale(add(box.min, box.max), 0.5);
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
  /** Only in these stages: what stands on the table, and what a hand holds, changes. */
  readonly steps?: Set<number>;
  readonly by?: 'table' | 'hand';
  /** Of a joint that may not hold at all. */
  readonly doubtful: boolean;
}

/** One list of steps: all its pieces, with every force that may act at some stage. */
class Model {
  readonly #pieces: readonly Piece[];
  readonly #joints: readonly Joint[];
  readonly #bodies: readonly Body[];
  /** The step that adds each piece. */
  readonly #since: readonly number[];
  readonly #feet: readonly (readonly { readonly body: number; readonly at: Vec3 }[])[];
  readonly #forces: readonly Acting[];
  readonly #statics: Statics;
  /** The answer for each stage with little grip, in the order in which they were looked at. */
  readonly #found = new Map<number, Start>();
  /** The last answer with little grip, and with much. */
  readonly #last: Partial<Record<Level, Balance>> = {};
  /** What `#found` was in an earlier check. */
  readonly #before: ReadonlyMap<number, Start>;

  constructor({ scene, links, steps }: Stages, solve: Solver, before: Held | undefined) {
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
      holds.map((hold) => ({ a: a.index, b: b.index, at: hold.at, way: hold.way, extra: hold.extra ?? false, hold, doubtful: doubt !== undefined && hold.kind !== 'push' })),
    );
    // One force for all the stages it acts in, so that the answer for one stage is a start for the next.
    const table = new Map<string, Set<number>>();
    const hands = new Map<number, Set<number>>();
    steps.forEach((_, step) => {
      for (const { body, at } of this.#feet[step]!) {
        const key = `${body} ${at.join(' ')}`;
        const known = table.get(key);
        if (known) {
          known.add(step);
          continue;
        }
        const hold: Hold = { at, way: [0, -1, 0], kind: 'push', share: 1 };
        table.set(key, new Set([step]));
        forces.push({ a: GROUND, b: body, at, way: hold.way, hold, steps: table.get(key)!, by: 'table', doubtful: false });
      }
      const heaviest = this.#bodies.reduce((p, b, i) => (this.#isHere(i, step) && (p < 0 || b.weight > this.#bodies[p]!.weight) ? i : p), -1);
      const known = hands.get(heaviest);
      if (known) {
        known.add(step);
        return;
      }
      hands.set(heaviest, new Set([step]));
      const grip: Hold[] = [];
      weld(this.#bodies[heaviest]!.center, grip);
      for (const hold of grip) forces.push({ a: GROUND, b: heaviest, at: hold.at, way: hold.way, hold, steps: hands.get(heaviest)!, by: 'hand', doubtful: false });
    });
    this.#forces = forces;
    this.#statics = new Statics(this.#bodies, forces, solve);
    this.#before = before ? unpack(before, this.#between()) : new Map();
  }

  /** For the next check of this build, or of one that is nearly the same. */
  held(): Held {
    const changes: [number, boolean, number[]][] = [];
    let last: Float64Array = new Float64Array(this.#forces.length);
    // What was not looked at this time is still the best start for when it is.
    for (const [step, { holds, forces }] of new Map([...this.#before, ...this.#found])) {
      const changed: number[] = [];
      forces.forEach((f, j) => f !== last[j] && changed.push(j, Number(f.toPrecision(DIGITS))));
      changes.push([step, holds, changed]);
      last = forces;
    }
    return { between: this.#between(), changes };
  }

  /** Forces between the same pieces in the same places follow each other, and get one name. */
  #between(): [name: string, count: number][] {
    const names = this.#pieces.map((p) => `${p.part} ${placeKey(p)}`);
    const out: [string, number][] = [];
    for (const { a, b, by } of this.#forces) {
      const name = a === GROUND ? `${by} ${names[b]}` : `${names[a]} ${names[b]}`;
      const same = out.at(-1);
      if (same?.[0] === name) same[1]++;
      else out.push([name, 1]);
    }
    return out;
  }

  #isHere(piece: number, step: number): boolean {
    return this.#since[piece]! <= step;
  }

  /** `inHand`: a sub-assembly can be held while it is built, so it need not stand. */
  check(step: number, when: string, inHand: boolean): Finding[] {
    const loose = this.#loose(step, inHand);
    const falling = loose.size > 0 ? this.#explain(step, when, 'fail', this.#pieces.map((_, i) => (loose.has(i) ? FALLING : RESTING))) : [];
    return [...falling, ...this.#checkRest(step, when, inHand, loose)];
  }

  #checkRest(step: number, when: string, inHand: boolean, loose: ReadonlySet<number>): Finding[] {
    const ask = (level: Level, by: 'table' | 'hand', weaker?: Balance): Balance | undefined => {
      const found = this.#balance(step, level, by, loose, weaker);
      if (found && level === 'little') {
        this.#found.delete(step);
        this.#found.set(step, found);
      }
      if (found) this.#last[level] = found;
      return found;
    };
    const standing = ask('little', 'table');
    if (standing?.holds) return [];
    const by = inHand ? 'hand' : 'table';
    // First whether it fails for sure, which most drafts that get here do.
    const hopeful = ask('much', by, standing);
    if (hopeful && !hopeful.holds) return this.#explain(step, when, 'fail', hopeful.motions);
    const careful = inHand ? ask('little', by) : standing;
    if (careful?.holds) return [];
    // It holds with much grip, or the solver could not say: either way it is only sure that little is not enough.
    return careful ? this.#explain(step, when, 'unknown', careful.motions) : [this.#noAnswer(step, when)];
  }

  /** Pieces to which no force at all leads from the table, nor from the hand. They fall, and need no calculation. */
  #loose(step: number, inHand: boolean): ReadonlySet<number> {
    const ground = this.#pieces.length;
    const reached = (['table', ...(inHand ? (['hand'] as const) : [])] as const).map((by) => {
      const groups = new Groups(this.#pieces.length + 1);
      for (const f of this.#forces) if (this.#acts(f, step, 'much', by)) groups.unite(f.a === GROUND ? ground : f.a, f.b);
      return (i: number): boolean => groups.of(i) === groups.of(ground);
    });
    return new Set(this.#pieces.map((_, i) => i).filter((i) => this.#isHere(i, step) && !reached.some((is) => is(i))));
  }

  #noAnswer(step: number, when: string): Finding {
    const pieces = this.#pieces.filter((p) => this.#isHere(p.index, step)).map((p) => p.path);
    return { verdict: 'unknown', pieces, message: `${when}, it could not be worked out whether the build holds.` };
  }

  #acts(f: Acting, step: number, level: Level, by: 'table' | 'hand'): boolean {
    if (f.by) return f.by === by && f.steps!.has(step);
    return this.#isHere(f.a, step) && this.#isHere(f.b, step) && !(f.doubtful && level === 'little');
  }

  /** `without`: pieces that are left out, with nothing between them and the others. */
  #balance(step: number, level: Level, by: 'table' | 'hand', without: ReadonlySet<number>, weaker?: Balance): Balance | undefined {
    const isHere = (i: number): boolean => this.#isHere(i, step) && !without.has(i);
    const limits = (j: number): Range => {
      const f = this.#forces[j]!;
      const { kind, share } = f.hold;
      if (!this.#acts(f, step, level, by) || without.has(f.b)) return [0, 0];
      if (kind === 'push') return [0, Infinity];
      const most = kind === 'fixed' ? Infinity : LEVELS[level][kind] * share;
      return [-most, most];
    };
    const starts = [level === 'little' ? this.#before.get(step) : undefined, this.#last[level], weaker && { holds: true, forces: weaker.forces }].filter((s) => s !== undefined);
    return this.#statics.balance(isHere, limits, starts);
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

/** By step, the forces of an earlier check, in the order of this one. What was not there before is 0. */
function unpack({ between, changes }: Held, now: readonly (readonly [name: string, count: number])[]): Map<number, Start> {
  let total = 0;
  const places = new Map<string, { at: number; count: number }>();
  for (const [name, count] of now) {
    places.set(name, { at: total, count });
    total += count;
  }
  const to: number[] = [];
  for (const [name, count] of between) {
    const place = places.get(name);
    for (let n = 0; n < count; n++) to.push(place?.count === count ? place.at + n : -1);
  }
  const out = new Map<number, Start>();
  let forces = new Float64Array(total);
  for (const [step, holds, changed] of changes) {
    forces = forces.slice();
    for (let n = 0; n < changed.length; n += 2) {
      const j = to[changed[n]!]!;
      if (j >= 0) forces[j] = changed[n + 1]!;
    }
    out.set(step, { holds, forces });
  }
  return out;
}

function why(joints: readonly Joint[]): string {
  if (joints.some((j) => j.doubt !== undefined)) return 'Nobody has described one of these joints.';
  if (joints.some((j) => j.others.length > 0)) return 'How stiff such a joint is has not been measured; studs would be sure.';
  return 'The load is within a quarter of what studs can hold; one more stud or a support would settle it.';
}

/** What stands on the table when only these pieces are there: the points of the lowest ones. */
function feet(scene: Scene, pieces: readonly Piece[]): { body: number; at: Vec3 }[] {
  const table = scene.table(pieces);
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
