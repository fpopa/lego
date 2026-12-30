import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import canal from '../../designs/canal.ts';
import jukebox from '../../designs/jukebox.ts';
import street from '../../designs/street.ts';
import whale from '../../designs/whale.ts';
import { countPieces } from '../../src/catalog/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { checkBuild } from '../../src/checker/check.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { Builder, facing, isBar, isBarHole, isClip, isStud, isStudHole, nth } from '../../src/design/builder.ts';
import { course } from '../../src/design/courses.ts';
import { runDesign } from '../../src/design/design.ts';
import { pace } from '../../src/design/pace.ts';
import { Stock } from '../../src/design/stock.ts';
import { flattenBuild, parseBuild, type Build } from '../../src/format/build.ts';
import { partShape, renderModel } from '../../src/render/model.ts';
import { IDENTITY } from '../../src/transform.ts';

const library = openLibrary();
const plenty = (...parts: string[]): Stock => new Stock(parts.map((part) => ({ part, color: 4, count: 99 })));
const builder = (...parts: string[]): Builder => new Builder(library, plenty(...parts));
const rules = ['collision', 'connection'] as const;
const verdicts = async (b: Builder): Promise<string[]> =>
  (await checkBuild(b.build('Test', 'Test'), library, { rules })).rules.map((r) => `${r.rule}: ${r.verdict}`);
const SOUND = ['collision: pass', 'connection: pass'];

test('a part comes down on the highest studs under it', async () => {
  const b = builder('3001', '3020', '3004');
  b.put('3001', 4, 0, 0, { level: 0 });
  expect(b.put('3020', 4, 2, 0).position).toEqual([80, -32, 20]);
  expect(b.put('3004', 4, 0, 1).position).toEqual([20, -48, 30]);
  expect(await verdicts(b)).toEqual(SOUND);
  expect(() => b.put('3001', 4, 20, 20)).toThrow('no stud below it');
});

test('a quarter turn keeps the corner where it is', () => {
  const b = builder('3001');
  b.put('3001', 4, 3, 5, { level: 0, turn: 1 });
  expect(b.pieces[0]!.position).toEqual([80, -24, 140]);
});

test('parts stand on the studs of a side', async () => {
  const b = builder('30414', '3020', '98138');
  const wall = b.put('30414', 4, 0, 0, { level: 0 });
  const side = b.surface(wall, facing(isStud, [0, 0, -1]));
  b.put('3020', 4, 0, 0, { on: side });
  b.put('98138', 4, 3, 1, { on: side });
  expect(await verdicts(b)).toEqual(SOUND);
});

test('joins a bar to a clip, a stud to a hole, and a plume to a hollow stud', async () => {
  const b = builder('3004', '11476', '3957b', '85861', '64647');
  const base = b.put('3004', 4, 0, 0, { level: 0 });
  b.join('3004', 4, isStudHole, base, nth(isStud, 1));
  const clip = b.put('11476', 4, 0, 0);
  b.join('3957b', 4, isBar, clip, isClip, { slide: 20 });
  const ring = b.put('85861', 4, 0, 0);
  b.join('64647', 4, isBar, ring, isBarHole, { flip: true, slide: 4 });
  expect(await verdicts(b)).toEqual(SOUND);
});

test('a figure wears what looks different, when the design says so', async () => {
  const from = [{ part: 'torso-pr1', name: 'Torso, Rain Coat Print, White Arms, Yellow Hands', match: 'assembly', count: 1, hands: 14 }];
  const lines = [{ part: '76382', color: 15, count: 0, from }, { part: '3001', color: 4, count: 0, from: [{ ...from[0]!, part: 'brick-pr1' }] }];
  const b = new Builder(library, new Stock(lines));
  const at = { position: [0, 0, 0], rotation: IDENTITY } as const;
  const yours = { part: 'torso-pr1', look: 'a rain coat' };
  b.place('76382', 15, at, { yours });
  expect(b.stock.missing()).toEqual([]);
  expect(() => b.place('76382', 15, at, { yours })).toThrow(/No torso-pr1 left .*1x torso-pr1/);
  expect(() => b.place('3001', 4, at, { yours: { ...yours, part: 'brick-pr1' } })).toThrow('not a torso, legs or a head');

  const build = b.build('Test', 'Test');
  expect(build.steps[0]!.add[0]).toMatchObject({ yours: { ...yours, hands: 14 } });
  expect(parseBuild(build).ok).toBe(true);
  expect((await checkBuild(build, library, { rules: ['inventory'], inventory: lines })).rules[0]).toMatchObject({ verdict: 'pass', accepted: [{ pieces: ['p1'] }] });

  // The hands are drawn in their own color, and nothing else is.
  const { parts } = renderModel(flattenBuild(build), library);
  expect(Object.keys(parts)).toEqual(['76382@@14']);
  const colors = (id: string): number[] => [...new Set(partShape(id, library).meshes.map((m) => m.color))].sort((p, q) => p - q);
  expect(colors('76382')).toEqual([16]);
  expect(colors('76382@@14')).toEqual([14, 16]);
});

