/** Finds pieces among yours: by color, by kind, by words. No disk, no drawing. */
import type { Kind } from '../catalog/kinds.ts';
import type { Inventory, Line, Unmapped } from '../catalog/inventory.ts';

export interface Wanted {
  readonly color?: number;
  readonly kind?: Kind;
  readonly part?: string;
  readonly words?: string;
}

export interface Selection {
  /** The largest number first. */
  readonly lines: readonly Line[];
  /** Pieces that we have no shape or color for. */
  readonly undrawn: readonly Unmapped[];
  readonly count: number;
}

/** How many there are that look like it: exact ones, and those of another print or mold. */
export function amountOf({ count, similar }: Pick<Line, 'count' | 'similar'>): number {
  return count + similar;
}

export function select({ lines, unmapped }: Pick<Inventory, 'lines' | 'unmapped'>, { color, kind, part, words = '' }: Wanted): Selection {
  const tokens = plain(words).split(' ').filter(Boolean);
  const has = (item: Line | Unmapped, more: string): boolean => {
    const text = ` ${plain(`${item.name} ${item.colorName} ${item.part} ${item.kind} ${more}`)}`;
    // Each word at the start of one: "red" is not in "covered".
    return tokens.every((t) => text.includes(` ${t}`));
  };
  const fits = (item: Line | Unmapped): boolean => (color === undefined || item.color === color) && (kind === undefined || item.kind === kind) && (part === undefined || item.part === part);
  const found = lines.filter((l) => amountOf(l) > 0 && fits(l) && has(l, l.from.map((f) => `${f.part} ${f.name}`).join(' '))).sort((a, b) => amountOf(b) - amountOf(a));
  const undrawn = unmapped.filter((u) => u.count > 0 && fits(u) && has(u, u.ldraw ?? ''));
  return { lines: found, undrawn, count: found.reduce((sum, l) => sum + amountOf(l), 0) + undrawn.reduce((sum, u) => sum + u.count, 0) };
}

/** "Plate  2 x  4" and "2×4" both have the word "2x4". */
function plain(text: string): string {
  return text
    .toLowerCase()
    .replaceAll('×', 'x')
    .replace(/(\d)\s*x\s*(?=\d)/g, '$1x')
    .replace(/[^a-z0-9./]+/g, ' ')
    .trim();
}

/** Totals of a selection by something, such as its color. */
export function totals<K>(lines: readonly Line[], by: (line: Line) => K): Map<K, number> {
  const sums = new Map<K, number>();
  for (const line of lines) sums.set(by(line), (sums.get(by(line)) ?? 0) + amountOf(line));
  return sums;
}
