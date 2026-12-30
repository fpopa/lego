import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isStud, isStudHole, nth, type Builder, type Pick } from '../src/design/builder.ts';
import { SETS } from './more-sets.ts';
import { inHand, person } from './people.ts';

const [BLACK, BLUE, GREEN, RED, PINK, WHITE, LIME, BROWN, LIGHT, DARK] = [0, 1, 2, 4, 5, 15, 27, 70, 71, 72];
const [YELLOW, GILT, CREAM, AZURE, SKY, TURQUOISE, NOUGAT, ORANGE, TAN] = [14, 191, 226, 321, 322, 3, 84, 25, 19];
const C: Palette = {
  L: LIME, P: PINK, A: AZURE, O: GILT, R: RED, W: WHITE, K: BLACK, Y: CREAM, B: BROWN, N: NOUGAT, D: DARK, G: LIGHT,
  /** Spots. */
  s: GREEN, p: 29,
  M: CREAM,
  /** Not seen: whatever there is most of. */
  h: [NOUGAT, RED, ORANGE, BLUE, 288, GREEN, YELLOW, AZURE, TAN],
};
const near: Pick = facing(isStud, [0, 0, -1]);
/** Under the bed there is room for seven bricks. */
const BED = 22;
const WIDE = 24;
const DEEP = 16;
const times = (n: number, c: string): string => c.repeat(n);
const rows = (n: number, row: string): string[] => Array(n).fill(row);

/** An eye on the face of a monster. Turn 0 looks out at the front, 2 at the back. */
function eye(b: Builder, x: number, z: number, level: number, skin: number, print: string, turn: 0 | 2): void {
  b.put(print, WHITE, 0, 0, { on: b.surface(b.put('87087', skin, x, z, { level, turn }), nth(near, 0)) });
}

/** Two arms, straight up from `level`, with a fist at the end of each. */
function arms(b: Builder, color: number, left: number, right: number, level: number, back = false): void {
  b.step('It carries the bed with both hands');
  const z = back ? 11 : 3;
  for (let at = level; at < BED - 3; at += 3) for (const x of [left, right]) b.put('3004', color, x, z, { level: at, turn: 1 });
  for (const x of [left, right - 1]) b.put('3003', color, x, back ? 12 : 2, { level: BED - 3 });
  for (const x of [left, right]) b.put('3005', color, x, back ? 11 : 4, { level: BED - 3 });
}

/** Big, green, and first in line. */
function lime(b: Builder): void {
  b.step('A green one');
  const at = { x: 4, z: 3 };
  course(b, 1, rows(4, 'LL..LL'), C, { x: 4, z: 2 });
  for (const x of [4, 5, 8, 9]) b.put('49307', BLACK, x, 2, { level: 4 });
  course(b, 4, ['LYYYYL', 'LLLLLL', 'LLLLLL', 'LLLLLL'], C, at);
  for (const [x, turn] of [[3, 3], [9, 1]] as const) b.put('3660b', LIME, x, 3, { level: 7, turn });
  course(b, 7, ['.YYYY.', '.LLLL.', 'LLLLLL', 'LLLLLL'], C, at);
  course(b, 10, ['WKWKWK', 'LLLLLL', 'LLLLLL', 'LLLLLL'], C, at);
  for (const x of [5, 8]) eye(b, x, 3, 13, CREAM, '98138p07', 0);
  course(b, 13, ['L.LL.L', 'LLLLLL', 'LLLLLL', 'LLLLLL'], C, at);
  b.step('It has horns');
  course(b, 16, rows(4, '..LL..'), C, at);
  for (const z of [3, 5]) for (const [x, turn] of [[4, 3], [8, 1]] as const) b.put('3039', LIME, x, z, { level: 16, turn });
  for (const x of [5, 8]) b.put('59900', RED, x, 4, { level: 19 });
  arms(b, LIME, 3, 10, 10);
}