test('a course fills its drawing, and joints do not lie above each other', async () => {
  const b = builder('3001', '3003', '3004', '3010');
  const wall = Array.from({ length: 2 }, () => 'RRRRRRRRRRRR');
  for (const level of [0, 3, 6]) course(b, level, wall, { R: 4 });
  expect(await verdicts(b)).toEqual(SOUND);
});

test('a course names the cell it cannot fill', () => {
  expect(() => course(builder('3003'), 0, ['RRR', 'RRR'], { R: 4 })).toThrow('for one at 2, 0 in R, color 4');
});

test('of several colors, a course takes what the stock has', () => {
  const stock = new Stock([{ part: '3003', color: 1, count: 1 }, { part: '3003', color: 2, count: 1 }]);
  const b = new Builder(library, stock);
  course(b, 0, ['HHHH', 'HHHH'], { H: [1, 2] });
  expect(b.pieces.map((p) => p.color).sort()).toEqual([1, 2]);
  expect(stock.missing()).toEqual([]);
});

test('the stock tells what is missing, and gives held pieces back', () => {
  const stock = new Stock([{ part: '3003', color: 1, count: 2 }]);
  const free = stock.hold('3003', 1, 2);
  expect(stock.left('3003', 1)).toBe(0);
  free();
  stock.use('3003', 1, 3);
  expect(stock.missing()).toEqual([{ part: '3003', color: 1, used: 3, had: 2 }]);
});

test('a sub-assembly is built on its own, and goes on in the step that was running', () => {
  const b = builder('3001');
  b.step('Base');
  b.put('3001', 4, 0, 0, { level: 0 });
  b.step('Top');
  b.assembly('top', 'Top', () => {
    b.step('First');
    b.put('3001', 4, 0, 0);
    b.step('Second');
    b.put('3001', 4, 0, 0);
  });
  const build = b.build('Test', 'Test');
  expect(build.steps.map((s) => s.add.map((p) => p.id))).toEqual([['p1'], ['top']]);
  expect(build.assemblies!['top']!.steps.map((s) => s.title)).toEqual(['First', 'Second']);
  expect(() => b.assembly('top', 'Top', () => {})).toThrow('"top" already');
});

test('a long step is split from the bottom up, and each piece joins what is there', async () => {
  const b = builder('3001');
  b.step('Tower');
  for (const level of [27, 24, 21, 18, 15, 12, 9, 6, 3, 0]) b.put('3001', 4, 0, 0, { level });
  // The last one or two go along with the step before them.
  const build = pace(b.build('Test', 'Test'), library, 3);
  expect(build.steps.map((s) => s.add.map((p) => -p.position[1] / 24 - 1))).toEqual([[0, 1], [2, 3], [4, 5], [6, 7, 8, 9]]);
  expect((await checkBuild(build, library)).verdict).toBe('pass');
});

const catalog = openCatalog();
test.each([['whale', whale], ['jukebox', jukebox], ['canal', canal]] as const)(
  'the %s can be built from the boxes, and its file is what the code makes', async (name, design) => {
    const stock = new Stock(countPieces(design.sets, catalog, library).lines);
    const build = runDesign(design, library, stock);
    expect(stock.missing()).toEqual([]);
    expect((await checkBuild(build, library, { rules })).rules.map((r) => `${r.rule}: ${r.verdict}`)).toEqual(SOUND);
    expect(JSON.parse(readFileSync(new URL(`../../designs/${name}.json`, import.meta.url), 'utf8'))).toEqual(build);
  });

const five = async (build: Build, lines: ReturnType<typeof countPieces>['lines']): Promise<string[]> =>
  (await checkBuild(build, library, { inventory: lines })).rules.map((r) => `${r.rule}: ${r.verdict}`);
const ALL = ['collision: pass', 'connection: pass', 'stability: pass', 'order: pass', 'inventory: pass'];

test('the whale passes all five rules', async () => {
  const { lines } = countPieces(whale.sets, catalog, library);
  expect(await five(runDesign(whale, library, new Stock(lines)), lines)).toEqual(ALL);
}, 180_000);

test('the street passes all five rules, also with the hidden house lifted out', async () => {
  const { lines } = countPieces(street.sets, catalog, library);
  const stock = new Stock(lines);
  const build = runDesign(street, library, stock);
  expect(stock.missing()).toEqual([]);
  expect(JSON.parse(readFileSync(new URL('../../designs/street.json', import.meta.url), 'utf8'))).toEqual(build);
  expect(await five(build, lines)).toEqual(ALL);
  const { half, ...assemblies } = build.assemblies!;
  expect(half!.title).toBe('Five and a Half');
  const steps = build.steps.map((s) => ({ ...s, add: s.add.filter((p) => p.id !== 'half') })).filter((s) => s.add.length > 0);
  expect(await five({ ...build, steps, assemblies }, lines)).toEqual(ALL);
}, 180_000);
