import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isBar, isBarHole, isClip, isStud, type Builder, type Pick, type Placed } from '../src/design/builder.ts';
import { SETS } from './sets.ts';

const BLACK = 0;
const BLUE = 1;
const GREEN = 2;
const TURQUOISE = 3;
const RED = 4;
const PINK = 5;
const YELLOW = 14;
const WHITE = 15;
const TAN = 19;
const ORANGE = 25;
const BRIGHT_PINK = 29;
const BROWN = 70;
const GRAY = 71;
const DARK = 72;
const NOUGAT = 84;
const AZURE = 321;
const CLEAR = 47;
const GLOW = 46;
const SILVER = 179;
const FIRE = 57;
const near: Pick = facing(isStud, [0, 0, -1]);

const C: Palette = {
  a: AZURE, o: 191, p: PINK, n: NOUGAT, k: BLACK, w: WHITE, t: TURQUOISE, g: GRAY, d: DARK, N: [BROWN, 28, TAN],
  // Glass: it stands one stud behind the front.
  V: CLEAR, Y: GLOW, B: 43,
};
const GLASS = 'VYB';

/** Without the 2x4, of which the white ones are kept for the floors. */
const SMALL = PLATES.filter((k) => k.part !== '3020');

/** Every house is six deep: a front two bricks thick, a room, and an open back. */
const DEEP = 6;

/** One course of a house. The drawing is its front: dots are open, glass stands back,
 * `S` leaves the place for a brick with a stud on its side. The side walls follow by themselves:
 * two bricks thick where the narrow bricks of a color do not go around. */
function storey(b: Builder, x: number, level: number, front: string, side: string, options: { walls?: boolean; window?: 'left' | 'right'; thick?: 'left' | 'right' } = {}): void {
  const wide = front.length;
  const at = (k: number, z: number): string => {
    const c = front[k]!;
    if (z === 0) return GLASS.includes(c) || c === 'S' ? '.' : c;
    if (z === 1) return c === 'S' ? side : c;
    if (options.thick && k === (options.thick === 'left' ? 1 : wide - 2)) return side;
    if (z > 2 && z < 5 && options.window && k === (options.window === 'left' ? 0 : wide - 1)) return 'V';
    return options.walls !== false && (k === 0 || k === wide - 1) ? side : '.';
  };
  course(b, level, Array.from({ length: DEEP }, (_, z) => Array.from({ length: wide }, (_, k) => at(k, z)).join('')), C, { x, tries: 150 });
}

/** A floor eight wide: a band on the front, and one large plate behind it. */
function floor8(b: Builder, x: number, level: number, band: number, back = DARK): void {
  b.put('3034', band, x, 0, { level });
  b.put('3035', back, x, 2, { level });
}

/** A floor six wide. */
function floor6(b: Builder, x: number, level: number, band: number, back: number): void {
  b.put('3795', band, x, 0, { level });
  b.put('3032', back, x, 2, { level });
}

/** A floor seven wide: a band on the front, and boards that each rest on a side wall. */
function floor7(b: Builder, x: number, level: number, short: number): void {
  course(b, level, ['wwwwwww', 'wwwwwww'], C, { x, kinds: SMALL });
  for (const [z, long, rest] of [[2, 0, 4], [4, 3, 0]] as const) {
    b.put('3020', WHITE, x + long, z, { level });
    b.put('3021', short, x + rest, z, { level });
  }
}

type Bit = readonly [part: string, color: number, x: number, up: number];
/** A door two wide, on the two studs of a brick on its side: a leaf, and on it panes, panels and a handle. */
function door(b: Builder, post: Placed, leaf: string, color: number, bits: readonly Bit[]): void {
  const on = b.surface(post, near);
  b.put(leaf, color, 0, 0, { on, turn: 1 });
  for (const [part, tint, x, up] of bits) b.put(part, tint, x, up, { on, level: 1 });
}

/** A shutter: a tile that hangs upright from one stud on the front. */
function shutter(b: Builder, x: number, level: number, part: string, color: number): void {
  const post = b.put('87087', WHITE, x, 0, { level });
  b.put(part, color, 0, 0, { on: b.surface(post, near), turn: 1 });
}

