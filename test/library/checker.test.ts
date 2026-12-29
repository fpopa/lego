import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkBuild, type CheckReport } from '../../src/checker/check.ts';
import type { RuleName } from '../../src/checker/report.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { checkPieces, parseBuild } from '../../src/format/build.ts';

const library = openLibrary();

type Row = readonly [id: string, part: string, position: number[], rotation?: number[]];

function check(rows: readonly Row[], rules: readonly RuleName[] = ['collision', 'connection']): Promise<CheckReport> {
  const add = rows.map(([id, part, position, rotation]) => ({ id, part, color: 4, position, ...(rotation && { rotation }) }));
  const parsed = parseBuild({ format: 'brick-build', version: 1, title: 'Test', description: '', steps: [{ add }] });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
  expect(checkPieces(parsed.build, library)).toEqual([]);
  return checkBuild(parsed.build, library, { rules });
}

const rule = (r: CheckReport, name: RuleName) => r.rules.find((x) => x.rule === name)!;
const problems = (r: CheckReport) => r.rules.flatMap((x) => x.findings.map((f) => `${x.rule} ${f.verdict}: ${f.message}`));

const degrees = (d: number) => [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)] as const;
const aroundX = (d: number): number[] => {
  const [c, s] = degrees(d);
  return [1, 0, 0, 0, c, -s, 0, s, c];
};
const aroundY = (d: number): number[] => {
  const [c, s] = degrees(d);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
};
const aroundZ = (d: number): number[] => {
  const [c, s] = degrees(d);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
};

/** Courses of 2 x 4 bricks on a baseplate, each shifted by half a brick: worked out on paper, no checker involved. */
function wall(long: number, high: number, deep = 1): Row[] {
  const rows: Row[] = [['base', '3811', [0, 0, 0]]];
  for (let k = 0; k < deep; k++) {
    for (let y = 0; y < high; y++) {
      for (let x = 0; x < long; x++) {
        rows.push([`b${k}-${y}-${x}`, '3001', [-280 + x * 80 + (y % 2) * 40, -24 * (y + 1), -280 + k * 40]]);
      }
    }
  }
  return rows;
}

describe('models known to be good', () => {
  const good: Record<string, readonly Row[]> = {
    'a wall in running bond': wall(6, 6),
    'bricks, plate, slope and tile': [
      ['brick', '3001', [0, 0, 0]],
      ['plate', '3020', [0, -8, 0]],
      ['slope', '3039', [30, -32, 0], aroundY(90)],
      ['tile', '3068b', [-20, -16, 0]],
    ],
    'a plate on a stud that faces sideways': [
      ['snot', '87087', [0, 0, 0]],
      // The stud on its side is at (0, 10, -10) and points to -z.
      ['plate', '3024', [0, 10, -18], aroundX(90)],
    ],
    'a jumper that offsets a brick by half a stud': [
      ['low', '3022', [0, 0, 0]],
      ['jumper', '87580', [0, -8, 0]],
      ['high', '3003', [0, -32, 0]],
    ],
    'a pin through two Technic bricks': [
      ['left', '3700', [0, 0, 0]],
      ['pin', '2780', [0, 10, 10], [0, 0, 1, 0, 1, 0, -1, 0, 0]],
      ['right', '3700', [0, 0, 20]],
    ],
    'a bar in a clip': [
      ['clip', '4085c', [0, 0, 0]],
      ['bar', '30374', [0, -30, -20]],
    ],
    'a hinge brick, half open': [
      ['base', '3937', [0, 0, 0]],
      // Turns around the pin at (0, 10, 0).
      ['top', '3938', [0, 10 - 10 * degrees(45)[0], -10 * degrees(45)[1]], aroundX(45)],
    ],
    'a wheel with its tire, on a pin of its plate': [
      ['axle', '4600', [0, 0, 0]],
      ['rim', '4624', [30, 5, 0], [0, 0, -1, 0, 1, 0, 1, 0, 0]],
      ['tire', '59895', [30, 5, 0], [0, 0, -1, 0, 1, 0, 1, 0, 0]],
    ],
    'a minifigure': [
      ['torso', '973', [0, 0, 0]],
      ['head', '3626c', [0, -24, 0]],
      ['hips', '3815b', [0, 32, 0]],
      ['leg-right', '3816b', [0, 44, 0]],
      ['leg-left', '3817b', [0, 44, 0]],
      ['arm-right', '3818', [-15.552, 9, 0], aroundZ(9.79)],
      ['arm-left', '3819', [15.552, 9, 0], aroundZ(-9.79)],
    ],
  };

  it.each(Object.entries(good))('%s', async (_, rows) => {
    const result = await check(rows);
    expect(problems(result)).toEqual([]);
    expect(result.verdict).toBe('pass');
  });

  const folder = join(import.meta.dirname, '../../examples');
  /** Faults that are known and really there. Anything else that turns up in an example is a mistake, here or in it. */
  const known: Record<string, readonly string[]> = {
    // The petals are wider than one stud.
    'cottage.json': ['collision fail flower-1/petals flower-2/petals', 'collision fail flower-2/petals chair/hinge'],
  };
  /** Not builds: parts laid out side by side for the renderer. */
  const samples = ['transparent.json'];
  it.each(readdirSync(folder).filter((f) => f.endsWith('.json') && !samples.includes(f)))('examples/%s', async (file) => {
    const parsed = parseBuild(JSON.parse(readFileSync(join(folder, file), 'utf8')));
    if (!parsed.ok) throw new Error('not valid');
    const { rules } = await checkBuild(parsed.build, library);
    const found = rules.flatMap((r) => r.findings.map((f) => [r.rule, f.verdict, ...f.pieces].join(' ')));
    expect(found.filter((f) => !known[file]?.includes(f))).toEqual([]);
  });
});

