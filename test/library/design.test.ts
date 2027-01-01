import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import canal from '../../designs/canal.ts';
import clock from '../../designs/clock.ts';
import jukebox from '../../designs/jukebox.ts';
import mici from '../../designs/mici.ts';
import robot from '../../designs/robot.ts';
import sewing from '../../designs/sewing.ts';
import steak from '../../designs/steak.ts';
import street from '../../designs/street.ts';
import toaster from '../../designs/toaster.ts';
import tooth, { headAt } from '../../designs/tooth.ts';
import whaleFirst from '../../designs/whale-first.ts';
import whale from '../../designs/whale.ts';
import { countPieces } from '../../src/catalog/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { checkBuild } from '../../src/checker/check.ts';
import { Scene } from '../../src/checker/scene.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { Builder, facing, isBar, isBarHole, isClip, isStud, isStudHole, nth } from '../../src/design/builder.ts';
import { course } from '../../src/design/courses.ts';
import { runDesign } from '../../src/design/design.ts';
import { pace } from '../../src/design/pace.ts';
import { Stock } from '../../src/design/stock.ts';
import { flattenBuild, parseBuild, type Build, type PartPlacement } from '../../src/format/build.ts';
import { partShape, renderModel } from '../../src/render/model.ts';
import { add, compose, IDENTITY, scale, turn, type Mat3, type Transform, type Vec3 } from '../../src/transform.ts';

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

