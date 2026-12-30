/** Your pieces, and what a build needs of them. Counted again whenever the sets change. Node only. */
import type { DatabaseSync } from 'node:sqlite';
import { SetContents } from '../catalog/contents.ts';
import { countPieces, type Inventory } from '../catalog/inventory.ts';
import { findShortages, type Shortage } from '../checker/inventory.ts';
import type { PlacedPart } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';
import type { MySet } from './my-sets.ts';

type Needed = Pick<PlacedPart, 'path' | 'part' | 'color' | 'yours'>;

export class Stock {
  readonly #library: Library;
  readonly #catalog: DatabaseSync;
  readonly contents: SetContents;
  readonly #boxes = new Map<string, Inventory>();
  #all: { of: string; inventory: Inventory } | undefined;

  constructor(library: Library, catalog: DatabaseSync) {
    this.#library = library;
    this.#catalog = catalog;
    this.contents = new SetContents(catalog);
  }

  /** What is in one box of a set. */
  box(set: string): Inventory {
    let box = this.#boxes.get(set);
    if (!box) this.#boxes.set(set, (box = countPieces([{ set }], this.#catalog, this.#library)));
    return box;
  }

  /** What is in all of them. Sets that the catalog lost do not count. */
  all(sets: readonly MySet[]): Inventory {
    const of = JSON.stringify(sets);
    if (this.#all?.of !== of) {
      const known = sets.filter(({ set }) => this.contents.find(set)?.set === set);
      this.#all = { of, inventory: countPieces(known.map(({ set, boxes: count }) => ({ set, count })), this.#catalog, this.#library) };
    }
    return this.#all.inventory;
  }

  /** What the sets lack for a build, as in the checker's inventory rule: exact pieces, and those that the build names. */
  shortages(pieces: readonly Needed[], sets: readonly MySet[]): readonly Shortage[] {
    return findShortages(pieces, this.all(sets).lines, this.#library).shortages;
  }

  /** Boxes that have everything a build needs, without any that can stay closed. Those that give most come first. Empty when they do not suffice. */
  boxesFor(pieces: readonly Needed[], sets: readonly MySet[]): MySet[] {
    if (this.shortages(pieces, sets).length > 0) return [];
    const need = new Map<string, number>();
    const key = (part: string, color: number): string => `${this.#library.canonical(part) ?? part} ${color}`;
    for (const { part, color, yours } of pieces) {
      const k = yours?.part ?? key(part, color);
      need.set(k, (need.get(k) ?? 0) + 1);
    }
    const known = sets.filter(({ set }) => this.contents.find(set)?.set === set);
    const use = ({ set }: MySet): number => this.box(set).lines.reduce((sum, l) => l.from.reduce((n, f) => n + (f.match === 'exact' ? 0 : Math.min(f.count, need.get(f.part) ?? 0)), sum + Math.min(l.count, need.get(key(l.part, l.color)) ?? 0)), 0);
    const suffice = (boxes: ReadonlyMap<string, number>): boolean => {
      const lines = [...boxes].flatMap(([set, n]) => this.box(set).lines.map((l) => ({ ...l, count: l.count * n, from: l.from.map((f) => ({ ...f, count: f.count * n })) })));
      return findShortages(pieces, lines, this.#library).shortages.length === 0;
    };
    const byUse = known.map((mine) => ({ ...mine, use: use(mine) })).sort((a, b) => b.use - a.use);
    const open = new Map(byUse.map(({ set, boxes }) => [set, boxes]));
    // Those that give least are tried first.
    for (const { set } of byUse.toReversed()) {
      while (open.has(set)) {
        const fewer = new Map(open);
        if (open.get(set)! > 1) fewer.set(set, open.get(set)! - 1);
        else fewer.delete(set);
        if (!suffice(fewer)) break;
        if (fewer.has(set)) open.set(set, fewer.get(set)!);
        else open.delete(set);
      }
    }
    return [...open].map(([set, boxes]) => ({ set, boxes }));
  }
}
