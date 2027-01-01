// The whale of `whale.ts` with another floor: its plates cross from the floor to both walls, so that nothing lies loose
// while the body is built. Only the first steps of `body` differ. `docs/whale.md` compares the two.
import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import {
  facing, isBar, isBarHole, isClip, isStud, nth, type Builder, type Pick, type Placed,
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
const up: Pick = facing(isStud, [0, -1, 0]);
const fingers: Pick = (c) => c.kind === 'fingers';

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

function sea(b: Builder): void {
  b.step('Plinth');
  for (const x of [-4, 12]) {
    b.put('69958', DARK, x, -5, { level: -3 });
    // The pockets: what goes in stands level with the plinth.
    for (const [dx, dz, turn] of [[2, 7, 0], [10, 7, 0], [7, 2, 1], [7, 10, 1]] as const) b.put('3020', 0, x + dx, -5 + dz, { level: -2, turn });
    for (const dx of [2, 10]) for (const z of [-5, 10]) {
      const wet = x + dx === 22 && z === -5;
      b.put(wet ? '3710' : '2431', wet ? 272 : DARK, x + dx, z, { level: -2 });
    }
  }
  for (const z of [-3, 5]) {
    b.put('3020', 4, 11, z, { level: -2, turn: 1 });
    for (const x of [-4, 27]) for (const dz of [0, 2]) b.put('3069b', DARK, x, z + dz, { level: -2, turn: 1 });
  }
  b.step('Deep water');
  for (const [part, color, x, z] of [
    ['3033', GRAY, -4, -1], ['3028', 10, 6, -1], ['3033', WHITE, 18, -1],
    ['3033', WHITE, -3, 5], ['3033', 3, 7, 5], ['3033', 3, 17, 5],
    ['3031', 272, 0, -5], ['3032', WHITE, 4, -5], ['3029', WHITE, 10, -5], ['3031', 272, 22, -5],
  ] as const) b.put(part, color, x, z, { level: -1 });
  b.step('Water');
  const rows: (readonly [z: number, from: number, to: number])[] = [
    [-5, 12, 23], [-4, 4, 24], [-3, 2, 25], [-2, 1, 25], [-1, -2, 26],
    [0, -3, 27], [1, -4, 27], [2, -4, 27], [3, -4, 27], [4, -4, 27], [5, -3, 26], [6, -2, 26], [7, -1, 25],
    [8, 1, 23], [9, 4, 19],
  ];
  const drawn = rows.map(([z, from, to]) => Array.from({ length: 32 }, (_, i) => {
    const x = i - 4;
    return x < from || x > to ? '.' : x >= 2 && x <= 17 && z >= 1 && z <= 6 ? 'H' : 'T';
  }).join(''));
  course(b, 0, drawn, { T: [3, 323, 272, 1], H: [0, 14, 4, 226, 326, 27] }, { x: -4, z: -5, kinds: PLATES, tries: 60 });
}

function jaw(b: Builder): void {
  b.step('Jaw');
  course(b, 3, layer([['W', 2, 16, 19]]), C, { x: FROM });
  b.put('43713', DARK, 20, 2, { level: 3, turn: 1 });
  for (const z of [2, 4]) b.put('3034', WHITE, 16, z, { level: 6 });
  b.put('3022', WHITE, 24, 3, { level: 6 });
  b.step('Tongue and teeth');
  for (const z of [3, 4]) b.put('3710', 29, 19, z);
  for (const x of [19, 21, 23]) for (const z of [2, 5]) b.put('59900', WHITE, x, z);
}

function tail(b: Builder): void {
  b.step('Stalk');
  b.put('43713', DARK, -10, 2, { level: 9, turn: 3 });
  course(b, 12, layer([['W', 2, -6, -5], ['W', 1, -10, -7]]), C, { x: FROM, kinds: PLATES });
  course(b, 13, layer([['W', 1, -11, -7]]), C, { x: FROM });
  b.put('24309', WHITE, -9, 3, { level: 16, turn: 1 });
  b.put('3003', WHITE, -11, 3, { level: 16 });
  b.step('Flukes');
  for (const [z, turn] of [[2, 3], [4, 1]] as const) {
    const hinge = b.put('92582', GRAY, -11, z, { level: 19, turn });
    const arm: Placed = b.join('54657', DARK, fingers, hinge, nth(fingers, 1), { turn: 90 });
    const top = b.surface(arm, up);
    b.put('22888', WHITE, -3, z === 2 ? -7 : 0, { on: top, turn: 3 });
    b.put('2431', GRAY, -1, z === 2 ? -4 : 1, { on: top, turn: 1 });
  }
}

function head(b: Builder): void {
  const bricks = (level: number, runs: readonly Run[]): void => void course(b, level, layer(runs), C, { x: FROM, tries: 200 });
  const plates = (level: number, runs: readonly Run[]): void => void course(b, level, layer(runs), C, { x: FROM, tries: 200, kinds: PLATES });
  b.step('Throat');
  bricks(10, [['W', 3, 17, 21]]);
  b.step('Cheeks');
  bricks(13, [['WWF', 4, 17, 21], ['.F', 4, 19, 19]]);
  b.step('Forehead and eyes');
  sides(0, 1, (z, turn) => {
    const eye = b.put('87087', WHITE, 19, z, { level: 13, turn });
    b.put('98138p0b', WHITE, 0, 0, { on: b.surface(eye, near) });
  });
  bricks(13, [['WWF', 4, 22, 23], ['W...', 4, 24, 24], ['W', 3, 24, 25]]);
  sides(0, 1, (z, turn) => {
    const crease = b.put('11211', WHITE, 19, z, { level: 16, turn });
    b.put('2412b', SILVER, 0, 0, { on: b.surface(crease, near) });
  });
  const front = b.put('30414', WHITE, 25, 1, { level: 16, turn: 1 });
  b.put('11211', WHITE, 25, 5, { level: 16, turn: 1 });
  bricks(16, [['WF', 4, 17, 24], ['.F', 4, 19, 20]]);
  b.step('Chin');
  sides(0, 2, (z, turn) => b.put('76959', WHITE, 22, z, { level: 10, turn }));
  for (const z of [2, 3, 4, 5]) b.put('3665b', WHITE, 24, z, { level: 10, turn: 1 });
  bricks(10, [['..F', 4, 22, 23], ['.W.', 4, 24, 24]]);
  b.step('Forehead');
  bricks(19, [['WWF', 4, 17, 23], ['W...', 4, 24, 24], ['W', 3, 24, 25]]);
  b.step('Snout');
  const face = b.surface(front, near);
  b.put('93604', WHITE, 0, -2, { on: face, turn: 3, level: 0 });
  b.put('93604', WHITE, 3, -2, { on: face, turn: 1, level: 0 });
  b.put('14769', WHITE, 2, -1, { on: face });
  b.step('Brow');
  sides(0, 2, (z, turn) => {
    b.put('35787', WHITE, 24, z, { level: 22, turn: turn ? 0 : 3 });
  });
  plates(22, [['W', 4, 14, 15], ['WH', 4, 16, 20], ['W', 4, 21, 23], ['W', 2, 24, 25]]);
  for (const [z, turn] of [[0, 0], [4, 1]] as const) b.put('5651', WHITE, 23, z, { level: 23, turn });
  for (const x of [15, 17, 19, 21]) sides(0, 1, (z, turn) => b.put('37352', WHITE, x, z, { level: 23, turn }));
  bricks(23, [['.W', 4, 15, 16], ['.F', 4, 17, 20], ['.W', 4, 21, 22], ['..W', 4, 23, 24]]);
  b.step('Crown');
  sides(1, 2, (z, turn) => b.put('88930', WHITE, 15, z, { level: 26, turn }));
  b.put('3020', 28, 15, 3, { level: 26 });
  b.put('3023b', WHITE, 19, 3, { level: 26, turn: 1 });
  b.put('45677', WHITE, 19, 2, { level: 26, turn: 1 });
  sides(1, 1, (z, turn) => b.put('79756', GRAY, 19, z, { level: 26, turn }));
  b.put('3020', WHITE, 23, 2, { level: 26, turn: 1 });
  const hole = b.put('85861', GRAY, 23, 3);
  b.join('64647', WATER, isBar, hole, isBarHole, { flip: true, slide: 4 });
  for (const [x, z] of [[24, 2], [23, 5], [24, 4]] as const) b.put('6141', GRAY, x, z);
  for (const x of [15, 17]) for (const turn of [0, 2]) b.put('35787', WHITE, x, 3, { turn });
}

function body(b: Builder): void {
  const bricks = (level: number, runs: readonly Run[]): void => void course(b, level, layer(runs), C, { x: FROM, tries: 200 });
  const plates = (level: number, runs: readonly Run[]): void => void course(b, level, layer(runs), C, { x: FROM, tries: 200, kinds: PLATES });

  b.step('Floor of the home');
  // In the front half the plates are two wide, so that the outer ones reach from under the floor to under the walls.
  b.put('3035', DARK, 2, 2, { level: 1 });
  for (const [x, z] of [[10, 1], [14, 1], [14, 5]] as const) b.put('3020', DARK, x, z, { level: 1 });
  b.put('3795', WHITE, 10, 3, { level: 1 });
  for (const [x, z] of [[16, 3], [10, 5], [12, 5]] as const) b.put('3022', DARK, x, z, { level: 1 });
  b.step('Floor of the home');
  b.put('3020', DARK, 2, 2, { level: 2, turn: 1 });
  for (const x of [4, 10]) b.put('3795', BROWN, x, 2, { level: 2 });
  // No joint above the one at x 10 in this row: it ties the two halves.
  for (const x of [4, 13]) b.put('3021', BROWN, x, 4, { level: 2 });
  b.put('3795', BROWN, 7, 4, { level: 2 });
  b.put('3021', 14, 16, 2, { level: 2, turn: 1 });
  b.put('3023b', 0, 16, 5, { level: 2 });
  for (const z of [1, 6]) {
    b.step('Foot of a flank');
    if (z === 1) b.put('3666', DARK, 4, z, { level: 1 });
    else for (const x of [4, 7]) b.put('3623', 0, x, z, { level: 1 });
    for (const x of [4, 8, 12]) b.put('3710', WHITE, x, z, { level: 2 });
    b.put('3023b', WHITE, 16, z, { level: 2 });
  }
  // `whale.ts` has these two in the walls. Kept back, they leave every brick above as it is there.
  b.stock.hold('3666', WHITE, 2);

  b.step('Furniture');
  home(b);

  b.step('Belly');
  b.put('43713', DARK, -2, 2, { level: 3, turn: 3 });
  /** Throat grooves: each row of them ends somewhere else. */
  const grooves = (level: number, from: number): void => sides(1, 1, (z, turn) => {
    for (let x = from; x < 18; x += 4) {
      const wall = b.put('30414', WHITE, x, z, { level, turn });
      for (const at of [0, 2]) b.put('2412b', SILVER, at, 0, { on: b.surface(wall, near) });
    }
  });
  grooves(3, 6);
  bricks(3, [['W.', 3, 4, 5]]);
  b.step('Jaw');
  b.assembly('jaw', 'Jaw', () => jaw(b));
  b.step('Belly');
  grooves(6, 14);
  bricks(6, [['W', 3, 2, 3], ['W.', 3, 4, 13], ['W', 2, 0, 1]]);
  b.put('43713', DARK, -6, 2, { level: 6, turn: 3 });
  bricks(7, [['L', 2, 16, 17]]);
  b.step('Deck');
  sides(0, 2, (z) => {
    b.put('3022', WHITE, 8, z, { level: 9 });
    b.put('3020', WHITE, 14, z, { level: 9 });
  });
  plates(9, [['W', 2, -4, 1], ['.W.', 4, 10, 13], ['WH', 3, 2, 7]]);

  b.step('Tail');
  b.assembly('tail', 'Tail', () => tail(b));

  b.step('Flanks');
  sides(0, 2, (z) => {
    for (const x of [8, 12]) b.put('3001', WHITE, x, z, { level: 10 });
  });
  bricks(10, [['W', 2, -4, 1], ['WWL', 3, 2, 7], ['WW.', 4, 16, 16]]);
  b.step('Flippers');
  sides(0, 1, (z, turn) => b.assembly(turn ? 'flipper-left' : 'flipper-right', turn ? 'Left flipper' : 'Right flipper', () => {
    b.step('Flipper');
    const clips = [10, 12].map((x) => b.put('11476', GRAY, x, z, { level: 9, turn }));
    flipper(b, clips[0]!, clips[1]!, turn);
  }));
  b.step('Flanks');
  bricks(13, [['W', 2, -6, 0], ['WFL', 3, 1, 4], ['WL.', 4, 7, 16], ['W..', 4, 10, 10], ['WL', 3, 5, 6]]);
  sides(1, 1, (z, turn) => {
    const hook = b.put('87087', WHITE, 10, z, { level: 13, turn: turn ? 0 : 2 });
    b.put(turn ? '98138p2i' : '98138p2k', WHITE, 0, 0, { on: b.surface(hook, near) });
  });
  bricks(16, [['WF', 3, 1, 4], ['WW.', 4, 6, 16], ['.W.', 4, 5, 5]]);
  bricks(19, [['WL.', 4, 5, 16]]);
  b.step('Head');
  b.assembly('head', 'Head', () => head(b));

  b.step('Back');
  plates(19, [['WH', 3, 1, 4]]);
  b.put('3710', WHITE, 4, 2, { level: 20, turn: 1 });
  b.put('52031', WHITE, 1, 1, { level: 20, turn: 3 });
  plates(16, [['W', 2, -2, 0]]);
  b.put('3710', WHITE, 0, 2, { level: 17, turn: 1 });
  for (const z of [2, 4]) b.put('24309', WHITE, -2, z, { level: 17, turn: 3 });
  b.put('3023b', WHITE, -3, 3, { level: 16, turn: 1 });
  b.put('45677', WHITE, -6, 2, { level: 16, turn: 3 });
  b.step('Rim');
  // Smooth, but for the few studs that hold the island.
  sides(0, 2, (z) => {
    b.put('87079', DARK, 5, z, { level: 22 });
    b.put('3023b', 0, 9, z, { level: 22, turn: 1 });
    b.put('87079', DARK, 10, z, { level: 22 });
  });
}

/** Swept back: each plate sits further to the tail than the one before it. */
function flipper(b: Builder, a: Placed, c: Placed, turn: number): void {
  const [root] = [a, c].map((clip) => b.join('60478', DARK, isBar, clip, isClip, { flip: true, turn: 20 }));
  const top = b.surface(root!, up);
  const out = (from: number, wide: number): number => (turn ? from : 1 - from - wide);
  b.put('3032', GRAY, -3, out(0, 4), { on: top, level: 0 });
  b.put('87079', DARK, 1, out(0, 4), { on: top, level: 1, turn: 1 });
  b.put('3795', GRAY, -1, out(0, 6), { on: top, level: 1, turn: 1 });
  b.put('3034', GRAY, -3, out(0, 8), { on: top, level: 1, turn: 1 });
  b.put('87079', DARK, -1, out(2, 4), { on: top, level: 2, turn: 1 });
  for (const from of [0, 4]) b.put('87079', DARK, -3, out(from, 4), { on: top, level: 2, turn: 1 });
}

/** Whoever once hunted the whale lives in it now. */
function home(b: Builder): void {
  b.put('3020', 226, 4, 4, { level: 3 });
  b.put('3069b', WHITE, 4, 4, { turn: 1 });
  b.put('3069b', DARK, 5, 4, { turn: 1 });
  b.put('35787', 25, 6, 4, { turn: 0 });
  b.put('35787', 3, 6, 4, { turn: 2 });
  b.put('3941', BROWN, 9, 3, { level: 3 });
  b.put('14769p15', 19, 9, 3);
  b.put('92410', 4, 12, 4, { level: 3 });
  b.put('3062b', 1, 12, 5);
  b.put('6141', 57, 12, 5);
  b.put('98138p0a', 84, 14, 4);
}

function waves(b: Builder): void {
  b.step('A wave against the flank');
  sides(-1, 2, (z, turn) => {
    const [out, back] = turn ? [9, 7] : [-3, 0];
    [CLEAR, WATER, CLEAR].forEach((color, i) => b.put('3003', color, 2 * i, z, { level: 1 }));
    b.put('3039', WATER, turn ? 4 : 2, out, { level: 1, turn });
    for (const [x, color] of [[1, CLEAR], [3, WATER]] as const) b.put('3039', color, x, z, { level: 4, turn });
    b.put('54200', CLEAR, 0, back, { level: 4, turn });
    b.put('54200', CLEAR, 5, back, { level: 4, turn });
    b.put('53119', WHITE, 1, back, { level: 7 });
    b.put('54200', WATER, 2, back, { level: 7, turn });
    b.put('54200', CLEAR, 3, back, { level: 7, turn });
    b.put('53119', WHITE, 4, back, { level: 7 });
  });
  b.step('Foam');
  sides(0, 1, (z, turn) => {
    for (const [x, color] of [[8, WATER], [11, CLEAR], [13, WATER], [16, CLEAR]] as const) b.put('54200', color, x, z, { level: 1, turn });
    b.put('6141', CLEAR, 6, z, { level: 1 });
    for (const x of [18, 20, 23]) b.put('7134', CLEAR, x, z, { level: 1, turn });
  });
  for (const z of [1, 5]) b.put('3039', CLEAR, 26, z, { level: 1, turn: 1 });
  b.put('3039', CLEAR, 26, 3, { level: 1, turn: 1 });
  for (const z of [2, 4]) b.put('3039', CLEAR, -4, z, { level: 1, turn: 3 });
  b.step('Calm water');
  for (const [x, z, turn] of [[8, -2, 0], [8, -4, 0], [19, 8, 0], [12, 9, 0], [15, 8, 0], [7, 9, 0]] as const) {
    b.put('2431', 3, x, z, { level: 1, turn });
  }
}

function island(b: Builder, release: () => void): void {
  b.step('Rock');
  course(b, 23, Array.from({ length: 8 }, () => 'SSSSSSSSS'), { S: [DARK, GRAY] }, { x: 5, kinds: PLATES });
  b.step('Grass');
  for (const [part, color, x, z, turn] of [
    ['3035', 2, 4, -1, 0], ['3035', 2, 3, 3, 0], ['3034', 2, 4, 7, 0], ['3710', 27, 11, 3, 1],
    ['3021', BROWN, 12, 0, 0], ['3021', BROWN, 12, 2, 0], ['3021', BROWN, 12, 4, 0], ['3021', BROWN, 12, 6, 0],
  ] as const) b.put(part, color, x, z, { level: 24, turn });
  b.step('Lighthouse');
  b.assembly('tower', 'Lighthouse', () => tower(b, release));
  b.step('Garden');
  b.put('3068b', DARK, 6, -1, { level: 25 });
  for (const [x, z, part, color] of [
    [12, 0, '24866', 5], [14, 0, '24866', 5], [13, 1, '24866', 323], [14, 2, '24866', 5], [10, 0, '32607', 2], [14, 5, '24866', 323],
    [4, 0, '32607', 2], [4, 5, '24866', 5], [9, 7, '32607', 2],
  ] as const) b.put(part, color, x, z);
  b.put('2435', 2, 11, 6, { level: 25 });
  b.step('Keeper');
  person(b, 11, 2, 25, '3626cp79', '87991', 19);
}

function tower(b: Builder, release: () => void): void {
  const foot = 25;
  const slim = ['.XX.', 'XXXX', 'XXXX', '.XX.'];
  b.step('Tower');
  [...'RRRR==RR-RR'].forEach((c, i) => {
    const level = foot + 3 * i;
    if (c === '=' && slim) {
      if (i === 4) for (const z of [2, 5]) b.put('3245c', WHITE, 6, z, { level });
      b.put('3001', WHITE, 5, 3, { level });
      return;
    }
    if (c === '-') {
      for (const z of [2, 5]) b.put('4216', WHITE, 6, z, { level });
      b.put('3001', WHITE, 5, 3, { level });
      return;
    }
    const rows = slim.map((row) => row.replaceAll('X', c));
    if (i === 0) rows[0] = '....';
    if (i === 3 || i === 7) rows[0] = '.YY.';
    course(b, level, rows, { R: 4, Y: 46 }, { x: 5, z: 2 });
    if (i === 0) {
      const post = b.put('11211', 4, 6, 2, { level });
      b.put('87079', 3, 0, 0, { on: b.surface(post, near), turn: 1 });
    }
  });
  release();
  const top = foot + 33;
  b.step('Lantern');
  b.put('11213', BROWN, 4, 1, { level: top });
  for (const level of [top + 1, top + 4]) {
    b.put('3941', 46, 6, 3, { level });
    course(b, level, ['.VV.', 'V..V', 'V..V', '.VV.'], { V: CLEAR }, { x: 5, z: 2 });
  }
  b.put('3031', 0, 5, 2, { level: top + 7 });
  b.put('3262', 322, 6, 3);
  b.put('85984', 4, 6, 2, { turn: 0 });
  b.put('85984', 4, 6, 5, { turn: 2 });
  b.put('85984', 0, 5, 3, { turn: 3 });
  b.put('85984', 0, 8, 3, { turn: 1 });
}

function boat(b: Builder): void {
  b.step('Hull');
  for (const z of [-5, -3]) b.put('4871', BROWN, 18, z, { level: 1, turn: 1 });
  b.put('73832', 84, 16, -5, { level: 4 });
  b.step('Rower');
  for (const z of [-5, -2]) b.put('2431', BROWN, 18, z);
  person(b, 19, -4, 6, '3626cp76', '3833', WHITE, 1);
  b.put('3062b', BROWN, 22, -4);
  b.put('6141', 57, 22, -4);
}

/** Two studs wide. Looks to the front, or turned. */
function person(b: Builder, x: number, z: number, level: number, head: string, hat: string, color: number, turn = 0): void {
  const legs = b.put('73200bp71', 0, x, z, { level, turn });
  const above = (y: number) => ({ ...legs, position: [legs.position[0], legs.position[1] - y, legs.position[2]] as const });
  b.place('76382p9r', 0, above(32));
  b.place(head, 14, above(56));
  b.place(hat, color, above(56));
}

export default {
  title: 'The White Whale Who Came Home',
  description: 'The whale that once sank ships now carries a lighthouse on its back, to bring them home. Its keepers live in its belly: lift the island off to look in.',
  sets: SETS,
  perStep: 8,
  design(b: Builder) {
    const release = b.stock.hold('3031', 0, 1);
    b.step('The sea');
    b.assembly('sea', 'Sea', () => {
      sea(b);
      waves(b);
    });
    b.step('The whale');
    b.assembly('body', 'Whale', () => body(b));
    b.step('The island lifts off: it is the way in to the home in the belly');
    b.assembly('island', 'Island', () => island(b, release));
    b.step('The boat');
    b.assembly('boat', 'Boat', () => boat(b));
  },
} satisfies Design;
