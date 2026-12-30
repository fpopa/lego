import { expect, it } from 'vitest';
import { waysIn } from '../../src/checker/check.ts';
import { openLibrary } from '../../src/data/folder.ts';
import { parseBuild, type Build } from '../../src/format/build.ts';
import { Ways } from '../../src/server/ways.ts';

function tower(high: number): Build {
  const add = Array.from({ length: high }, (_, i) => ({ id: `b${i}`, part: '3001', color: 4, position: [0, -24 * i, 0] }));
  const parsed = parseBuild({ format: 'brick-build', version: 1, title: 'Tower', description: '', steps: [{ add }] });
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.problems));
  return parsed.build;
}

it('gives what waysIn gives, once per build', async () => {
  const ways = new Ways();
  const first = ways.of(tower(3));
  expect(ways.of(tower(3))).toBe(first);
  expect(JSON.parse(await first)).toEqual(waysIn(tower(3), openLibrary()));
  expect(JSON.parse(await ways.of(tower(4)))).toHaveLength(4);
  ways.stop();
});

it('leaves the thread free meanwhile, and gives up after the limit', async () => {
  const ways = new Ways(1);
  const start = performance.now();
  const answer = ways.of(tower(400));
  expect(performance.now() - start).toBeLessThan(200);
  await expect(answer).rejects.toThrow('"Tower": how the pieces go in was not worked out within 0.001 s');
});
