import { expect, test } from 'vitest';
import theater, { skyAt } from '../../designs/day-shift.ts';
import { countPieces } from '../../src/catalog/inventory.ts';
import { openCatalog } from '../../src/catalog/open.ts';
import { checkBuild } from '../../src/checker/check.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { runDesign } from '../../src/design/design.ts';
import { Stock } from '../../src/design/stock.ts';
import type { Build } from '../../src/format/build.ts';

const library = openLibrary();
const build = runDesign(theater, library, new Stock(countPieces(theater.sets, openCatalog(), library).lines));

test('the sky turns all the way around inside the house', async () => {
  let turned = 0;
  const at = (degrees: number): Build => ({
    ...build,
    steps: build.steps.map((s) => ({
      ...s,
      add: s.add.map((p) => {
        if (p.id !== 'sky' && p.id !== 'crank') return p;
        turned++;
        const { position, rotation } = skyAt(degrees);
        return { ...p, position: [...position] as [number, number, number], rotation: [...rotation] as NonNullable<typeof p.rotation> };
      }),
    })),
  });
  for (let degrees = 15; degrees < 360; degrees += 15) {
    expect([degrees, ...(await checkBuild(at(degrees), library, { rules: ['collision', 'connection'] })).rules.map((r) => `${r.rule}: ${r.verdict}`)]).toEqual([degrees, 'collision: pass', 'connection: pass']);
  }
  expect(turned).toBe(2 * 23);
}, 180_000);