test('what a hand holds is turned by a true rotation, though the direction of the hand is rounded', async () => {
  const b = builder('76382', '92585');
  const torso = b.place('76382', 4, { position: [0, 0, 0], rotation: IDENTITY });
  b.join('92585', 4, isBar, torso, nth(isClip, 0));
  // `verdicts` reads the build through the format, which takes nothing but rotations.
  expect(() => parseBuild(b.build('Test', 'Test'))).not.toThrow();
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

test('a course that must rest on something spans a gap, and lays nothing into it', () => {
  const over = (long: number, resting: boolean): Builder => {
    const b = builder('3003', '3022', '3020');
    for (const x of [0, long - 2]) b.put('3003', 4, x, 0, { level: 0 });
    course(b, 3, ['R'.repeat(long), 'R'.repeat(long)], { R: 4 }, { kinds: [{ part: '3020', long: 4, deep: 2 }, { part: '3022', long: 2, deep: 2 }], resting });
    return b;
  };
  expect(over(6, true).pieces.filter((p) => p.part === '3022' || p.part === '3020').length).toBe(2);
  // The middle of 12 studs is out of reach of what lies on the ends.
  expect(() => over(12, true)).toThrow('the stock cannot fill the drawing');
  expect(() => over(12, false)).not.toThrow();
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

test('a sub-assembly with a frame of its own goes where that frame is', async () => {
  const b = builder('3001');
  b.put('3001', 4, 0, 0, { level: 0 });
  const quarter = { position: [80, 0, 0], rotation: [0, 0, -1, 0, 1, 0, 1, 0, 0] } as const;
  b.assembly('top', 'Top', () => void b.put('3001', 4, 0, 0, { level: 3 }), quarter);
  const build = b.build('Test', 'Test');
  expect(build.steps[0]!.add[1]).toEqual({ id: 'top', assembly: 'top', position: [80, 0, 0], rotation: [0, 0, -1, 0, 1, 0, 1, 0, 0] });
  // Four studs along z now, across the end of the brick below.
  expect(flattenBuild(build)[1]!.position).toEqual([60, -48, 40]);
  expect(await verdicts(b)).toEqual(SOUND);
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

test('along a line, a wide wall goes on piece by piece, each after what it stands on', async () => {
  const b = builder('3001');
  b.step('Wall');
  // Three bricks at the bottom, and two above that tie them.
  for (const x of [0, 4, 8]) b.put('3001', 4, x, 0, { level: 0 });
  for (const x of [2, 6]) b.put('3001', 4, x, 0, { level: 3 });
  const drawn = b.build('Test', 'Test');
  const along = pace(drawn, library, 3, { Wall: ([x]) => x });
  expect(along.steps.flatMap((s) => s.add.map((p) => `${p.position[0] / 20 - 2} ${-p.position[1] / 24 - 1}`)))
    .toEqual(['0 0', '4 0', '2 1', '8 0', '6 1']);
  expect((await checkBuild(along, library)).verdict).toBe('pass');
});

const catalog = openCatalog();
test.each([['whale', whale], ['whale-first', whaleFirst], ['jukebox', jukebox], ['canal', canal], ['sewing', sewing], ['robot', robot], ['tooth', tooth], ['clock', clock], ['toaster', toaster], ['mici', mici], ['steak', steak]] as const)(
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

test.each([['whale', whale], ['whale-first', whaleFirst], ['sewing', sewing], ['robot', robot], ['tooth', tooth], ['clock', clock], ['toaster', toaster], ['mici', mici], ['steak', steak]] as const)('the %s passes all five rules', async (_, design) => {
  const { lines } = countPieces(design.sets, catalog, library);
  expect(await five(runDesign(design, library, new Stock(lines)), lines)).toEqual(ALL);
}, 180_000);

test('the back of the steak lies flat on the slope behind it', () => {
  const build = runDesign(steak, library, new Stock(countPieces(steak.sets, catalog, library).lines));
  const scene = new Scene(flattenBuild(build), library);
  const slope = scene.pieces.find((p) => p.part === '3039')!;
  const pushed = scene.pieces.filter((p) => p.path.startsWith('steak/') && scene.contacts(slope, p).some((c) => c.way[1] < -0.7 && c.way[2] < -0.7));
  expect(pushed.length).toBeGreaterThanOrEqual(3);
});

test('the mouth of the crocodile shuts, and opens beyond where it stands, without touching anything', async () => {
  const build = runDesign(tooth, library, new Stock(countPieces(tooth.sets, catalog, library).lines));
  const at = async (open: number, burglar: boolean): Promise<string[]> => {
    const steps = build.steps
      .map((s) => ({ ...s, add: s.add.filter((p) => burglar || p.id !== 'burglar').map((p) => (p.id === 'head' ? { ...p, ...headAt(open) } : p)) }))
      .filter((s) => s.add.length > 0);
    const { burglar: him, ...others } = build.assemblies!;
    const parsed = parseBuild({ ...build, steps, assemblies: burglar ? { ...others, burglar: him } : others });
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
    return (await checkBuild(parsed.build, library, { rules })).rules.map((r) => `${r.rule}: ${r.verdict}`);
  };
  for (let open = 0; open <= 67.5; open += 4.5) expect([open, ...(await at(open, false))]).toEqual([open, ...SOUND]);
  // The hinge clicks every 22.5 degrees. At the first click the teeth have the burglar.
  expect([(await at(67.5, true))[0], (await at(45, true))[0], (await at(22.5, true))[0]]).toEqual(['collision: pass', 'collision: pass', 'collision: fail']);
});

test('the clock shows every hour, its pendulum swings, and its door opens', async () => {
  const build = runDesign(clock, library, new Stock(countPieces(clock.sets, catalog, library).lines));
  /** A turn about an axis through `at`: `z` is clockwise from the front, `y` is up and down. */
  const about = (axis: 'y' | 'z', at: Vec3, degrees: number): Transform => {
    const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
    const rotation: Mat3 = axis === 'z' ? [c, -s, 0, s, c, 0, 0, 0, 1] : [c, 0, s, 0, 1, 0, -s, 0, c];
    return { rotation, position: add(at, scale(turn(rotation, at), -1)) };
  };
  const moved = async (count: number, move: (p: PartPlacement) => Transform | undefined): Promise<string> => {
    let turned = 0;
    const steps = build.steps.map((step) => ({
      ...step,
      add: step.add.map((p) => {
        const by = 'part' in p ? move(p) : undefined;
        if (by) turned++;
        if (!by) return p;
        const to = compose(by, { position: p.position, rotation: p.rotation ?? IDENTITY });
        return { ...p, position: [...to.position] as [number, number, number], rotation: [...to.rotation] as NonNullable<typeof p.rotation> };
      }),
    }));
    expect(turned).toBe(count);
    const { rules: found } = await checkBuild({ ...build, steps }, library, { rules: ['collision', 'connection'] });
    return found.map((r) => r.verdict).join(' ');
  };
  const DIAL: Vec3 = [80, -200, 0];
  const time = (hour: number, minute: number): Promise<string> =>
    moved(4, (p) => {
      if (p.position[2] > -48 || Math.abs(p.position[1] - DIAL[1]) > 60) return undefined;
      // It is built at five to one.
      return about('z', DIAL, p.position[2] === -48 ? hour * 30 + minute / 2 - 27.5 : minute * 6 + 30);
    });
  for (let hour = 0; hour < 12; hour++) expect([hour, await time(hour, 0)]).toEqual([hour, 'pass pass']);
  for (const minute of [15, 30, 45]) expect([minute, await time(3, minute)]).toEqual([minute, 'pass pass']);
  const swing = (degrees: number): Promise<string> =>
    moved(4, (p) => (['59230', '26047', '4150p02'].includes(p.part) || (p.part === '6141' && p.position[1] > -60) ? about('z', [70, -102, 0], degrees) : undefined));
  for (const degrees of [-40, -20, 20, 40]) expect([degrees, await swing(degrees)]).toEqual([degrees, 'pass pass']);
  const door = (degrees: number): Promise<string> => moved(1, (p) => (p.part === '60616b' ? about('y', p.position, -degrees) : undefined));
  for (const degrees of [10, 45, 90]) expect([degrees, await door(degrees)]).toEqual([degrees, 'pass pass']);
  expect(await door(-10)).toBe('fail pass');
}, 180_000);

test('both slices lift straight out of the toaster, and the one that sleeps can wake up', async () => {
  const { lines } = countPieces(toaster.sets, catalog, library);
  const build = runDesign(toaster, library, new Stock(lines));
  const lifted = async (id: string, by: number): Promise<string> => {
    const steps = build.steps.map((s) => ({
      ...s,
      add: s.add.map((p) => (p.id === id ? { ...p, position: [p.position[0], p.position[1] - by, p.position[2]] as [number, number, number] } : p)),
    }));
    return (await checkBuild({ ...build, steps }, library, { rules: ['collision'] })).verdict;
  };
  for (const id of ['awake', 'asleep']) for (const by of [2, 4, 8, 20, 40, 80, 120, 200]) expect([id, by, await lifted(id, by)]).toEqual([id, by, 'pass']);
  // Two more open eyes are in the box.
  const { asleep, ...others } = build.assemblies!;
  const steps = asleep!.steps.map((s) => ({ ...s, add: s.add.map((p) => ('part' in p && p.part === '98138p0c' ? { ...p, part: '98138p07' } : p)) }));
  expect(steps.flatMap((s) => s.add).filter((p) => 'part' in p && p.part === '98138p07')).toHaveLength(2);
  expect(await five({ ...build, assemblies: { ...others, asleep: { ...asleep!, steps } } }, lines)).toEqual(ALL);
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
