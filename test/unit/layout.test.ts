import { expect, it } from 'vitest';
import { layOut, rankOf } from '../../src/home/layout.ts';
import type { Vec3 } from '../../src/transform.ts';

const COLORS = ['#B40000', '#00852B', '#1E5AA8', '#F4F4F4', '#646464', '#1B2A34'];
/** Parts are named by their size: "40x20", standing 24 high on y = 0, with a corner at 0. */
const boundsOf = (part: string): { min: Vec3; max: Vec3 } => {
  const [x, z] = part.split('x').map(Number) as [number, number];
  return { min: [0, -24, 0], max: [x, 0, z] };
};
const table = { boundsOf, valueOf: (c: number) => COLORS[c]!, aspect: 1.35 };

it('ranks the rainbow first, then white to black', () => {
  const ranks = COLORS.map(rankOf);
  expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
});

it.each([{}, { dense: true }, { dense: true, graysBehind: true }])('lays every piece on the table, none on another, the longer side along the row: %j', (options) => {
  const items = COLORS.flatMap((_, color) => [{ part: '40x20', color, count: 9 }, { part: '20x80', color, count: 5 }, { part: '20x20', color, count: 7 }]);
  const placed = layOut(items, { ...table, ...options });
  expect(placed).toHaveLength(6 * 21);
  const boxes = placed.map(({ part, position, rotation: r }) => {
    const { min, max } = boundsOf(part);
    const corners = [min, max].map(([x, y, z]) => [0, 1, 2].map((k) => r[3 * k]! * x + r[3 * k + 1]! * y + r[3 * k + 2]! * z + position[k]!));
    return [0, 1, 2].map((k) => [Math.min(corners[0]![k]!, corners[1]![k]!), Math.max(corners[0]![k]!, corners[1]![k]!)] as const);
  });
  for (const [x, y, z] of boxes) {
    expect(y![1]).toBeCloseTo(0);
    expect(x![1] - x![0]).toBeGreaterThan(z![1] - z![0] - 1e-6);
  }
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect([0, 2].some((k) => a[k]![1] < b[k]![0] || b[k]![1] < a[k]![0])).toBe(true)));
  // The first color is at the back: away from the front, which is at -z.
  expect(placed[0]!.color).toBe('graysBehind' in options ? 5 : 0);
  expect(placed[0]!.position[2]).toBeGreaterThan(placed.at(-1)!.position[2]);
});
