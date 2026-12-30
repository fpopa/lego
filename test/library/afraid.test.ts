import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import design from '../../designs/afraid.ts';
import { countPieces } from '../../src/catalog/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { checkBuild } from '../../src/checker/check.ts';
import type { RuleName } from '../../src/checker/report.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { runDesign } from '../../src/design/design.ts';
import { Stock } from '../../src/design/stock.ts';
import type { Build, Step } from '../../src/format/build.ts';

const library = openLibrary();
const { lines } = countPieces(design.sets, openCatalog(), library);
const stock = new Stock(lines);
const build = runDesign(design, library, stock);
const check = async (checked: Build, rules: readonly RuleName[]): Promise<string[]> =>
  (await checkBuild(checked, library, { rules, inventory: lines })).rules.map((r) => `${r.rule}: ${r.verdict}`);

test('the bed can be built from the boxes, passes all five rules, and its file is what the code makes', async () => {
  expect(stock.missing()).toEqual([]);
  expect(JSON.parse(readFileSync(new URL('../../designs/afraid.json', import.meta.url), 'utf8'))).toEqual(build);
  expect(await check(build, ['collision', 'connection', 'stability', 'order', 'inventory']))
    .toEqual(['collision: pass', 'connection: pass', 'stability: pass', 'order: pass', 'inventory: pass']);
}, 180_000);

test('no piece of the bed comes from the train or its tracks', () => {
  expect(design.sets.map((s) => s.set).filter((set) => ['60509', '60205'].includes(set.split('-')[0]!))).toEqual([]);
});

const without = (steps: readonly Step[], off: string): Step[] =>
  steps.map((s) => ({ ...s, add: s.add.filter((p) => p.id !== off) })).filter((s) => s.add.length > 0);

test('the monsters stand without the bed, with their arms up', async () => {
  const monsters: Build = { ...build, steps: without(build.steps, 'bed'), assemblies: {} };
  expect(monsters.steps).toHaveLength(build.steps.length - 1);
  expect(await check(monsters, ['connection', 'stability'])).toEqual(['connection: pass', 'stability: pass']);
}, 180_000);

test('the bed stands without its quilt', async () => {
  const bed = build.assemblies!['bed']!;
  const steps = without(bed.steps, 'quilt');
  expect(steps).toHaveLength(bed.steps.length - 1);
  expect(await check({ ...build, assemblies: { bed: { ...bed, steps } } }, ['connection', 'stability'])).toEqual(['connection: pass', 'stability: pass']);
}, 180_000);
