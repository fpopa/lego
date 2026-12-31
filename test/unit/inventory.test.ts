import { describe, expect, it } from 'vitest';
import { countPieces, type OwnedSet } from '../../src/catalog/inventory.ts';
import { listPieces } from '../../src/catalog/report.ts';
import { fakeCatalog, type FakeCatalog } from './fake-catalog.ts';
import { fakeLibrary } from './fake-library.ts';

const BRICKS = 11;
const TORSOS = 60;
const STICKERS = 58;
const alias = (to: string) => `0 =Other number\n1 16 0 0 0 1 0 0 0 1 0 0 0 1 ${to}.dat`;

const library = fakeLibrary({
  '3001.dat': '0 Brick  2 x  4',
  '3556.dat': alias('3001'),
  '3001old.dat': '0 ~Moved to 3001',
  '3002.dat': '0 Brick  2 x  3',
  '3002p01.dat': '0 Brick  2 x  3 with Pattern',
  '73200b.dat': '0 Legs',
  '76382.dat': '0 Torso',
});

/** The inventory of some sets, as short text: "part color: count similar+ unsure? spare*". */
function count(catalog: FakeCatalog, ...owned: (string | OwnedSet)[]) {
  const sets = owned.map((set) => (typeof set === 'string' ? { set } : set));
  const inventory = countPieces(sets, fakeCatalog(catalog), library);
  const lines = inventory.lines.map((l) => `${l.part} ${l.color}: ${l.count} ${l.similar}+ ${l.unsure}? ${l.spare}*`);
  return { ...inventory, text: lines };
}

describe('what is in the boxes', () => {
  it('adds up sets, boxes and the parts of minifigures, and keeps spares apart', () => {
    const { text, pieces, sets } = count(
      {
        parts: { '3001': BRICKS, '3002': BRICKS },
        inventories: {
          '100-1': { 1: ['3001 4 5', '3001 4 1 spare', 'in fig-000001 2'] },
          '200-1': { 1: ['3001 4 1', '3001 41 1'] },
          'fig-000001': { 1: ['3002 4 3'] },
        },
        listed: { '100-1': 11 },
      },
      { set: '100', count: 2 },
      '200-1',
    );
    expect(text).toEqual(['3001 4: 11 0+ 0? 2*', '3001 36: 1 0+ 0? 0*', '3002 4: 12 0+ 0? 0*']);
    expect(pieces).toEqual({ count: 24, unsure: 0, spare: 2 });
    // Per box, so that it can be compared with the listed size.
    expect(sets[0]).toMatchObject({ set: '100-1', boxes: 2, listed: 11, count: 11, spare: 1 });
  });

  it('opens sets inside sets, as deep as they go', () => {
    const inventories = {
      '1-1': { 1: ['in 2-1 2', '3001 4 1'] },
      '2-1': { 1: ['in 3-1 3', '3001 4 1 spare'] },
      '3-1': { 1: ['3002 4 1', 'in fig-000001 1'] },
      'fig-000001': { 1: ['3002 4 1'] },
    };
    expect(count({ parts: { '3001': BRICKS, '3002': BRICKS }, inventories }, '1').text).toEqual([
      '3001 4: 1 0+ 0? 2*',
      '3002 4: 12 0+ 0? 0*',
    ]);
  });

  it('refuses a set that is inside itself', () => {
    const inventories = { '1-1': { 1: ['in 2-1 1'] }, '2-1': { 1: ['in 1-1 1'] } };
    expect(() => count({ parts: {}, inventories }, '1')).toThrow('1-1 > 2-1 > 1-1');
  });

  const versions: FakeCatalog = {
    parts: { '3001': BRICKS, '3002': BRICKS },
    inventories: {
      '1-1': { 1: ['3001 4 5', '3002 4 1'], 2: [], 4: ['3001 4 3', '3001 41 2', '3002 4 1'] },
      '9-1': { 1: ['in 1-1 2'] },
    },
  };

  it('counts only what every version has, and passes over empty versions', () => {
    const { text, sets, pieces } = count(versions, '1');
    expect(text).toEqual(['3001 4: 3 0+ 2? 0*', '3001 36: 0 0+ 2? 0*', '3002 4: 1 0+ 0? 0*']);
    expect(sets[0]!.versions).toEqual([1, 4]);
    expect(pieces).toEqual({ count: 4, unsure: 4, spare: 0 });
    expect(count(versions, '9').text[0]).toBe('3001 4: 6 0+ 4? 0*');
  });

  it('counts one version when it is named', () => {
    expect(count(versions, { set: '1', version: 4 }).text).toEqual([
      '3001 4: 3 0+ 0? 0*',
      '3001 36: 2 0+ 0? 0*',
      '3002 4: 1 0+ 0? 0*',
    ]);
  });

  it('names everything that is wrong with the request', () => {
    const catalog: FakeCatalog = { ...versions, inventories: { ...versions.inventories, '7-2': { 1: [] }, 'AB.c-1': { 1: [] } } };
    expect(() => count(catalog, '7', '8', { set: '1', version: 3 }, { set: '9', count: 0 })).toThrow(
      'The catalog has no set 7, but it has 7-2\nThe catalog has no set 8\n' +
        'Set 1-1 has no version 3, only 1, 4\nSet 9: 0 is not a number of boxes',
    );
    expect(count(catalog, ' ab.C ').sets[0]!.set).toBe('AB.c-1');
  });
});

