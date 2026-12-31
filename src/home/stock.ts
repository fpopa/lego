/** Your pieces, and what a build needs of them. Counted again whenever the sets change. Node only. */
import type { DatabaseSync } from 'node:sqlite';
import { SetContents } from '../catalog/contents.ts';
import { countPieces, type Inventory, type Line } from '../catalog/inventory.ts';
import { findShortages, type Shortage } from '../checker/inventory.ts';
import type { PlacedPart } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';
import { isInUse, type MySet } from './my-sets.ts';

type Needed = Pick<PlacedPart, 'path' | 'part' | 'color' | 'yours'>;

/** What would give the pieces that a build lacks. */
export interface Supply {
  /** So many are short. */
  readonly missing: number;
  /** On the list, but switched off. */
  readonly off: readonly MySet[];
  /** Boxes that the user does not have: of new sets, or more of one on the list. */
  readonly more: readonly MySet[];
  /** So many are in none of these. */
  readonly nowhere: number;
}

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

  /** What is in all of them. Sets that are switched off, or that the catalog lost, do not count. */
  all(sets: readonly MySet[]): Inventory {
    const of = JSON.stringify(sets);
    if (this.#all?.of !== of) {
      this.#all = { of, inventory: countPieces(this.#known(sets).map(({ set, boxes: count }) => ({ set, count })), this.#catalog, this.#library) };
    }
    return this.#all.inventory;
  }

  /** What the sets lack for a build, as in the checker's inventory rule: exact pieces, and those that the build names. */
  shortages(pieces: readonly Needed[], sets: readonly MySet[]): readonly Shortage[] {
    return findShortages(pieces, this.all(sets).lines, this.#library).shortages;
  }

  /** Boxes that have everything a build needs, without any that can stay closed. Those that give most come first. Empty when they do not suffice. */
  boxesFor(pieces: readonly Needed[], sets: readonly MySet[]): MySet[] {
    const boxes = this.#known(sets).map(({ set, boxes: count }) => ({ set, boxes: count }));
    const pile = this.#pileFor(pieces);
    if (pile.short(boxes) > 0) return [];
    const byUse = pile.byUse(boxes);
    return fewest(byUse, byUse.toReversed(), (open) => pile.short(open) === 0);
  }

  /**
   * Where the pieces are that the sets in use lack for a build: in sets that are switched off, before any others,
   * and then in the boxes that the build was `made` from. Undefined when nothing is short.
   */
  supply(pieces: readonly Needed[], sets: readonly MySet[], made: readonly MySet[] = []): Supply | undefined {
    const pile = this.#pileFor(pieces);
    const base = this.#known(sets);
    const missing = pile.short(base);
    if (missing === 0) return undefined;
    const off = this.#listed(sets).filter((s) => !isInUse(s));
    const more = this.#listed(made).flatMap(({ set, boxes }) => {
      const lacking = boxes - (sets.find((s) => s.set === set)?.boxes ?? 0);
      return lacking > 0 ? [{ set, boxes: lacking }] : [];
    });
    const least = pile.short([...base, ...off, ...more]);
    const enough = (open: readonly MySet[]): boolean => pile.short([...base, ...open]) === least;
    // What the user does not have is left out first. A switch is for all boxes of a set at once.
    const wanted = fewest(more, pile.byUse(more).toReversed(), (open) => enough([...off, ...open]));
    const on = pile.byUse(off).toReversed().reduce<MySet[]>((open, { set }) => {
      const fewer = open.filter((s) => s.set !== set);
      return enough([...fewer, ...wanted]) ? fewer : open;
    }, off);
    return { missing, off: on.map(({ set, boxes }) => ({ set, boxes })), more: wanted, nowhere: least };
  }

  /** Those that the catalog still has. */
  #listed(sets: readonly MySet[]): MySet[] {
    return sets.filter(({ set }) => this.contents.find(set)?.set === set);
  }

  /** Those whose pieces count. */
  #known(sets: readonly MySet[]): MySet[] {
    return this.#listed(sets).filter(isInUse);
  }

  /** Compares boxes with what a build needs, quickly enough to try many. */
  #pileFor(pieces: readonly Needed[]) {
    const need = new Map<string, number>();
    const idOf = (part: string): string => this.#library.canonical(part) ?? part;
    const parts = new Set(pieces.map(({ part }) => idOf(part)));
    const key = (part: string, color: number): string => `${idOf(part)} ${color}`;
    for (const { part, color, yours } of pieces) {
      const k = yours?.part ?? key(part, color);
      need.set(k, (need.get(k) ?? 0) + 1);
    }
    const lines = new Map<string, readonly Line[]>();
    const linesOf = (set: string): readonly Line[] => {
      let own = lines.get(set);
      if (!own) lines.set(set, (own = this.box(set).lines.filter((l) => parts.has(idOf(l.part)) || l.from.some((f) => f.plain !== undefined && parts.has(idOf(f.plain))))));
      return own;
    };
    const use = ({ set }: MySet): number => linesOf(set).reduce((sum, l) => l.from.reduce((n, f) => n + (f.match === 'exact' && f.plain === undefined ? 0 : Math.min(f.count, need.get(f.part) ?? 0)), sum + Math.min(l.count, need.get(key(l.part, l.color)) ?? 0)), 0);
    return {
      /** The one that gives most first. */
      byUse: (boxes: readonly MySet[]): MySet[] => boxes.map((b) => ({ b, use: use(b) })).sort((a, b) => b.use - a.use).map(({ b }) => b),
      /** How many pieces the boxes lack. */
      short: (boxes: readonly MySet[]): number => {
        const all = boxes.flatMap(({ set, boxes: n }) => linesOf(set).map((l) => ({ ...l, count: l.count * n, from: l.from.map((f) => ({ ...f, count: f.count * n })) })));
        return shortBy(findShortages(pieces, all, this.#library).shortages);
      },
    };
  }
}

/** So many pieces are missing in all. */
export function shortBy(shortages: readonly Pick<Shortage, 'there' | 'users'>[]): number {
  return shortages.reduce((sum, { there, users }) => sum + users.length - there, 0);
}

/** Leaves out box after box, in this order, as long as the rest is enough. */
function fewest(boxes: readonly MySet[], order: readonly MySet[], enough: (open: readonly MySet[]) => boolean): MySet[] {
  let open = [...boxes];
  for (const { set } of order) {
    for (;;) {
      const fewer = open.map((b) => (b.set === set ? { ...b, boxes: b.boxes - 1 } : b)).filter((b) => b.boxes > 0);
      if (!open.some((b) => b.set === set) || !enough(fewer)) break;
      open = fewer;
    }
  }
  return open;
}
