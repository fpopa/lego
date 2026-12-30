import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import {
  facing, isStud, type Builder, type Pick,
} from '../src/design/builder.ts';
import { SETS } from './sets.ts';

const WHITE = 15;
const GRAY = 71;
const DARK = 72;
const SILVER = 179;
const BROWN = 70;
const WATER = 43;
const CLEAR = 47;
const C: Palette = {
  W: WHITE, G: GRAY, D: [DARK, 0], B: BROWN,
  /** The walls of the home. */
  L: 191,
  /** Hidden inside. */
  F: [27, 321, 84, 5, 4], H: [0, 14, 4, 27, 226, 30, 326],
};
const near: Pick = facing(isStud, [0, 0, -1]);

// The whale looks to +x and is 8 wide at most, z 0 to 7. Levels are in plates; the sea's studs end at level 1.
const FROM = -16;
const LONG = 48;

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
/** Both flanks alike: `z` is the row nearest the viewer of a part that is `deep` rows deep. */
const sides = (row: number, deep: number, put: (z: number, turn: number) => void): void => {
  put(row, 0);
  put(8 - row - deep, 2);
};


const bricks = (b: Builder, level: number, runs: readonly Run[]): void => void course(b, level, layer(runs), C, { x: FROM, tries: 200 });
const plates = (b: Builder, level: number, runs: readonly Run[]): void => void course(b, level, layer(runs), C, { x: FROM, tries: 200, kinds: PLATES });

/** Stands in for the sea while the shape is worked out. */
function draftSea(b: Builder): void {
  b.step('Sea');
  for (let x = -10; x < 26; x += 6) for (const z of [-4, 2, 6]) b.put('3032', z === 2 ? 3 : 1, x, z, { level: 0 });
  for (let x = -10; x < 26; x += 6) for (const z of [0, 1, 10, 11]) b.put('3666', 1, x, z, { level: 0 });
}

function head(b: Builder): void {
  b.step('Jaw');
  plates(b, 1, [['W', 4, 15, 18], ['W', 2, 19, 24]]);
  bricks(b, 2, [['WW', 4, 15, 18]]);
  for (const z of [3, 4]) b.put('3710', 29, 20, z);
  for (const x of [20, 22, 24]) for (const z of [2, 5]) b.put('59900', WHITE, x, z);
  /** The front corners are curved bricks on their side: two high, so their studs are five plates apart. */
  const nose: Run[] = [['.W', 4, 24, 25]];
  b.step('Head');
  sides(0, 1, (z, turn) => {
    for (const level of [5, 9, 10]) b.put('3023b', WHITE, 23, z, { level });
    for (const level of [6, 11]) {
      b.put('3005', WHITE, 23, z, { level });
      const post = b.put('87087', WHITE, 24, z, { level, turn: 1 });
      b.put('37352', WHITE, 0, -1, { on: b.surface(post, near), level: 0, turn: turn ? 1 : 3 });
    }
  });
  bricks(b, 5, [['WWF', 4, 15, 22], ['.WF', 4, 23, 23], ...nose]);
  sides(0, 1, (z, turn) => {
    const eye = b.put('4070', WHITE, 20, z, { level: 8, turn });
    b.put('98138p0b', WHITE, 0, 0, { on: b.surface(eye, near) });
  });
  sides(0, 2, (z) => b.put('3003', WHITE, 21, z, { level: 8 }));
  bricks(b, 8, [['WWF', 4, 15, 19], ['.WF', 4, 20, 20], ['..F', 4, 21, 22], ['.WF', 4, 23, 23], ...nose]);
  const front = b.put('30414', WHITE, 25, 2, { level: 11, turn: 1 });
  sides(0, 1, (z, turn) => {
    const lid = b.put('87087', WHITE, 20, z, { level: 11, turn });
    b.put('25892', WHITE, 0, 0, { on: b.surface(lid, near), turn: 3 });
  });
  bricks(b, 11, [['WWF', 4, 15, 19], ['.WF', 4, 20, 20], ['WWF', 4, 21, 22], ['.WF', 4, 23, 23], ['.W', 4, 24, 24], ['.W..', 4, 25, 25]]);
  b.step('Face');
  const face = b.surface(front, near);
  b.put('93604', WHITE, -1, -3, { on: face, turn: 3, level: 0 });
  b.put('93604', WHITE, 2, -3, { on: face, turn: 1, level: 0 });
  for (const x of [1, 2]) b.put('3069b', WHITE, x, -2, { on: face, turn: 1 });
  b.step('Brow');
  for (const [z, turn] of [[0, 0], [4, 1]] as const) b.put('5651', WHITE, 23, z, { level: 14, turn });
  for (const x of [19, 21]) sides(0, 1, (z, turn) => b.put('37352', WHITE, x, z, { level: 14, turn }));
  for (const x of [15, 17]) sides(0, 3, (z, turn) => b.put('6215', WHITE, x, z, { level: 14, turn: turn ? 1 : 3 }));
  bricks(b, 14, [['...W', 4, 15, 18], ['.W', 4, 19, 19], ['...F', 4, 22, 23]]);
  sides(1, 1, (z) => {
    b.put('86996', WHITE, 20, z, { level: 14 });
    b.put('6141', GRAY, 20, z, { level: 16 });
  });
  b.step('Forehead');
  b.put('44375b', WHITE, 22, 3, { level: 17 });
  b.put('52031', WHITE, 16, 1, { level: 17, turn: 1 });
}

