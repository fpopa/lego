import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { dataFolder } from '../../src/data/folder.ts';

const COMMAND = resolve(import.meta.dirname, '../../src/cli/design.ts');
let folder: string;
/** A data folder of its own: the real download, and nothing kept from earlier checks. */
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), 'lego-design-'));
  mkdirSync(join(folder, 'data'));
  for (const name of readdirSync(dataFolder())) if (name !== 'checks') symlinkSync(join(dataFolder(), name), join(folder, 'data', name));
});
afterEach(() => rmSync(folder, { recursive: true }));

/** Runs a pile of so many 2 x 4 bricks as a design. */
function run(bricks: number, ...options: string[]): string {
  return runCode(`for (let i = 0; i < ${bricks}; i++) { b.step('Brick ' + i); b.put('3001', 4, 0, 0, i === 0 ? { level: 0 } : {}); }`, ...options);
}

function runCode(code: string, ...options: string[]): string {
  const file = join(folder, 'pile.ts');
  writeFileSync(
    file,
    `export default {
      title: 'Pile', description: '', sets: [],
      design(b) { ${code} },
    };`,
  );
  const { stdout, stderr } = spawnSync(process.execPath, [COMMAND, file, ...options], { cwd: folder, encoding: 'utf8', env: { ...process.env, BRICK_DATA_DIR: join(folder, 'data') } });
  expect(stderr).toBe('');
  return stdout;
}

it('goes on from the last run of a design, and says the same as without it', () => {
  const kept = join(folder, 'data', 'checks');
  const four = run(4);
  expect(four).toMatch(/stability: pass\. 4 pieces/);
  expect(readdirSync(kept)).toHaveLength(1);
  expect(run(4)).toBe(four);
  const five = run(5);
  rmSync(kept, { recursive: true });
  expect(run(5)).toBe(five);

  // Another weight in what is kept shows that it is used.
  const file = join(kept, readdirSync(kept)[0]!);
  const content = JSON.parse(readFileSync(file, 'utf8'));
  for (const [, mass] of content.saved.masses) mass.grams = 100;
  writeFileSync(file, JSON.stringify(content));
  expect(run(5)).toMatch(/stability: pass\. 5 pieces, about 500 g/);
}, 60_000);

it('says with --look what to look at, with pictures, and changes nothing else', () => {
  const plain = run(5);
  const looked = run(5, '--look');
  expect(looked.startsWith(plain)).toBe(true);
  expect(looked).toMatch(/Plain walls: \d places?, marked in out\/pile-walls\.png\n  1\. \d+ studs squared, Red; seen from .*: \S+ \(3001 in 4, .*pile\.ts:3\)/);
  expect(readFileSync(join(folder, 'out', 'pile-walls.png')).subarray(1, 4).toString()).toBe('PNG');
}, 60_000);

it('says with --look what lies loose for long, where it is placed, and what joins it', () => {
  expect(run(5, '--look')).toMatch(/\nLoose beside the rest: none\n$/);
  const piles = `for (let i = 0; i < 5; i++) { b.step('Layer ' + i); for (const x of [0, 4]) b.put('3001', 4, x, 0, i === 0 ? { level: 0 } : {}); }
    b.step('Across'); b.put('3034', 4, 0, 0);`;
  const looked = runCode(piles, '--look');
  expect(looked).toMatch(/order: pass/);
  expect(looked).toMatch(/Loose beside the rest: 1 place\. .*\n  1\. steps 1 to 5: 5 pieces lie loose beside the other 5: \S+ \(3001 in 4, .*pile\.ts:3\), .* and 2 more\. Joined in step 6 by \S+ \(3034 in 4, .*pile\.ts:4\)/);
}, 60_000);
