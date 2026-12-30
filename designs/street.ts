import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isStud, type Builder, type Pick } from '../src/design/builder.ts';
import { SETS } from './sets.ts';

const WHITE = 15;
const BLACK = 0;
const DARK = 72;
const near: Pick = facing(isStud, [0, 0, -1]);

const C: Palette = {
  a: 321, o: 191, t: 3, p: 5, l: 27, n: 84, k: BLACK, w: WHITE, N: [70, 28, 19], D: [DARK, BLACK, 71], r: 4, M: [14, 3, BLACK, 226],
  // Glass: it stands one stud behind the front.
  V: 47, Y: 46, B: 43,
};
const GLASS = 'VYB';

/** Every house is six deep: a front two bricks thick, a room, and an open back. */
const DEEP = 6;

/** One course of a house. The drawing is its front: dots are open, glass stands back, the side walls follow by themselves. */
function storey(b: Builder, x: number, level: number, front: string, side: string, options: { walls?: boolean } = {}): void {
  const wide = front.length;
  const at = (k: number, z: number): string => {
    const c = front[k]!;
    if (z === 0) return GLASS.includes(c) ? '.' : c;
    if (z === 1) return c;
    return options.walls !== false && (k === 0 || k === wide - 1) ? side : '.';
  };
  course(b, level, Array.from({ length: DEEP }, (_, z) => Array.from({ length: wide }, (_, k) => at(k, z)).join('')), C, { x, tries: 150 });
}

/** A floor: its edge is a band on the front, and it ties the front to the walls. */
function floor(b: Builder, x: number, wide: number, level: number, band: string, boards: string): void {
  course(b, level, Array.from({ length: DEEP }, (_, z) => (z < 2 ? band : boards).repeat(wide)), C, { x, kinds: PLATES, tries: 100 });
}

/** The same, seven wide, with boards that each rest on a side wall. */
function boards(b: Builder, x: number, level: number, band: string, color: number): void {
  course(b, level, [band.repeat(7), band.repeat(7)], C, { x, kinds: PLATES });
  for (const [z, long, short] of [[2, 0, 4], [4, 3, 0]] as const) {
    b.put('3020', color, x + long, z, { level });
    b.put('3021', color, x + short, z, { level });
  }
}

/** Number Five: a flower shop, seven wide, with a stepped gable. */
function five(b: Builder, x: number): void {
  b.step('Ground floor');
  floor(b, x, 7, 0, 'D', 'N');
  b.step('The florist');
  for (const k of [2, 4]) b.put('3003', 70, x + k, 3, { level: 1 });
  b.put('2431', 70, x + 2, 4);
  for (const [k, color] of [[2, 5], [3, 323], [4, 2], [5, 5]] as const) b.put('24866', color, x + k, 3);
  b.step('Shop front');
  storey(b, x, 1, 'a..aaaa', 'a');
  // The door is a tile on its side, over a tiled step.
  b.put('3069b', DARK, x + 1, 0, { level: 1 });
  b.put('3023b', BLACK, x + 1, 1, { level: 1 });
  const post = b.put('11211', 4, x + 1, 1, { level: 2 });
  for (const level of [5, 8]) b.put('3004', 4, x + 1, 1, { level });
  storey(b, x, 4, 'a..aVVa', 'a');
  storey(b, x, 7, 'a..aVVa', 'a');
  for (const [k, color] of [[4, 5], [5, 323]] as const) b.put('24866', color, x + k, 0, { level: 4 });
  b.put('87079', 1, 0, 0, { on: b.surface(post, near), turn: 1 });
  b.step('Awning');
  b.put('3020', WHITE, x + 3, -1, { level: 10 });
  b.put('3023b', 321, x, 0, { level: 10, turn: 1 });
  course(b, 10, ['.......', '...tttt', 't.....t', 't.....t', 't.....t', 't.....t'], C, { x, kinds: PLATES });
  for (let i = 0; i < 4; i++) b.put('3040b', i % 2 ? 2 : WHITE, x + 3 + i, -1, { level: 11 });
  course(b, 11, ['a......', 'aYYaaaa', 'a.....a', 'a.....a', 'a.....a', 'a.....a'], C, { x });

  b.step('First floor');
  boards(b, x, 14, 'w', 3);
  b.step('Bedroom');
  b.put('3020', WHITE, x + 2, 3, { level: 15 });
  b.put('3069b', WHITE, x + 5, 3, { turn: 1 });
  b.put('35787', 25, x + 3, 3);
  b.put('35787', 3, x + 3, 3, { turn: 2 });
  b.put('3062b', 70, x + 1, 2, { level: 15 });
  b.put('3024', 57, x + 1, 2);
  b.step('Windows');
  b.put('3069b', DARK, x + 1, 0, { level: 15 });
  for (const [k, part, color] of [[4, '24866', 5], [5, '24866', 2]] as const) b.put(part, color, x + k, 0, { level: 15 });
  for (const level of [15, 18, 21]) storey(b, x, level, 'aVVaVVa', 'a');
  b.step('Attic');
  boards(b, x, 24, 'w', 3);
  const board = b.put('87087', 321, x + 2, 0, { level: 25 });
  b.put('87087', 321, x + 4, 0, { level: 25 });
  b.put('63864', BLACK, 0, 0, { on: b.surface(board, near) });
  course(b, 25, ['aa.a.aa', 'aaaaaaa', 'a.....a', 'a.....a', 'a.....a', 'aaaBaaa'], C, { x, tries: 150 });
  b.step('Gable');
  storey(b, x, 28, 'aaaYaaa', 'a', { walls: false });
  b.put('98138', BLACK, x + 3, 0, { level: 28 });
  storey(b, x, 31, '.aaYaa.', 'a', { walls: false });
  storey(b, x, 34, '..aaa..', 'a', { walls: false });
  storey(b, x, 37, '...a...', 'a', { walls: false });
  for (const [k, level] of [[0, 31], [6, 31], [1, 34], [5, 34], [2, 37], [4, 37], [3, 40]] as const) {
    b.put('3023b', WHITE, x + k, 0, { level, turn: 1 });
    b.put('3069b', DARK, x + k, 0, { level: level + 1, turn: 1 });
  }
  b.step('Roof');
  course(b, 28, Array.from({ length: 4 }, () => 'kkkkkkk'), C, { x, z: 2, kinds: PLATES });
  for (const z of [2, 4]) {
    b.put('3039', BLACK, x, z, { level: 29, turn: 3 });
    b.put('3039', BLACK, x + 5, z, { level: 29, turn: 1 });
    b.put('3068b', BLACK, x + 1, z, { level: 32 });
  }
  course(b, 29, ['kkk', 'kkk', 'kkk', 'kkk'], C, { x: x + 2, z: 2 });
  for (const z of [2, 3, 4, 5]) b.put('3070b', BLACK, x + 3, z, { level: 32 });
  b.put('3068b', BLACK, x + 4, 2, { level: 32 });
  b.put('3003', 4, x + 4, 4, { level: 32 });
  b.put('3023b', BLACK, x + 4, 4, { level: 35 });
  b.put('3023b', BLACK, x + 4, 5, { level: 35 });
  for (const [k, z] of [[4, 4], [5, 5]] as const) b.put('3062b', BLACK, x + k, z);
}

