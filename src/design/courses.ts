/**
 * Lays a whole course of bricks from a drawing: one string per row of studs, one letter per color.
 * It chooses the bricks from the stock, and prefers ones that tie the bricks below together.
 */
import type { Builder, Placed, Surface } from './builder.ts';
import { BRICKS, type Kind } from './kinds.ts';

export { BRICKS, PLATES } from './kinds.ts';

/** A color for a letter; or several, any of which will do, for what nobody sees. */
export type Palette = Readonly<Record<string, number | readonly number[]>>;

export interface CourseOptions {
  readonly kinds?: readonly Kind[];
  /** Cell of the drawing's first letter. */
  readonly x?: number;
  readonly z?: number;
  readonly on?: Surface;
  /** How many arrangements to try. */
  readonly tries?: number;
  /** Refuses pieces with nothing under them, for a floor that spans gaps. */
  readonly resting?: boolean;
}

interface Cell {
  readonly x: number;
  readonly z: number;
  readonly letter: string;
  readonly colors: readonly number[];
}

/** How many the boxes have left, by part and color. */
type Left = ReadonlyMap<string, ReadonlyMap<number, number>>;

interface Choice extends Kind {
  readonly color: number;
  readonly turn: number;
  readonly x: number;
  readonly z: number;
}

export function course(b: Builder, level: number, rows: readonly string[], palette: Palette, options: CourseOptions = {}): Placed[] {
  const kinds = options.kinds ?? BRICKS;
  const [x0, z0] = [options.x ?? 0, options.z ?? 0];
  const cells = new Map<string, Cell>();
  rows.forEach((row, z) => [...row].forEach((letter, x) => {
    if (letter === '.' || letter === ' ') return;
    const color = palette[letter];
    if (color === undefined) throw new Error(`No color for "${letter}"`);
    cells.set(`${x} ${z}`, { x, z, letter, colors: typeof color === 'number' ? [color] : color });
  }));
  const below = new Map([...cells].map(([k, c]) => [k, b.under(c.x + x0, c.z + z0, level, options.on)?.id]));

  // Asked for every cell of every try, and the same all along.
  const colors = [...new Set([...cells.values()].flatMap((c) => c.colors))];
  const left: Left = new Map(kinds.map((k) => [k.part, new Map(colors.map((c) => [c, b.stock.left(k.part, c)]))]));
  let best: { choices: Choice[]; cost: number } | undefined;
  let stuck = '';
  for (let seed = 0; seed < (options.tries ?? 80); seed++) {
    const found = arrange(cells, below, kinds, left, random(seed + level * 1000), 5 + 4 * (seed % 4), options.resting ?? false);
    if (typeof found === 'string') stuck = found;
    else if ( (!best || found.cost < best.cost)) best = found;
  }
  if (!best) {
    const there = colors.map((c) => `${c}: ${kinds.map((k) => `${k.part} x${left.get(k.part)!.get(c)!}`).join(' ')}`);
    throw new Error(`Level ${level}: the stock cannot fill the drawing, for one at ${stuck}\nLeft in color ${there.join('\n')}`);
  }
  return best.choices.map((c) => b.put(c.part, c.color, c.x + x0, c.z + z0, {
    turn: c.turn, level, drawing: { x: x0, z: z0 }, ...(options.on && { on: options.on }),
  }));
}

function arrange(
  cells: ReadonlyMap<string, Cell>,
  below: ReadonlyMap<string, string | undefined>,
  kinds: readonly Kind[], left: Left, next: () => number, chance: number, resting: boolean,
): { choices: Choice[]; cost: number } | string {
  const open = new Set(cells.keys());
  const spares = new Map([...left].map(([part, colors]) => [part, new Map(colors)]));
  const choices: Choice[] = [];
  let cost = 0;
  /** Which pieces below hang together through this course. */
  const groups = new Map<string, string>();
  const group = (id: string): string => {
    const up = groups.get(id) ?? id;
    return up === id ? id : group(up);
  };
  for (const [k, { x, z, letter, colors }] of cells) {
    if (!open.has(k)) continue;
    let top: { choice: Choice; keys: string[]; score: number; cost: number } | undefined;
    for (const kind of kinds) {
      const has = spares.get(kind.part)!;
      const spare = (c: number): number => has.get(c)!;
      // Of several colors, the one with most left.
      const color = colors.reduce((a, c) => (spare(c) > spare(a) ? c : a));
      if (spare(color) < 1) continue;
      for (const turn of kind.long === kind.deep ? [0] : [0, 1]) {
        const [w, d] = turn === 0 ? [kind.long, kind.deep] : [kind.deep, kind.long];
        const keys: string[] = [];
        for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) keys.push(`${x + i} ${z + j}`);
        if (!keys.every((q) => open.has(q) && cells.get(q)!.letter === letter)) continue;
        const under = keys.map((q) => below.get(q));
        const tied = new Set(under.filter((u) => u !== undefined)).size;
        if (resting && tied === 0) continue;
        // Single studs tie nothing, and are soon used up.
        const own = 3 + (keys.length === 1 ? 4 : 0) + (tied === 0 ? 6 : 0) - Math.min(tied - 1, 3) * 1.2;
        const score = keys.length * 1.1 - own + next() * chance;
        if (!top || score > top.score) top = { choice: { ...kind, color, turn, x, z }, keys, score, cost: own };
      }
    }
    if (!top) return `${x}, ${z} in ${letter}, color ${colors.join(' or ')}`;
    for (const q of top.keys) open.delete(q);
    const [first, ...others] = top.keys.map((q) => below.get(q)).filter((id) => id !== undefined);
    for (const id of others) groups.set(group(id), group(first!));
    const has = spares.get(top.choice.part)!;
    has.set(top.choice.color, has.get(top.choice.color)! - 1);
    choices.push(top.choice);
    cost += top.cost;
  }
  const apart = new Set([...below.values()].filter((id) => id !== undefined).map(group)).size;
  return { choices, cost: cost + 10 * apart };
}

/** The same numbers every time, so a design does not change when nothing in it did. */
function random(seed: number): () => number {
  let s = (seed * 2654435761 + 12345) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