function back(b: Builder): void {
  b.step('Middle');
  plates(b, 1, [['WH', 4, 5, 14], ['.W', 4, 3, 4], ['W', 2, -2, 2]]);
  b.step('Hull');
  /** The back end is as round as the front. */
  const stern: Run[] = [['WLLL', 4, 5, 5], ['..FF', 4, 3, 4], ['..WW', 4, 2, 2]];
  for (const level of [2, 5]) {
    b.put('87620', WHITE, 3, 0, { level, turn: 3 });
    b.put('87620', WHITE, 3, 6, { level, turn: 2 });
    bricks(b, level, [['W...', 4, 6, 14], ...stern, ...(level === 2 ? [['W', 2, 0, 1] as Run] : [])]);
  }
  for (const [z, turn] of [[0, 3], [4, 2]] as const) b.put('5651', WHITE, 2, z, { level: 8, turn });
  bricks(b, 8, [['W...', 4, 6, 14], ['..F', 4, 4, 5]]);
  b.step('Back');
  plates(b, 5, [['W', 2, 1, 1]]);
  for (const z of [2, 4]) {
    b.put('24309', WHITE, -1, z, { level: 5, turn: 3 });
    b.put('3039', WHITE, -2, z, { level: 2, turn: 3 });
  }
  b.step('Fins');
  sides(-4, 4, (z, turn) => {
    b.put('3031', 3, 9, z, { level: 1 });
    b.put('45677', WHITE, 9, z, { level: 2, turn });
  });
}

function lid(b: Builder): void {
  b.step('Where the island goes');
  for (const [x, z] of [[3, 0], [7, 0], [11, 0], [3, 4], [7, 4], [11, 4]] as const) b.put('3031', 2, x, z, { level: 11 });
}

function flukes(b: Builder): void {
  b.step('Stalk');
  plates(b, 1, [['W', 2, -8, -4]]);
  bricks(b, 2, [['W', 2, -8, -6]]);
  for (const z of [2, 4]) b.put('3039', WHITE, -5, z, { level: 2, turn: 1 });
  plates(b, 5, [['W', 2, -8, -5]]);
  for (const z of [2, 4]) b.put('24309', WHITE, -7, z, { level: 6, turn: 1 });
  plates(b, 6, [['W', 2, -9, -7]]);
  plates(b, 7, [['W', 4, -9, -8]]);
  b.step('Flukes');
  plates(b, 8, [['W', 1, -9, -8]]);
  for (const x of [-9, -8]) b.put('3069b', WHITE, x, 3, { turn: 1 });
  for (const [z, tip, root] of [[-5, 0, 6], [5, 6, 0]] as const) {
    b.put('22888', WHITE, -10, z, { level: 8, turn: 1 });
    b.put('88930', WHITE, -8, z + 2, { level: 9, turn: 1 });
    b.put('35787', WHITE, -10, z + tip, { turn: tip ? 0 : 3 });
    b.put('35787', WHITE, -10, z + root, { turn: root ? 0 : 3 });
    for (const turn of [0, 2]) b.put('35787', WHITE, -10, z + (tip ? 4 : 2), { turn });
    b.put('14769', WHITE, -10, z + (tip ? 2 : 4));
  }
}

export default {
  title: 'The whale, low in the water: a shape',
  description: 'Body, face and flukes only, on a stand-in for the sea. Not a build: see docs/whale.md.',
  sets: SETS,
  design(b: Builder) {
    draftSea(b);
    head(b);
    back(b);
    flukes(b);
    lid(b);
  },
} satisfies Design;