/**
 * Five and a Half: two wide, black, one stud behind its neighbours, so that it looks like the gap between them.
 * It has no side walls: the neighbours are its walls, and lifting it out shows the three rooms.
 */
function half(b: Builder, x: number): void {
  b.step('Kitchen');
  b.put('3020', BLACK, x, 1, { level: 0, turn: 1 });
  b.put('3023b', BLACK, x, 5, { level: 0 });
  const post = b.put('87087', BLACK, x, 1, { level: 1 });
  b.put('3069b', 4, 0, 0, { on: b.surface(post, near), turn: 1 });
  b.put('3005', BLACK, x + 1, 1, { level: 1 });
  b.put('3005', BLACK, x, 1, { level: 4 });
  b.put('3005', 46, x + 1, 1, { level: 4 });
  b.put('3004', BLACK, x, 1, { level: 7 });
  b.put('3003', 4, x, 3, { level: 1 });
  b.put('6141', 57, x, 4);
  b.put('38799', BLACK, x + 1, 3);
  for (const level of [1, 4, 7]) b.put(level === 4 ? '3065' : '3004', level === 4 ? 46 : BLACK, x, 5, { level });
  b.step('Library');
  b.put('3020', WHITE, x, 1, { level: 10, turn: 1 });
  b.put('3023b', BLACK, x, 5, { level: 10 });
  for (const level of [11, 14]) b.put('3065', 46, x, 1, { level });
  b.put('3004', BLACK, x, 1, { level: 17 });
  for (const level of [11, 14, 17]) b.put('3004', BLACK, x, 5, { level });
  for (const color of [4, 25, 1, 5, 321]) b.put('3023b', color, x, 4);
  for (const color of [BLACK, 5, 14]) b.put('3023b', color, x, 3);
  b.put('3062b', 70, x + 1, 2);
  b.put('6141', 57, x + 1, 2);
  b.step('Map room');
  // This floor reaches the back wall, the others the front.
  b.put('3020', 226, x, 2, { level: 20, turn: 1 });
  b.put('3023b', WHITE, x, 1, { level: 20 });
  b.put('3065', 46, x, 1, { level: 21 });
  b.put('3004', BLACK, x, 1, { level: 24 });
  b.put('3262', 322, x, 3, { level: 21 });
  b.put('3004', 378, x, 2, { level: 21 });
  b.put('3069b', WHITE, x, 2);
  for (const level of [21, 24]) b.put('3004', BLACK, x, 5, { level });
  b.step('Roof');
  b.put('3020', BLACK, x, 2, { level: 27, turn: 1 });
  b.put('3023b', WHITE, x, 1, { level: 27 });
  for (const z of [1, 5]) for (const [k, turn] of [[0, 3], [1, 1]] as const) b.put('54200', BLACK, x + k, z, { level: 28, turn });
  b.put('3068b', BLACK, x, 2);
  b.put('3004', 4, x, 4, { level: 28 });
  for (const k of [0, 1]) b.put('3062b', BLACK, x + k, 4);
}

export default {
  title: 'Number Five and a Half',
  description: 'Draft: one house, and the hidden one.',
  sets: SETS,
  design(b: Builder) {
    b.step('Ground');
    for (const x of [-1, 7]) {
      b.put('3035', DARK, x, -3, { level: -1 });
      b.put('3035', DARK, x, 1, { level: -1 });
      b.put('3034', BLACK, x, 5, { level: -1 });
    }
    b.put('4282', DARK, -1, 0, { level: -2 });
    b.put('4282', DARK, -1, 4, { level: -2 });
    five(b, 0);
    half(b, 7);
  },
} satisfies Design;
