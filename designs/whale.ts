import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isStud, nth, type Builder, type Pick, type Placed } from '../src/design/builder.ts';
import { SETS } from './sets.ts';

const WHITE = 15;
const DARK = 72;
const SILVER = 179;
const C: Palette = {
  W: WHITE, A: 321, P: 5,
  F: [27, 321, 84, 191, 4], H: [71, 72, 14, 4, 0, 2, 27, 3, WHITE],
};
const near: Pick = facing(isStud, [0, 0, -1]);
const up: Pick = facing(isStud, [0, -1, 0]);
const fingers: Pick = (c) => c.kind === 'fingers';

// The whale looks to +x and is 8 wide at most, z 0 to 7. x = 0 is where the belly begins to rise to the tail.
const FROM = -16;
const LONG = 46;

/** One layer. A run is [letters from the outside in, half the width, first x, last x]; the last letter goes on to the middle. */
type Run = readonly [string, number, number, number];
const layer = (runs: readonly Run[]): string[] => {
  const half = [4, 3, 2, 1].map((wide) => {
    const cells = Array.from({ length: LONG }, () => '.');
    for (const [letters, h, from, to] of runs) {
      if (wide > h) continue;
      for (let x = from; x <= to; x++) cells[x - FROM] = letters[Math.min(h - wide, letters.length - 1)]!;
    }
    return cells.join('');
  });
  return [...half, ...[...half].reverse()];
};

