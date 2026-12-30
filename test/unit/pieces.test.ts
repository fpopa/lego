import { expect, it } from 'vitest';
import type { Line, Unmapped } from '../../src/catalog/inventory.ts';
import type { Kind } from '../../src/catalog/kinds.ts';
import { select, totals } from '../../src/home/pieces.ts';
import { piecesPage, type Found, type PiecesPage } from '../../src/home/pieces-page.ts';

const line = (part: string, name: string, color: number, colorName: string, kind: Kind, count: number, similar = 0): Line => ({
  part, name, color, colorName, kind, count, similar, unsure: 0, spare: 0, from: [{ part: `r${part}`, name: 'As the catalog says', match: 'exact', count, unsure: 0, spare: 0 }],
});
const lines = [
  line('3001', 'Brick  2 x  4', 4, 'Red', 'bricks', 3),
  line('3001', 'Brick  2 x  4', 1, 'Blue', 'bricks', 5, 2),
  line('3020', 'Plate  2 x  4', 4, 'Red', 'plates', 1),
  line('11212', 'Plate 12 x 24 Covered', 36, 'Trans_Red', 'plates', 9),
  line('3999', 'Only spare ones', 4, 'Red', 'plates', 0),
];
const unmapped: Unmapped[] = [{ part: '77', name: 'Curved Thing 2 x 4', color: 4, colorName: 'Red', kind: 'slopes', reason: 'no-shape', count: 2, unsure: 0, spare: 1 }];
const found = (wanted: Parameters<typeof select>[1]): string[] => {
  const { lines: l, undrawn, count } = select({ lines, unmapped }, wanted);
  return [...l.map((x) => `${x.part} ${x.color}`), ...undrawn.map((u) => u.name), String(count)];
};

it('finds pieces by color and kind, the most first', () => {
  expect(found({})).toEqual(['11212 36', '3001 1', '3001 4', '3020 4', 'Curved Thing 2 x 4', '22']);
  expect(found({ color: 4 })).toEqual(['3001 4', '3020 4', 'Curved Thing 2 x 4', '6']);
  expect(found({ color: 4, kind: 'plates' })).toEqual(['3020 4', '1']);
  expect(found({ part: '3001', color: 1 })).toEqual(['3001 1', '7']);
});

it('finds pieces by words, in any order, and by any way to write a size', () => {
  for (const words of ['red 2x4', '2 x 4 RED', '2×4 red']) expect(found({ words })).toEqual(['3001 4', '3020 4', 'Curved Thing 2 x 4', '6']);
  // Not in "covered".
  expect(found({ words: 'red 12x24' })).toEqual(['11212 36', '9']);
  expect(found({ words: 'plat' })).toEqual(['11212 36', '3020 4', '10']);
  expect(found({ words: 'r3001 blue' })).toEqual(['3001 1', '7']);
  expect(found({ words: 'as the catalog brick' })).toEqual(['3001 1', '3001 4', '10']);
  expect(found({ words: 'giraffe' })).toEqual(['0']);
});

it('adds up', () => {
  expect([...totals(lines, (l) => l.kind)]).toEqual([['bricks', 10], ['plates', 10]]);
});

const text = (page: { text: string }): string => page.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').replace(/ ([.,:])/g, '$1');
const brick = { part: '3001', color: 4, name: 'Brick 2 × 4', colorName: 'Red', count: 3 };
const red = { code: 4, name: 'Red', value: '#B40000', clear: false, count: 5 };
const all: PiecesPage = {
  pieces: 22,
  off: 0,
  colors: [red],
  kinds: [{ kind: 'bricks', count: 10 }],
  tables: [{ name: 'wide', width: 100, height: 50, places: [{ part: '3001', color: 4, path: 'M1 1L2 1L2 2Z' }, { part: '3020', color: 4, path: 'M5 5L6 5L6 6Z' }] }],
  large: [{ ...brick, part: '3811', name: 'Baseplate', count: 1 }],
  undrawn: [{ name: 'Curved Thing', colorName: 'Red', count: 2 }],
};
const nothing: Found = { count: 0, tiles: [], undrawn: [], kinds: [] };

it('shows everything, and says what is not on the table', () => {
  const page = piecesPage(all);
  expect(text(page)).toMatch(/22 pieces, in 1 color Tap a color.*By color Red 5.*By kind Bricks 10.*Not on the table One piece too large for it: 1× Baseplate Red.*2 pieces that we have no picture of.* 2× Curved Thing, Red/);
  expect(page.text).not.toContain('class="veil"');
});

it('says which sets are not counted', () => {
  expect(text(piecesPage(all))).not.toContain('switched off');
  expect(text(piecesPage({ ...all, off: 2 }))).toContain('Not counted: two sets switched off.');
  expect(text(piecesPage({ ...all, pieces: 0, off: 2 }))).toMatch(/No pieces in use All your sets are switched off\. Choose sets to use/);
});

it('brings forward what was asked for', () => {
  const page = piecesPage({ ...all, found: { ...nothing, count: 3, tiles: [brick], words: '2x4 <red>' } });
  expect(page.text).toContain('<path d="M1 1L2 1L2 2Z"/></mask>');
  expect(page.text).toContain('class="veil"');
  expect(text(page)).toMatch(/“2x4 &lt;red&gt;” 3 pieces of 1 kind\./);
  expect(text(piecesPage({ ...all, found: { ...nothing, words: 'giraffe' } }))).toContain('There is nothing like that among your pieces.');
});

it('says of a piece how many there are, and from which sets', () => {
  const piece = { ...brick, similar: 1, others: [{ ...brick, color: 1, colorName: 'Blue', count: 7 }], from: [{ name: 'Lantern', set: '100-1', count: 2 }, { name: 'Bridge', set: '200-1', count: 1 }] };
  const page = text(piecesPage({ ...all, found: { ...nothing, count: 3, tiles: [brick], color: red, piece } }));
  expect(page).toMatch(/Brick 2 × 4 3 in Red, from your sets: 2 in Lantern and 1 in Bridge\. One of them looks a little different: another print or mold\./);
  expect(page).toMatch(/The same in other colors 7× Blue/);
});