describe('from catalog part to LDraw part', () => {
  /** The match of one part, given as a set of one piece. */
  const match = (part: string, more: Partial<FakeCatalog> = {}, category = BRICKS) => {
    const { lines, unmapped } = count(
      { inventories: { '1-1': { 1: [`${part} 4 1`] } }, ...more, parts: { [part]: category, ...more.parts } },
      '1',
    );
    return lines[0] ? `${lines[0].part} ${lines[0].from[0]!.match}` : `${unmapped[0]!.reason} ${unmapped[0]!.ldraw}`;
  };

  it('takes the preferred mapping that the library has, and then the number itself', () => {
    expect(match('77', { ldraw: { '77': ['3002', '3001'] } })).toBe('3002 exact');
    expect(match('77', { ldraw: { '77': ['nowhere', '3001'] } })).toBe('3001 exact');
    expect(match('3002')).toBe('3002 exact');
  });

  it('puts renamed parts and second numbers for one shape together', () => {
    const inventories = { '1-1': { 1: ['3001 4 1', '3556 4 2', '3001old 4 4'] } };
    const { text, lines } = count({ parts: { '3001': BRICKS, '3556': BRICKS, '3001old': BRICKS }, inventories }, '1');
    expect(text).toEqual(['3001 4: 7 0+ 0? 0*']);
    expect(lines[0]!.from.map((f) => f.part)).toEqual(['3001', '3556', '3001old']);
  });

  it('keeps prints that LDraw has, and calls the others similar', () => {
    const relations = ['P 3002pr1 3002'];
    expect(match('3002pr1', { relations, ldraw: { '3002pr1': ['3002p01'] } })).toBe('3002p01 exact');
    expect(match('3002pr1', { relations, ldraw: { '3002pr1': ['3002p99'] } })).toBe('3002 print');
    // Mapped to the part without the print.
    expect(match('3002pr1', { relations, ldraw: { '3002pr1': ['3002'] } })).toBe('3002 print');

    const inventories = { '1-1': { 1: ['3002 4 2', '3002pr1 4 3', '3002pr1 4 1 spare'] } };
    expect(count({ parts: { '3002': BRICKS, '3002pr1': BRICKS }, relations, inventories }, '1').text).toEqual([
      '3002 4: 2 3+ 0? 1*',
    ]);
  });

  it('lists the pieces by shape, the most first, each with its colors in LDraw codes', () => {
    const inventories = { '1-1': { 1: ['3001 4 1', '3002 41 2', '3002 4 3', '3002 4 1 spare'] } };
    const inventory = count({ parts: { '3001': BRICKS, '3002': BRICKS }, inventories }, '1');
    expect(listPieces(inventory, library).split('\n').map((l) => l.replaceAll(/[A-Za-z_ ]+\(/g, '(').replace(/;.*/, ''))).toEqual([
      '## bricks', '', '- 3002 Brick 2 x 3: 3(4), 2(36)', '- 3001 Brick 2 x 4: 1(4)', '',
    ]);
  });

  it('follows molds in both directions and over several steps', () => {
    const relations = ['M new 3001', 'M new middle', 'M newest middle', 'P newestpr1 newest'];
    expect(match('new', { relations })).toBe('3001 mold');
    expect(match('newest', { relations })).toBe('3001 mold');
    expect(match('newestpr1', { relations })).toBe('3001 mold');
    expect(match('alone', { relations: ['M alone other', 'M other alone', 'A alone 3001'] })).toBe('no-shape undefined');
  });

  it('reads the colors of arms and hands from the name of a torso', () => {
    const limbs = (name: string) => {
      const db = fakeCatalog({ parts: { '973c01h01pr1': TORSOS }, inventories: { '1-1': { 1: ['973c01h01pr1 4 1'] } } });
      db.prepare('UPDATE parts SET name = ?').run(name);
      const { arms, hands } = countPieces([{ set: '1' }], db, library).lines[0]!.from[0]!;
      return [arms, hands];
    };
    // What is as the torso is left out, and so is what nobody can tell.
    expect(limbs('Torso, Coat Print, Red Arms, Trans-Red Hands')).toEqual([undefined, 36]);
    expect(limbs('Torso, Coat Print, Trans-Red Arms and Hands')).toEqual([36, 36]);
    expect(limbs('Torso with Red Hands Print, Odd Arms, Odd Hands')).toEqual([undefined, undefined]);
  });

  it('draws the legs and torsos it knows the numbers of, and not the odd ones', () => {
    expect(match('970c12pr0001', {}, TORSOS)).toBe('73200b assembly');
    expect(match('973c27h01pr0068', {}, TORSOS)).toBe('76382 assembly');
    expect(match('970e01', {}, TORSOS)).toBe('no-shape undefined');
  });

  it('says of a figure part with a print what it is without it, also over a printed one between', () => {
    const own = fakeLibrary({ '76382.dat': '0 Minifig Torso with Arms and Hands', '76382p01.dat': '0 Minifig Torso with Arms and Hands with Coat', '3002.dat': '0 Brick  2 x  3', '3002p01.dat': '0 Brick  2 x  3 with Dots' });
    const from = (part: string, ldraw: Record<string, string[]>) => {
      const db = fakeCatalog({ parts: { '973c27h01': TORSOS, '973c27h01pr1': TORSOS, '3002': BRICKS, '3002pr1': BRICKS }, relations: ['P 973c27h01pr1 973c27h01', 'P 3002pr1 3002'], ldraw, inventories: { '1-1': { 1: [`${part} 4 1`] } } });
      db.prepare("UPDATE parts SET name = 'Torso, Coat Print, Trans-Red Hands'").run();
      const [line] = countPieces([{ set: '1' }], db, own).lines;
      const { match, plain, hands } = line!.from[0]!;
      return [line!.part, match, plain, hands];
    };
    expect(from('973c27h01pr1', {})).toEqual(['76382', 'assembly', undefined, 36]);
    expect(from('973c27h01pr1', { '973c27h01pr1': ['76382p01'] })).toEqual(['76382p01', 'exact', '76382', 36]);
    expect(from('973c27h01pr1', { '973c27h01': ['76382p01'] })).toEqual(['76382p01', 'print', '76382', 36]);
    // No build may name such a brick.
    expect(from('3002pr1', { '3002pr1': ['3002p01'] })).toEqual(['3002p01', 'exact', undefined, undefined]);
  });

  it('lists what cannot be placed, and why', () => {
    expect(match('5174', { ldraw: { '5174': ['5174'] } })).toBe('no-shape 5174');
    expect(match('77', { ldraw: { '77': ['n/k'] } })).toBe('no-shape undefined');
    // A sticker sheet stays out even when a part has its number.
    expect(match('3001', {}, STICKERS)).toBe('sticker undefined');

    const { unmapped, pieces } = count({ parts: { '3001': BRICKS }, inventories: { '1-1': { 1: ['3001 9999 2'] } } }, '1');
    expect(unmapped).toMatchObject([{ part: '3001', reason: 'no-color', colorName: '[No Color/Any Color]', count: 2 }]);
    expect(unmapped[0]).not.toHaveProperty('color');
    expect(pieces.count).toBe(2);
  });
});