/** The warehouse: narrow and tall, a cheese merchant's, with loading doors and a beam to hoist with. */
function warehouse(b: Builder, x: number): void {
  const THICK = Array.from({ length: 4 }, () => 'n...nn');
  b.step('Ground floor');
  floor6(b, x, 0, WHITE, ORANGE);
  b.step('Barrels');
  b.put('3941', BROWN, x + 1, 3, { level: 1 });
  b.put('3062b', BLUE, x + 3, 4, { level: 1 });
  b.step('Gate');
  for (const z of [0, 1]) b.put('2412b', SILVER, x + 2, z, { level: 1 });
  for (const level of [1, 4]) storey(b, x, level, 'nn..nn', 'n', { thick: 'right' });
  b.put('6182', GRAY, x + 1, 0, { level: 7 });
  course(b, 7, ['n....n', 'nn..nn', ...THICK], C, { x });
  course(b, 10, ['n....n', 'nnnnnn', ...THICK], C, { x });
  b.step('Cheese loft');
  floor6(b, x, 13, WHITE, GRAY);
  for (const [k, z] of [[1, 3], [2, 3], [3, 3], [1, 4]] as const) for (let i = 0; i < 2; i++) b.put('6141', YELLOW, x + k, z);
  b.step('Loft walls');
  for (const k of [1, 4]) shutter(b, x + k, 14, '2431', BROWN);
  b.put('2412b', SILVER, x + 2, 0, { level: 14 });
  storey(b, x, 14, 'nSVVSn', 'n', { thick: 'right' });
  for (const level of [17, 20]) storey(b, x, level, 'nnVVnn', 'n', { window: 'left', thick: 'right' });
  b.step('Flour loft');
  floor6(b, x, 23, WHITE, GRAY);
  for (let i = 0; i < 2; i++) b.put('71752', TAN, x + 1, 3);
  b.step('Loading doors');
  const post = b.put('11211', WHITE, x + 2, 0, { level: 24 });
  for (const k of [0, 1]) b.put('2431', BROWN, k, 0, { on: b.surface(post, near), turn: 1 });
  storey(b, x, 24, 'nnSSnn', 'n', { thick: 'right' });
  for (const level of [27, 30]) storey(b, x, level, 'nnnnnn', 'n', { window: 'left', thick: 'right' });
  b.step('Attic');
  floor6(b, x, 33, WHITE, GRAY);
  b.put('2412b', SILVER, x + 2, 0, { level: 34 });
  // Two bricks thick at the sides: the narrow ones are used up below.
  for (const level of [34, 37]) course(b, level, ['nn..nn', 'nnYYnn', ...Array.from({ length: 4 }, () => 'nn..nn')], C, { x });
  b.step('Gable');
  b.put('3795', WHITE, x, 0, { level: 40 });
  for (const z of [2, 4]) b.put('3795', BROWN, x, z, { level: 40 });
  b.put('3039', WHITE, x, 0, { level: 41, turn: 3 });
  b.put('3003', NOUGAT, x + 2, 0, { level: 41 });
  b.put('3039', WHITE, x + 4, 0, { level: 41, turn: 1 });
  b.put('3039', WHITE, x + 1, 0, { level: 44, turn: 3 });
  b.put('3039', WHITE, x + 3, 0, { level: 44, turn: 1 });
  b.step('Hoist');
  b.put('3020', BLACK, x + 2, -2, { level: 47, turn: 1 });
  b.put('24309', WHITE, x + 2, -2, { level: 48, turn: 0 });
  b.put('2412b', BLACK, x + 2, 1, { level: 48 });
  const handle = b.put('48336', BLACK, x + 2, -2, { level: 46 });
  const hook = b.join('3484', BROWN, isClip, handle, isBar, { turn: 270 });
  b.join('3062b', BLUE, isBarHole, hook, isBar, { slide: -4 });
  b.step('Roof');
  for (const z of [2, 3, 4, 5]) b.put('93273', BROWN, x + 1, z, { level: 41, turn: 1 });
  for (const k of [0, 5]) b.put('2431', DARK, x + k, 2, { level: 41, turn: 1 });
}

