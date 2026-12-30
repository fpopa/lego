import { describe, expect, it } from 'vitest';
import { checkInventory, findShortages, parseStock, type Stock } from '../../src/checker/inventory.ts';

const names = { canonical: (id: string) => ({ '3556': '3001' })[id] ?? id, colorName: (c: number) => (c === 4 ? 'Red' : 'Blue') };
const piece = (path: string, part: string, color: number) => ({ path, part, color });
const check = (pieces: ReturnType<typeof piece>[], stock: Stock[]) => checkInventory(pieces, stock, names);

describe('checkInventory', () => {
  const two = [piece('a', '3001', 4), piece('b', '3001', 4)];

  it('passes when there are enough, over several lines of the list and other numbers for the part', () => {
    const r = check(two, [{ part: '3001', color: 4, count: 1 }, { part: '3556', color: 4, count: 1 }]);
    expect(r).toMatchObject({ verdict: 'pass', findings: [] });
  });

  it('says what is short, who uses it, and what is left over in other colors', () => {
    const r = check([...two, piece('c', '3001', 1)], [{ part: '3001', color: 4, count: 1 }, { part: '3001', color: 1, count: 6 }]);
    expect(r.verdict).toBe('fail');
    expect(r.findings).toHaveLength(1);
    expect(r.findings[0]!.pieces).toEqual(['a', 'b']);
    expect(r.findings[0]!.message).toMatch(/^1 short of part 3001 in color 4 \(Red\): the build uses 2 .*has 1\. Left over of the same part: 5 in color 1 \(Blue\)\.$/);
  });

  it('counts a part that is not on the list as none', () => {
    expect(check([piece('a', '9999', 4)], []).findings[0]!.message).toMatch(/1 short .* has 0\. None is left over/);
  });
});

it('gives shortages as data too', () => {
  const { shortages } = findShortages([piece('a', '3556', 4), piece('b', '3001', 4), piece('c', '3001', 1)], [{ part: '3001', color: 4, count: 1 }, { part: '3001', color: 1, count: 6 }], names);
  expect(shortages).toEqual([{ part: '3001', color: 4, there: 1, users: ['a', 'b'], leftOver: [{ color: 1, count: 5 }] }]);
});

describe('parseStock', () => {
  it('reads a plain list and the file of npm run inventory, and relies on count alone', () => {
    const line = { part: '3001', color: 4, count: 0, similar: 2, unsure: 1, spare: 3 };
    expect(parseStock([line])).toEqual([{ part: '3001', color: 4, count: 0 }]);
    expect(parseStock({ sets: [], lines: [line] })).toEqual([{ part: '3001', color: 4, count: 0 }]);
  });

  it('refuses anything else, saying where', () => {
    expect(() => parseStock([{ part: '3001', color: 4 }])).toThrow(/0\.count/);
  });
});
