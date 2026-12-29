/** The pieces a build may use, and what is left of them. */
export class Stock {
  readonly #had = new Map<string, number>();
  readonly #used = new Map<string, number>();

  /** Lines of an inventory (`countPieces`). Only `count` is sure to be in the boxes. */
  constructor(lines: Iterable<{ readonly part: string; readonly color: number; readonly count: number }>) {
    for (const l of lines) this.#had.set(key(l.part, l.color), (this.#had.get(key(l.part, l.color)) ?? 0) + l.count);
  }

  left(part: string, color: number): number {
    return (this.#had.get(key(part, color)) ?? 0) - (this.#used.get(key(part, color)) ?? 0);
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
