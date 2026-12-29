import { expect, it } from 'vitest';
import { gap, tellApart, type Box } from '../../src/render/marks.ts';

const block = (x: number, y: number, z = 0): { boxes: Box[] } => ({ boxes: [{ min: [x, y, z], max: [x + 10, y + 10, z + 10] }] });

it('gives pieces that touch different kinds of mark', () => {
  // Bricks in running bond: each touches up to six others.
  const wall = [0, 1, 2, 3].flatMap((row) => [0, 1, 2].map((i) => block(i * 10 + (row % 2) * 5, row * 10)));
  const kinds = tellApart(wall);
  wall.forEach((a, i) =>
    wall.forEach((b, j) => {
      if (i < j && gap(a.boxes[0]!, b.boxes[0]!) === 0) expect([i, j, kinds[i]]).not.toEqual([i, j, kinds[j]]);
    }),
  );
});

it('gives the same kind again only to the farthest, when there are more than four', () => {
  const kinds = tellApart([block(0, 0), block(20, 0), block(40, 0), block(60, 0), block(80, 0)]);
  expect(new Set(kinds.slice(0, 4)).size).toBe(4);
  expect(kinds[4]).toBe(kinds[0]);
});

it('measures the gap between boxes', () => {
  expect([gap(block(0, 0).boxes[0]!, block(10, 0).boxes[0]!), gap(block(0, 0).boxes[0]!, block(13, 14).boxes[0]!)]).toEqual([0, 5]);
});
