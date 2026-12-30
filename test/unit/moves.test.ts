import { describe, expect, it } from 'vitest';
import { comesFromBehind, cornersOfMoves, movesOn, shiftAt } from '../../src/app/moves.ts';
import type { WayIn } from '../../src/checker/order.ts';
import type { Box, NewItem } from '../../src/render/marks.ts';
import type { Vec3 } from '../../src/transform.ts';

const box = (x: number, y: number, z: number, size: Vec3 = [20, 20, 20]): Box => ({ min: [x, y, z], max: [x + size[0], y + size[1], z + size[2]] });
const item = (name: string, ...boxes: Box[]): NewItem => ({ name, boxes });
const way = (path: string, w: Partial<WayIn>): [string, WayIn] => [path, { step: 0, path, distance: 4, ...w }];
/** In the build's frame, where y points down and the front is at -z. */
const DOWN: Vec3 = [0, 1, 0];
const FROM_FRONT: Vec3 = [0, 0, 1];
const moves = (items: NewItem[], ways: [string, WayIn][], assemblies: string[] = []) => movesOn(items, new Map(ways), (name) => assemblies.includes(name), 30);

describe('movesOn', () => {
  it('shows a piece from the side, with an arrow outside it', () => {
    const [move, ...rest] = moves([item('lamp', box(0, 0, 0))], [way('lamp', { way: FROM_FRONT })]);
    expect(rest).toEqual([]);
    // The scene has the front at +z, so the piece moves toward -z.
    expect(move!.arrow.way.map((v) => v + 0)).toEqual([0, 0, -1]);
    expect(move!.arrow.tip).toEqual([10, 10, 25]);
    expect(move!.from).toEqual([[0, 0, 24]].map((v) => v.map((n) => expect.closeTo(n, 6))));
  });

  it('shows no piece that is pressed down onto studs, but every sub-assembly', () => {
    const ways = [way('brick', { way: DOWN }), way('low', { way: DOWN, distance: 5, before: FROM_FRONT }), way('chair', { way: DOWN })];
    const items = [item('brick', box(0, 0, 0)), item('low', box(100, 0, 0)), item('chair', box(200, 0, 0))];
    expect(moves(items, ways, ['chair']).map((m) => m.items)).toEqual([['chair']]);
  });

  it('shows nothing where no way in is known', () => {
    expect(moves([item('a', box(0, 0, 0)), item('b', box(50, 0, 0))], [way('a', { distance: 0 })])).toEqual([]);
  });

  it('moves neighbours that go the same way together, with one arrow', () => {
    const items = [item('a', box(0, 0, 0)), item('far', box(200, 0, 0)), item('c', box(40, 0, 0)), item('b', box(20, 0, 0))];
    const found = moves(items, items.map(({ name }) => way(name, { way: FROM_FRONT })));
    expect(found.map((m) => [...m.items].sort())).toEqual([['far'], ['a', 'b', 'c']]);
  });

  it('points at the pole, not at the middle of the flag beside it', () => {
    const flag = item('flag', box(0, 0, 0, [8, 80, 8]), box(8, 40, 0, [80, 30, 8]));
    const { tip } = moves([flag], [way('flag', { way: DOWN })], ['flag'])[0]!.arrow;
    expect(tip).toEqual([4, 85, 4]);
  });

  it('takes along what only the moving piece holds, and leaves what also stands elsewhere', () => {
    const pole = item('pole', box(0, 0, 0, [8, 80, 8]));
    const flag = item('flag', box(-4, 60, -4, [16, 20, 16]));
    const top = item('top', box(-4, 80, -4));
    const brick = item('brick', box(8, 0, 0));
    const ways = [way('pole', { way: FROM_FRONT }), way('flag', { way: DOWN }), way('top', { way: DOWN }), way('brick', { way: DOWN })];
    const found = movesOn([pole, flag, top, brick], new Map(ways), () => false, 30, [box(8, -20, 0)]);
    expect(found.map((m) => m.items)).toEqual([['pole', 'flag', 'top']]);
    // The arrow is still the pole's.
    expect(found[0]!.arrow.tip).toEqual([4, 40, 13]);
  });

  it('comes in from the side first where the way back is barred', () => {
    const [move] = moves([item('a', box(0, 0, 0))], [way('a', { way: FROM_FRONT, distance: 5, before: DOWN })]);
    expect(move!.from.map((v) => v.map((n) => Math.round(n) + 0))).toEqual([[0, 24, 5], [0, 0, 5]]);
  });
});

it('leaves room for the arrow, also while the piece stands off', () => {
  const found = moves([item('lamp', box(0, 0, 0))], [way('lamp', { way: FROM_FRONT })]);
  expect(cornersOfMoves(found).map((c) => Math.round(c[2]))).toEqual([55, 79]);
});

it('knows what is pushed in from behind', () => {
  const [move] = moves([item('lamp', box(0, 0, 0))], [way('lamp', { way: FROM_FRONT })]);
  expect([comesFromBehind(move!, [0, 0, 1]), comesFromBehind(move!, [0, 0, -1]), comesFromBehind(move!, [1, 0, 0])]).toEqual([false, true, false]);
});

it('goes through the turn at an even pace, and ends in place', () => {
  const from: Vec3[] = [[0, 30, 10], [0, 0, 10]];
  expect([0, 0.375, 0.75, 0.875, 1].map((t) => shiftAt(from, t))).toEqual([[0, 30, 10], [0, 15, 10], [0, 0, 10], [0, 0, 5], [0, 0, 0]]);
});
