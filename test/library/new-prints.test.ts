/**
 * LDraw draws more prints with every release, and then has a part of its own for a piece that a build names and draws plain.
 * The build is still right. Here LDraw has them all already, whatever was downloaded.
 */
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import afraid from '../../designs/afraid.ts';
import dayShift from '../../designs/day-shift.ts';
import lodger from '../../designs/lodger.ts';
import sewing from '../../designs/sewing.ts';
import street from '../../designs/street.ts';
import tooth from '../../designs/tooth.ts';
import tug from '../../designs/tug.ts';
import { FIRST, LATER } from '../../site/sets.ts';
import { asHeld, taken } from '../../site/stock.ts';
import { countPieces, type Inventory } from '../../src/catalog/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { findShortages } from '../../src/checker/inventory.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { runDesign } from '../../src/design/design.ts';
import { Stock } from '../../src/design/stock.ts';
import { drawable } from '../../src/home/pictures.ts';
import { readShelf, SHELF } from '../../src/home/shelf.ts';
import { Stock as Boxes } from '../../src/home/stock.ts';
import type { Library } from '../../src/ldraw/library.ts';

const library = openLibrary();
const catalog = openCatalog();
const { shown } = readShelf(SHELF, library);
const named = new Map(shown.flatMap((b) => b.pieces.flatMap(({ part, yours }) => (yours ? [[yours.part, part] as const] : []))));

/** The library with a part of its own for each of them, found by the catalog's number. */
const later: Library = Object.create(library, {
  canonical: { value: (id: string) => (named.has(id) ? id : library.canonical(id)) },
  info: { value: (id: string) => library.info(named.get(id) ?? id) },
});
const count = (sets: Parameters<typeof countPieces>[0]): Inventory => countPieces(sets, catalog, later);
const short = (pieces: Parameters<typeof findShortages>[0], { lines }: Inventory) => findShortages(pieces, lines, later).shortages;

it('is about pieces that builds name, and that are exact pieces now', () => {
  expect(named.size).toBeGreaterThan(10);
  const sources = count([...FIRST, ...LATER].map(({ set, boxes }) => ({ set, count: boxes }))).lines.flatMap((l) => l.from.map((f) => ({ ...f, line: l.part })));
  for (const [number, plain] of named) {
    const own = sources.filter((f) => f.part === number);
    expect(own.length, number).toBeGreaterThan(0);
    for (const s of own) expect(s, number).toMatchObject({ match: 'exact', plain: library.canonical(plain) });
    expect(own.map((s) => s.line), number).not.toContain(library.canonical(plain));
  }
});

it('has every piece of every build, in the same boxes, and counts none twice', () => {
  const boxes = new Boxes(later, catalog);
  for (const { name, pieces, report } of shown) {
    const inventory = count(report.sets!.map(({ set, boxes: n }) => ({ set, count: n })));
    expect(short(pieces, inventory), name).toEqual([]);
    expect(boxes.boxesFor(pieces, report.sets!), name).not.toEqual([]);
    for (const piece of pieces.filter((p) => p.yours)) {
      const line = inventory.lines.find((l) => l.from.some((f) => f.part === piece.yours!.part))!;
      const there = line.from.find((f) => f.part === piece.yours!.part)!.count;
      // One more than there are, by its number and as an exact piece.
      const worn = (n: number) => Array.from({ length: n }, (_, i) => ({ ...piece, path: `worn-${i}` }));
      expect(short(worn(there), inventory), name).toEqual([]);
      expect(short(worn(there + 1), inventory), name).toMatchObject([{ yours: piece.yours!.part, there }]);
      const exact = Array.from({ length: line.count }, (_, i) => ({ path: `exact-${i}`, part: line.part, color: line.color }));
      expect(short(exact, inventory), name).toEqual([]);
      expect(short([...exact, ...worn(1)], inventory), name).toMatchObject([{ part: line.part, there: line.count - 1 }]);
    }
  }
});

it('finds them on the table of the showcase page', () => {
  const { lines } = count([...FIRST, ...LATER].map(({ set, boxes }) => ({ set, count: boxes })));
  for (const { name, pieces, about } of shown.filter((b) => b.about.website !== false)) {
    const counts = taken(drawable({ lines }), asHeld(pieces, lines, later), later);
    expect(counts.reduce((a, b) => a + b, 0), `${name} ${about.page}`).toBe(pieces.length);
  }
});

it.each([['sewing', sewing], ['tooth', tooth], ['tug', tug], ['street', street], ['day-shift', dayShift], ['lodger', lodger], ['afraid', afraid]] as const)('makes the same file of the %s', (name, design) => {
  const stock = new Stock(count(design.sets).lines);
  const build = runDesign(design, library, stock);
  expect(stock.missing()).toEqual([]);
  expect(`${JSON.stringify(build)}\n`).toBe(readFileSync(new URL(`../../designs/${name}.json`, import.meta.url), 'utf8'));
});
