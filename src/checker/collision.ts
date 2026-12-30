/** Rule 1: no two pieces take up the same space. Tolerances and their reasons: docs/checker.md. */
import { applyTransform, length, type Vec3 } from '../transform.ts';
import type { Link } from './connection.ts';
import { knownOverlap, type KnownOverlap } from './known.ts';
import { moveToJoin, NEAR_MISS } from './mate.ts';
import { placedBounds, type Overlap } from './overlap.ts';
import { report, show, type Accepted, type Finding, type RuleReport } from './report.ts';
import { boxesMeet, type Pair, type Piece, type Scene } from './scene.ts';

/** The thickest overlap, LDU, that passes as rounding: curves in LDraw are drawn with flat faces. */
export const TOLERANCE = 0.5;
/** The same between two pieces that are joined: a snug fit or a pin's lip is drawn as an overlap. */
export const JOINT_TOLERANCE = 1;
/** Joints that turn: LDraw draws these balls and hips up to this much too thick for their sockets. */
const LOOSE_TOLERANCE: Readonly<Record<string, number>> = { 'ball in socket': 2, 'peg in hole': 1.5 };

/** What two joined pieces may overlap, by how they are joined. */
export function jointTolerance(how: string): number {
  return LOOSE_TOLERANCE[how] ?? JOINT_TOLERANCE;
}

/** Why an overlap is right although LDraw draws one, if it is. */
export function expected({ a, b }: Pair, found: Overlap): KnownOverlap | undefined {
  const known = knownOverlap(a.part, b.part);
  return known && !found.doubtful && found.thickness <= known.upTo && !samePlace(a, b) ? known : undefined;
}

/** `links` says which pieces are joined; they are given more room. */
export function checkCollision(scene: Scene, links: readonly Link[]): RuleReport {
  const allowed = new Map<string, number>();
  for (const { a, b, basis, how } of links) {
    if (basis !== 'possible') allowed.set(`${a.index} ${b.index}`, jointTolerance(how));
  }
  const findings: Finding[] = [];
  const accepted: Accepted[] = [];
  for (const pair of scene.pairs) {
    const found = scene.overlap(pair.a, pair.b, allowed.get(`${pair.a.index} ${pair.b.index}`) ?? TOLERANCE);
    if (!found) continue;
    const known = expected(pair, found);
    if (known) {
      const names = `"${pair.b.path}" (${pair.b.part}) and "${pair.a.path}" (${pair.a.part})`;
      accepted.push({ pieces: [pair.a.path, pair.b.path], message: `${names} overlap by ${show(found.thickness)} LDU, as expected: ${known.why}.` });
    } else findings.push(describe(scene, pair, found));
  }
  return report('collision', `${scene.pieces.length} pieces, ${scene.pairs.length} pairs close enough to touch`, findings, accepted);
}

function describe(scene: Scene, pair: Pair, found: Overlap): Finding {
  const { a, b } = pair;
  const pieces = [a.path, b.path];
  const names = `"${b.path}" (${b.part}) and "${a.path}" (${a.part})`;
  if (samePlace(a, b)) {
    return { verdict: 'fail', pieces, message: `${names} are the same part in the same place: remove one of them.` };
  }
  const box = placedBounds(found.min, found.max, a);
  const at = show(applyTransform(a, found.at));
  const wide = box.max.some((v, k) => v - box.min[k]! >= 1);
  const where = wide ? `${at}, between ${show(box.min)} and ${show(box.max)}` : at;
  if (found.doubtful) {
    return {
      verdict: 'unknown',
      pieces,
      message: `${names} may overlap near ${where}: the drawing of one of them has faces missing there, so its inside cannot be told from its outside.`,
    };
  }
  return { verdict: 'fail', pieces, message: `${names} overlap by ${show(found.thickness)} LDU at ${where}.${advice(scene, pair, box)}` };
}

export function samePlace(a: Piece, b: Piece): boolean {
  const close = (p: readonly number[], q: readonly number[], by: number): boolean => p.every((v, i) => Math.abs(v - q[i]!) < by);
  return a.part === b.part && close(a.position, b.position, 0.1) && close(a.rotation, b.rotation, 0.001);
}

/** A move that takes `b` out of `a` and runs into nothing else, if a simple one exists; best one that joins it. */
function advice(scene: Scene, { a, b, mates }: Pair, box: { min: Vec3; max: Vec3 }): string {
  const moves = [...(mates.length === 0 ? fittingMoves(a, b) : []), ...straightMoves(box)].sort((p, q) => length(p) - length(q));
  let clear: Vec3 | undefined;
  for (const move of moves) {
    const { free, joins } = scene.afterMove(b, move, TOLERANCE);
    if (!free) continue;
    if (joins) return ` Moving "${b.path}" by ${show(move)} clears it and joins it to "${joins.path}".`;
    clear ??= move;
  }
  return clear ? ` Moving "${b.path}" by ${show(clear)} clears it, but joins it to nothing.` : '';
}

/** The few shortest moves that make a connection of `b` meet one of `a`, when they are only a little off. */
function fittingMoves(a: Piece, b: Piece): Vec3[] {
  const moves = new Map<string, Vec3>();
  for (const p of b.connections) {
    if (!boxesMeet(p.box, a.box, NEAR_MISS)) continue;
    for (const q of a.connections) {
      const move = boxesMeet(p.box, q.box, NEAR_MISS) ? moveToJoin(p.connection, q.connection) : undefined;
      if (move) moves.set(show(move), move);
    }
  }
  return [...moves.values()].sort((p, q) => length(p) - length(q)).slice(0, 4);
}

/** Along one axis, far enough to leave the shared space. */
function straightMoves(box: { min: Vec3; max: Vec3 }): Vec3[] {
  return [0, 1, 2].flatMap((k) => {
    // The points found stop up to a line's spacing short of the real edges, so try the next few whole steps.
    const least = Math.max(1, Math.floor(box.max[k]! - box.min[k]!));
    return [0, 1, 2, 3].flatMap((more) =>
      [1, -1].map((sign) => [0, 1, 2].map((i) => (i === k ? sign * (least + more) : 0)) as unknown as Vec3),
    );
  });
}
