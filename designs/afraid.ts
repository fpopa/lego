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
  s: GREEN, p: 29, S: SKY,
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

/** An eye on the face of a monster. Turn 0 looks out at the front, 2 at the back; `roll` turns the pupil. */
function eye(b: Builder, x: number, z: number, level: number, skin: number, print: string, turn: 0 | 2, roll = 0): void {
  b.join(print, WHITE, nth(isStudHole, 0), b.put('87087', skin, x, z, { level, turn }), nth(near, 0), { turn: roll });
}

/** A thin arm: bricks of 1 x 2 on top of each other, each time in the next color. */
function thin(b: Builder, colors: readonly number[], x: number, z: number, level: number): void {
  colors.forEach((color, i) => b.put('3004', color, x, z, { level: level + 3 * i, turn: 1 }));
}

/** Round as an egg, and first in line. */
function lime(b: Builder): void {
  b.step('A round green one');
  b.put('3034', LIGHT, 4, 4, { level: 0, turn: 1 });
  course(b, 1, rows(6, 'LL..LL'), C, { x: 4, z: 2 });
  for (const x of [4, 5, 8, 9]) b.put('49307', BLACK, x, 2, { level: 4 });
  for (const z of [3, 5]) for (const [x, turn] of [[3, 3], [9, 1]] as const) b.put('3660b', LIME, x, z, { level: 4, turn });
  course(b, 4, ['.YYYY.', '.LLLL.', '.LLLL.', '.LLLL.', 'LLLLLL'], C, { x: 4, z: 3 });
  b.step('It has spots, and a short tail');
  const at = { x: 3, z: 3 };
  b.put('3010', LIME, 1, 7, { level: 7 });
  course(b, 7, ['LLYYYYLL', 'sLLLLLLs', 'sLLLLLLL', 'LLLLLLLs', '..LLLLL.'], C, at);
  b.put('85984', LIME, 1, 7, { level: 10, turn: 3 });
  course(b, 10, ['LWKWKWKL', 'LLLLLLLs', 'LLLLLLLs', 'sLLLLLLL', '.LLLLLL.'], C, at);
  b.step('Two eyes, and round shoulders');
  for (const x of [5, 8]) eye(b, x, 3, 13, WHITE, '98138p07', 0);
  for (const [x, turn] of [[3, 3], [9, 1]] as const) b.put('3039', LIME, x, 3, { level: 13, turn });
  course(b, 13, ['...LL...', '..LLLL..', 'LLLLLLLL', 'LLLLLLLL'], C, at);
  b.step('It carries the bed with thick arms, bent at the elbow');
  course(b, 16, ['..LLLL..', '..LLLL..', 'LLLLLLLL', 'LLLLLLLL'], C, at);
  for (const x of [3, 9]) {
    b.put('3001', LIME, x, 2, { level: 19, turn: 1 });
    b.put('3004', LIME, x, 6, { level: 19 });
  }
  b.step('Horns');
  for (const [x, z] of [[5, 5], [7, 5], [6, 3]] as const) b.put('3068b', LIME, x, z, { level: 19 });
  for (const x of [5, 8]) { b.put('59900', RED, x, 4, { level: 19 }); b.put('6141', LIME, x, 3, { level: 19 }); }
}

/** All legs and arms. Its one eye looks up. */
function pink(b: Builder): void {
  b.step('A tall thin one, in striped stockings');
  for (const x of [16, 18]) {
    b.put('3010', PINK, x, 2, { level: 1, turn: 1 });
    b.put('54200', BROWN, x, 2, { level: 4 });
    thin(b, [29, PINK], x, 3, 4);
  }
  b.put('3001', PINK, 15, 3, { level: 10 });
  const at = { x: 16, z: 3 };
  b.put('3010', PINK, 16, 4, { level: 13 });
  course(b, 13, ['PKP'], C, at);
  b.step('Its one eye looks up');
  eye(b, 17, 3, 16, WHITE, '98138p07', 0, 180);
  course(b, 16, ['W.W', 'PPP'], C, at);
  b.step('It carries the bed with long thin arms');
  thin(b, [29, PINK], 15, 3, 13);
  thin(b, [29], 19, 3, 16);
  for (const x of [15, 19]) {
    b.put('3003', PINK, x, 2, { level: 19 });
    b.put('3005', PINK, x, 4, { level: 19 });
  }
  for (const x of [17, 18]) b.put('11477', PINK, x, 3, { level: 19 });
  b.put('54200', PINK, 16, 4, { level: 19, turn: 2 });
}

