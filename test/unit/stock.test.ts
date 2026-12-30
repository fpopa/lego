import { describe, expect, it } from 'vitest';
import type { MySet } from '../../src/home/my-sets.ts';
import { Stock } from '../../src/home/stock.ts';
import { fakeCatalog } from './fake-catalog.ts';
import { fakeLibrary } from './fake-library.ts';

const stock = new Stock(
  fakeLibrary({ '3001.dat': '0 Brick  2 x  4', '3002.dat': '0 Brick  2 x  3', '3003.dat': '0 Brick  2 x  2' }),
  fakeCatalog({
    parts: { '3001': 11, '3002': 11, '3003': 11 },
    inventories: {
      '100-1': { 1: ['3001 4 4'] },
      '200-1': { 1: ['3002 4 3'] },
      '300-1': { 1: ['3001 4 4', '3002 4 3'] },
      '400-1': { 1: ['3003 4 1'] },
    },
  }),
);
/** A build of so many 2 x 4, 2 x 3 and 2 x 2, all red. */
const build = (...counts: number[]) => counts.flatMap((n, k) => Array.from({ length: n }, (_, i) => ({ path: `p${k}-${i}`, part: `300${k + 1}`, color: 4 })));
const on = (set: string, boxes = 1): MySet => ({ set, boxes });
const off = (set: string, boxes = 1): MySet => ({ set, boxes, use: false });

it('counts nothing of a set that is switched off', () => {
  expect(stock.all([on('100-1'), off('200-1', 2)]).pieces.count).toBe(4);
  expect(stock.all([on('100-1'), on('200-1', 2)]).pieces.count).toBe(10);
  expect(stock.shortages(build(1, 1), [on('100-1'), off('200-1')])).toMatchObject([{ part: '3002', there: 0 }]);
  expect(stock.boxesFor(build(1, 1), [on('100-1'), off('300-1')])).toEqual([]);
  expect(stock.boxesFor(build(1, 1), [on('100-1'), on('200-1'), off('300-1')])).toHaveLength(2);
});

describe('where the missing pieces are', () => {
  it('has nothing to say when the sets in use suffice', () => {
    expect(stock.supply(build(4), [on('100-1'), off('200-1')])).toBeUndefined();
  });

  it('names the sets that are switched off, and only those that help', () => {
    expect(stock.supply(build(4, 2), [on('100-1'), off('400-1'), off('200-1')])).toEqual({ missing: 2, off: [on('200-1')], more: [], nowhere: 0 });
  });

  it('prefers a switch to a set that one does not have', () => {
    expect(stock.supply(build(4, 2), [on('100-1'), off('200-1')], [on('300-1')])).toEqual({ missing: 2, off: [on('200-1')], more: [], nowhere: 0 });
  });

  it('names the boxes that the build was made from, no more of them than are lacking', () => {
    expect(stock.supply(build(8, 3), [on('100-1')], [on('100-1', 3), on('200-1')])).toEqual({ missing: 7, off: [], more: [on('100-1'), on('200-1')], nowhere: 0 });
    // Both of a set that is off, and one more of it.
    expect(stock.supply(build(8), [off('100-1')], [on('100-1', 2)])).toEqual({ missing: 8, off: [on('100-1')], more: [on('100-1')], nowhere: 0 });
  });

  it('says how many pieces are nowhere, and passes over sets that the catalog lost', () => {
    expect(stock.supply(build(5), [off('100-1'), off('999-1')], [on('998-1')])).toEqual({ missing: 5, off: [on('100-1')], more: [], nowhere: 1 });
    expect(stock.supply(build(1), [])).toEqual({ missing: 1, off: [], more: [], nowhere: 1 });
  });
});
