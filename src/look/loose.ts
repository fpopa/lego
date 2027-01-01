/**
 * Parts of a build that lie beside each other for some steps before anything joins them: on a table they slide apart.
 * The order rule accepts them, since many booklets start so. This only says where it goes on for long.
 * `docs/look.md` says which builds the limits come from.
 */
import { findLinks, Groups, type Link } from '../checker/connection.ts';
import { Memory } from '../checker/memory.ts';
import { Scene, type Piece } from '../checker/scene.ts';
import { findStages, type Stages } from '../checker/stages.ts';
import { flattenBuild, type Build } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';

/** So many pieces that lie loose for so many steps are named. Fewer are a layer that is being laid out. */
const [PIECES, STEPS] = [5, 3];
/** For so many steps, even one piece is. */
const LONG = 5;

export interface Loose {
  /** Undefined for the build itself. */
  readonly assembly?: string;
  /** Indices of the first and the last step after which they lie loose. */
  readonly from: number;
  readonly to: number;
  /** What lies loose after the last of them, in building order: the smaller side, joined within itself. */
  readonly pieces: readonly Piece[];
  /** How many pieces lie beside them then. */
  readonly others: number;
  /** A piece of the step after `to` that holds them. Undefined: nothing in this assembly does, only what it is put on. */
  readonly joinedBy?: Piece;
}

/** The build must have passed `parseBuild` and `checkPieces`. The longest first. */
export function looseParts(build: Build, library: Library, memory = new Memory()): Loose[] {
  const scene = new Scene(flattenBuild(build), library, memory);
  return findLoose(findStages(build, scene, findLinks(scene), library, memory));
}

export function findLoose(all: readonly Stages[]): Loose[] {
  return all
    .flatMap(ofStages)
    .filter(({ from, to, pieces }) => to - from + 1 >= (pieces.length >= PIECES ? STEPS : LONG))
    .sort((a, b) => b.to - b.from - (a.to - a.from) || b.pieces.length - a.pieces.length);
}

/** However small and short. Where groups meet, the largest is what the others are loose beside. */
function ofStages({ assembly, scene, links, steps }: Stages): Loose[] {
  const out: Loose[] = [];
  const stepOf = new Map(steps.flatMap((items, step) => items.flatMap((item) => item.pieces.map((p) => [p, step] as const))));
  // As for the order rule, what only may hold does not join.
  const linksOf = Map.groupBy(links.filter((l) => l.basis !== 'possible'), (l) => Math.max(stepOf.get(l.a)!, stepOf.get(l.b)!));
  const groups = new Groups(scene.pieces.length);
  const there: Piece[] = [];
  const tell = (pieces: readonly Piece[], to: number, joinedBy?: Piece): void => {
    const own = new Set(pieces);
    const others = there.filter((p) => !own.has(p));
    // Alone on the table, a piece is not loose beside anything yet.
    const from = Math.max(first(pieces), first(others));
    out.push({ ...(assembly !== undefined && { assembly }), from, to, pieces, others: others.length, ...(joinedBy && { joinedBy }) });
  };
  const first = (pieces: readonly Piece[]): number => Math.min(...pieces.map((p) => stepOf.get(p)!));

  for (const [step, items] of steps.entries()) {
    const before = groups.members(there);
    const added = linksOf.get(step) ?? [];
    for (const { a, b } of added) groups.unite(a.index, b.index);
    // A sub-assembly goes on as one.
    for (const { pieces } of items) for (const p of pieces) groups.unite(p.index, pieces[0]!.index);
    for (const [, ...smaller] of Map.groupBy(before, ([p]) => groups.of(p!.index)).values()) {
      for (const pieces of smaller) tell(pieces, step - 1, joinerOf(pieces, added));
    }
    there.push(...items.flatMap((item) => item.pieces));
  }
  // In the build itself that is a piece joined to nothing, which the connection rule fails.
  if (assembly !== undefined) for (const pieces of groups.members(there).slice(1)) tell(pieces, steps.length - 1);
  return out;
}

/** Of the new pieces on them, one that is on something else too, if there is one. */
function joinerOf(pieces: readonly Piece[], added: readonly Link[]): Piece | undefined {
  const own = new Set(pieces);
  const on = added.flatMap(({ a, b }) => (own.has(a) ? [b] : own.has(b) ? [a] : []));
  return on.find((p) => added.some(({ a, b }) => (a === p && !own.has(b)) || (b === p && !own.has(a)))) ?? on[0];
}