/** The smallest. It does not carry: it keeps the lamp. */
function azure(b: Builder): void {
  b.step('A small blue one, which keeps the lamp');
  const at = { x: 11, z: 3 };
  course(b, 1, rows(4, 'AAAA'), C, at);
  for (const x of [11, 14]) b.put('3010', AZURE, x, 1, { level: 4, turn: 1 });
  course(b, 4, ['.SS.', '.AA.', 'AAAA', 'AAAA'], C, at);
  course(b, 7, rows(4, 'AAAA'), C, at);
  b.step('It has three eyes');
  for (const x of [11, 14]) eye(b, x, 3, 10, AZURE, '98138p2j', 0);
  course(b, 10, ['.KK.', 'AAAA', 'AAAA', 'AAAA'], C, at);
  const stalk = b.put('15573', 323, 12, 3, { level: 13 });
  const third = b.join('87087', AZURE, isStudHole, stalk, nth(isStud, 0));
  b.join('98138p2j', WHITE, nth(isStudHole, 0), third, nth(near, 0));
  for (const x of [11, 14]) for (const z of [3, 5]) b.put('37352', AZURE, x, z, { level: 13, turn: 1 });
  for (const x of [12, 13]) b.put('37352', 323, x, 5, { level: 13, turn: 1 });
}

/** A pear, asleep. Its turn was in the first half of the night. */
function gilt(b: Builder): void {
  b.step('At the back, one that has fallen asleep');
  const at = { x: 3, z: 9 };
  course(b, 1, rows(4, 'OO..OO'), C, { x: 4, z: 10 });
  for (const x of [4, 5, 8, 9]) b.put('54200', BROWN, x, 13, { level: 4, turn: 2 });
  for (const level of [4, 7]) for (const x of [3, 10]) b.put('30136', 484, x, level === 4 ? 10 : 9, { level, turn: 1 });
  course(b, 4, ['OOOOOOOO', '.OOOOOO.', '.OOOOOO.', 'OOYYYYOO'], C, at);
  // First the brick that the lower log at the right hangs from: with the rest in place and a red foot on the floor, the log finds no way in.
  for (const [part, color, x, z] of [['3003', GILT, 9, 11], ['2456', GILT, 4, 9], ['3003', GILT, 3, 11], ['3010', GILT, 5, 11], ['3010', CREAM, 5, 12]] as const) b.put(part, color, x, z, { level: 7 });
  b.step('Its mouth is open');
  for (const [x, turn] of [[3, 3], [9, 1]] as const) b.put('3039', GILT, x, 9, { level: 10, turn });
  course(b, 10, ['..OOOO..', '..OOOO..', 'OOOOOOOO', 'OOOKKOOO'], C, at);
  for (const x of [5, 8]) eye(b, x, 12, 13, CREAM, '98138p0c', 2);
  course(b, 13, ['.OOOO.', '.OOOO.', '.OOOO.', '..OO..'], C, { x: 4, z: 9 });
  b.step('It wears a nightcap, and still holds on');
  b.put('3942c', BLUE, 6, 10, { level: 16 });
  for (const x of [5, 8]) b.put('93273', SKY, x, 9, { level: 16 });
  for (const x of [6, 7]) b.put('54200', SKY, x, 12, { level: 16, turn: 2 });
  for (const x of [3, 10]) {
    thin(b, [GILT, GILT], x, 11, 13);
    b.put('3003', GILT, x === 3 ? 3 : 9, 12, { level: 19 });
    b.put('3005', GILT, x, 11, { level: 19 });
  }
}

