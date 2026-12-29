/** Rule 2: every piece is joined to the rest. How "joined" is decided: docs/checker.md. */
import { connectionLength, type Connection, type CylinderConnection } from '../ldraw/connections.ts';
import { add, applyTransform, dot, length, scale, turn, type Vec3 } from '../transform.ts';
import { JOINT_TOLERANCE } from './collision.ts';
import { knownOverlap } from './known.ts';
import { hasStud, moveToJoin, NEAR_MISS } from './mate.ts';
import { inverse } from './overlap.ts';
import { list, report, show, type Finding, type RuleReport } from './report.ts';
import { boxesMeet, type Pair, type Piece, type Scene } from './scene.ts';

/** How two pieces hold each other. */
export interface Link {
  readonly a: Piece;
  readonly b: Piece;
  /**
   * `described`: connection points of both parts meet. `shape`: the shapes alone prove it, for parts
   * without a description. `possible`: they touch in a way that may hold, and the data cannot tell.
   */
  readonly basis: 'described' | 'shape' | 'possible';
  /** "stud in hole", or why it is only possible. */
  readonly how: string;
  /** For `possible`: the piece whose description falls short. */
  readonly undescribed?: Piece;
  /** For `shape`, when a described peg is what holds. */
  readonly peg?: Peg;
}

/** A peg in a hole that nobody described. */
export interface Peg {
  readonly owner: Piece;
  readonly at: Vec3;
  readonly axis: Vec3;
  readonly radius: number;
  readonly length: number;
  readonly isStud: boolean;
}

/** Links between all pieces. Those by shape are looked for only where they decide something. */
export function findLinks(scene: Scene): Link[] {
  const links: Link[] = [];
  const groups = new Groups(scene.pieces.length);
  for (const { a, b, mates } of scene.pairs) {
    if (mates.length === 0) continue;
    links.push({ a, b, basis: 'described', how: mates[0]!.name });
    groups.unite(a.index, b.index);
  }
  const open = scene.pairs.filter(({ a, b }) => groups.of(a.index) !== groups.of(b.index));
  const undecided: Pair[] = [];
  for (const pair of open) {
    const { a, b } = pair;
    if (groups.of(a.index) === groups.of(b.index)) continue;
    const held = heldByShape(scene, pair);
    if (held === undefined) {
      undecided.push(pair);
      continue;
    }
    links.push({ a, b, basis: 'shape', ...held });
    groups.unite(a.index, b.index);
  }
  for (const pair of undecided) {
    const { a, b } = pair;
    if (groups.of(a.index) === groups.of(b.index)) continue;
    const maybe = mayHold(scene, pair);
    if (maybe) links.push({ a, b, basis: 'possible', ...maybe });
  }
  return links;
}

/** How two pieces hold each other by themselves, whatever else joins them: `findLinks` skips what decides nothing. */
export function linkOf(scene: Scene, pair: Pair): Link | undefined {
  const { a, b, mates } = pair;
  if (mates.length > 0) return { a, b, basis: 'described', how: mates[0]!.name };
  const held = heldByShape(scene, pair);
  if (held) return { a, b, basis: 'shape', ...held };
  const maybe = mayHold(scene, pair);
  return maybe && { a, b, basis: 'possible', ...maybe };
}

export function checkConnection(scene: Scene, links: readonly Link[]): RuleReport {
  const { pieces } = scene;
  const sure = new Groups(pieces.length);
  const possible = new Groups(pieces.length);
  for (const l of links) {
    if (l.basis !== 'possible') sure.unite(l.a.index, l.b.index);
    possible.unite(l.a.index, l.b.index);
  }

  const findings: Finding[] = [];
  // Of separate groups, the largest stands for "the rest", and each other one is a finding.
  const [, ...separate] = possible.members(pieces);
  for (const group of separate) {
    findings.push({
      verdict: 'fail',
      pieces: group.map((p) => p.path),
      message: `${subject(group, 'not joined to the rest')} ${nothingHolds(scene, group)}`,
    });
  }
  // The same within each group that hangs together only by what may hold.
  for (const whole of possible.members(pieces)) {
    const [, ...unsure] = sure.members(whole);
    for (const group of unsure) {
      const inside = new Set(group);
      const maybe = links.filter((l) => l.basis === 'possible' && inside.has(l.a) !== inside.has(l.b));
      findings.push({
        verdict: 'unknown',
        pieces: group.map((p) => p.path),
        message: `${subject(group, 'not known to be joined to the rest')} ${doubts(maybe)}`,
      });
    }
  }
  const count = (basis: Link['basis']): number => links.filter((l) => l.basis === basis).length;
  const groups = sure.members(pieces).length;
  const undescribed = pieces.filter((p) => p.connections.length === 0).length;
  const summary =
    `${pieces.length} pieces in ${groups} ${groups === 1 ? 'group' : 'groups'}: ` +
    `${count('described')} pairs joined by described connections, ${count('shape')} by shape, ${count('possible')} undecided; ` +
    `${undescribed} ${undescribed === 1 ? 'piece has' : 'pieces have'} no described connections`;
  return report('connection', summary, findings);
}