/** The pizzeria: wide and low, with a straight cornice and silver shutters. The cook plays the piano upstairs. */
function pizzeria(b: Builder, x: number): void {
  b.step('Ground floor');
  floor8(b, x, 0, GRAY);
  b.step('Oven');
  b.put('6182', GRAY, x + 1, 3, { level: 1 });
  for (const level of [1, 4]) b.put('3010', RED, x + 1, 2, { level });
  for (const k of [2, 3]) b.put('6141', FIRE, x + k, 3, { level: 1 });
  b.put('14769p15', TAN, x + 1, 2, { level: 7 });
  b.put('14769p15', TAN, x + 3, 2, { level: 7 });
  b.step('Shop front');
  b.put('2412b', SILVER, x + 5, 0, { level: 1 });
  b.put('3023b', TURQUOISE, x + 5, 1, { level: 1 });
  const post = b.put('11211', WHITE, x + 5, 1, { level: 2 });
  b.put('3004', TURQUOISE, x + 5, 1, { level: 5 });
  for (const level of [8, 9]) b.put('3023b', TURQUOISE, x + 5, 1, { level });
  storey(b, x, 1, 'ooooo..o', 'o');
  for (const k of [0, 3]) shutter(b, x + k, 4, '2412b', SILVER);
  b.put('2412b', SILVER, x + 1, 0, { level: 4 });
  storey(b, x, 4, 'SVVSo..o', 'o');
  storey(b, x, 7, 'oVVoo..o', 'o');
  door(b, post, '3021', TURQUOISE, [['3069b', TURQUOISE, 0, 0], ['3070b', BLACK, 0, 1], ['6141', SILVER, 1, 1], ['3069b', TURQUOISE, 0, 2]]);
  b.step('Living room');
  floor8(b, x, 10, WHITE);
  for (const level of [11, 14]) b.put('3010', BLACK, x + 2, 2, { level });
  b.put('3010', BLACK, x + 2, 3, { level: 11 });
  b.put('2431', WHITE, x + 2, 3);
  b.put('3062b', BLACK, x + 4, 4, { level: 11 });
  b.step('Living room walls');
  storey(b, x, 11, 'oooooooo', 'o');
  for (const k of [0, 7]) shutter(b, x + k, 14, '2412b', SILVER);
  const pair = b.put('11211', WHITE, x + 3, 0, { level: 14 });
  for (const k of [0, 1]) b.put('2412b', SILVER, k, 0, { on: b.surface(pair, near), turn: 1 });
  for (const k of [1, 5]) b.put('2412b', SILVER, x + k, 0, { level: 14 });
  storey(b, x, 14, 'SVVSSVVS', 'o');
  storey(b, x, 17, 'oVVooVVo', 'o');
  b.step('Cornice');
  b.put('3034', WHITE, x, -1, { level: 20 });
  b.put('3460', GRAY, x, 1, { level: 20 });
  b.put('3035', DARK, x, 2, { level: 20 });
  for (const k of [0, 6]) b.put('3069b', WHITE, x + k, -1, { level: 21 });
  b.put('2431', GRAY, x + 2, -1, { level: 21 });
  // The middle stands a plate higher, so that the sign clears the ledge.
  b.put('3710', YELLOW, x + 2, 0, { level: 21 });
  for (const k of [0, 6]) b.put('3004', 191, x + k, 0, { level: 21 });
  for (const k of [2, 5]) b.put('3005', 191, x + k, 0, { level: 22 });
  const sign = b.put('11211', YELLOW, x + 3, 0, { level: 22 });
  for (const k of [0, 6]) b.put('3069b', WHITE, x + k, 0, { level: 24 });
  for (const k of [2, 4]) b.put('3004', 191, x + k, 0, { level: 25 });
  b.put('2431', DARK, x + 2, 0);
  b.put('14769p15', TAN, 0, 0, { on: b.surface(sign, near) });
  b.step('Roof');
  b.put('71771', DARK, x, 1, { level: 21, turn: 2 });
  for (const k of [0, 6]) b.put('2412b', BLACK, x + k, 1, { level: 21 });
}

