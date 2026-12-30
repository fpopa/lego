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
  /** For very many pieces: small ones stand several deep beside a large one, so that no row has gaps. */
  readonly dense?: boolean;
  /** Puts white, gray and black behind the colors, where they take less of the picture. */
  readonly graysBehind?: boolean;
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
export function layOut(items: readonly Laid[], { boundsOf, valueOf, aspect, dense = false, graysBehind = false }: TableOptions): PlacedPart[] {
  const rank = new Map([...new Set(items.map((i) => i.color))].map((color) => [color, graysBehind ? behindRank(valueOf(color)) : rankOf(valueOf(color))]));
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
  const rows = rowsOf(pieces, width, dense);
  rows.forEach((row, r) => {
    const depth = Math.max(...row.map((c) => c.depth));
    const taken = row.reduce((sum, c) => sum + c.width + GAP, -GAP);
    // A full row reaches from side to side. The last one is as long as it is.
    const gap = GAP + (r === rows.length - 1 || row.length === 1 ? 0 : (width - taken) / (row.length - 1));
    let x = 0;
    for (const column of row) {
      let back = z + (depth - column.depth) / 2;
      for (const line of column.lines) {
        let left = x;
        for (const p of line) {
          const { min, max } = boundsOf(p.part);
          const [midX, midZ] = [(min[0] + max[0]) / 2, (min[2] + max[2]) / 2];
          // The build's front is at -z, and its table at y = 0.
          const [atX, atZ] = [left + p.width / 2, -(back + line[0]!.depth / 2)];
          placed.push({
            path: `piece-${placed.length}`,
            part: p.part,
            color: p.color,
            steps: [0],
            position: p.turned ? [atX - midZ, -max[1], atZ + midX] : [atX - midX, -max[1], atZ - midZ],
            rotation: p.turned ? [0, 0, 1, 0, 1, 0, -1, 0, 0] : [1, 0, 0, 0, 1, 0, 0, 0, 1],
          });
          left += p.width + GAP;
        }
        back += line[0]!.depth + GAP;
      }
      x += column.width + gap;
    }
    z += depth + GAP;
  });
  return placed;
}

/** Lines of pieces, one behind the other, in a place as wide as its first piece. */
interface Column {
  readonly width: number;
  depth: number;
  readonly lines: Piece[][];
}

/** When `dense`, a column gets more lines as long as the row is deep enough for them. */
function rowsOf(pieces: readonly Piece[], width: number, dense: boolean): Column[][] {
  const rows: Column[][] = [];
  let [row, depth]: [Piece[], number] = [[], 0];
  let columns: Column[] = [];
  for (const p of pieces) {
    // A deep piece makes room for more lines in the columns before it, so they are filled again.
    const [tried, deeper] = [[...row, p], Math.max(depth, p.depth)];
    const next = columnsOf(tried, dense ? deeper : 0);
    if (row.length > 0 && next.reduce((sum, c) => sum + c.width + GAP, -GAP) > width) {
      rows.push(columns);
      [row, depth] = [[p], p.depth];
      columns = columnsOf(row, depth);
    } else [row, depth, columns] = [tried, deeper, next];
  }
  return row.length > 0 ? [...rows, columns] : rows;
}

function columnsOf(pieces: readonly Piece[], depth: number): Column[] {
  const columns: Column[] = [];
  for (const p of pieces) {
    const column = columns.at(-1);
    if (column && column.lines[0]![0]!.color === p.color) {
      const line = column.lines.at(-1)!;
      const used = line.reduce((sum, q) => sum + q.width + GAP, 0);
      if (column.lines.length > 1 && used + p.width <= column.width && p.depth <= line[0]!.depth) {
        line.push(p);
        continue;
      }
      if (p.width <= column.width && column.depth + GAP + p.depth <= depth) {
        column.lines.push([p]);
        column.depth += GAP + p.depth;
        continue;
      }
    }
    columns.push({ width: p.width, depth: p.depth, lines: [[p]] });
  }
  return columns;
}

/** From black to white, and then around the rainbow. */
function behindRank(value: string): number {
  const rank = rankOf(value);
  return rank < 1000 ? rank : -rank;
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