function subject(group: readonly Piece[], state: string): string {
  const [first] = group;
  if (group.length === 1) return `"${first!.path}" (${first!.part}) is ${state}.`;
  return `${group.length} pieces hold each other but are ${state}: ${list(group.map((p) => p.path))}.`;
}

/** Why it cannot be told, once for each piece whose description falls short. */
function doubts(links: readonly Link[]): string {
  const told: string[] = [];
  for (const [piece, own] of Map.groupBy(links, (l) => l.undescribed)) {
    if (piece) {
      const others = own.map((l) => (l.a === piece ? l.b : l.a).path);
      told.push(`${own[0]!.how}, and it touches ${list(others, 4)}`);
    } else {
      told.push(...own.map((l) => l.how));
    }
  }
  const more = told.length - 3;
  return `Cannot tell: ${told.slice(0, 3).join('; ')}${more > 0 ? `; and ${more} more like it` : ''}.`;
}

function nothingHolds(scene: Scene, group: readonly Piece[]): string {
  const inside = new Set(group);
  const touched = new Set<string>();
  for (const { a, b } of scene.pairs) {
    if (inside.has(a) === inside.has(b) || touched.size >= 4) continue;
    if (touches(scene, a, b)) touched.add((inside.has(a) ? b : a).path);
  }
  const contact =
    touched.size > 0 ? `Touching ${list([...touched])} is not enough: no stud, pin, clip or hinge joins them.` : 'It touches nothing.';
  const miss = nearestMiss(scene, group, inside);
  if (!miss) return contact;
  const what = group.length === 1 ? 'it' : 'them';
  return `${contact} Nearest fit: move ${what} by ${show(miss.move)} and "${miss.own.path}" joins "${miss.other.path}" (${miss.name}).`;
}

interface Miss {
  readonly own: Piece;
  readonly other: Piece;
  readonly move: Vec3;
  readonly name: string;
}

function nearestMiss(scene: Scene, group: readonly Piece[], inside: ReadonlySet<Piece>): Miss | undefined {
  let best: Miss | undefined;
  for (const own of group.slice(0, 200)) {
    for (const other of scene.pieces) {
      if (inside.has(other) || !boxesMeet(own.box, other.box, NEAR_MISS)) continue;
      for (const p of own.connections) {
        if (!boxesMeet(p.box, other.box, NEAR_MISS)) continue;
        for (const q of other.connections) {
          if (!boxesMeet(p.box, q.box, NEAR_MISS)) continue;
          const move = moveToJoin(p.connection, q.connection);
          if (move && (!best || length(move) < length(best.move) - 1e-6)) {
            best = { own, other, move, name: `${word(p.connection)} to ${word(q.connection)}` };
          }
        }
      }
    }
  }
  return best;
}

function word(c: Connection): string {
  if (c.kind === 'clip') return 'clip';
  if (c.kind === 'fingers') return 'hinge';
  if (c.kind === 'generic') return c.gender === 'male' ? 'inner half' : 'outer half';
  if (c.gender === 'female') return 'hole';
  return hasStud(c) ? 'stud' : 'peg';
}

/** The 26 directions of a cube's faces, edges and corners. */
export const DIRECTIONS: readonly Vec3[] = [-1, 0, 1]
  .flatMap((x) => [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((z): Vec3 => [x, y, z])))
  .filter((v) => dot(v, v) > 0)
  .map((v) => scale(v, 1 / length(v)))
  // Straight ones first: they settle most questions.
  .sort((a, b) => Math.max(...b.map(Math.abs)) - Math.max(...a.map(Math.abs)));

/** How deep a piece must go, LDU, after a step of 1 to count as blocked: it then stood less than 0.7 away. */
const CONTACT = 0.3;

/** Whether `b` runs into `a` when it moves 1 LDU that way. */
function blocked(scene: Scene, a: Piece, b: Piece, way: Vec3): boolean {
  return scene.overlapsAfter(way, a, b, CONTACT);
}

function touches(scene: Scene, a: Piece, b: Piece): boolean {
  return boxesMeet(a.box, b.box, 1) && DIRECTIONS.some((d) => blocked(scene, a, b, d));
}

