import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import theater from '../../designs/day-shift.ts';
import { countPieces } from '../../src/catalog/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { checkBuild } from '../../src/checker/check.ts';
import type { RuleName } from '../../src/checker/report.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { runDesign } from '../../src/design/design.ts';
import { Stock } from '../../src/design/stock.ts';
import type { Build } from '../../src/format/build.ts';

const library = openLibrary();
const { lines } = countPieces(theater.sets, openCatalog(), library);
const stock = new Stock(lines);
const build = runDesign(theater, library, stock);
const check = async (checked: Build, rules: readonly RuleName[]): Promise<string[]> =>
  (await checkBuild(checked, library, { rules, inventory: lines })).rules.map((r) => `${r.rule}: ${r.verdict}`);

test('the theater can be built from the boxes, passes all five rules, and its file is what the code makes', async () => {
  expect(stock.missing()).toEqual([]);
  expect(JSON.parse(readFileSync(new URL('../../designs/day-shift.json', import.meta.url), 'utf8'))).toEqual(build);
  expect(await check(build, ['collision', 'connection', 'stability', 'order', 'inventory']))
    .toEqual(['collision: pass', 'connection: pass', 'stability: pass', 'order: pass', 'inventory: pass']);
}, 180_000);

test('no piece of the theater comes from the train or its tracks', () => {
  expect(theater.sets.map((s) => s.set).filter((set) => ['60509', '60205'].includes(set.split('-')[0]!))).toEqual([]);
});

test('the roof lifts off, and the theater stands without it', async () => {
  const { roof, ...assemblies } = build.assemblies!;
  expect(roof!.title).toBe('The roof');
  const steps = build.steps.map((s) => ({ ...s, add: s.add.filter((p) => p.id !== 'roof') })).filter((s) => s.add.length > 0);
  expect(await check({ ...build, steps, assemblies }, ['connection', 'stability'])).toEqual(['connection: pass', 'stability: pass']);
}, 180_000);
