/** What follows from switching sets off: which pieces are left, and which builds lack some. Runs in the browser too. */

/** Numbers of kinds, each followed by how many: [kind, count, kind, count, ...] */
export type Counts = readonly number[];

export interface Choice {
  /** In the order of the page. */
  readonly sets: readonly {
    readonly set: string;
    /** All that is in its boxes. */
    readonly pieces: number;
    /** What a build can rely on: exact pieces, and real ones that a build names. */
    readonly gives: Counts;
    /** What is on the table. Other numbers than those of `gives`. */
    readonly table: Counts;
  }[];
  readonly builds: readonly {
    readonly name: string;
    readonly title: string;
    /** In the numbers of `gives`. */
    readonly needs: Counts;
    /** In the numbers of `table`. */
    readonly takes: Counts;
  }[];
}

/** For the table: of each kind, the outlines of its pieces in the picture. */
export interface Outlines {
  readonly width: number;
  readonly height: number;
  readonly kinds: readonly (readonly string[])[];
}

export interface Left {
  readonly sets: number;
  readonly pieces: number;
  /** How many pieces each build lacks, by its name. */
  readonly missing: ReadonlyMap<string, number>;
  /** How many of each kind are left on the table. */
  readonly table: ReadonlyMap<number, number>;
}

export function* pairs(counts: Counts): Generator<[number, number]> {
  for (let i = 0; i < counts.length; i += 2) yield [counts[i]!, counts[i + 1]!];
}

function sum(all: readonly Counts[]): Map<number, number> {
  const total = new Map<number, number>();
  for (const counts of all) for (const [kind, n] of pairs(counts)) total.set(kind, (total.get(kind) ?? 0) + n);
  return total;
}

export function without({ sets, builds }: Choice, off: ReadonlySet<string>): Left {
  const on = sets.filter(({ set }) => !off.has(set));
  const have = sum(on.map((s) => s.gives));
  const lacks = (needs: Counts): number => [...pairs(needs)].reduce((n, [kind, count]) => n + Math.max(0, count - (have.get(kind) ?? 0)), 0);
  return {
    sets: on.length,
    pieces: on.reduce((n, s) => n + s.pieces, 0),
    missing: new Map(builds.map((b) => [b.name, lacks(b.needs)])),
    table: sum(on.map((s) => s.table)),
  };
}

/** An SVG as large as the picture of the table that covers so many pieces of each kind, and no others. */
export function coverOf({ width, height, kinds }: Outlines, count: (kind: number) => number): string {
  const d = kinds.map((outlines, kind) => outlines.slice(0, count(kind)).join('')).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="none"><path stroke="#000" stroke-width="1.5" d="${d}"/></svg>`;
}