describe('models broken on purpose', () => {
  /** The rule that has to catch it, the pieces it has to name, and what the message has to say. */
  const broken: Record<string, { rows: readonly Row[]; rule: RuleName; pieces: string[]; says: RegExp[]; alone?: boolean }> = {
    'a brick pressed 1 LDU into the one below': {
      rows: [['low', '3001', [0, 0, 0]], ['high', '3001', [0, -23, 0]]],
      rule: 'collision',
      pieces: ['low', 'high'],
      says: [/overlap by (1|0\.9\d*) LDU/, /Moving "high" by \(0, -1, 0\) clears it and joins it to "low"/],
    },
    'two bricks half inside each other': {
      rows: [['base', '3811', [0, 0, 0]], ['one', '3001', [0, -24, 0]], ['two', '3001', [40, -24, 0]]],
      rule: 'collision',
      pieces: ['one', 'two'],
      says: [/Moving "two" by \(40, 0, 0\) clears it and joins it to "base"/],
      alone: true,
    },
    'the same brick twice in one place': {
      rows: [['base', '3811', [0, 0, 0]], ['one', '3001', [0, -24, 0]], ['two', '3001', [0, -24, 0]]],
      rule: 'collision',
      pieces: ['one', 'two'],
      says: [/same part in the same place/],
      alone: true,
    },
    'a bar pushed through a plate': {
      rows: [['plate', '3020', [0, 0, 0]], ['bar', '30374', [15, -40, 5]]],
      rule: 'collision',
      pieces: ['plate', 'bar'],
      says: [/overlap/],
    },
    'a turned brick that cuts its neighbor': {
      rows: [
        ['base', '3811', [0, 0, 0]],
        ['still', '3001', [40, -24, 0]],
        ['turned', '3062b', [-10, -24, 10]],
        ['on-it', '3710', [-10, -8, 40], aroundY(45)],
      ],
      rule: 'collision',
      pieces: ['still', 'on-it'],
      says: [/"on-it" \(3710\) and "still" \(3001\) overlap/],
    },
    'a brick floating above the rest': {
      rows: [['low', '3001', [0, 0, 0]], ['high', '3001', [0, -100, 0]]],
      rule: 'connection',
      pieces: ['high'],
      says: [/"high" \(3001\) is not joined to the rest\. It touches nothing/],
      alone: true,
    },
    'a brick 2 LDU too high to grip': {
      rows: [['low', '3001', [0, 0, 0]], ['high', '3001', [0, -26, 0]]],
      rule: 'connection',
      pieces: ['high'],
      says: [/move it by \(0, 2, 0\) and "high" joins "low" \(hole to stud\)/],
      alone: true,
    },
    'a brick that only rests on a smooth tile': {
      rows: [['low', '3003', [0, 0, 0]], ['tile', '3068b', [0, -8, 0]], ['high', '3003', [0, -32, 0]]],
      rule: 'connection',
      pieces: ['high'],
      says: [/Touching "tile" is not enough/],
      alone: true,
    },
    'a bar beside its clip': {
      rows: [['clip', '4085c', [0, 0, 0]], ['bar', '30374', [0, -30, -32]]],
      rule: 'connection',
      pieces: ['bar'],
      says: [/joins "clip" \(peg to clip\)/],
      alone: true,
    },
    'two sound halves with nothing between them': {
      rows: [
        ['a1', '3001', [0, 0, 0]],
        ['a2', '3001', [0, -24, 0]],
        ['b1', '3003', [200, 0, 0]],
        ['b2', '3003', [200, -24, 0]],
      ],
      rule: 'connection',
      pieces: ['b1', 'b2'],
      says: [/2 pieces hold each other but are not joined to the rest: "b1" and "b2"/],
      alone: true,
    },
  };

  it.each(Object.entries(broken))('%s', async (_, { rows, rule: name, pieces, says, alone }) => {
    const result = await check(rows);
    expect(result.verdict).toBe('fail');
    const found = rule(result, name).findings.find((f) => [...f.pieces].sort().join() === [...pieces].sort().join());
    expect(found, problems(result).join('\n')).toMatchObject({ verdict: 'fail' });
    for (const text of says) expect(found!.message).toMatch(text);
    if (alone) expect(problems(result)).toHaveLength(1);
  });
});