/** Proof from the shapes that two pieces hold each other, where no description says so. */
function heldByShape(scene: Scene, { a, b }: Pair): { how: string; peg?: Peg } | undefined {
  if (knownOverlap(a.part, b.part)?.joins && scene.overlap(a, b, 0)) return { how: 'links of one hose' };
  for (const [own, other] of [[a, b], [b, a]] as const) {
    for (const { connection: c } of own.connections) {
      if (c.kind !== 'cylinder' || c.gender !== 'male' || around(c, other) !== 'gripped') continue;
      // Pushed home: the other piece cannot go any further towards the peg's base.
      if (!blocked(scene, own, other, scale(c.axis, -1))) continue;
      const long = connectionLength(c);
      const at = add(c.position, scale(c.axis, long / 2));
      const peg = { owner: own, at, axis: c.axis, radius: radiusAt(c, long / 2), length: long, isStud: hasStud(c) };
      return { how: `${word(c)} gripped on all sides`, peg };
    }
  }
  if (scene.overlap(a, b, JOINT_TOLERANCE)) return undefined;
  return DIRECTIONS.every((d) => blocked(scene, a, b, d)) ? { how: 'locked together: neither can move any way' } : undefined;
}

/** What may hold two pieces together where the descriptions fall short. */
function mayHold(scene: Scene, { a, b }: Pair): { how: string; undescribed?: Piece } | undefined {
  for (const [own, other] of [[a, b], [b, a]] as const) {
    for (const { connection } of own.connections) {
      if (around(connection, other) === 'open') continue;
      // The matching connection is described and only a little off: a mistake, not a gap in the data.
      if (other.connections.some((c) => boxesMeet(c.box, own.box, NEAR_MISS) && moveToJoin(connection, c.connection))) continue;
      const where = `at ${show(connection.position)}`;
      return { how: `a ${word(connection)} of "${own.path}" ${where} sits snugly in "${other.path}" (${other.part}), where no matching connection is described` };
    }
  }
  for (const [own, other] of [[a, b], [b, a]] as const) {
    if (own.connections.length === 0) {
      if (touches(scene, a, b)) return { how: `nobody has described how "${own.path}" (${own.part}) connects`, undescribed: own };
      continue;
    }
    // Only what is under it is in doubt: its studs are described.
    const up = own.topOnly ? undefined : studsWithoutHoles(own);
    if (up && blocked(scene, own, other, up)) {
      return { how: `no holes are described for the underside of "${own.path}" (${own.part})`, undescribed: own };
    }
  }
  return undefined;
}

/** The way the studs of a part point, when it has studs but nothing described that could take one. */
function studsWithoutHoles(piece: Piece): Vec3 | undefined {
  const shapes = piece.connections.map((c) => c.connection);
  const takesOne = shapes.some((c) => c.kind === 'cylinder' && c.gender === 'female' && c.sections.some((s) => s.radius > 5.5));
  return takesOne ? undefined : shapes.find(hasStud)?.axis;
}

const SAMPLES = 16;
/** A gap of at most this many samples between touching ones, 112 degrees: held from four sides, as in a square hole. */
const GRIPPED = 5;

/**
 * What of `other` lies against the side of a connection shape, halfway along it: on all sides
 * (`gripped`), on opposite sides (`held`), or neither (`open`).
 */
function around(c: Connection, other: Piece): 'gripped' | 'held' | 'open' {
  if (c.kind !== 'cylinder' && c.kind !== 'clip') return 'open';
  const middle = add(c.position, scale(c.axis, connectionLength(c) / 2));
  if (!boxesMeet({ min: middle, max: middle }, other.box, 0)) return 'open';
  const radius = c.kind === 'clip' ? c.radius : radiusAt(c, connectionLength(c) / 2);
  const toOther = inverse(other);
  const near: number[] = [];
  for (let i = 0; i < SAMPLES; i++) {
    const angle = (2 * Math.PI * i) / SAMPLES;
    const side = turn(c.rotation, [radius * Math.cos(angle), 0, radius * Math.sin(angle)]);
    const p = applyTransform(toOther, add(middle, side));
    if (other.shape.solid.distance(p, 0.5) < 0.4) near.push(i);
  }
  if (near.length < 2) return 'open';
  const gap = Math.max(...near.map((v, i) => (near[(i + 1) % near.length]! - v + SAMPLES) % SAMPLES));
  return gap <= GRIPPED ? 'gripped' : gap < SAMPLES / 2 ? 'held' : 'open';
}

function radiusAt(c: CylinderConnection, along: number): number {
  let end = 0;
  for (const s of c.sections) if ((end += s.length) >= along) return s.radius;
  return c.sections.at(-1)!.radius;
}

/** Which pieces hang together. */
export class Groups {
  readonly #parent: number[];

  constructor(size: number) {
    this.#parent = Array.from({ length: size }, (_, i) => i);
  }

  of(i: number): number {
    let root = i;
    while (this.#parent[root] !== root) root = this.#parent[root]!;
    this.#parent[i] = root;
    return root;
  }

  unite(i: number, j: number): void {
    this.#parent[this.of(i)] = this.of(j);
  }

  /** Largest first; pieces and equal groups in building order. */
  members(pieces: readonly Piece[]): Piece[][] {
    const groups = Map.groupBy(pieces, (p) => this.of(p.index));
    return [...groups.values()].sort((a, b) => b.length - a.length);
  }
}
