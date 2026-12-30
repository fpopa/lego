/** The command as an agent runs it, with the list of sets from the app. */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';

const folder = mkdtempSync(join(tmpdir(), 'lego-mine-'));
afterAll(() => rmSync(folder, { recursive: true }));
const [file, out] = [join(folder, 'sets.json'), join(folder, 'pieces.json')];

function run(...args: string[]) {
  return spawnSync(process.execPath, [join(import.meta.dirname, '../../src/cli/inventory.ts'), ...args], { encoding: 'utf8', env: { ...process.env, BRICK_SETS_FILE: file } });
}

it('counts the sets of the app, without those that are switched off or that the catalog lost', () => {
  const sets = [{ set: '60411-1', boxes: 2 }, { set: '10281-1', boxes: 1, use: false }, { set: '99999999-1', boxes: 1 }];
  writeFileSync(file, JSON.stringify({ version: 1, sets }));
  const { status, stderr } = run('--mine', '--out', out);
  expect(status).toBe(0);
  expect(stderr).toBe('Sets in use: 60411-1:2\nSwitched off, not counted: 10281-1\nNot in the catalog, not counted: 99999999-1\n');
  const read = JSON.parse(readFileSync(out, 'utf8')) as { sets: { set: string; boxes: number }[] };
  expect(read.sets.map(({ set, boxes }) => [set, boxes])).toEqual([['60411-1', 2]]);
});

it('says so when there is nothing to count, or two ways to say which sets', () => {
  writeFileSync(file, JSON.stringify({ version: 1, sets: [{ set: '60411-1', boxes: 1, use: false }] }));
  expect(run('--mine')).toMatchObject({ status: 1, stderr: expect.stringContaining('1 switched off') });
  rmSync(file);
  expect(run('--mine')).toMatchObject({ status: 1, stderr: expect.stringContaining(`There are no sets in ${file}`) });
  expect(run('--mine', '60411').status).toBe(2);
});