/** It has one eye, and keeps it on the lamp. */
function pink(b: Builder): void {
  b.step('A pink one');
  const at = { x: 15, z: 3 };
  course(b, 1, rows(4, 'P..P'), C, { x: 16, z: 2 });
  for (const x of [16, 19]) b.put('54200', BROWN, x, 2, { level: 4 });
  course(b, 4, ['PPpP', 'PPPP', 'PPPp', 'PPPP'], C, { x: 16, z: 3 });
  for (const x of [15, 19]) b.put('3003', PINK, x, 3, { level: 7 });
  course(b, 7, ['..pP..', '..PP..', '.PPPP.', '.PPPP.'], C, at);
  course(b, 10, ['.WKKW.', '.PPPP.', '.PPPP.', '.PPPP.'], C, at);
  b.step('It has one eye');
  const lid = b.put('11211', 29, 17, 3, { level: 13 });
  b.put('98138p07', WHITE, 0, 0, { on: b.surface(b.join('15573', WHITE, nth(isStudHole, 2), lid, nth(near, 0)), nth(isStud, 0)) });
  course(b, 13, ['.P..P.', '.PPPP.', '.PPPP.', '.PPPP.'], C, at);
  for (const z of [3, 4, 5]) for (const [x, turn] of [[16, 3], [18, 1]] as const) b.put('11477', PINK, x, z, { level: 16, turn });
  arms(b, PINK, 15, 20, 10);
}

/** The smallest, behind the others. */
function azure(b: Builder): void {
  b.step('A blue one, which hides behind the green one');
  const at = { x: 11, z: 7 };
  for (const level of [1, 4, 7]) course(b, level, rows(2, '.AAA'), C, at);
  course(b, 10, ['AAAA', '.AAA'], C, at);
  for (const x of [12, 13, 14]) eye(b, x, 7, 13, AZURE, '98138p2j', 0);
  course(b, 13, ['....', '.AAA'], C, at);
  for (const x of [12, 13, 14]) b.put('37352', AZURE, x, 7, { level: 16, turn: 1 });
}

/** Its turn was in the first half of the night. */
function gilt(b: Builder): void {
  b.step('At the back, one that has fallen asleep');
  const at = { x: 3, z: 9 };
  course(b, 1, rows(4, '.OO..OO.'), C, { x: 3, z: 10 });
  for (const x of [4, 5, 8, 9]) b.put('54200', BROWN, x, 13, { level: 4, turn: 2 });
  course(b, 4, rows(4, '.OOOOOO.'), C, at);
  course(b, 7, ['.OOOOOO.', '.OOOOOO.', 'OOOOOOOO', 'OOOKKOOO'], C, at);
  for (const x of [5, 8]) eye(b, x, 12, 10, CREAM, '98138p0c', 2);
  course(b, 10, ['.OOOOOO.', '.OOOOOO.', '.OOOOOO.', '.O.OO.O.'], C, at);
  b.step('It wears a nightcap');
  course(b, 13, rows(4, '...OO...'), C, at);
  for (const z of [9, 11]) for (const [x, turn] of [[4, 3], [8, 1]] as const) b.put('3039', GILT, x, z, { level: 13, turn });
  b.put('3942c', BLUE, 6, 10, { level: 16 });
  arms(b, GILT, 3, 10, 10, true);
}

/** All teeth, and none of it helps. */
function red(b: Builder): void {
  b.step('And a red one that is all teeth');
  const at = { x: 13, z: 9 };
  course(b, 1, rows(4, 'RRR..RRR'), C, { x: 13, z: 10 });
  for (const x of [13, 15, 18, 20]) b.put('6141', YELLOW, x, 13, { level: 4 });
  course(b, 4, [...rows(3, 'RRRRRRRR'), 'WKWKWKWK'], C, at);
  course(b, 7, [...rows(3, 'RRRRRRRR'), 'KWKWKWKW'], C, at);
  for (const x of [15, 18]) eye(b, x, 12, 10, WHITE, '98138p0b', 2);
  course(b, 10, ['RRRRRRRR', 'RRRRRRRR', '.RRRRRR.', '.R.RR.R.'], C, at);
  for (const x of [14, 19]) b.put('59900', WHITE, x, 12, { level: 13 });
  for (const x of [15, 17]) b.put('30165', RED, x, 11, { level: 13, turn: 2 });
  arms(b, RED, 13, 20, 10, true);
}