export default {
  title: 'The White Whale Who Came Home',
  description: 'The whale that once sank ships now carries a lighthouse on its back, to bring them home.',
  sets: SETS,
  design(b: Builder) {
    const bricks = (level: number, runs: readonly Run[]): void => void course(b, level, layer(runs), C, { x: FROM, tries: 200 });
    const plates = (level: number, runs: readonly Run[]): void => void course(b, level, layer(runs), C, { x: FROM, tries: 200, kinds: PLATES });
    /** Both flanks alike. */
    const sides = (put: (z: number, turn: number) => void): void => [[1, 0], [6, 2]].forEach(([z, t]) => put(z!, t!));

    b.step('Keel');
    plates(1, [['H', 2, 2, 17]]);
    plates(2, [['WH', 3, 4, 17], ['H', 2, 2, 3]]);

    b.step('Grooved belly');
    const grooves = (level: number): void => sides((z, turn) => {
      const wall = [4, 8, 12].map((x) => b.put('30414', WHITE, x, z, { level, turn }));
      wall.push(b.put('11211', WHITE, 16, z, { level, turn }));
      for (const piece of wall) {
        const face = b.surface(piece, near);
        for (let x = 0; x < (piece.part === '11211' ? 2 : 4); x += 2) b.put('2412b', SILVER, x, 0, { on: face });
      }
    });
    grooves(3);
    b.put('43713', DARK, -2, 2, { level: 3, turn: 3 });
    bricks(3, [['W', 2, 16, 19]]);
    b.put('43713', DARK, 20, 2, { level: 3, turn: 1 });
    grooves(6);
    bricks(6, [['W', 3, 2, 3], ['W', 2, 0, 1]]);
    b.put('43713', DARK, -6, 2, { level: 6, turn: 3 });
    b.put('43713', DARK, -10, 2, { level: 9, turn: 3 });
    for (const z of [2, 4]) b.put('3034', WHITE, 16, z, { level: 6 });
    b.put('3022', WHITE, 24, 3, { level: 6 });
    for (const z of [3, 4]) b.put('3710', 29, 19, z);
    for (const x of [19, 21, 23]) for (const z of [2, 5]) b.put('59900', WHITE, x, z);
    for (const z of [3, 4]) b.put('59900', WHITE, 25, z);
    plates(9, [['W', 2, -4, 1], ['WW.', 4, 8, 17], ['WH', 3, 2, 7]]);

    b.step('Flanks');
    sides((z, turn) => {
      const edge = turn ? 6 : 0;
      b.put('3665b', WHITE, 22, edge, { level: 10, turn });
      b.put('76959', WHITE, 23, edge, { level: 10, turn });
      b.put('3665b', WHITE, 25, edge, { level: 10, turn });
    });
    bricks(10, [['W', 2, -4, 1], ['WWF', 3, 2, 7], ['WW.', 4, 8, 16], ['WWF', 3, 17, 21], ['..W', 4, 22, 25]]);
    b.put('52501', WHITE, 26, 1, { level: 10 });
    for (const level of [11, 12]) b.put('3710', WHITE, 26, 2, { level, turn: 1 });
    const corners = (level: number): void => {
      b.put('87620', WHITE, 26, 0, { level });
      b.put('87620', WHITE, 26, 6, { level, turn: 1 });
    };
    plates(12, [['W', 2, -6, -5], ['W', 1, -10, -7]]);
    corners(13);
    bricks(13, [['W', 1, -11, -7], ['W', 2, -6, 0], ['WFF', 3, 1, 6], ['WF.', 4, 7, 16], ['WWF', 4, 17, 25], ['.WF', 4, 19, 19], ['..W', 4, 26, 27]]);
    sides((z, turn) => {
      const eye = b.put('87087', WHITE, 19, turn ? 7 : 0, { level: 13, turn });
      b.put('98138p0b', WHITE, 0, 0, { on: b.surface(eye, near) });
    });
    corners(16);
    bricks(16, [['WF', 3, 1, 5], ['WWF.', 4, 6, 16], ['WFF', 4, 17, 25], ['..W', 4, 26, 27]]);
    corners(19);
    bricks(19, [['WFF.', 4, 5, 14], ['WFF', 4, 15, 25], ['..W', 4, 26, 27]]);

    b.step('Brow');
    b.put('3795', WHITE, 26, 1, { level: 22, turn: 1 });
    for (const x of [15, 19, 23]) for (const z of [0, 7]) b.put('3710', WHITE, x, z, { level: 22 });
    plates(22, [['H', 3, 15, 25]]);
    for (const [z, turn] of [[0, 0], [4, 1]] as const) b.put('5651', WHITE, 24, z, { level: 23, turn });
    for (const x of [16, 18, 20, 22]) for (const [z, turn] of [[0, 0], [7, 2]] as const) b.put('37352', WHITE, x, z, { level: 23, turn });
    bricks(23, [['.WF', 4, 16, 23], ['..W', 4, 24, 25]]);
    b.put('88930', WHITE, 16, 1, { level: 26 });
    b.put('88930', WHITE, 16, 5, { level: 26, turn: 2 });
    b.put('3020', WHITE, 16, 3, { level: 26 });
    b.put('3023b', WHITE, 20, 3, { level: 26, turn: 1 });
    b.put('45677', WHITE, 20, 2, { level: 26, turn: 1 });
    for (const x of [20, 22]) for (const z of [1, 6]) b.put('3069b', WHITE, x, z);
    for (const [x, z] of [[16, 3], [18, 3], [24, 2], [24, 4]] as const) {
      b.put('35787', WHITE, x, z);
      b.put('35787', WHITE, x, z, { turn: 2 });
    }

    b.step('Back');
    plates(19, [['WH', 3, 1, 4]]);
    b.put('3710', WHITE, 4, 2, { level: 20, turn: 1 });
    b.put('52031', WHITE, 1, 1, { level: 20, turn: 3 });
    plates(16, [['W', 2, -2, 0]]);
    b.put('3710', WHITE, 0, 2, { level: 17, turn: 1 });
    for (const z of [2, 4]) b.put('24309', WHITE, -2, z, { level: 17, turn: 3 });
    b.put('3023b', WHITE, -3, 3, { level: 16, turn: 1 });
    b.put('45677', WHITE, -6, 2, { level: 16, turn: 3 });

    b.step('Flukes');
    b.put('24309', WHITE, -9, 3, { level: 16, turn: 1 });
    b.put('3003', WHITE, -11, 3, { level: 16 });
    for (const [z, turn] of [[2, 3], [4, 1]] as const) {
      const hinge = b.put('92582', 71, -11, z, { level: 19, turn });
      const arm: Placed = b.join('54657', DARK, fingers, hinge, nth(fingers, 1), { turn: 67.5 });
      const top = b.surface(arm, up);
      b.put('22888', WHITE, -3, z === 2 ? -7 : 0, { on: top, turn: 3 });
    }
  },
} satisfies Design;
