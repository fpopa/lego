/** The pieces of a build in their places, and what is worked out once and used by every rule. */
import type { PlacedPart } from '../format/build.ts';
import { connectionLength, type Connection } from '../ldraw/connections.ts';
import type { Library } from '../ldraw/library.ts';
import { add, applyTransform, scale, turn, type Transform, type Vec3 } from '../transform.ts';
import { findContacts, footprint, weigh, type Contact, type Footprint, type Mass } from './contact.ts';
import { join, placeConnection, type Mate } from './mate.ts';
import { Memory, recall } from './memory.ts';
import { findOverlap, inverse, placedBounds, relative, Shape, type Overlap } from './overlap.ts';
import { isInTheWay } from './path.ts';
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
  /** Known to take nothing from below, such as a baseplate. */
  readonly topOnly: boolean;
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
  readonly #library: Library;
  readonly #known: Memory;
  readonly #footprints = new Map<number, Footprint>();

  constructor(parts: readonly PlacedPart[], library: Library, memory = new Memory()) {
    this.#library = library;
    this.#known = memory;
    this.pieces = parts.map((part, index) => this.#piece(part, index));
    this.pairs = nearPairs(this.pieces, NEAR).map(([a, b]) => ({ a, b, mates: findMates(a, b) }));
  }

  /** One piece more, for a build that is being written, and the pairs it makes with what is there. */
  add(part: PlacedPart): { piece: Piece; pairs: Pair[] } {
    const piece = this.#piece(part, this.pieces.length);
    const pairs = this.pieces.filter((a) => boxesMeet(piece.box, a.box, NEAR)).map((a) => ({ a, b: piece, mates: findMates(a, piece) }));
    (this.pieces as Piece[]).push(piece);
    (this.pairs as Pair[]).push(...pairs);
    return { piece, pairs };
  }

  #piece(part: PlacedPart, index: number): Piece {
    const { shapes } = this.#known;
    let shape = shapes.get(part.part);
    if (!shape) shapes.set(part.part, (shape = new Shape(new Solid(this.#library.geometry(part.part)))));
    const connections = this.#library.connections(part.part).map((c) => {
      const connection = placeConnection(c, part);
      return { connection, box: connectionBox(connection) };
    });
    const topOnly = this.#library.note(part.part)?.is === 'top only';
    return { ...part, index, shape, connections, topOnly, box: placedBounds(shape.solid.min, shape.solid.max, part) };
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
    return this.#fits(there, tolerance, this.pieces.filter((p) => p.index !== piece.index));
  }

  /** The same for a part that is not in the build, among some pieces of it. */
  wouldFit(part: PlacedPart, tolerance: number, among: readonly Piece[]): { free: boolean; joins?: Piece } {
    return this.#fits(this.#piece(part, -1), tolerance, among);
  }

  #fits(there: Piece, tolerance: number, others: readonly Piece[]): { free: boolean; joins?: Piece } {
    let joins: Piece | undefined;
    for (const other of others) {
      if (!boxesMeet(there.box, other.box, NEAR)) continue;
      const joined = findMates(there, other).length > 0;
      if (this.#remember('first', other, there, there, joined ? 2 * tolerance : tolerance)) return { free: false };
      if (joined) joins ??= other;
    }
    return { free: true, ...(joins && { joins }) };
  }

  /** Where `a` can push `b`, in the build's frame. */
  contacts(a: Piece, b: Piece): Contact[] {
    const placed = relative(a, b);
    const key = `${a.part} ${b.part} ${placeKey(placed)}`;
    let found = recall(this.#known.contacts, key);
    if (!found) this.#known.contacts.set(key, (found = findContacts(a.shape, b.shape, placed)));
    return found.map((c) => ({ ...c, at: applyTransform(a, c.at), way: turn(a.rotation, c.way) }));
  }

  /** What a piece weighs, with its center of gravity in the build's frame. */
  mass(piece: Piece): Mass {
    let found = recall(this.#known.masses, piece.part);
    if (!found) this.#known.masses.set(piece.part, (found = weigh(piece.shape)));
    return { grams: found.grams, center: applyTransform(piece, found.center) };
  }

  footprint(piece: Piece): Footprint {
    let found = this.#footprints.get(piece.index);
    if (!found) this.#footprints.set(piece.index, (found = footprint(piece.shape, piece, piece.box)));
    return found;
  }

  /** The y of the table under these pieces: where the lowest of them ends. */
  table(pieces: readonly Piece[]): number {
    let y = -Infinity;
    for (const p of [...pieces].sort((p, q) => q.box.max[1] - p.box.max[1])) {
      if (p.box.max[1] <= y) break;
      y = Math.max(y, this.footprint(p).level);
    }
    return y;
  }

  /** Whether `other` is in the way when `piece` leaves along `way`, a direction in the build's frame of length 1, for so far. */
  blocks(other: Piece, piece: Piece, way: Vec3, tolerance: number, distance = Infinity): boolean {
    const placed = relative(piece, other);
    const own = turn(inverse(piece).rotation, way);
    const key = `${piece.part} ${other.part} ${tolerance} ${distance} ${placeKey({ position: own, rotation: placed.rotation })} ${placeKey(placed)}`;
    let found = recall(this.#known.blocks, key);
    if (found === undefined) this.#known.blocks.set(key, (found = isInTheWay(piece.shape, other.shape, placed, own, tolerance, distance)));
    return found;
  }

  /** Builds repeat themselves, so an answer is kept by the parts and how they lie to each other. */
  #remember(search: 'whole' | 'first', a: Piece, b: Piece, at: Transform, tolerance: number): Overlap | undefined {
    const placed = relative(a, at);
    const key = `${search} ${a.part} ${b.part} ${tolerance} ${placeKey(placed)}`;
    const { overlaps } = this.#known;
    let found = recall(overlaps, key);
    if (found === undefined) overlaps.set(key, (found = findOverlap(a.shape, b.shape, placed, tolerance, search === 'first') ?? null));
    return found ?? undefined;
  }
}

export function placeKey(t: Transform): string {
  return [...t.position, ...t.rotation].map((v) => Math.round(v * 1e4)).join();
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