describe('parts whose connections nobody described', () => {
  it('gives unknown, naming the part, for one that rests on another', async () => {
    // 2346 is a tire without any description.
    expect(library.connections('2346')).toEqual([]);
    const result = await check([['floor', '87079', [0, 0, 0]], ['tire', '2346', [0, -10, 0], aroundX(90)]]);
    expect(rule(result, 'connection')).toMatchObject({ verdict: 'unknown' });
    expect(rule(result, 'connection').findings[0]!.message).toMatch(/nobody has described how "tire" \(2346\) connects/);
  });

  it('gives fail when it touches nothing at all', async () => {
    const result = await check([['floor', '87079', [0, 0, 0]], ['tire', '2346', [0, -80, 0], aroundX(90)]]);
    expect(rule(result, 'connection').findings).toMatchObject([{ verdict: 'fail', pieces: ['tire'] }]);
  });

  it('does not call a wing loose when only its studs are described', async () => {
    const low: Row = ['low', '3004', [10, 8, 10], aroundY(90)];
    const result = await check([low, ['wing', '43722a', [0, 0, 0]]]);
    expect(rule(result, 'collision').verdict).toBe('pass');
    expect(rule(result, 'connection').verdict).not.toBe('fail');
  });
});

it('knows that a baseplate holds on to nothing below it', async () => {
  const result = await check([['low', '3001', [0, 0, 0]], ['base', '3811', [0, -4, 0]]]);
  expect(rule(result, 'connection').verdict).toBe('fail');
});

it('checks 500 pieces in seconds', async () => {
  const rows = wall(7, 6, 12);
  expect(rows.length).toBeGreaterThan(500);
  const started = performance.now();
  const result = await check(rows);
  const seconds = (performance.now() - started) / 1000;
  expect(problems(result)).toEqual([]);
  expect(seconds).toBeLessThan(20);
});