/** Low and wide, all teeth, and none of it helps. */
function red(b: Builder): void {
  b.step('And a low red one that is all teeth');
  const at = { x: 12, z: 9 };
  // One brick of this layer, at the right, came with the floor.
  for (const [part, x, z, turn] of [['3009', 12, 10, 0], ['3002', 18, 10, 1], ['2456', 12, 11, 0], ['3004', 13, 13, 0], ['3004', 19, 13, 0]] as const) b.put(part, RED, x, z, { level: 1, turn });
  for (const x of [13, 14, 19, 20]) b.put('6141', YELLOW, x, 13, { level: 4 });
  course(b, 4, [...rows(2, 'RRRRRRRRRR'), 'KRRRRRRRRW', 'WKWKWKWKWK'], C, at);
  course(b, 7, [...rows(2, 'RRRRRRRRRR'), 'WRRRRRRRRK', 'KWKWKWKWKW'], C, at);
  b.step('Two sleepy eyes, and spikes down its back');
  for (const x of [15, 18]) eye(b, x, 12, 10, WHITE, '98138p0b', 2);
  for (const z of [9, 11]) for (const [x, turn] of [[12, 3], [20, 1]] as const) b.put('3039', RED, x, z, { level: 10, turn });
  course(b, 10, ['RRRRRR', 'RRRRRR', 'RRRRRR', 'R.RR.R'], C, { x: 14, z: 9 });
  for (const x of [15, 17]) {
    const brow = b.put('30165', RED, x, 11, { level: 13, turn: 2 });
    b.put('85984', RED, 0, 0, { on: b.surface(brow, nth(isStud, 0)), turn: 2 });
  }
  for (const [x, z] of [[13, 9], [13, 10], [20, 9], [20, 10], [15, 10], [16, 10], [17, 10], [18, 10]] as const) b.put('59900', WHITE, x, z, { level: 13 });
  b.step('Its arms are longer than it is');
  for (const x of [14, 19]) {
    thin(b, [RED, RED], x, 11, 13);
    b.put('3003', RED, x === 14 ? 13 : 19, 12, { level: 19 });
    b.put('3005', RED, x, 11, { level: 19 });
  }
}

/** Steps whose pieces go on along a line, rather than layer by layer. */
const AT_THE_BACK = 'The floor at the back';
const RIGHT_EDGE = 'The right edge, and a red foot that holds it';
const FOOT_END = 'The frame, at the foot, and a fourth hand';

/**
 * Gray boards around a rug of two large plates. Tiles cross every joint, and leave studs only under the bed.
 * It grows from the front to the back, and then to both sides, so that no part of it lies loose for long.
 */
function floor(b: Builder): void {
  const lay = (part: string, color: number, x: number, z: number, turn = 0, level = 0): void => { b.put(part, color, x, z, { level, turn }); };
  b.step('The floor');
  lay('3020', DARK, 0, 0);
  lay('3022', DARK, 0, 2);
  lay('3029', DARK, 4, 0);
  lay('3035', DARK, 16, 0);
  b.step('Boards');
  lay('87079', DARK, 0, 0, 1, 1);
  for (const x of [2, 6]) lay('87079', DARK, x, 0, 0, 1);
  lay('2431', DARK, 10, 0, 0, 1);
  for (const [x, z] of [[10, 1], [14, 0]] as const) lay('3070b', DARK, x, z, 0, 1);
  for (const z of [0, 1]) lay('3069b', DARK, 15, z, 0, 1);
  lay('3069b', DARK, 18, 0, 1, 1);
  for (const z of [0, 2]) lay('87079', DARK, 20, z, 0, 1);
  lay('3070b', DARK, 10, 3, 0, 1);
  b.step('A rug');
  for (const x of [6, 12]) lay('3036', 28, x, 4, 1);
  lay('87079', DARK, 6, 2, 1, 1);
  for (const x of [15, 17]) lay('2431', DARK, x, 2, 1, 1);
  b.step(AT_THE_BACK);
  for (const x of [0, 8, 16]) lay('3035', DARK, x, 12);
  for (const x of [6, 7]) lay('2431', DARK, x, 10, 1, 1);
  for (const x of [6, 14]) lay('87079', DARK, x, 14, 0, 1);
  lay('2431', DARK, 15, 13, 0, 1);
  for (const x of [2, 10, 18]) lay('87079', DARK, x, 14, 0, 1);
  for (const x of [10, 11, 12, 21]) lay('3070b', DARK, x, 13, 0, 1);
  lay('3022', DARK, 22, 10);
  lay('87079', DARK, 22, 11, 1, 1);
  for (const z of [10, 15]) lay('3069b', DARK, 22, z, 0, 1);
  b.step('The floor on the left');
  lay('3022', TAN, 2, 2);
  lay('3035', DARK, 0, 4, 1);
  for (const z of [2, 6, 10]) lay('87079', LIGHT, 2, z, 1, 1);
  for (const z of [4, 8, 12]) lay('87079', DARK, 0, z, 1, 1);
  b.step('The floor on the right');
  lay('3034', LIGHT, 18, 4, 1);
  lay('2431', DARK, 19, 2, 1, 1);
  lay('87079', DARK, 18, 6, 1, 1);
  b.step(RIGHT_EDGE);
  lay('3034', LIGHT, 20, 4, 1);
  for (const z of [4, 6, 8]) lay('3022', DARK, 22, z);
  for (const z of [4, 6, 8]) lay('87079', DARK, 20, z, 0, 1);
  // Of the one with the teeth. Nothing else joins the edge to the floor.
  lay('3002', RED, 20, 10, 1, 1);
}