/** Gray boards around a rug of two large plates. Tiles cross every joint, and leave studs only under the bed. */
function floor(b: Builder): void {
  const lay = (part: string, color: number, x: number, z: number, turn = 0, level = 0): void => { b.put(part, color, x, z, { level, turn }); };
  b.step('The floor');
  for (const z of [0, 2]) lay('3020', LIGHT, 0, z);
  lay('3029', DARK, 4, 0);
  lay('3035', DARK, 16, 0);
  for (const z of [4, 8]) lay('3032', LIGHT, 0, z);
  for (const x of [6, 12]) lay('3036', 28, x, 4, 1);
  b.step('Boards');
  for (const z of [0, 4]) lay('87079', DARK, 0, z, 1, 1);
  for (const x of [2, 6, 10, 20]) lay('87079', DARK, x, 0, 0, 1);
  for (const z of [0, 1]) lay('3069b', DARK, 15, z, 0, 1);
  for (const z of [2, 6]) lay('2431', DARK, 2, z, 1, 1);
  for (const x of [10, 14]) lay('2431', DARK, x, 3, 1, 1);
  lay('6636', LIGHT, 3, 2, 1, 1);
  b.step('The floor goes on');
  lay('3035', DARK, 18, 4, 1);
  lay('3034', LIGHT, 22, 4, 1);
  for (const z of [2, 6]) { lay('87079', DARK, 22, z, 1, 1); lay('2431', DARK, 21, z, 1, 1); }
  lay('6636', LIGHT, 20, 2, 1, 1);
  b.step('The floor at the back');
  for (const z of [12, 14]) lay('3034', LIGHT, 0, z);
  for (const x of [8, 16]) lay('3035', DARK, x, 12);
  for (const z of [8, 12]) lay('87079', DARK, 0, z, 1, 1);
  lay('87079', DARK, 22, 10, 1, 1);
  for (const x of [2, 21]) lay('2431', DARK, x, 10, 1, 1);
  lay('6636', LIGHT, 3, 8, 1, 1);
  for (const x of [2, 6, 10, 14, 18]) lay('87079', DARK, x, 14, 0, 1);
  for (const z of [14, 15]) lay('3069b', DARK, 22, z, 0, 1);
  b.step('Two slippers, and half a supper');
  for (const x of [14, 17]) {
    lay('3023b', BROWN, x, 0, 1, 1);
    lay('54200', SKY, x, 0, 0, 2);
  }
  for (const z of [0, 1]) lay('3069b', DARK, 18, z, 0, 1);
  lay('98138p0a', NOUGAT, 11, 2, 0, 1);
}

function lamp(b: Builder): void {
  b.step('A light, so that they are not so afraid');
  b.put('4032a', GREEN, 12, 3, { level: 1 });
  b.put('3941', WHITE, 12, 3);
  b.put('3941', 46, 12, 3);
  b.put('30367c', WHITE, 12, 3);
}

/** In the headboard, from the pillow up. A dot is the place of a star, which is seen from outside. */
const MOON = ['NNNMMNNN', 'NNMMN.NN', 'NNMMNNNN', 'N.NMMNNN'];

/** Where the hands are, along the bed. */
const FRONT = '.LL....LL....PP..PP.';
const BACK = '.OO....OO..RR....RR.';

