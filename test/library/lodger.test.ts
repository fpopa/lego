import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import house from '../../designs/lodger.ts';
import { countPieces } from '../../src/catalog/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { checkBuild } from '../../src/checker/check.ts';
import type { RuleName } from '../../src/checker/report.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { runDesign } from '../../src/design/design.ts';
import { Stock } from '../../src/design/stock.ts';
import type { Build } from '../../src/format/build.ts';

const library = openLibrary();
const { lines } = countPieces(house.sets, openCatalog(), library);
const stock = new Stock(lines);
const build = runDesign(house, library, stock);
const check = async (checked: Build, rules: readonly RuleName[]): Promise<string[]> =>
  (await checkBuild(checked, library, { rules, inventory: lines })).rules.map((r) => `${r.rule}: ${r.verdict}`);

test('the house can be built from the boxes, passes all five rules, and its file is what the code makes', async () => {
  expect(stock.missing()).toEqual([]);
  expect(JSON.parse(readFileSync(new URL('../../designs/lodger.json', import.meta.url), 'utf8'))).toEqual(build);
  expect(await check(build, ['collision', 'connection', 'stability', 'order', 'inventory']))
    .toEqual(['collision: pass', 'connection: pass', 'stability: pass', 'order: pass', 'inventory: pass']);
}, 180_000);

test('no piece of the house comes from the train or its tracks', () => {
  expect(house.sets.map((s) => s.set).filter((set) => ['60509', '60205'].includes(set.split('-')[0]!))).toEqual([]);
});

// Each floor goes down over the neck, and comes off the same way: the rule on the order of building has checked that way.
test.each([
  ['its head', ['head']],
  ['the roof', ['head', 'roof']],
  ['the second floor', ['head', 'roof', 'second']],
  ['the first floor', ['head', 'roof', 'second', 'first']],
])('the lodger and what is left of the house stand without %s', async (_, off) => {
  const assemblies = Object.fromEntries(Object.entries(build.assemblies!).filter(([key]) => !off.includes(key)));
  expect(Object.keys(assemblies)).toHaveLength(4 - off.length);
  const steps = build.steps.map((s) => ({ ...s, add: s.add.filter((p) => !off.includes(p.id)) })).filter((s) => s.add.length > 0);
  expect(await check({ ...build, steps, assemblies }, ['connection', 'stability'])).toEqual(['connection: pass', 'stability: pass']);
}, 180_000);