/** Number Five: a flower shop, seven wide, with a stepped gable. */
function five(b: Builder, x: number): void {
  b.step('Ground floor');
  course(b, 0, ['wwwwwww', 'wwwwwww', ...Array.from({ length: 4 }, () => 'NNNNNNN')], C, { x, kinds: SMALL });
  for (const k of [0, 6]) b.put('3710', WHITE, x + k, 2, { level: 1, turn: 1 });
  b.step('The florist');
  for (const k of [2, 4]) b.put('3003', BROWN, x + k, 3, { level: 1 });
  b.put('2431', 70, x + 2, 4);
  for (const [k, color] of [[2, 5], [3, 323], [4, 2], [5, 5]] as const) b.put('24866', color, x + k, 3);
  b.step('Shop front');
  // The front starts a plate lower than the sides, which leaves a plate for the awning.
  const front = (level: number, drawing: string): void => storey(b, x, level, drawing, 'a', { walls: false });
  front(1, 'a..aaaa');
  b.put('3069b', DARK, x + 1, 0, { level: 1 });
  b.put('3023b', BLACK, x + 1, 1, { level: 1 });
  const post = b.put('11211', RED, x + 1, 1, { level: 2 });
  b.put('3004', BLUE, x + 1, 1, { level: 5 });
  b.put('3004', BLUE, x + 1, 1, { level: 8 });
  front(4, 'a..aVVa');
  front(7, 'a..aVVa');
  for (const [k, color] of [[4, PINK], [5, 323]] as const) b.put('24866', color, x + k, 0, { level: 4 });
  door(b, post, '3020', BLACK, [['3068b', BLACK, 0, 0], ['3070b', BLACK, 0, 2], ['6141', SILVER, 1, 2], ['2412b', BLACK, 0, 3]]);
  b.step('Awning');
  b.put('3020', WHITE, x + 3, -1, { level: 10 });
  b.put('3023b', AZURE, x, 0, { level: 10, turn: 1 });
  b.put('3710', WHITE, x + 3, 1, { level: 10 });
  for (let i = 0; i < 4; i++) b.put('3040b', i % 2 ? GREEN : WHITE, x + 3 + i, -1, { level: 11 });
  course(b, 11, ['a......', 'aYYaaaa'], C, { x });
  for (const level of [2, 5, 8, 11]) course(b, level, Array.from({ length: 4 }, () => 'a.....a'), C, { x, z: 2 });

  b.step('First floor');
  floor7(b, x, 14, WHITE);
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
  floor7(b, x, 24, AZURE);
  course(b, 25, ['aaaaaaa', 'aaaaaaa', 'a.....a', 'a.....a', 'a.....a', 'aaaBaaa'], C, { x, tries: 150 });
  b.step('Gable');
  storey(b, x, 28, 'aaaYaaa', 'a', { walls: false });
  b.put('24866', PINK, x + 3, 0, { level: 28 });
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
  b.put('2431', DARK, x + 3, 2, { level: 32, turn: 1 });
  b.put('3068b', BLACK, x + 4, 2, { level: 32 });
  b.put('3003', RED, x + 4, 4, { level: 32 });
  b.put('3003', RED, x + 4, 4, { level: 35 });
  b.put('3022', BLACK, x + 4, 4, { level: 38 });
  for (const [k, z] of [[4, 4], [5, 4], [4, 5], [5, 5]] as const) b.put((k + z) % 2 ? '3062b' : '98138', BLACK, x + k, z);
}

/**
 * Five and a Half: two wide, black, one stud behind its neighbours, so that it looks like the gap between them.
 * It has no side walls: the neighbours are its walls, and lifting it out shows the three rooms.
 */
