import { describe, expect, it } from 'vitest';
import { checkInventory, findShortages, parseStock, type Stock } from '../../src/checker/inventory.ts';

const names = { canonical: (id: string) => ({ '3556': '3001' })[id] ?? id, colorName: (c: number) => (c === 4 ? 'Red' : 'Blue'), partName: (id: string) => (id === '76382' ? 'Minifig Torso with Arms and Hands' : 'Brick') };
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

describe('a figure part that looks different from what is drawn', () => {
  const worn = (path: string, color = 4, part = '76382', real = 'torso-pr1') => ({ path, part, color, yours: { part: real } });
  const from = (match: string, count: number, part = 'torso-pr1') => ({ part, name: 'Torso, Rain Coat Print, Red Arms, Yellow Hands', match, count });
  const torsos: Stock[] = [{ part: '76382', color: 4, count: 1, from: [from('exact', 1, 'torso'), from('assembly', 1)] }];

  it('passes when the build names it, and is listed with its name in the catalog', () => {
    const r = checkInventory([worn('a')], torsos, names);
    expect(r).toMatchObject({ verdict: 'pass', findings: [], accepted: [{ pieces: ['a'] }] });
    expect(r.accepted[0]!.message).toMatch(/drawn as 76382 .*torso-pr1, "Torso, Rain Coat Print, Red Arms, Yellow Hands"\. The build uses 1 of 1\./);
    expect(r.summary).toMatch(/0 missing; 1 may look different from the picture$/);
  });

  it('has a stock of its own: neither it nor an exact piece is counted twice', () => {
    expect(checkInventory([worn('a'), piece('b', '76382', 4)], torsos, names).verdict).toBe('pass');
    expect(checkInventory([worn('a'), worn('b')], torsos, names).findings[0]!.message).toMatch(/^1 short of .* as the real piece torso-pr1: the build uses 2 .* has 1\./);
    // Without its name it does not count.
    expect(checkInventory([piece('a', '76382', 4), piece('b', '76382', 4)], torsos, names).verdict).toBe('fail');
    expect(checkInventory([worn('a', 4, '76382', 'torso')], torsos, names).verdict).toBe('fail');
  });

  it('stays right when LDraw gets its print, and is then no exact piece as well', () => {
    const printed: Stock[] = [{ part: '76382', color: 4, count: 0 }, { part: '76382p01', color: 4, count: 2, from: [{ ...from('exact', 1), plain: '76382' }, from('exact', 1, 'torso-pr3')] }];
    const r = checkInventory([worn('a'), piece('b', '76382p01', 4)], printed, names);
    expect(r).toMatchObject({ verdict: 'pass', accepted: [{ pieces: ['a'] }] });
    expect(checkInventory([worn('a'), worn('b')], printed, names).findings[0]!.message).toMatch(/^1 short of .* as the real piece torso-pr1: the build uses 2 .* has 1\./);
    expect(checkInventory([worn('a'), piece('b', '76382p01', 4), piece('c', '76382p01', 4)], printed, names).findings.map((f) => f.message)).toEqual([expect.stringMatching(/^1 short of part 76382p01 .* has 1\./)]);
    // Only the one that it names, and only in this shape.
    expect(checkInventory([worn('a', 4, '76382', 'torso-pr3')], printed, names).verdict).toBe('fail');
    expect(checkInventory([worn('a', 4, '3001')], printed, names).verdict).toBe('fail');
    expect(checkInventory([worn('a', 1)], printed, names).verdict).toBe('fail');
  });

  it('fails in another color, when it is not there, and when the list does not say', () => {
    expect(checkInventory([worn('a', 1)], torsos, names).verdict).toBe('fail');
    expect(checkInventory([worn('a', 4, '76382', 'torso-pr2')], torsos, names).verdict).toBe('fail');
    expect(checkInventory([worn('a')], [{ part: '76382', color: 4, count: 5 }], names).verdict).toBe('fail');
  });

  it('is allowed for torsos, legs and heads only', () => {
    const r = checkInventory([worn('a', 4, '3001', 'brick-pr1')], [{ part: '3001', color: 4, count: 0, from: [from('print', 1, 'brick-pr1')] }], names);
    expect(r.findings.map((f) => f.message)).toEqual([expect.stringMatching(/Only torsos, legs and heads/)]);
  });
});

describe('parseStock', () => {
  it('reads a plain list and the file of npm run inventory', () => {
    const line = { part: '3001', color: 4, count: 0, similar: 2, unsure: 1, spare: 3 };
    expect(parseStock([line])).toEqual([{ part: '3001', color: 4, count: 0 }]);
    expect(parseStock({ sets: [], lines: [line] })).toEqual([{ part: '3001', color: 4, count: 0 }]);
  });

  it('keeps under which plain part a piece may be drawn', () => {
    const from = [{ part: 'torso-pr1', name: 'Torso', match: 'exact', plain: '76382', count: 1 }];
    expect(parseStock([{ part: '76382p01', color: 4, count: 1, from }])).toEqual([{ part: '76382p01', color: 4, count: 1, from }]);
  });

  it('refuses anything else, saying where', () => {
    expect(() => parseStock([{ part: '3001', color: 4 }])).toThrow(/0\.count/);
  });
});
