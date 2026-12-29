/** The pieces of a build in their places, and what is worked out once and used by every rule. */
import type { PlacedPart } from '../format/build.ts';
import { connectionLength, type Connection } from '../ldraw/connections.ts';
import type { Library } from '../ldraw/library.ts';
import { add, scale, type Transform, type Vec3 } from '../transform.ts';
import { join, placeConnection, type Mate } from './mate.ts';
import { findOverlap, placedBounds, relative, Shape, type Overlap } from './overlap.ts';
import { Solid } from './solid.ts';

export interface Box {
  readonly min: Vec3;
  readonly max: Vec3;
}

export interface PlacedConnection {
  readonly connection: Connection;
  readonly box: Box;
}

export interface Piece extends PlacedPart {
  readonly index: number;
  readonly shape: Shape;
  readonly box: Box;
  /** In the build's frame. Empty: nobody has described this part. */
  readonly connections: readonly PlacedConnection[];
}

/** Two pieces that are near each other, `a` before `b` in building order. */
export interface Pair {
  readonly a: Piece;
  readonly b: Piece;
  readonly mates: readonly Mate[];
}

/** Pieces whose boxes come this close are looked at together, LDU. */
const NEAR = 1.5;

export class Scene {
  readonly pieces: readonly Piece[];
  readonly pairs: readonly Pair[];
  readonly #overlaps = new Map<string, Overlap | undefined>();

  constructor(parts: readonly PlacedPart[], library: Library) {
    const shapes = new Map<string, Shape>();
    this.pieces = parts.map((part, index) => {
      let shape = shapes.get(part.part);
      if (!shape) shapes.set(part.part, (shape = new Shape(new Solid(library.geometry(part.part)))));
      const connections = library.connections(part.part).map((c) => {
        const connection = placeConnection(c, part);
        return { connection, box: connectionBox(connection) };
      });
      return { ...part, index, shape, connections, box: placedBounds(shape.solid.min, shape.solid.max, part) };
    });
    this.pairs = nearPairs(this.pieces, NEAR).map(([a, b]) => ({ a, b, mates: findMates(a, b) }));
  }

  /** The space two pieces share, in the frame of `a`. */
  overlap(a: Piece, b: Piece, tolerance: number): Overlap | undefined {
    return this.#remember('whole', a, b, b, tolerance);
  }

  /** Whether they share any once `b` has moved by `move`, in the build's frame. */
  overlapsAfter(move: Vec3, a: Piece, b: Piece, tolerance: number): boolean {
    return this.#remember('first', a, b, { rotation: b.rotation, position: add(b.position, move) }, tolerance) !== undefined;
  }

  /** What a move would do to a piece: whether it runs into any other, and the first it would be joined to. */
  afterMove(piece: Piece, move: Vec3, tolerance: number): { free: boolean; joins?: Piece } {
    const shift = (b: Box): Box => ({ min: add(b.min, move), max: add(b.max, move) });
    const there: Piece = {
      ...piece,
      position: add(piece.position, move),
      box: shift(piece.box),
      connections: piece.connections.map(({ connection: c, box }) => ({
        connection: { ...c, position: add(c.position, move) },
        box: shift(box),
      })),
    };
    let joins: Piece | undefined;
    for (const other of this.pieces) {
      if (other.index === piece.index || !boxesMeet(there.box, other.box, NEAR)) continue;
      const joined = findMates(there, other).length > 0;
      if (this.overlapsAfter(move, other, piece, joined ? 2 * tolerance : tolerance)) return { free: false };
      if (joined) joins ??= other;
    }
    return { free: true, ...(joins && { joins }) };
  }

  /** Builds repeat themselves, so an answer is kept by the parts and how they lie to each other. */
  #remember(search: 'whole' | 'first', a: Piece, b: Piece, at: Transform, tolerance: number): Overlap | undefined {
    const placed = relative(a, at);
    const where = [...placed.position, ...placed.rotation].map((v) => Math.round(v * 1e4)).join();
    const key = `${search} ${a.part} ${b.part} ${tolerance} ${where}`;
    if (this.#overlaps.has(key)) return this.#overlaps.get(key);
    const found = findOverlap(a.shape, b.shape, placed, tolerance, search === 'first');
    this.#overlaps.set(key, found);
    return found;
  }
}

export function boxesMeet(a: Box, b: Box, margin: number): boolean {
  return ([0, 1, 2] as const).every((k) => a.min[k] - margin <= b.max[k] && b.min[k] - margin <= a.max[k]);
}

/** Every pair of pieces whose boxes come within `margin`, found by sweeping along x. */
export function nearPairs(pieces: readonly Piece[], margin: number): [Piece, Piece][] {
  const out: [Piece, Piece][] = [];
  const sorted = [...pieces].sort((a, b) => a.box.min[0] - b.box.min[0]);
  let open: Piece[] = [];
  for (const piece of sorted) {
    open = open.filter((other) => other.box.max[0] + margin >= piece.box.min[0]);
    for (const other of open) {
      if (boxesMeet(piece.box, other.box, margin)) out.push(piece.index < other.index ? [piece, other] : [other, piece]);
    }
    open.push(piece);
  }
  return out.sort(([a, b], [c, d]) => a.index - c.index || b.index - d.index);
}

function findMates(a: Piece, b: Piece): Mate[] {
  const out: Mate[] = [];
  const near = b.connections.map((c, i) => ({ ...c, i })).filter((c) => boxesMeet(c.box, a.box, NEAR));
  if (near.length === 0) return out;
  a.connections.forEach((p, i) => {
    if (!boxesMeet(p.box, b.box, NEAR)) return;
    for (const q of near) {
      if (!boxesMeet(p.box, q.box, NEAR)) continue;
      const mate = join(p.connection, q.connection);
      if (mate) out.push({ ...mate, a: i, b: q.i });
    }
  });
  return out;
}

/** Around the shape's axis; its radius is left out, since shapes that join have a common axis. */
function connectionBox(c: Connection): Box {
  const end = add(c.position, scale(c.axis, connectionLength(c)));
  return {
    min: c.position.map((v, k) => Math.min(v, end[k]!)) as unknown as Vec3,
    max: c.position.map((v, k) => Math.max(v, end[k]!)) as unknown as Vec3,
  };
}
