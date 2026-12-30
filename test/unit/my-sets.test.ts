import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SetContents } from '../../src/catalog/contents.ts';
import { isInUse, lookUp, MySets } from '../../src/home/my-sets.ts';
import { fakeCatalog } from './fake-catalog.ts';

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), 'my-sets-'))));
afterEach(() => rmSync(folder, { recursive: true }));

describe('MySets', () => {
  it('starts empty, and writes nothing until there is something to keep', () => {
    const path = join(folder, 'new', 'sets.json');
    expect(new MySets(path).all()).toEqual([]);
    expect(existsSync(join(folder, 'new'))).toBe(false);
  });

  it('keeps sets in the order they came, changes boxes in place and removes at 0', () => {
    const path = join(folder, 'new', 'sets.json');
    const mine = new MySets(path);
    mine.put('60411-1', 1);
    mine.put('10281-1', 1);
    mine.put('60411-1', 2);
    expect(new MySets(path).all()).toEqual([{ set: '60411-1', boxes: 2 }, { set: '10281-1', boxes: 1 }]);
    expect(mine.put('60411-1', 0)).toEqual([{ set: '10281-1', boxes: 1 }]);
    expect(readdirSync(join(folder, 'new'))).toEqual(['sets.json']);
  });

  it('keeps a set that is switched off, through a change of its boxes, and writes the field only then', () => {
    const path = join(folder, 'sets.json');
    // As the app wrote it before there were switches.
    const old = '{"version": 1, "sets": [{"set": "60411-1", "boxes": 1}, {"set": "10281-1", "boxes": 1}]}';
    writeFileSync(path, old);
    const mine = new MySets(path);
    expect(mine.all().map(isInUse)).toEqual([true, true]);
    mine.switch('60411-1', false);
    expect(mine.put('60411-1', 2)).toEqual([{ set: '60411-1', boxes: 2, use: false }, { set: '10281-1', boxes: 1 }]);
    expect(new MySets(path).all().map(isInUse)).toEqual([false, true]);
    mine.put('60411-1', 1);
    mine.switch('60411-1', true);
    expect(JSON.parse(readFileSync(path, 'utf8'))).toEqual(JSON.parse(old));
    expect(() => mine.switch('1-1', false)).toThrow(/1-1 is not on your list/);
    // Brought back as it was.
    expect(mine.put('7-1', 1, false).at(-1)).toEqual({ set: '7-1', boxes: 1, use: false });
  });

  it.each([-1, 1.5, 100, NaN])('refuses %s boxes', (boxes) => {
    expect(() => new MySets(join(folder, 'sets.json')).put('60411-1', boxes)).toThrow(/is not a number of boxes/);
  });

  it.each(['{"version": 1, "sets": [', '{"version": 2, "sets": []}', '[]'])('never overwrites a file it cannot read: %s', (text) => {
    const path = join(folder, 'sets.json');
    writeFileSync(path, text);
    expect(() => new MySets(path).put('60411-1', 1)).toThrow(/sets\.json is not a list of sets, and is left as it is/);
    expect(readFileSync(path, 'utf8')).toBe(text);
  });
});

describe('lookUp', () => {
  const catalog = new SetContents(
    fakeCatalog({
      parts: { '3001': 11 },
      inventories: { '100-1': { 1: ['3001 4 5'] }, '700-1': { 1: ['3001 4 1'] }, '700-2': { 1: ['3001 4 2'] }, '900-1': { 1: [] } },
      listed: { '100-1': 5 },
    }),
  );

  it('finds a set by the number on the box, and names the others sold under it', () => {
    expect(lookUp(' 100 ', catalog)).toEqual({ found: true, set: { set: '100-1', name: 'Set 100-1', year: 2020, listed: 5 }, others: [] });
    const series = lookUp('700', catalog);
    expect(series.found && [series.set.set, ...series.others.map((s) => s.set)]).toEqual(['700-1', '700-2']);
  });

  it.each([
    ['123456', /no set 123456/],
    ['', /Type the number on the box/],
    ['whale!', /"whale!" is not a set number/],
    ['900', /knows 900-1, Set 900-1, but not yet which pieces/],
  ])('answers "%s" clearly', (typed, message) => {
    expect(lookUp(typed, catalog)).toEqual({ found: false, message: expect.stringMatching(message) });
  });
});