/** A lantern on a white foot, and what the monsters have found under the bed. */
function lamp(b: Builder): void {
  b.step('A light, so that they are not so afraid');
  b.put('3020', WHITE, 11, 1, { level: 1 });
  b.put('3941', 46, 12, 1, { level: 2 });
  b.put('3022', BLACK, 12, 1, { level: 5 });
  b.put('2432', LIGHT, 12, 1, { level: 6 });
  b.put('3069b', BLACK, 12, 2, { level: 6 });
  b.step('Two slippers, and a cookie');
  for (const x of [17, 19]) {
    b.put('3023b', BROWN, x, 0, { level: 1, turn: 1 });
    b.put('54200', ORANGE, x, 0, { level: 2 });
  }
  b.put('98138p0a', NOUGAT, 10, 2, { level: 1 });
}

/** In the headboard, from the pillow up: a full moon. A dot is the place of a star, which looks at the child. */
const MOON = ['NNNNNNNN', 'NNNMMNNN', 'NNMMMMNN', 'NNMMMM.N', 'N.NMMNNN'];

/** Where the hands are, along the bed. */
const FRONT = '.LL....LL....PP..PP.';
const BACK = '.OO....OO..RR....RR.';

function bed(b: Builder): void {
  // Hollow in the middle, where the horns and the nightcap need the room. Under the mattress long plates cross every joint.
  // The last hand at the front holds the foot end as well, and goes on together with it.
  const LAST = 19;
  const edge = (hands: string, back: boolean): void => {
    const [outer, inner, low] = back ? [13, 12, 12] : [2, 3, 2];
    for (const { index, 0: run } of hands.matchAll(/LL|PP|OO|RR|\.{2,}/g)) {
      const x = 2 + index;
      if (!back && x === LAST) continue;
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
    for (const [part, x] of [['3001', 3], ['2456', 7], ['2456', 13], ['3003', LAST]] as const) if (back || x !== LAST) b.put(part, WHITE, x, back ? 11 : 3, { level: BED + 4 });
  };
  const frame = (outer: number, inner: number): void => {
    for (const [part, z] of [['3004', 2], ['3010', 4], ['3010', 8], ['3004', 12]] as const) b.put(part, BROWN, outer, z, { level: BED, turn: 1 });
    for (const [z, color] of [[4, AZURE], [8, NOUGAT]] as const) b.put('3010', color, inner, z, { level: BED, turn: 1 });
    b.put('3020', BLACK, Math.min(outer, inner), 5, { level: BED + 3, turn: 1 });
    b.put('3022', BLACK, Math.min(outer, inner), 9, { level: BED + 3 });
    for (const z of [2, 11]) b.put('3623', BLACK, outer, z, { level: BED + 3, turn: 1 });
  };
  b.step('The frame, at the head');
  frame(2, 3);
  b.step('Three hands that hold it');
  edge(FRONT, false);
  // Only now: laid out before the hands, it would lie loose until the last of them.
  b.step(FOOT_END);
  b.put('3003', PINK, LAST, 2, { level: BED });
  b.put('3023b', AZURE, 20, 3, { level: BED + 3, turn: 1 });
  frame(21, 20);
  b.put('3003', WHITE, LAST, 3, { level: BED + 4 });
  b.step('Four more hands');
  edge(BACK, true);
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
  for (let i = 0; i < 5; i++) {
    course(b, top + 3 * i, ['BB', 'BB', ...[...MOON[i]!].map((c) => `.${c}`), 'BB', 'BB'], C, { x: 1, z: 2 });
    const star = MOON[i]!.indexOf('.');
    if (star >= 0) b.put('98138p2k', WHITE, 0, 0, { on: b.surface(b.put('87087', CREAM, 2, 4 + star, { level: top + 3 * i, turn: 1 }), nth(near, 0)) });
    if (i < 2) course(b, top + 3 * i, ['BB', 'BB', ...rows(8, 'N.'), 'BB', 'BB'], C, { x: 21, z: 2 });
  }
  course(b, top + 15, rows(8, 'BB'), C, { x: 1, z: 4 });
  for (const [z, turn] of [[2, 0], [12, 2]] as const) b.put('3039', BROWN, 1, z, { level: top + 15, turn });
  for (const z of [4, 6, 8, 10]) b.put('3068b', 28, 1, z, { level: top + 18 });
  for (const x of [1, 2]) for (const z of [3, 12]) b.put('3070b', BROWN, x, z, { level: top + 18 });
  for (const z of [2, 6, 10]) b.put('87079', 28, 21, z, { level: top + 6, turn: 1 });
  const low = top + 3;
  b.step('Two pillows');
  course(b, low, rows(6, 'WWWW'), C, { x: 3, z: 6, kinds: PLATES });
  for (const z of [6, 9]) b.put('93604', WHITE, 3, z, { level: low + 1, turn: 2 });
  b.step('A white sheet, and its seam');
  for (const x of [3, 6]) b.put('3069b', WHITE, x, 4, { level: low, turn: 1 });
  b.put('3069b', WHITE, 4, 5, { level: low });
  for (const x of [3, 7, 11, 15]) b.put('2431', LIGHT, x, 3, { level: low });
  b.put('3069b', LIGHT, 19, 3, { level: low });
  for (const x of [3, 9, 15]) b.put('6636', LIGHT, x, 12, { level: low });
  b.step('Somebody has come up here to hide');
  for (const x of [14, 15]) b.put('3023b', ORANGE, x, 7, { level: low, turn: 1 });
  for (const x of [14, 15]) b.put('98138p07', WHITE, x, 7, { level: low + 1 });
  b.step('Somebody who has always wanted to see a monster');
  const body = person(b, { x: 4, z: 4, level: low, turn: 0 }, {
    legs: ['41879a', LIGHT], torso: ['76382', WHITE, { part: '973c27h01pr0068', look: 'black stripes on the shirt' }], face: '3626cp8b', hat: ['87991', TAN], look: -20,
  });
  inHand(b, body, -1, '30162', LIGHT, [-6, 0, -0.5], 'z', 0);
  b.step('The quilt goes on');
  b.assembly('quilt', 'The quilt', () => quilt(b, low));
}

/** It comes off in one piece. One stripe runs down the middle, and one along each edge. */
function quilt(b: Builder, low: number): void {
  b.step('The quilt');
  const hole = (row: string): string => `${row.slice(0, 7)}..${row.slice(9)}`;
  const cloth = Array.from({ length: 8 }, (_, z) => (z === 3 || z === 4 ? hole(times(14, 'W')) : times(14, 'W')));
  course(b, low, cloth, C, { x: 7, z: 4, kinds: PLATES, tries: 200 });
  course(b, low + 1, cloth, C, { x: 7, z: 4, kinds: PLATES, tries: 200 });
  b.step('It is round, with somebody under it');
  for (let i = 0; i < 4; i++) for (const [z, turn] of [[5, 3], [8, 1]] as const) b.put('6215', WHITE, 9 + 2 * i, z, { level: low + 2, turn });
  for (const z of [5, 7, 9]) b.put('24309', WHITE, 17, z, { level: low + 2, turn: 1 });
  b.step('Stripes');
  for (const z of [4, 11]) for (const x of [9, 13, 17]) b.put('2431', TURQUOISE, x, z, { level: low + 2 });
  for (let x = 9; x < 17; x++) b.put('2431', TURQUOISE, x, 6, { level: low + 5, turn: 1 });
  for (const z of [5, 7, 9]) b.put('3069b', LIGHT, 20, z, { level: low + 2, turn: 1 });
  b.step('Turned back at the top');
  for (const x of [7, 8]) for (const z of [4, 8]) b.put('93273', SKY, x, z, { level: low + 2 });
}

export default {
  title: 'Afraid of the Dark',
  description: 'There are monsters under the bed. Four hold it up and one keeps the lamp on, because of what is up there.',
  sets: SETS,
  perStep: 8,
  along: {
    // The plates first, then what lies across them: otherwise the steps show plates pushed in from below.
    ...Object.fromEntries(['A rug', 'The floor on the left', 'The floor on the right'].map((title) => [title, ([, y]) => -y])),
    [AT_THE_BACK]: ([x]) => x,
    [RIGHT_EDGE]: ([, , z]) => z,
    [FOOT_END]: ([, , z]) => z,
  },
  design(b: Builder) {
    floor(b);
    lamp(b);
    azure(b);
    lime(b);
    pink(b);
    gilt(b);
    red(b);
    b.step('The bed goes on');
    b.assembly('bed', 'The bed', () => bed(b));
  },
} satisfies Design;
