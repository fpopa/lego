/** Which of the new pieces are drawn with which mark. No three.js here. */
import type { Vec3 } from '../transform.ts';

/** What goes on in one move: a piece, or a sub-assembly with all its pieces. */
export interface NewItem {
  readonly name: string;
  /** Around each of its pieces, in the scene's frame. */
  readonly boxes: readonly Box[];
}

export interface Box {
  readonly min: Vec3;
  readonly max: Vec3;
}

/** New items that go in together, and the arrow that shows how. All in the scene's frame. */
export interface Move {
  readonly items: readonly string[];
  /** From where they stand off to their place: the shifts to pass through, without the last, which is 0. */
  readonly from: readonly Vec3[];
  /** Moves along with them. */
  readonly arrow: { readonly tip: Vec3; readonly way: Vec3; readonly length: number };
}

/** How many kinds of mark there are. A line is drawn where two kinds meet. */
export const KINDS = 4;

/**
 * Gives each item one of four kinds, so that items next to each other differ. With more than four
 * in one place that can fail; then the ones farthest apart share a kind.
 */
export function tellApart(items: readonly Pick<NewItem, 'boxes'>[]): number[] {
  const boxes = items.map(({ boxes: own }) => around(own));
  const kinds: number[] = [];
  boxes.forEach((box, i) => {
    const nearest = new Array<number>(KINDS).fill(Infinity);
    for (let j = 0; j < i; j++) nearest[kinds[j]!] = Math.min(nearest[kinds[j]!]!, gap(box, boxes[j]!));
    kinds.push(nearest.indexOf(Math.max(...nearest)));
  });
  return kinds;
}

export function boxOf(corners: readonly Vec3[]): Box {
  const pick = (of: (a: number, b: number) => number, start: number): Vec3 =>
    [0, 1, 2].map((k) => corners.reduce((best, c) => of(best, c[k]!), start)) as unknown as Vec3;
  return { min: pick(Math.min, Infinity), max: pick(Math.max, -Infinity) };
}

/** One box around them all. */
export function around(boxes: readonly Box[]): Box {
  return boxOf(boxes.flatMap(({ min, max }) => [min, max]));
}

/** How far apart two boxes are. 0: they touch or overlap. */
export function gap(a: Box, b: Box): number {
  return Math.hypot(...[0, 1, 2].map((k) => Math.max(0, a.min[k]! - b.max[k]!, b.min[k]! - a.max[k]!)));
}

export function cornersOf({ min, max }: Box): Vec3[] {
  return [min, max].flatMap(([x]) => [min, max].flatMap(([, y]) => [min, max].map(([, , z]): Vec3 => [x, y, z])));
}
