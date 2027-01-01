import { expect, test } from 'vitest';
import { checkBuild } from '../../src/checker/check.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { Builder } from '../../src/design/builder.ts';
import { Stock } from '../../src/design/stock.ts';
import type { Build } from '../../src/format/build.ts';
import { looseParts } from '../../src/look/loose.ts';

const library = openLibrary();
const RED = 4;

/** A tray in two halves, built as an assembly: a plate and bricks on each, and a long plate that holds them together. */
function tray(bridge: 'first' | 'last'): Build {
  const b = new Builder(library, new Stock([{ part: '3003', color: RED, count: 9 }, { part: '3020', color: RED, count: 2 }, { part: '3034', color: RED, count: 1 }]));
  b.step('The tray');
  b.assembly('tray', 'Tray', () => {
    for (const x of [0, 4]) b.put('3020', RED, x, 0, { level: 0 });
    const across = (): void => {
      b.step('Across');
      b.put('3034', RED, 0, 0);
    };
    if (bridge === 'first') across();
    for (const layer of ['Bricks', 'More bricks']) {
      b.step(layer);
      for (const x of [0, 2, 4, 6]) b.put('3003', RED, x, 0);
    }
    if (bridge === 'last') across();
  });
  return b.build('Tray', 'Test');
}

test('half a tray that waits for the other is named, and the rules pass it all the same', async () => {
  const build = tray('last');
  const [found, ...more] = looseParts(build, library);
  expect(more).toEqual([]);
  expect(found).toMatchObject({ assembly: 'tray', from: 0, to: 2, others: 5, joinedBy: { part: '3034' } });
  expect(found!.pieces.map((p) => p.part)).toEqual(['3020', '3003', '3003', '3003', '3003']);
  expect((await checkBuild(build, library)).verdict).toBe('pass');
});

test('nothing is named when the same plate goes on before the bricks', () => {
  expect(looseParts(tray('first'), library)).toEqual([]);
});