function bed(b: Builder): void {
  // Hollow in the middle, where the horns and the nightcap need the room. Under the mattress long plates cross every joint.
  const hidden: Palette = { h: [NOUGAT, RED, AZURE, BLUE] };
  const edge = (hands: string, back: boolean, title: string): void => {
    b.step(title);
    const [outer, inner, low] = back ? [13, 12, 12] : [2, 3, 2];
    for (const { index, 0: run } of hands.matchAll(/LL|PP|OO|RR|\.{2,}/g)) {
      const x = 2 + index;
      if (run.length === 4) {
        b.put('3010', BROWN, x, outer, { level: BED });
        b.put('3010', NOUGAT, x, inner, { level: BED });
      } else b.put('3003', run[0] === '.' ? BROWN : (C[run[0]!] as number), x, low, { level: BED });
      if (run[0] !== '.') {
        // The outer hands are tied to the ends of the frame.
        if (x === 3 || x === 19) b.put('3023b', AZURE, x === 3 ? 3 : 20, back ? 11 : 3, { level: BED + 3, turn: 1 });
        else b.put('3023b', AZURE, x, inner, { level: BED + 3 });
      } else if (run.length === 2) {
        for (const i of [0, 1]) b.put('3023b', BLACK, x + i, low, { level: BED + 3, turn: 1 });
      } else b.put('3020', BLACK, x, low, { level: BED + 3 });
    }
    // The first bricks of the mattress cross the joints, and carry half of the bottom.
    for (const x of [4, 12]) b.put('3035', GREEN, x, back ? 8 : 4, { level: BED + 3 });
    for (const [part, x] of [['3001', 3], ['2456', 7], ['2456', 13], ['3003', 19]] as const) b.put(part, WHITE, x, back ? 11 : 3, { level: BED + 4 });
  };
  for (const [title, outer, inner] of [['The frame, at the head', 2, 3], ['The frame, at the foot', 21, 20]] as const) {
    b.step(title);
    for (const [part, z] of [['3004', 2], ['3010', 4], ['3010', 8], ['3004', 12]] as const) b.put(part, BROWN, outer, z, { level: BED, turn: 1 });
    course(b, BED, rows(8, 'h'), hidden, { x: inner, z: 4 });
    b.put('3020', BLACK, Math.min(outer, inner), 5, { level: BED + 3, turn: 1 });
    b.put('3022', BLACK, Math.min(outer, inner), 9, { level: BED + 3 });
    for (const z of [2, 11]) b.put('3623', BLACK, outer, z, { level: BED + 3, turn: 1 });
  }
  edge(FRONT, false, 'Four hands that hold it');
  edge(BACK, true, 'Four more hands');
  b.step('Claws');
  for (const [hands, z] of [[FRONT, 2], [BACK, 13]] as const) {
    [...hands].forEach((c, i) => {
      if (c === 'L' || c === 'P') b.put('49307', BLACK, 2 + i, z, { level: BED + 3 });
      if (c === 'O' || c === 'R') b.put('54200', c === 'O' ? BROWN : RED, 2 + i, z, { level: BED + 3, turn: 2 });
    });
  }
  b.step('A dark blue edge');
  for (const [x, z] of [[5, 2], [11, 2], [5, 13], [15, 13]] as const) b.put('2431', 272, x, z, { level: BED + 4 });
  for (const [x, z] of [[17, 2], [11, 13]] as const) b.put('3069b', 272, x, z, { level: BED + 4 });
  b.step('The mattress');
  const top = BED + 4;
  course(b, top, rows(6, times(18, 'W')), C, { x: 3, z: 5 });
  b.step('Head and foot, with a moon and two stars');
  // The panel lies one stud deeper than the posts, outside.
  for (let i = 0; i < 4; i++) {
    course(b, top + 3 * i, ['BB', 'BB', ...[...MOON[i]!].map((c) => `.${c}`), 'BB', 'BB'], C, { x: 1, z: 2 });
    const star = MOON[i]!.indexOf('.');
    if (star >= 0) b.put('98138p2k', WHITE, 0, 0, { on: b.surface(b.put('87087', WHITE, 2, 4 + star, { level: top + 3 * i, turn: 3 }), nth(near, 0)) });
    if (i < 2) course(b, top + 3 * i, ['BB', 'BB', ...rows(8, 'N.'), 'BB', 'BB'], C, { x: 21, z: 2 });
  }
  course(b, top + 12, rows(12, 'BB'), C, { x: 1, z: 2, kinds: [{ part: '3002', long: 3, deep: 2 }] });
  course(b, top + 15, rows(8, 'NN'), C, { x: 1, z: 4 });
  for (const [z, turn] of [[2, 0], [12, 2]] as const) b.put('3039', BROWN, 1, z, { level: top + 15, turn });
  for (const z of [4, 6, 8, 10]) b.put('3068b', 28, 1, z, { level: top + 18 });
  for (const z of [2, 6, 10]) b.put('87079', 28, 21, z, { level: top + 6, turn: 1 });
  const low = top + 3;
  b.step('A thick pillow');
  course(b, low, rows(8, 'WWW'), C, { x: 3, z: 4, kinds: PLATES });
  for (const z of [4, 8]) b.put('93604', WHITE, 3, z, { level: low + 1, turn: 1 });
  b.step('The sheet');
  for (const z of [3, 12]) for (const x of [3, 5, 7]) b.put('3069b', LIGHT, x, z, { level: low });
  for (const z of [4, 5, 6, 9, 10, 11]) b.put('3069b', LIGHT, 6, z, { level: low });
  b.put('3069b', LIGHT, 7, 7, { level: low, turn: 1 });
  for (const z of [4, 8]) b.put('2431', LIGHT, 8, z, { level: low, turn: 1 });
  b.step('Somebody has come up here to hide');
  for (const x of [14, 15]) b.put('3023b', ORANGE, x, 7, { level: low, turn: 1 });
  for (const x of [14, 15]) b.put('98138p07', WHITE, x, 7, { level: low + 1 });
  b.step('Somebody who has always wanted to see a monster');
  const body = person(b, { x: 6, z: 7, level: low, turn: 1 }, {
    legs: ['41879a', LIGHT], torso: ['76382', WHITE, { part: '973c27h01pr0068', look: 'black stripes on the shirt' }], face: '3626cp8b', hat: ['87991', TAN], look: 45,
  });
  inHand(b, body, 1, '30162', LIGHT, [-6, 0, -0.5], 'z', 0);
  b.step('The quilt goes on');
  b.assembly('quilt', 'The quilt', () => quilt(b, low));
}