function half(b: Builder, x: number): void {
  const black = (level: number, z: number): void => void b.put('3004', BLACK, x, z, { level });
  /** A floor, and the plate behind it. The deeper bricks of the back wall tie the two together. */
  const slab = (level: number, color: number): void => {
    b.put('3020', color, x, 1, { level, turn: 1 });
    b.put('3023b', BLACK, x, 5, { level });
  };
  b.step('Kitchen');
  slab(1, BLACK);
  const post = b.put('87087', BLACK, x, 1, { level: 2 });
  b.put('3005', BLACK, x + 1, 1, { level: 2 });
  b.put('3069b', GRAY, 0, 0, { on: b.surface(post, near), turn: 1 });
  b.put('3005', BLACK, x, 1, { level: 5 });
  b.put('3005', 43, x + 1, 1, { level: 5 });
  black(8, 1);
  b.put('3003', RED, x, 2, { level: 2 });
  b.put('6141', FIRE, x, 3);
  b.put('6141', BLACK, x + 1, 2);
  b.put('3003', BLACK, x, 4, { level: 2 });
  for (const level of [5, 8]) black(level, 5);
  b.step('Library');
  slab(11, 28);
  for (const level of [12, 15]) b.put('3065', CLEAR, x, 1, { level });
  black(18, 1);
  for (const level of [12, 15]) black(level, 5);
  b.put('3003', BLACK, x, 4, { level: 18 });
  [RED, ORANGE, BLUE, PINK, AZURE].forEach((color, i) => b.put('3023b', color, x, 4, { level: 12 + i }));
  [BLACK, PINK, YELLOW].forEach((color, i) => b.put('3023b', color, x, 3, { level: 12 + i }));
  b.put('3062b', BROWN, x + 1, 2);
  b.put('6141', FIRE, x + 1, 2);
  b.step('Map room');
  slab(21, 28);
  b.put('3065', GLOW, x, 1, { level: 22 });
  black(25, 1);
  b.put('3262', 322, x, 3, { level: 22 });
  b.put('3004', 378, x, 2, { level: 22 });
  b.put('3069b', YELLOW, x, 2);
  for (const level of [22, 25]) black(level, 5);
  b.step('Roof');
  slab(28, BLACK);
  for (const z of [1, 5]) for (const [k, turn] of [[0, 3], [1, 1]] as const) b.put('54200', BLACK, x + k, z, { level: 29, turn });
  b.put('3068b', BLACK, x, 2);
  b.put('3004', RED, x, 4, { level: 29 });
  b.put('3062b', BLACK, x, 4);
  b.put('6141', BLACK, x + 1, 4);
}

/**
 * The painter's: a pink curved gable, and behind it a studio under a roof of glass.
 */
function painter(b: Builder, x: number): void {
  b.step('Ground floor');
  floor8(b, x, 0, GRAY);
  b.step('Kitchen');
  b.put('92410', RED, x + 4, 3, { level: 1, turn: 2 });
  for (const [k, color] of [[4, 47], [5, 57]] as const) b.put('6141', color, x + k, 3);
  b.put('3022', WHITE, x + 2, 3, { level: 1 });
  b.put('14769', WHITE, x + 2, 3);
  b.step('Painted door');
  b.put('2412b', SILVER, x + 1, 0, { level: 1 });
  b.put('3023b', TURQUOISE, x + 1, 1, { level: 1 });
  const post = b.put('11211', BRIGHT_PINK, x + 1, 1, { level: 2 });
  for (const level of [5, 8]) b.put('3004', RED, x + 1, 1, { level });
  for (const level of [11, 12]) b.put('3023b', TURQUOISE, x + 1, 1, { level });
  storey(b, x, 1, 'p..ppppp', 'p', { thick: 'left' });
  for (const level of [4, 7]) storey(b, x, level, 'p..pVVVp', 'p', { window: 'right', thick: 'left' });
  storey(b, x, 10, 'p..ppppp', 'p', { thick: 'left' });
  for (const [k, part, color] of [[4, '24866', 323], [5, '24866', GREEN], [6, '24866', 323]] as const) b.put(part, color, x + k, 0, { level: 4 });
  door(b, post, '3020', DARK, [['3068b', RED, 0, 0], ['2432', RED, 0, 2], ['3069b', RED, 0, 3]]);
  b.step('Studio');
  floor8(b, x, 13, WHITE);
  b.put('3004', TAN, x + 2, 2, { level: 14 });
  const easel = b.put('11211', BRIGHT_PINK, x + 2, 2, { level: 17, turn: 2 });
  const canvas = b.surface(easel, near);
  b.put('35787', ORANGE, 0, 0, { on: canvas });
  b.put('35787', TURQUOISE, 0, 0, { on: canvas, turn: 2 });
  b.put('3003', WHITE, x + 5, 3, { level: 14 });
  for (const [k, z, color] of [[5, 3, 36], [6, 3, BLACK], [5, 4, 47], [6, 4, 57]] as const) b.put('6141', color, x + k, z);
  b.step('Studio window');
  b.put('3010', BRIGHT_PINK, x + 2, 0, { level: 14 });
  for (const k of [2, 4]) b.put('2412b', SILVER, x + k, 0);
  storey(b, x, 14, 'ppSSSSpp', 'p', { thick: 'left' });
  for (const level of [17, 20]) storey(b, x, level, 'ppVVVVpp', 'p', { window: 'right', thick: 'left' });
  b.put('2456', PINK, x + 1, 0, { level: 23 });
  course(b, 23, ['p......p', 'p......p', ...Array.from({ length: 4 }, () => 'pp.....p')], C, { x });
  b.step('Gable');
  // Curved bricks at the shoulders and again at the head, closed at the front.
  for (const [k, level, color] of [[0, 26, BRIGHT_PINK], [1, 32, WHITE]] as const) {
    b.put('6215', color, x + k, 0, { level, turn: 2 });
    b.put('6215', color, x + 5 - k, 0, { level });
  }
  b.put('3003', PINK, x + 3, 0, { level: 26 });
  b.put('2412b', SILVER, x + 3, 0, { level: 29 });
  course(b, 29, ['.pp..pp.', '.ppYYpp.'], C, { x });
  for (const z of [0, 1]) {
    b.put('3040b', WHITE, x + 2, z, { level: 35, turn: 3 });
    b.put('3040b', WHITE, x + 4, z, { level: 35, turn: 1 });
  }
  b.put('14769', WHITE, x + 3, 0, { level: 38 });
  b.step('Glass roof');
  for (let i = 0; i < 3; i++) for (const z of [2, 4]) {
    b.put('3039', CLEAR, x + i, z, { level: 26 + 3 * i, turn: 3 });
    b.put('3039', CLEAR, x + 6 - i, z, { level: 26 + 3 * i, turn: 1 });
  }
  b.put('87079', DARK, x + 3, 2, { level: 35, turn: 1 });
}

