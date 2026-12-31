/** A line of an inventory (`countPieces`). */
export interface StockLine {
  readonly part: string;
  readonly color: number;
  readonly count: number;
  readonly from?: readonly RealPiece[];
}

export interface RealPiece {
  /** The catalog's number. */
  readonly part: string;
  readonly name: string;
  readonly match: string;
  /** The part without the print, where the line has one with it. */
  readonly plain?: string;
  readonly count: number;
  readonly arms?: number;
  readonly hands?: number;
}

/** The pieces a build may use, and what is left of them. */
export class Stock {
  readonly #had = new Map<string, number>();
  readonly #used = new Map<string, number>();
  readonly #real = new Map<string, number>();

  /** By the part that a design draws them with; `line` is the one they are counted under. */
  readonly #similar = new Map<string, (RealPiece & { readonly line: string })[]>();

  /** Of what is not exactly as drawn, only pieces that a design asks for by their own number are used: `real`. */
  constructor(lines: Iterable<StockLine>) {
    for (const { part, color, count, from = [] } of lines) {
      const k = key(part, color);
      this.#had.set(k, (this.#had.get(k) ?? 0) + count);
      for (const f of from) {
        if (f.match === 'exact' && f.plain === undefined) continue;
        const drawn = key(f.plain ?? part, color);
        this.#similar.set(drawn, [...(this.#similar.get(drawn) ?? []), { ...f, line: part }]);
      }
    }
  }

  /** Uses one real piece that this part only resembles. Throws when there is none left. */
  real(part: string, color: number, number: string): RealPiece {
    const all = this.#similar.get(key(part, color)) ?? [];
    const id = `${key(part, color)} ${number}`;
    const found = all.find((f) => f.part === number);
    const used = this.#real.get(id) ?? 0;
    if (!found || used >= found.count) {
      const there = all.map((f) => `${f.count}x ${f.part}, "${f.name}"`).join('; ');
      throw new Error(`No ${number} left that looks like ${part} in color ${color}: ${used} used. Pieces like it: ${there || 'none'}`);
    }
    this.#real.set(id, used + 1);
    // LDraw has its print too, so it is among the exact pieces, and gone from there.
    if (found.match === 'exact') this.use(found.line, color);
    return found;
  }

  left(part: string, color: number): number {
    return (this.#had.get(key(part, color)) ?? 0) - (this.#used.get(key(part, color)) ?? 0);
  }

  /** What the boxes hold, used or not. */
  had(part: string, color: number): number {
    return this.#had.get(key(part, color)) ?? 0;
  }

  /** The same for every part and color. */
  lines(): { part: string; color: number; count: number }[] {
    return [...this.#had].map(([k, count]) => {
      const [part, color] = k.split(' ') as [string, string];
      return { part, color: Number(color), count };
    });
  }

  use(part: string, color: number, n = 1): void {
    this.#used.set(key(part, color), (this.#used.get(key(part, color)) ?? 0) + n);
  }

  /** Keeps pieces back for later. The function that comes back gives them free. */
  hold(part: string, color: number, n: number): () => void {
    this.use(part, color, n);
    return () => this.use(part, color, -n);
  }

  /** What was used but is not there. */
  missing(): { part: string; color: number; used: number; had: number }[] {
    return [...this.#used]
      .map(([k, used]) => {
        const [part, color] = k.split(' ') as [string, string];
        return { part, color: Number(color), used, had: this.#had.get(k) ?? 0 };
      })
      .filter((l) => l.used > Math.max(l.had, 0));
  }

  /** Pieces used and owned, by color. */
  colors(): { color: number; used: number; had: number }[] {
    const sum = (m: ReadonlyMap<string, number>, color: string): number =>
      [...m].reduce((n, [k, v]) => (k.endsWith(` ${color}`) ? n + v : n), 0);
    const colors = new Set([...this.#used.keys()].map((k) => k.split(' ')[1]!));
    return [...colors]
      .map((c) => ({ color: Number(c), used: sum(this.#used, c), had: sum(this.#had, c) }))
      .sort((a, b) => b.used - a.used);
  }
}

const key = (part: string, color: number): string => `${part} ${color}`;
