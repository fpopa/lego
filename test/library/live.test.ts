import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, test } from 'vitest';
import canal from '../../designs/canal.ts';
import robot from '../../designs/robot.ts';
import tooth from '../../designs/tooth.ts';
import { countPieces } from '../../src/catalog/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { checkBuild } from '../../src/checker/check.ts';
import { Memory } from '../../src/checker/memory.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { Builder, facing, isStud, isStudHole } from '../../src/design/builder.ts';
import { course } from '../../src/design/courses.ts';
import { Live, type Settled } from '../../src/design/live.ts';
import { Stock } from '../../src/design/stock.ts';

const library = openLibrary();
const catalog = openCatalog();
const RED = 4;
const rules = ['collision', 'connection', 'inventory'] as const;

/** A builder that is watched, with so many of each part in red, and two of the 2 x 3 in blue. */
function watched(count = 9): { b: Builder; live: Live; settle: () => Promise<Settled & { verdict: string }> } {
  const lines = [...['3001', '3003', '3004', '3020', '30414', '98138'].map((part) => ({ part, color: RED, count })), { part: '3002', color: 1, count: 2 }];
  const stock = new Stock(lines);
  const live = new Live(library, stock);
  const b = new Builder(library, stock, live);
  const settle = async () => {
    const report = await checkBuild(b.build('Test', 'Test'), library, { rules, inventory: lines });
    return { ...live.settle(report.rules), verdict: report.verdict };
  };
  return { b, live, settle };
}

test('an overlap is told as the piece is placed: the line, the step, the cells, and what would fit', async () => {
  const { b, live, settle } = watched();
  b.step('Base');
  b.put('3001', RED, 0, 0, { level: 0 });
  expect(live.troubles).toEqual([]);
  b.step('Beside it');
  const wall = (x: number): unknown => b.put('3001', RED, x, 0, { level: 0 });
  wall(3);
  const [trouble, ...others] = live.troubles;
  expect(others).toEqual([]);
  expect(trouble).toMatchObject({ rule: 'collision', step: 'Beside it', pieces: ['p1', 'p2'] });
  // The line of the helper, then the line that called it, two further down.
  const [, line, caller] = /live\.test\.ts:(\d+), from (\d+)/.exec(trouble!.line)!;
  expect(Number(caller) - Number(line)).toBe(1);
  expect(trouble!.message).toMatch(/^"p2" \(3001 in 4 at x 3, z 0, level 0\) overlaps "p1" .* at x 3, z 0 to 1\. It fits at x 4, z 0, level 0, or at x 3, z 0, level 3\. Or a 3003 at x 4, z 0, level 0 \(9 left\)\.$/);
  expect((await settle()).troubles[0]).toEqual(trouble);
});

test('a course says which letters of its drawing are in the way', () => {
  const { b, live } = watched();
  b.put('3003', RED, 7, 5, { level: 0 });
  course(b, 0, ['RRRR', 'RRRR'], { R: RED }, { x: 4, z: 4 });
  expect(live.troubles).toHaveLength(1);
  expect(live.troubles[0]!.message).toContain('at row 2, letter 4 of the drawing');
});

test('what was joined is told how it would fit', () => {
  const { b, live } = watched();
  const base = b.put('3001', RED, 0, 0, { level: 0 });
  b.join('3003', RED, isStudHole, base, isStud, { slide: -4 });
  expect(live.troubles[0]!.message).toMatch(/It fits with slide: 0\.$/);
});

test('a piece too many is told once, with what is left instead', async () => {
  const { b, live, settle } = watched(2);
  for (const level of [0, 3]) b.put('3002', 1, 0, 0, { level });
  expect(live.troubles).toEqual([]);
  for (const level of [6, 9]) b.put('3002', 1, 0, 0, { level });
  expect(live.troubles).toHaveLength(1);
  expect(live.troubles[0]).toMatchObject({ rule: 'inventory', pieces: ['p1', 'p2', 'p3', 'p4'] });
  expect(live.troubles[0]!.message).toBe('The boxes have only 2 of 3002 (Brick 2 x 3) in color 1 (Blue), and the design uses 4. Nothing like it is left.');
  expect((await settle()).troubles).toHaveLength(1);
  // In a color that the boxes lack altogether.
  b.put('3001', 1, 0, 0);
  expect(live.troubles[1]!.message).toMatch(/^The boxes have no 3001 .* Left of 3001: 2 in color 4 \(Red\)\.$/);
});

test('pieces kept back for later are not missing', () => {
  const { b, live } = watched(1);
  const free = b.stock.hold('3001', RED, 1);
  b.put('3001', RED, 0, 0, { level: 0 });
  free();
  expect(live.troubles).toEqual([]);
});

test('what may still be joined is not told before the end, and then where it would be joined', async () => {
  const { b, live, settle } = watched();
  b.put('3001', RED, 0, 0, { level: 0 });
  b.put('3003', RED, 0, 0, { level: 6 });
  expect(live.troubles).toEqual([]);
  const { troubles } = await settle();
  expect(troubles).toHaveLength(1);
  expect(troubles[0]!.message).toMatch(/not joined to the rest.* It would be joined at x -?\d+, z -?\d+, level 3/);
  b.put('3003', RED, 0, 0, { level: 3 });
  expect(await settle()).toMatchObject({ verdict: 'pass', troubles: [], passedOver: 0 });
});