/** Two large plates, the water in front, and the quay a brick higher, on which the houses stand. */
function quay(b: Builder): void {
  b.step('Base');
  for (const x of [0, 16]) b.put('69958', DARK, x, -10, { level: -5 });
  for (const x of [0, 16]) for (const [k, z, turn] of [[7, -8, 1], [2, -3, 0], [10, -3, 0], [7, 0, 1]] as const) b.put('3020', !x ? BLACK : z < -5 || z === 0 ? RED : 226, x + k, z, { level: -4, turn });
  for (const z of [-8, 0]) b.put('3020', RED, 15, z, { level: -4, turn: 1 });
  for (const k of [2, 10, 18, 26]) {
    b.put(k === 10 ? '2431' : '3710', DARK, k, -10, { level: -4 });
    b.put('3710', BLACK, k, 5, { level: -4 });
  }
  for (const k of [0, 31]) for (const z of [-8, 0]) b.put('3710', BLACK, k, z, { level: -4, turn: 1 });
  b.step('Water');
  for (const x of [4, 18]) b.put('3033', TURQUOISE, x, -10, { level: -3 });
  for (const z of [-10, -8, -6]) b.put('3020', TURQUOISE, 0, z, { level: -3 });
  for (const x of [14, 16]) for (const z of [-10, -7]) b.put('3021', TURQUOISE, x, z, { level: -3, turn: 1 });
  b.put('3020', TURQUOISE, 28, -10, { level: -3 });
  for (const z of [-8, -7, -6, -5]) b.put('3710', TURQUOISE, 28, z, { level: -3 });
  b.step('Quay wall');
  for (let x = 0; x < 32; x += 4) for (const z of [-4, 0, 4]) b.put('3001', BLACK, x, z, { level: -3 });
  for (const x of [0, 30]) b.put('3003', BLACK, x, 2, { level: -3 });
  // What only the paving holds goes on with it.
  for (const [x, edge] of [[0, 0], [30, 31]] as const) {
    b.step('Corner');
    b.put('3003', BLACK, x, -2, { level: -3 });
    b.put('2431', DARK, edge, -4, { level: 0, turn: 1 });
  }
  b.step('Under the lamp');
  b.put('3001', BLACK, 11, -2, { level: -3 });
  b.put('87079', DARK, 11, -4, { level: 0, turn: 1 });
  b.step('Paving');
  for (let x = 1; x < 31; x += 2) {
    if ([1, 11, 13, 29].includes(x)) continue;
    b.put('87079', DARK, x, -4, { level: 0, turn: 1 });
  }
}

