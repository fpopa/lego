/** Lays pieces out side by side, by color, as on a table. No drawing here. */
import type { PlacedPart } from '../format/build.ts';
import type { Vec3 } from '../transform.ts';

/** The same as --table in home.css: the pictures stand on it without an edge. */
export const TABLE = '#eff1f2';
/** In CSS pixels; there are two pixels to each. */
export const PICTURE = { width: 640, height: 486 };
/** Of all colored pieces together. */
export const WIDE = { width: 1440, height: 620 };

export interface Laid {
  /** LDraw's id and color. */
  readonly part: string;
  readonly color: number;
  readonly count: number;
}

export interface TableOptions {
  /** Of the part, in its own frame. */
  boundsOf(part: string): { readonly min: Vec3; readonly max: Vec3 };
  /** Of the color, such as "#B40000". */
  valueOf(color: number): string;
  /** Width over depth of the whole. */
  readonly aspect: number;
}

/** Between neighbours, LDU. */
const GAP = 7;
/** Rows are seldom full, so the table is made this much wider than the pieces need. */
const SLACK = 1.12;
/** The rainbow starts with pink reds, so that the reds stay together. Degrees. */
const FIRST_HUE = 340;
/** Colors with less chroma than this count as white, gray or black. */
const GRAY = 0.13;

interface Piece {
  readonly part: string;
  readonly color: number;
  /** Lying with its longer side along the row. */
  readonly width: number;
  readonly depth: number;
  readonly turned: boolean;
}

/** Rows of pieces from the back of the table to its front: the rainbow, then white to black. Large ones first in each color. */
export function layOut(items: readonly Laid[], { boundsOf, valueOf, aspect }: TableOptions): PlacedPart[] {
  const rank = new Map([...new Set(items.map((i) => i.color))].map((color) => [color, rankOf(valueOf(color))]));
  const pieces = items.flatMap(({ part, color, count }) => {
    const { min, max } = boundsOf(part);
    const [x, z] = [max[0] - min[0], max[2] - min[2]];
    const piece: Piece = { part, color, width: Math.max(x, z), depth: Math.min(x, z), turned: z > x };
    return Array.from({ length: count }, () => piece);
  });
  pieces.sort(
    (a, b) =>
      rank.get(a.color)! - rank.get(b.color)! || a.color - b.color || b.depth - a.depth || b.width - a.width || (a.part < b.part ? -1 : a.part > b.part ? 1 : 0),
  );
  const area = pieces.reduce((sum, p) => sum + (p.width + GAP) * (p.depth + GAP), 0);
  const width = Math.max(Math.sqrt(area * aspect * SLACK), ...pieces.map((p) => p.width));

  const placed: PlacedPart[] = [];
  let z = 0;
  const rows = rowsOf(pieces, width);
  rows.forEach((row, r) => {
    const depth = Math.max(...row.map((p) => p.depth));
    const taken = row.reduce((sum, p) => sum + p.width + GAP, -GAP);
    // A full row reaches from side to side. The last one is as long as it is.
    const gap = GAP + (r === rows.length - 1 || row.length === 1 ? 0 : (width - taken) / (row.length - 1));
    let x = 0;
    for (const p of row) {
      const { min, max } = boundsOf(p.part);
      const [midX, midZ] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
      // The build's front is at -z, and its table at y = 0.
      const [atX, atZ] = [x + p.width / 2, -(z + depth / 2)];
      placed.push({
        path: `piece-${placed.length}`,
        part: p.part,
        color: p.color,
        steps: [0],
        position: p.turned ? [atX - midZ, -max[1], atZ + midX] : [atX - midX, -max[1], atZ - midZ],
        rotation: p.turned ? [0, 0, 1, 0, 1, 0, -1, 0, 0] : [1, 0, 0, 0, 1, 0, 0, 0, 1],
      });
      x += p.width + gap;
    }
    z += depth + GAP;
  });
  return placed;
}

function rowsOf(pieces: readonly Piece[], width: number): Piece[][] {
  const rows: Piece[][] = [];
  let taken = Infinity;
  for (const p of pieces) {
    if (taken + p.width > width) {
      rows.push([]);
      taken = 0;
    }
    rows.at(-1)!.push(p);
    taken += p.width + GAP;
  }
  return rows;
}

/** Neither white, gray nor black. */
export function isColored(value: string): boolean {
  return rankOf(value) < 1000;
}

/** Where a color comes: 0 to 360 around the rainbow, and then from white to black. */
export function rankOf(value: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16) / 255) as [number, number, number];
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
  const [chroma, light] = [max - min, (max + min) / 2];
  if (chroma < GRAY) return 1000 + 100 * (1 - light);
  const sixth = max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4;
  // Of two colors with nearly the same hue, the lighter one first.
  return ((sixth * 60 + 360 - FIRST_HUE) % 360) + 8 * (1 - light);
}