test('a sub-assembly at an angle is compared with what is outside when it goes on', () => {
  const { b, live } = watched();
  b.put('3001', RED, 0, 0, { level: 0 });
  const place = (y: number) => ({ position: [0, y, 0], rotation: [0.8, 0.6, 0, -0.6, 0.8, 0, 0, 0, 1] }) as const;
  b.assembly('high', 'High', () => void b.put('3001', RED, 0, 0, { level: 0 }), place(-200));
  expect(live.troubles).toEqual([]);
  b.assembly('low', 'Low', () => {
    b.put('3001', RED, 0, 0, { level: 0 });
    expect(live.troubles).toEqual([]);
  }, place(-10));
  expect(live.troubles.map((t) => t.pieces)).toEqual([['p1', 'low/p3']]);
});

test('on the studs of a side, cells are those of the side', () => {
  const { b, live } = watched();
  const side = b.surface(b.put('30414', RED, 0, 0, { level: 0 }), facing(isStud, [0, 0, -1]));
  b.put('3020', RED, 0, 0, { on: side });
  b.put('98138', RED, 2, 0, { on: side, level: 0 });
  expect(live.troubles[0]!.message).toMatch(/at x 2, z 0\. It fits at x 2, z 0, level 1, or at x 1, z 0, level 1\./);
});

test('what is placed loosely is passed over, and the checker still finds it', async () => {
  const { b, live, settle } = watched();
  b.put('3001', RED, 0, 0, { level: 0 });
  b.loosely(() => b.put('3001', RED, 0, 0, { level: 1 }));
  expect(live.troubles).toEqual([]);
  const { verdict, troubles, passedOver } = await settle();
  expect({ verdict, troubles }).toEqual({ verdict: 'fail', troubles: [] });
  expect(passedOver).toBeGreaterThan(0);
});

test('no stud below, or no such point: the message says what there is', () => {
  const { b } = watched();
  const base = b.put('3001', RED, 0, 0, { level: 0 });
  expect(() => b.put('3001', RED, 5, 0)).toThrow('3001 at 5, 0: no stud below it. The nearest are under it at 3, 0. Name a level');
  expect(() => b.put('3001', RED, 50, 0)).toThrow('There are none within 6 studs.');
  expect(() => b.join('3003', RED, () => false, base, isStud)).toThrow('3003 has no such connection point. It has 9 in all: 4 isStud, 4 isStudHole');
});

test('of broken designs it tells all that the checker finds in its three rules, and nothing else', async () => {
  let seed = 7;
  const random = (): number => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  /** Moves some pieces by a stud or a plate, and gives others a color that no box has. */
  class Careless extends Builder {
    override put(...[part, color, x, z, options = {}]: Parameters<Builder['put']>): ReturnType<Builder['put']> {
      const slip = random() < 0.05 ? Math.floor(random() * 3) : -1;
      const at = { ...options, ...(slip === 1 && options.level !== undefined && { level: options.level + 1 }) };
      try {
        return super.put(part, slip === 2 ? 22 : color, slip === 0 ? x + 1 : x, z, at);
      } catch {
        return super.put(part, color, x, z, { ...at, level: 20 });
      }
    }
  }
  // Shared by the live checks only: the checker works everything out by itself.
  const memory = new Memory();
  let broken = 0;
  for (let i = 0; i < 12; i++) {
    const design = [robot, tooth, canal][i % 3]!;
    const { lines } = countPieces(design.sets, catalog, library);
    const stock = new Stock(lines);
    const live = new Live(library, stock, { memory });
    const b = new Careless(library, stock, live);
    design.design(b);
    const report = await checkBuild(b.build('Broken', ''), library, { rules, inventory: lines });
    const collisions = report.rules[0]!.findings.map((f) => f.pieces.join());
    const told = live.troubles.filter((t) => t.rule === 'collision').map((t) => t.pieces.join());
    expect(told.sort()).toEqual(collisions.sort());
    const settled = live.settle(report.rules);
    expect(settled.troubles.length > 0).toBe(report.verdict !== 'pass');
    for (const f of report.rules.flatMap((r) => r.findings)) expect(settled.told.has(f)).toBe(true);
    if (report.verdict !== 'pass') broken++;
  }
  expect(broken).toBeGreaterThan(6);
}, 60_000);

test('the command says what to mend first, stops with the line, and leaves it out of a sketch', () => {
  const folder = mkdtempSync(join(tmpdir(), 'lego-live-'));
  try {
    const file = join(folder, 'pile.ts');
    const run = (body: string, ...options: string[]) => {
      writeFileSync(file, `export default { title: 'Pile', description: '', sets: [{ set: '10698-1', count: 1 }], design(b) {\n${body}\n} };`);
      return spawnSync(process.execPath, [resolve(import.meta.dirname, '../../src/cli/design.ts'), file, '--rules', 'collision', ...options], { encoding: 'utf8', env: process.env });
    };
    const overlap = `b.put('3001', 4, 0, 0, { level: 0 });\nb.put('3001', 4, 0, 0, { level: 1 });`;
    const told = run(overlap);
    expect(told.stdout).toMatch(/1 thing to mend.*\n.*pile\.ts:3, step "Start": "p2" .* overlaps "p1"/);
    expect(told.stdout).toMatch(/collision: fail\..*\n {2}told above, or placed loosely: 1\n/);
    expect(told.status).toBe(1);
    const sketch = run(overlap, '--sketch');
    expect(sketch.stdout).not.toContain('to mend');
    expect(sketch.stdout).toMatch(/collision: fail\..*\n {2}fail: "p2"/);
    expect(sketch.status).toBe(1);
    const stopped = run(`${overlap}\nb.put('3001', 4, 9, 0);`);
    expect(stopped.stdout).toContain('1 thing to mend');
    expect(stopped.stderr).toMatch(/pile\.ts:4: 3001 at 9, 0: no stud below it/);
    expect(stopped.status).toBe(1);
  } finally {
    rmSync(folder, { recursive: true });
  }
}, 60_000);