/** What stands on the quay and swims in the canal. */
function life(b: Builder): void {
  b.step('Lamps and a tree');
  for (const x of [13, 29]) {
    // The one stud on top stands between the cells.
    b.put('98549', GRAY, x, -4, { level: 0 });
    b.put('3005', GLOW, x + 0.5, -3.5, { level: 15 });
    b.put('6141', BLACK, x + 0.5, -3.5, { level: 18 });
  }
  b.put('3941', BROWN, 1, -4, { level: 0 });
  b.put('2435', GREEN, 1, -4, { level: 3 });
  for (const x of [13, 29]) b.put('3068b', DARK, x, -2, { level: 0 });
  b.put('3941', BROWN, 1, -2, { level: 0 });
  b.put('2431', GRAY, 0, 0, { level: 0, turn: 1 });
  b.put('2412b', SILVER, 0, 4, { level: 0, turn: 1 });
  b.step('Steps');
  b.put('3710', GRAY, 10, -5, { level: -2 });
  b.put('2431', GRAY, 10, -5, { level: -1 });
  b.put('2431', GRAY, 10, -6, { level: -2 });
  b.step('Boat');
  for (const x of [16, 18, 20]) b.put('4871', BROWN, x, -9, { level: -2 });
  b.put('43713', DARK, 22, -9, { level: -2, turn: 1 });
  b.step('Tulips');
  b.put('3001', GREEN, 16, -8);
  for (let k = 0; k < 4; k++) {
    b.put('6141', 36, 16 + k, -8);
    b.put('6141', FIRE, 16 + k, -7);
  }
  b.put('3003', RED, 20, -8);
  for (const [z, turn] of [[-8, 0], [-7, 2]] as const) b.put('85984', RED, 20, z, { turn });
  for (const z of [-9, -6]) b.put('6636', ORANGE, 16, z);
  b.step('Ripples');
  for (const [x, z] of [[0, -9], [5, -10], [2, -7], [7, -8], [1, -5], [5, -6], [11, -9], [13, -10], [18, -10], [18, -5], [23, -5], [25, -10], [28, -7]] as const) b.put('2431', TURQUOISE, x, z, { level: -2 });
  for (const [x, z] of [[4, -9], [9, -5], [14, -8], [22, -10], [29, -9], [27, -5]] as const) b.put('98138', 43, x, z, { level: -2 });
  for (const [x, z] of [[28, -8], [28, -9], [29, -10]] as const) b.put('6141', CLEAR, x, z, { level: -2 });
}

export default {
  title: 'Number Five and a Half',
  description: 'Four houses on a canal, and a fifth that is on no map.',
  sets: SETS,
  perStep: 7,
  design(b: Builder) {
    quay(b);
    life(b);
    b.step('The warehouse goes on');
    b.assembly('warehouse', 'The cheese warehouse', () => warehouse(b, 1));
    b.step('The pizzeria goes on');
    b.assembly('pizzeria', 'The pizzeria', () => pizzeria(b, 7));
    b.step('Number Five goes on');
    b.assembly('five', 'Number Five', () => five(b, 15));
    b.step('The painter moves in');
    b.assembly('painter', 'The painter\'s house', () => painter(b, 24));
    b.step('A gap, with one stud in it');
    // Smooth all around, so that the last house is held by one stud and lifts out.
    b.put('87580', YELLOW, 22, 1, { level: 0 });
    b.put('2412b', BLACK, 22, 0, { level: 0 });
    for (const x of [22, 23]) b.put('98138', 43, x, 5, { level: 0 });
    b.put('3068b', BLACK, 22, 3, { level: 0 });
    b.step('The house on no map');
    b.assembly('half', 'Five and a Half', () => half(b, 22));
  },
} satisfies Design;