/** It comes off in one piece. */
function quilt(b: Builder, low: number): void {
  b.step('The quilt');
  for (const [z, turn] of [[3, 0], [11, 2]] as const) {
    let x = 9;
    for (const c of 'WSWSBWSWSB') {
      if (c === 'B') { b.put('3039', BLUE, x, z, { level: low, turn }); x += 2; } else { b.put('3040b', c === 'W' ? WHITE : SKY, x, z, { level: low, turn }); x += 1; }
    }
  }
  course(b, low, Array.from({ length: 6 }, (_, z) => (z > 0 && z < 5 ? 'WWWW......WW' : times(12, 'W'))), C, { x: 9, z: 5 });
  course(b, low + 3, rows(8, times(12, 'q')), { q: [WHITE, SKY, BLUE] }, { x: 9, z: 4, kinds: PLATES, tries: 100 });
  b.step('It is round, with somebody under it');
  for (const z of [4, 11]) for (const x of [9, 13, 17]) b.put('2431', TURQUOISE, x, z, { level: low + 4 });
  for (let i = 0; i < 4; i++) for (const [z, turn] of [[5, 3], [8, 1]] as const) b.put('6215', WHITE, 9 + 2 * i, z, { level: low + 4, turn });
  for (const x of [17, 19]) for (const [z, turn] of [[5, 0], [8, 2]] as const) b.put('24309', WHITE, x, z, { level: low + 4, turn });
  for (const x of [9, 10]) b.put('2431', TURQUOISE, x, 6, { level: low + 7, turn: 1 });
  for (let x = 11; x < 17; x++) b.put('93273', SKY, x, 6, { level: low + 7 });
}

export default {
  title: 'Afraid of the Dark',
  description: 'There are monsters under the bed. They keep a light on, because of what is up there.',
  sets: SETS,
  perStep: 8,
  design(b: Builder) {
    floor(b);
    lamp(b);
    lime(b);
    azure(b);
    pink(b);
    gilt(b);
    red(b);
    b.step('The bed goes on');
    b.assembly('bed', 'The bed', () => bed(b));
  },
} satisfies Design;
