import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isBar, isBarHole, isClip, isStud, nth, type Builder, type Named, type Pick, type Placed } from '../src/design/builder.ts';
import { IDENTITY, type Transform } from '../src/transform.ts';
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
const GOLD = 297;
const DARK_RED = 320;
const LIME = 27;
const near: Pick = facing(isStud, [0, 0, -1]);

const C: Palette = {
  a: AZURE, o: 191, p: PINK, n: NOUGAT, k: BLACK, w: WHITE, t: TURQUOISE, g: GRAY, d: DARK,
  // Glass: it stands one stud behind the front.
  V: CLEAR, Y: GLOW, B: 43,
  // The painter's mural.
  O: 191, G: GREEN,
  // Where nobody sees it.
  x: [BLACK, GRAY, ORANGE, TURQUOISE],
};
const GLASS = 'VYB';

/** Without the large ones, of which the white ones are kept for the floors. */
const SMALL = PLATES.filter((k) => !['3020', '3021', '3034', '3795'].includes(k.part));

/** The step that starts a house of two plates. */
const FIRST_BRICK = 'Ground floor, and the first brick';

/** Every house is six deep: a front two bricks thick, a room, and an open back. */
const DEEP = 6;

/** One course of a house. The drawing is its front: dots are open, glass stands back,
 * `S` leaves the place for a brick with a stud on its side. The side walls follow by themselves:
 * two bricks thick where the narrow bricks of a color do not go around. */
function storey(b: Builder, x: number, level: number, front: string, side: string, options: { walls?: boolean; window?: 'left' | 'right'; thick?: 'left' | 'right'; right?: string; left?: string; back?: string } = {}): void {
  const wide = front.length;
  const at = (k: number, z: number): string => {
    // Behind the front, where that differs: a door takes its own place there.
    const c = z === 1 && options.back ? options.back[k]! : front[k]!;
    // A side wall as its own drawing, from the front to the back.
    if (options.left && k === 0) return options.left[z] === 'S' ? '.' : options.left[z]!;
    if (options.right && k === wide - 1) return options.right[z] === 'S' ? '.' : options.right[z]!;
    if (options.right && options.thick === 'right' && k === wide - 2 && options.right[z] === 'V') return '.';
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
  if (b.stock.left('3032', back) > 0) b.put('3032', back, x, 2, { level });
  else {
    b.put('3031', back, x, 2, { level });
    for (const k of [4, 5]) b.put('3710', back, x + k, 2, { level, turn: 1 });
  }
}

/** A floor seven wide: a band on the front, and boards that each rest on a side wall. The one nobody sees is `hidden`. */
function floor7(b: Builder, x: number, level: number, hidden: number): void {
  course(b, level, ['wwwwwww', 'xxxxxxw'], C, { x, kinds: SMALL });
  for (const [z, long, rest] of [[2, 0, 4], [4, 3, 0]] as const) {
    b.put('3020', WHITE, x + long, z, { level });
    b.put('3021', z === 2 ? hidden : WHITE, x + rest, z, { level });
  }
}

/**
 * A bow window, six wide and two bricks high: two round corners, each with two gold lattice panes. It stands
 * out one stud from the front, on a course of its own, and its ends rest on the wall behind.
 */
function bow(b: Builder, x: number, level: number, wall: number, pots: readonly (readonly [part: string, color: number])[] = [['24866', PINK], ['24866', GREEN]]): void {
  b.put('2456', wall, x, -1, { level });
  for (const [k, turn] of [[0, 3], [3, 0]] as const) {
    const window = b.put('73878', BROWN, x + k, -1, { level: level + 3, turn });
    for (const n of [0, 1]) b.join('38320', GOLD, isPane, window, nth(isPane, n));
  }
  for (const [i, [part, color]] of pots.entries()) b.put(part, color, x + 5 * i, -1, { level: level + 3 });
}
const isPane: Pick = (c) => c.kind === 'generic';

/** Somebody small: a coat, a head, and something on it. */
function person(b: Builder, x: number, z: number, level: number, coat: readonly (readonly [part: string, color: number])[], face: string, hat: readonly [part: string, color: number], turn = 0): void {
  for (const [part, color] of coat) {
    b.put(part, color, x, z, { level });
    level += part === '6141' ? 1 : 3;
  }
  const head = b.put(face, YELLOW, x, z, { level, turn });
  if (hat[0] === '6141') b.put('6141', hat[1], x, z, { level: level + 3 });
  else b.place(hat[0], hat[1], head);
}

/** A whole minifigure, from its legs up. */
function figure(b: Builder, legs: Placed, { torso: [body, color, yours], face, hat }: { torso: readonly [part: string, color: number, yours?: Named]; face: string; hat: readonly [part: string, color: number] }): void {
  const above = (up: number): Transform => ({ position: [legs.position[0], legs.position[1] - up, legs.position[2]], rotation: legs.rotation });
  b.place(body, color, above(32), { yours });
  const head = b.place(face, YELLOW, above(56));
  // A tall hat stands on the one stud of the head, turned so that the face is between two of its four notches.
  if (hat[0] === '3941') {
    const [c, s] = [Math.cos(Math.PI / 9), -Math.sin(Math.PI / 9)];
    const on = (up: number): Transform => ({ position: [head.position[0], head.position[1] - up, head.position[2]], rotation: [c, 0, s, 0, 1, 0, -s, 0, c] });
    b.place(hat[0], hat[1], on(24));
    b.place('14769', hat[1], on(32));
  }
  else b.place(hat[0], hat[1], head);
}

type Bit = readonly [part: string, color: number, x: number, up: number, turn?: 1];
/** A door two wide, on the two studs of a brick on its side: a leaf, and on it panes, panels and a handle. */
function door(b: Builder, post: Placed, leaf: string, color: number, bits: readonly Bit[]): void {
  const on = b.surface(post, near);
  b.put(leaf, color, 0, 0, { on, turn: 1 });
  for (const [part, tint, x, up, turn] of bits) b.put(part, tint, x, up, { on, level: 1, turn: turn ?? 0 });
}

/** A shutter: a tile that hangs upright from one stud on the front. */
function shutter(b: Builder, x: number, level: number, part: string, color: number): void {
  const post = b.put('87087', WHITE, x, 0, { level });
  b.put(part, color, 0, 0, { on: b.surface(post, near), turn: 1 });
}

/** The two shutters of a window in the left wall of a house. */
function sideShutters(b: Builder, x: number, level: number): void {
  for (const z of [1, 4]) {
    const post = b.put('87087', BLACK, x, z, { level, turn: 3 });
    b.put('2431', BROWN, 0, 0, { on: b.surface(post, near), turn: 1 });
  }
}

/** The warehouse: narrow and tall, a cheese merchant's, with an open loading door and a beam to hoist with. */
function warehouse(b: Builder, x: number): void {
  b.step('Ground floor');
  floor6(b, x, 0, WHITE, GRAY);
  b.step('Barrels');
  for (const level of [1, 4]) b.put('3941', BROWN, x + 2, 3, { level });
  b.put('3062b', BLUE, x + 1, 5, { level: 1 });
  b.step('Gate');
  const post = b.put('11211', DARK, x + 2, 1, { level: 1 });
  for (const level of [4, 7]) b.put('3004', BLACK, x + 2, 1, { level });
  // Old brick shows where the plaster came off.
  b.put('98283', 28, x + 4, 0, { level: 1 });
  b.put('98283', DARK_RED, x, 3, { level: 1, turn: 1 });
  storey(b, x, 1, 'nn..SS', 'n', { thick: 'right', left: 'nnnSSn', right: 'Snnnnn' });
  b.put('98283', DARK_RED, x, 0, { level: 4 });
  storey(b, x, 4, 'SS..nn', 'n', { thick: 'right', left: 'SnVVnn' });
  b.put('6182', GRAY, x + 1, 0, { level: 7 });
  course(b, 7, ['n....n', 'nn..nn', 'V...nn', 'V...nn', 'n...nn', 'n...nn'], C, { x });
  // The studs are its nails.
  door(b, post, '3021', BROWN, [['98138', BLACK, 1, 1]]);
  b.put('98283', DARK_RED, x, 2, { level: 10, turn: 1 });
  course(b, 10, ['n....n', 'nnnnnn', '....nn', '....nn', 'n...nn', 'n...nn'], C, { x });
  b.step('Cheese loft');
  floor6(b, x, 13, WHITE, WHITE);
  for (let i = 0; i < 3; i++) b.put('3022', YELLOW, x + 1, 3);
  b.step('Loft walls');
  for (const k of [1, 4]) shutter(b, x + k, 14, '2431', BROWN);
  b.put('2412b', SILVER, x + 2, 0, { level: 14 });
  for (const level of [14, 17, 20]) b.put('3004', 320, x + 2, 2, { level });
  sideShutters(b, x, 17);
  storey(b, x, 14, 'nSVVSn', 'n', { thick: 'right' });
  storey(b, x, 17, 'nnVVnn', 'n', { thick: 'right', left: 'nSVVSn' });
  storey(b, x, 20, 'nnVVnn', 'n', { thick: 'right', left: 'nnVVnn' });
  b.step('Flour loft');
  floor6(b, x, 23, WHITE, WHITE);
  for (let i = 0; i < 2; i++) b.put('71752', TAN, x + 1, 3);
  b.step('Loading door');
  for (const k of [1, 4]) shutter(b, x + k, 24, '2431', BROWN);
  for (const [k, n] of [[2, 3], [3, 2]] as const) for (let i = 0; i < n; i++) b.put('6141', YELLOW, x + k, 0);
  // Dark behind the opening, so that the cheeses stand out.
  for (const level of [24, 27, 30]) b.put('3004', BLACK, x + 2, 2, { level });
  storey(b, x, 24, 'nS..Sn', 'n', { thick: 'right' });
  sideShutters(b, x, 27);
  storey(b, x, 27, 'nn..nn', 'n', { thick: 'right', left: 'nSVVSn', right: 'nnVVnn' });
  storey(b, x, 30, 'nn..nn', 'n', { thick: 'right', left: 'nnVVnn', right: 'nnVVnn' });
  b.step('Attic');
  floor6(b, x, 33, WHITE, WHITE);
  b.put('2412b', SILVER, x + 2, 0, { level: 34 });
  // Two bricks thick at the sides: the narrow ones are used up below.
  course(b, 34, ['nn..nn', 'nnYYnn', ...Array.from({ length: 4 }, () => 'nn..nn')], C, { x });
  b.step('Gable');
  b.put('3795', WHITE, x, 0, { level: 37 });
  for (const z of [2, 4]) b.put('3795', BROWN, x, z, { level: 37 });
  b.put('3039', WHITE, x, 0, { level: 38, turn: 3 });
  b.put('3003', WHITE, x + 2, 0, { level: 38 });
  b.put('3039', WHITE, x + 4, 0, { level: 38, turn: 1 });
  b.put('3039', WHITE, x + 1, 0, { level: 41, turn: 3 });
  b.put('3039', WHITE, x + 3, 0, { level: 41, turn: 1 });
  b.step('Hoist');
  // A slim beam, right in the middle: it stands on the one stud of a plate that hangs sideways.
  const front = b.put('11211', WHITE, x + 2, 0, { level: 44 });
  b.put('3004', WHITE, x + 2, 1, { level: 44 });
  const middle = b.surface(b.put('15573', WHITE, 0, 0, { on: b.surface(front, near) }), isStud);
  for (let i = 0; i < 2; i++) b.put('3062b', BLACK, 0, 0, { on: middle });
  const eye = b.put('26047', BROWN, 0, 0, { on: middle });
  const hook = b.join('3484', BROWN, isClip, eye, isBar, { turn: 180 });
  const knot = b.join('3062b', BLACK, isBarHole, hook, isBar, { slide: -4 });
  const [cx, cy, cz] = knot.position;
  for (let i = 0; i < 3; i++) b.place('6141', YELLOW, { position: [cx, cy + 24 + 8 * i, cz], rotation: IDENTITY });
  b.step('Cap');
  b.put('37352', WHITE, x + 2, 0, { level: 47 });
  b.put('37352', WHITE, x + 2, 1, { level: 47, turn: 2 });
  b.step('Roof');
  // A vent, which closes the arch at the back.
  b.put('2412b', SILVER, x + 2, 5, { level: 38 });
  for (const z of [2, 3, 4, 5]) b.put('93273', BROWN, x + 1, z, { level: 38, turn: 1 });
  for (const [k, turn] of [[0, 3], [5, 1]] as const) b.put('7835', DARK, x + k, 2, { level: 38, turn });
}

/** The pizzeria: wide and low, with a straight cornice and a pizza in the window. The cook plays the piano upstairs. */
function pizzeria(b: Builder, x: number): void {
  const THICK = Array.from({ length: 4 }, () => 'oo....oo');
  b.step(FIRST_BRICK);
  floor8(b, x, 0, GRAY);
  // The first brick of the wall holds the two plates together.
  b.put('3004', 191, x, 1, { level: 1, turn: 1 });
  b.step('Oven');
  b.put('6182', GRAY, x + 1, 4, { level: 1 });
  for (const level of [1, 4]) b.put('3010', RED, x + 1, 3, { level });
  for (const k of [2, 3]) b.put('6141', FIRE, x + k, 4, { level: 1 });
  b.put('14769p15', TAN, x + 3, 3, { level: 7 });
  b.put('2431', DARK, x + 1, 5, { level: 1 });
  b.step('Shop front');
  b.put('2412b', SILVER, x + 5, 0, { level: 1 });
  b.put('3023b', TURQUOISE, x + 5, 1, { level: 1 });
  const post = b.put('11211', WHITE, x + 5, 1, { level: 2 });
  b.put('3004', TURQUOISE, x + 5, 1, { level: 5 });
  for (const level of [8, 9]) b.put('3023b', TURQUOISE, x + 5, 1, { level });
  b.put('60594', TURQUOISE, x, 0, { level: 1 });
  // One in the window, for all to see.
  b.put('3004', RED, x + 2, 2, { level: 1 });
  const show = b.put('11211', RED, x + 2, 2, { level: 4 });
  b.put('14769p15', TAN, 0, 0, { on: b.surface(show, near) });
  b.put('3622', 191, x + 1, 1, { level: 1 });
  b.put('98138p0a', NOUGAT, x + 1, 1);
  for (const [part, k, z, turn] of [['3004', 4, 0, 1], ['3004', 7, 0, 1], ['3001', 6, 2, 1], ['3622', 0, 3, 1]] as const) b.put(part, 191, x + k, z, { level: 1, turn });
  for (const level of [4, 7]) storey(b, x, level, '....o..o', 'o', { left: '.ooooo', thick: 'right' });
  door(b, post, '3021', TURQUOISE, [['3069b', TURQUOISE, 0, 0], ['6141', SILVER, 0, 1], ['3070b', BLACK, 0, 2], ['3069b', TURQUOISE, 1, 1, 1]]);
  b.step('Living room');
  for (const k of [0, 4]) b.put('3710', WHITE, x + k, 0, { level: 10 });
  course(b, 10, ['xxxxxxxx'], C, { x, z: 1, kinds: SMALL });
  b.put('3035', DARK, x, 2, { level: 10 });
  // The piano: its keys, the case behind them, and a stool.
  for (const level of [11, 14]) b.put('3010', BLACK, x + 2, 3, { level });
  for (const k of [2, 5]) b.put('3005', BLACK, x + k, 4, { level: 11 });
  b.put('3710', WHITE, x + 2, 4, { level: 14 });
  for (const k of [2, 4]) b.put('2412b', BLACK, x + k, 3);
  b.put('3062b', BROWN, x + 3, 5, { level: 11 });
  for (const level of [11, 14, 17]) b.put('3010', level === 11 ? BLACK : 320, x + 2, 2, { level });
  b.step('Bow window');
  course(b, 11, ['o......o', 'oooooooo', ...THICK], C, { x });
  bow(b, x + 1, 11, 191);
  b.step('Living room walls');
  for (const level of [14, 17]) course(b, level, ['o......o', 'o......o', ...THICK], C, { x, tries: 150 });
  b.step('Cornice');
  b.put('3034', WHITE, x, -1, { level: 20 });
  b.put('3460', GRAY, x, 1, { level: 20 });
  b.put('3035', DARK, x, 2, { level: 20 });
  for (const k of [0, 6]) b.put('3069b', WHITE, x + k, -1, { level: 21 });
  b.put('2431', WHITE, x + 2, -1, { level: 21 });
  b.step('Attic');
  for (const k of [1, 5]) b.put('2877', BLACK, x + k, 0, { level: 21 });
  course(b, 21, ['o..oo..o', 'oooooooo', 'oo....oo', 'oo....oo', 'oo....oo', 'oooooooo'], C, { x, tries: 150 });
  b.step('Parapet');
  for (const k of [0, 4]) {
    b.put('3710', WHITE, x + k, 0, { level: 24 });
    b.put('3710', BLACK, x + k, 1, { level: 24 });
  }
  b.put('3035', DARK, x, 2, { level: 24 });
  for (const k of [2, 5]) b.put('3005', WHITE, x + k, 0, { level: 25 });
  const sign = b.put('11211', WHITE, x + 3, 0, { level: 25 });
  for (const k of [0, 6]) b.put('3069b', WHITE, x + k, 0, { level: 25 });
  b.put('3010', WHITE, x + 2, 0, { level: 28 });
  b.put('7835', DARK, x + 2, 0, { level: 31 });
  b.put('14769p15', TAN, 0, 0, { on: b.surface(sign, near) });
  b.step('Roof');
  // From the ridge behind the parapet over a flat deck to a round edge.
  for (const k of [0, 4]) b.put('79756', GRAY, x + k, 1, { level: 25 });
  for (const k of [0, 4]) b.put('3020', DARK, x + k, 2, { level: 25 });
  for (let k = 0; k < 8; k++) b.put('11477', BLACK, x + k, 4, { level: 25, turn: 2 });
  b.step('Chimney');
  b.put('87079', DARK, x, 2, { level: 26 });
  b.put('3068b', BLACK, x + 6, 2, { level: 26 });
  b.put('3003', RED, x + 4, 2, { level: 26 });
  b.put('3022', DARK, x + 4, 2, { level: 29 });
  for (const [k, z] of [[4, 2], [5, 3]] as const) b.put('3062b', BLACK, x + k, z, { level: 30 });
  for (const [k, z] of [[5, 2], [4, 3]] as const) b.put('6141', BLACK, x + k, z, { level: 30 });
}

/** Number Five: a flower shop, seven wide, with a stepped gable. */
function five(b: Builder, x: number): void {
  b.step('Ground floor');
  course(b, 0, ['wwwwwww', 'xxxxxxw'], C, { x, kinds: SMALL });
  b.put('3031', BROWN, x + 3, 2, { level: 0 });
  for (const z of [2, 4]) b.put('3021', BROWN, x, z, { level: 0 });
  for (const k of [0, 6]) b.put('3710', WHITE, x + k, 2, { level: 1, turn: 1 });
  // Ties the front of the floor to the back, and carries the flowers in the window.
  b.put('3003', 323, x + 3, 1, { level: 1 });
  b.step('The florist');
  for (const k of [2, 4]) b.put('3003', BROWN, x + k, 3, { level: 1 });
  b.put('2431', TURQUOISE, x + 2, 4);
  for (const [k, color] of [[3, 323], [4, 2], [5, 2]] as const) b.put('24866', color, x + k, 3);
  b.step('Shop front');
  b.put('58381', WHITE, x, 1, { level: 1, turn: 3 });
  b.put('2412b', SILVER, x + 1, 0, { level: 1 });
  for (const level of [1, 4, 7, 10]) b.put('3005', AZURE, x, 0, { level });
  b.put('60594', TURQUOISE, x + 3, 0, { level: 1 });
  b.put('3004', 323, x + 5, 1, { level: 1 });
  for (const k of [2, 5]) b.put('3005', AZURE, x + k, 2, { level: 1 });
  for (const [k, color] of [[3, PINK], [4, 323], [5, GREEN]] as const) b.put('24866', color, x + k, 1);
  for (const level of [4, 7]) for (const k of [2, 4]) b.put('3004', 272, x + k, 2, { level });
  for (const level of [4, 7]) b.put('3005', AZURE, x + 6, 1, { level });
  b.step('Awning');
  b.put('3020', WHITE, x + 3, -1, { level: 10 });
  b.put('3710', WHITE, x + 3, 1, { level: 10 });
  for (let i = 0; i < 4; i++) b.put('3040b', i % 2 ? GREEN : WHITE, x + 3 + i, -1, { level: 11 });
  b.put('3010', AZURE, x + 3, 1, { level: 11 });
  b.put('3023b', AZURE, x, 0, { level: 13, turn: 1 });
  for (const level of [2, 5, 8, 11]) course(b, level, Array.from({ length: 4 }, () => 'a.....a'), C, { x, z: 2 });

  b.step('First floor');
  // Closes the slit over the door.
  b.put('3023b', AZURE, x + 1, 0, { level: 13 });
  floor7(b, x, 14, 323);
  b.step('Bedroom');
  b.put('3020', WHITE, x + 2, 3, { level: 15 });
  b.put('3069b', WHITE, x + 2, 3, { turn: 1 });
  b.put('3069b', RED, x + 5, 3, { turn: 1 });
  b.put('35787', 25, x + 3, 3);
  b.put('35787', 3, x + 3, 3, { turn: 2 });
  b.put('37352', BROWN, x + 1, 3, { level: 15, turn: 1 });
  b.put('2431', TURQUOISE, x + 1, 5, { level: 15 });
  b.step('Windows');
  for (const level of [15, 18, 21]) for (const k of [1, 4]) b.put('3004', 323, x + k, 2, { level });
  b.put('3069b', DARK, x + 1, 0, { level: 15 });
  for (const [k, part, color] of [[4, '24866', 5], [5, '24866', 2]] as const) b.put(part, color, x + k, 0, { level: 15 });
  for (const level of [15, 18, 21]) storey(b, x, level, 'aVVaVVa', 'a');
  b.step('Attic');
  // The cornice: it stands out one stud, with a gutter on it.
  b.put('3020', WHITE, x, -1, { level: 24 });
  b.put('3021', WHITE, x + 4, -1, { level: 24 });
  b.put('3710', BLACK, x, 1, { level: 24 });
  b.put('3623', BLACK, x + 4, 1, { level: 24 });
  b.put('3031', WHITE, x + 3, 2, { level: 24 });
  for (const k of [0, 1, 2]) b.put('3710', WHITE, x + k, 2, { level: 24, turn: 1 });
  b.put('79756', BLACK, x, -1, { level: 25 });
  for (const k of [4, 5, 6]) b.put('49307', BLACK, x + k, -1, { level: 25 });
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
  const slab = (level: number): void => {
    for (const k of [0, 1]) b.put('3710', WHITE, x + k, 1, { level, turn: 1 });
    b.put('3023b', BLACK, x, 5, { level });
  };
  b.step('Kitchen');
  b.put('3020', BLACK, x, 1, { level: 1, turn: 1 });
  b.put('3023b', BLACK, x, 5, { level: 1 });
  const post = b.put('87087', BLACK, x, 1, { level: 2 });
  b.put('3005', BLACK, x + 1, 1, { level: 2 });
  b.put('3069b', RED, 0, 0, { on: b.surface(post, near), turn: 1 });
  b.put('3005', BLACK, x, 1, { level: 5 });
  b.put('3005', 43, x + 1, 1, { level: 5 });
  black(8, 1);
  b.put('3003', RED, x, 2, { level: 2 });
  b.put('6141', FIRE, x, 3);
  b.put('6141', BLACK, x + 1, 2);
  b.put('3003', BLACK, x, 4, { level: 2 });
  black(5, 5);
  b.put('3003', BLACK, x, 4, { level: 8 });
  b.step('The mapmaker');
  slab(11);
  black(12, 1);
  b.put('3065', GLOW, x, 1, { level: 15 });
  black(18, 1);
  [RED, ORANGE, BLUE, PINK].forEach((color, i) => b.put('3023b', color, x, 2, { level: 12 + i }));
  b.put('15573', DARK, x, 3, { level: 12 });
  person(b, x + 0.5, 3, 13, [['3062b', BLUE]], '3626cp76', ['87991', TAN], 1);
  b.put('3004', 378, x, 4, { level: 12 });
  b.put('3069b', YELLOW, x, 4);
  for (const level of [12, 15, 18]) black(level, 5);
  b.step('The room for the globe');
  slab(21);
  b.put('3065', CLEAR, x, 1, { level: 22 });
  black(25, 1);
  b.put('3262', 322, x, 2, { level: 22 });
  for (const level of [22, 25]) b.put('3003', BLACK, x, 4, { level });
  b.step('Roof');
  slab(28);
  for (const z of [1, 5]) for (const [k, turn] of [[0, 3], [1, 1]] as const) b.put('54200', BLACK, x + k, z, { level: 29, turn });
  b.put('3068b', BLACK, x, 2);
  b.put('3004', RED, x, 4, { level: 29 });
  b.put('3062b', BLACK, x, 4);
  b.put('6141', BLACK, x + 1, 4);
}

/**
 * The painter's: a pink bell gable, a bow window for the studio, a skylight, and on the end wall a tulip two floors high.
 */
function painter(b: Builder, x: number): void {
  const free = b.stock.hold('3010', PINK, 2);
  // The single bricks beside the tulip: so many for each of its rows.
  const single = [1, 1, 3].map((n) => b.stock.hold('3005', PINK, n));
  b.step(FIRST_BRICK);
  floor8(b, x, 0, GRAY);
  // The first brick of the wall holds the two plates together.
  b.put('3010', PINK, x, 0, { level: 1, turn: 1 });
  b.step('Kitchen');
  // A stove with two hot plates and a pan; a table and a stool.
  b.put('3003', BLACK, x + 4, 3, { level: 1 });
  b.put('2412b', SILVER, x + 4, 4);
  b.put('98138', 36, x + 4, 3);
  b.put('3062b', BLACK, x + 5, 3);
  b.put('3003', BROWN, x + 2, 4, { level: 1 });
  b.put('14769', WHITE, x + 2, 4);
  b.put('3062b', BROWN, x + 4, 5, { level: 1 });
  b.step('Front door');
  b.put('2412b', SILVER, x + 1, 0, { level: 1 });
  b.put('58380', WHITE, x + 3, 1, { level: 1, turn: 1 });
  // From the front to the back: the stem of the tulip and its leaves.
  const stem = ['ppSSpp', 'ppGGGp', 'pGpGpG', 'ppSSpp'];
  // Where the stem is alone, it is one brick thin and lies across the wall.
  const across = (level: number): void => {
    for (const [z, color] of [[2, PINK], [3, GREEN]] as const) b.put('3004', color, x + 6, z, { level });
  };
  across(1);
  for (const k of [3, 5]) b.put('98283', GRAY, x + k, 0, { level: 1 });
  for (const [part, k, z, turn] of [['3004', 7, 0, 1], ['3004', 4, 1, 0], ['3005', 6, 1, 0], ['3010', 1, 2, 1], ['3004', 0, 4, 1], ['3004', 7, 4, 1]] as const) b.put(part, PINK, x + k, z, { level: 1, turn });
  b.step('Kitchen window');
  for (const level of [1, 4, 7]) {
    b.put('3004', 226, x + 3, 2, { level });
    // The stem of the tulip reaches in here at the bottom.
    if (level === 1) b.put('3005', BLACK, x + 5, 2, { level });
    else b.put('3004', 226, x + 5, 2, { level });
  }
  for (const [i, level] of [[1, 4], [2, 7]] as const) storey(b, x, level, 'p..wVVVp', 'p', { thick: 'left', right: stem[i]!, back: 'p...VVVp' });
  across(10);
  // The colors one can have, on a board over the window.
  const board = b.surface(b.put('30414', WHITE, x + 3, 0, { level: 10 }), near);
  for (const [i, color] of [36, GLOW, 34, BLUE].entries()) b.put('98138', color, i, 0, { on: board });
  b.put('3004', PINK, x + 7, 0, { level: 10, turn: 1 });
  storey(b, x, 10, 'p..SSSSp', 'p', { thick: 'left', right: 'SSSSpp', back: 'p...pppp' });
  for (const [k, color] of [[4, RED], [5, LIME], [6, BLUE]] as const) b.put('3005', color, x + k, 0, { level: 4 });
  b.step('Studio');
  for (const z of [0, 2, 4]) b.put('3034', WHITE, x, z, { level: 13 });
  // An easel, and a table with paint.
  b.put('3004', WHITE, x + 5, 3, { level: 14 });
  const easel = b.surface(b.put('11211', WHITE, x + 5, 3, { level: 17, turn: 2 }), near);
  b.put('35787', ORANGE, 0, 0, { on: easel });
  b.put('35787', TURQUOISE, 0, 0, { on: easel, turn: 2 });
  b.put('3003', WHITE, x + 2, 3, { level: 14 });
  for (const [k, z, part, color] of [[2, 3, '3062b', BLUE], [3, 3, '3005', RED], [2, 4, '24866', GREEN], [3, 4, '59900', GLOW]] as const) b.put(part, color, x + k, z);
  b.put('2431', TURQUOISE, x + 2, 5, { level: 14 });
  b.step('Bow window');
  // And its flower.
  const bloom = ['ppOOOp', 'pOOOOO', 'pOpOpO', 'pppppp'];
  const row = (level: number, drawing: string, i: number): void => {
    single[i]!();
    course(b, level, [
    `p......${bloom[i]![0]}`, `${drawing}${bloom[i]![1]}`, ...[2, 3, 4, 5].map((z) => `pp.....${bloom[i]![z]}`)], C, { x, tries: 150 });
  };
  row(14, 'ppppppp', 0);
  bow(b, x + 1, 14, PINK, [['59900', RED], ['3062b', BLUE]]);
  for (const level of [14, 17]) b.put('3010', 226, x + 2, 2, { level });
  for (const k of [2, 4]) b.put('3003', 226, x + k, 2, { level: 20 });
  b.step('Studio walls');
  row(17, 'p......', 1);
  row(20, 'p......', 2);
  // Long ones, that reach from the walls over the bow window.
  free();
  for (const k of [0, 4]) b.put('3010', PINK, x + k, 1, { level: 23 });
  course(b, 23, ['p......p', '........', ...[2, 3, 4, 5].map((z) => `pp.....${bloom[3]![z]}`)], C, { x, tries: 150 });
  b.step('The roof of the bow window');
  b.put('3795', BROWN, x + 1, -1, { level: 23 });
  b.put('3666', PINK, x + 1, 0, { level: 24 });
  for (let k = 1; k < 7; k++) b.put('11477', BRIGHT_PINK, x + k, -1, { level: 24 });
  b.step('Gable');
  // Curved bricks at the shoulders, and small curves again at the head.
  b.put('6215', BRIGHT_PINK, x, 0, { level: 26, turn: 2 });
  b.put('6215', BRIGHT_PINK, x + 5, 0, { level: 26 });
  b.put('3003', PINK, x + 3, 0, { level: 26 });
  b.put('2412b', SILVER, x + 3, 0, { level: 29 });
  course(b, 29, ['.pp..pp.', '.ppYYpp.'], C, { x });
  b.put('3795', WHITE, x + 1, 0, { level: 32 });
  b.step('Top of the gable');
  b.put('3003', PINK, x + 3, 0, { level: 33 });
  // The curves are hollow at their high end: a plate fills each.
  for (const k of [2, 5]) b.put('3023b', PINK, x + k, 0, { level: 33, turn: 1 });
  for (const z of [0, 1]) {
    b.put('11477', PINK, x + 1, z, { level: 33, turn: 3 });
    b.put('11477', PINK, x + 5, z, { level: 33, turn: 1 });
  }
  b.put('37352', WHITE, x + 3, 0, { level: 36 });
  b.put('37352', WHITE, x + 3, 1, { level: 36, turn: 2 });
  b.step('Roof');
  for (const z of [2, 5]) for (const k of [0, 4]) b.put('3710', BLACK, x + k, z, { level: 26 });
  for (const k of [0, 6]) b.put('3022', BLACK, x + k, 3, { level: 26 });
  // Sloped to both sides.
  for (const z of [2, 3, 4, 5]) {
    b.put(z < 4 ? '5404' : '61409b', BLACK, x + 6, z, { level: 27, turn: 1 });
    b.put(z < 4 ? '11477' : '61409b', BLACK, x, z, { level: 27, turn: 3 });
  }
  b.step('Skylight');
  for (const z of [2, 4]) {
    b.put('3039', CLEAR, x + 2, z, { level: 27, turn: 3 });
    b.put('3039', CLEAR, x + 4, z, { level: 27, turn: 1 });
  }
  b.put('87079', DARK, x + 3, 2, { level: 30, turn: 1 });
}

/** Two large plates, the water in front, and the quay a brick higher, on which the houses stand. */
function quay(b: Builder): void {
  b.step('Base');
  for (const x of [0, 16]) b.put('69958', DARK, x, -10, { level: -5 });
  for (const x of [0, 16]) for (const [k, z, turn] of [[7, -8, 1], [2, -3, 0], [10, -3, 0], [7, 0, 1]] as const) b.put('3020', !x ? BLACK : z < -5 || z === 0 ? RED : 226, x + k, z, { level: -4, turn });
  for (const z of [-8, 0]) b.put('3020', RED, 15, z, { level: -4, turn: 1 });
  // The notches at the edge, all in the gray of the base.
  for (const k of [2, 10, 18, 26]) {
    b.put('2431', DARK, k, -10, { level: -4 });
    // Two short ones where the long ones run out; their round ends hardly show.
    if (k === 2) b.put('3710', DARK, k, 5, { level: -4 });
    else for (const i of [0, 2]) b.put('35480', DARK, k + i, 5, { level: -4 });
  }
  for (const k of [0, 31]) {
    b.put('3710', DARK, k, 0, { level: -4, turn: 1 });
    b.put('2431', DARK, k, -8, { level: -4, turn: 1 });
  }
  b.step('Water');
  for (const x of [4, 18]) b.put('3033', TURQUOISE, x, -10, { level: -3 });
  for (const x of [14, 16]) for (const z of [-10, -7]) b.put('3021', TURQUOISE, x, z, { level: -3, turn: 1 });
  // At both ends long waves tie the small plates to the large ones.
  b.step('Water at the ends');
  for (const z of [-10, -8, -6]) b.put('3020', TURQUOISE, 0, z, { level: -3 });
  for (const [x, z] of [[1, -10], [3, -8], [2, -6]] as const) b.put('2431', TURQUOISE, x, z, { level: -2 });
  b.step('Water at the other end');
  for (const x of [28, 30]) for (const z of [-10, -7]) b.put('3021', TURQUOISE, x, z, { level: -3, turn: 1 });
  for (const z of [-9, -7]) b.put('2431', TURQUOISE, 27, z, { level: -2 });
  b.step('Quay wall');
  for (let x = 0; x < 32; x += 4) for (const z of x < 24 ? [-4, 0, 4] : [0, 4]) b.put('3001', BLACK, x, z, { level: -3 });
  for (const x of [0, 30]) b.put('3003', BLACK, x, 2, { level: -3 });
  // What only the paving holds goes on with it.
  b.step('Corner');
  b.put('3003', BLACK, 0, -2, { level: -3 });
  b.put('2431', GRAY, 0, -4, { level: 0, turn: 1 });
  b.step('Where the painter will stand');
  for (const x of [24, 26, 28]) b.put('3001', BLACK, x, -4, { level: -3, turn: 1 });
  b.put('3020', DARK, 25, -4, { level: 0, turn: 1 });
  b.put('33909', DARK, 27, -4, { level: 0, turn: 2 });
  b.step('The other corner');
  b.put('3001', BLACK, 30, -4, { level: -3, turn: 1 });
  b.put('7835', DARK, 31, -4, { level: 0, turn: 1 });
  b.put('87079', DARK, 27, -2, { level: 0 });
  b.step('Under the lamp and the cook');
  b.put('3001', BLACK, 7, -2, { level: -3 });
  b.put('3001', BLACK, 11, -2, { level: -3 });
  b.put('87079', DARK, 11, -4, { level: 0, turn: 1 });
  b.step('Paving');
  for (let x = 1; x < 31; x += 2) {
    if ([1, 7, 11, 13, 25, 27, 29].includes(x)) continue;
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
  b.put('3068b', DARK, 13, -2, { level: 0 });
  b.put('3941', BROWN, 1, -2, { level: 0 });
  b.put('2431', GRAY, 0, 0, { level: 0, turn: 1 });
  b.put('3069b', GRAY, 0, 4, { level: 0, turn: 1 });
  b.step('Steps');
  b.put('3710', GRAY, 10, -5, { level: -2 });
  b.put('2431', GRAY, 10, -5, { level: -1 });
  b.put('2431', GRAY, 10, -6, { level: -2 });
  b.step('The cook');
  b.put('3069b', DARK, 7, -4, { level: 0 });
  b.put('3068b', DARK, 7, -2, { level: 0 });
  b.put('3023b', BLACK, 7, -3, { level: 0 });
  figure(b, b.put('73200b-f1', 272, 7, -3, { level: 1, yours: { part: '970c05' } }), {
    torso: ['76382', WHITE, { part: '973c27h01pr0068', look: 'black stripes' }], face: '3626cp72', hat: ['3941', WHITE],
  });
  b.step('The painter');
  figure(b, b.put('73200b-f1', BLUE, 25, -2, { level: 1, yours: { part: '970c28' } }), {
    torso: ['76382', WHITE, { part: '973c27h01pr4202', look: 'blue overalls' }], face: '3626cp76', hat: ['62711', 308],
  });
  for (const [x, color] of [[25, 36], [26, FIRE]] as const) b.put('6141', color, x, -4);
  b.put('3004', TAN, 27, -4, { level: 1 });
  // The canal at sunset, and two dabs of paint.
  const canvas = b.surface(b.put('11211', TAN, 27, -4, { level: 4 }), near);
  b.put('3021', TAN, 0, -1, { on: canvas, turn: 1 });
  b.put('35787', ORANGE, 0, 0, { on: canvas, level: 1 });
  b.put('35787', TURQUOISE, 0, 0, { on: canvas, level: 1, turn: 2 });
  for (const [k, color] of [[0, 36], [1, BLUE]] as const) b.put('98138', color, k, -1, { on: canvas, level: 1 });
  b.step('Waves');
  // Darker in the shade of the quay.
  for (const x of [0, 4, 14, 18, 22, 27]) b.put('3710', 272, x, -5, { level: -2 });
  for (const [x, z] of [[7, -6], [8, -5], [15, -6], [18, -6], [20, -6], [26, -6]] as const) b.put('3069b', 33, x, z, { level: -2 });
  // Long ripples, staggered over the whole canal, and behind the boat its wake.
  for (const [x, z] of [[11, -10], [6, -9], [12, -8], [8, -7], [22, -8], [22, -6]] as const) b.put('2431', TURQUOISE, x, z, { level: -2 });
  b.put('87079', TURQUOISE, 23, -10, { level: -2 });
  for (const [x, z] of [[15, -10], [14, -9], [11, -8], [12, -7], [5, -10], [0, -8], [7, -8], [31, -9], [26, -8], [31, -7]] as const) b.put('98138', 43, x, z, { level: -2 });
  b.step('Rowing boat');
  b.put('43713', DARK, 16, -10, { level: -2, turn: 1 });
  const legs = b.put('73200b-f1', 379, 17, -9, { level: -1, yours: { part: '970c24' } });
  b.step('Tulips for the shop');
  figure(b, legs, { torso: ['76382puj', RED], face: '3626cp79', hat: ['2514', GRAY] });
  for (const [i, [x, z]] of ([[20, -9], [21, -9], [20, -8], [21, -8]] as const).entries()) b.put('6141', i % 3 ? 36 : FIRE, x, z);
}

export default {
  title: 'Number Five and a Half',
  description: 'Four houses on a canal, and a fifth that is on no map.',
  sets: SETS,
  perStep: 7,
  // Both plates, then the brick across them: otherwise the step shows a plate pushed in from below.
  along: { [FIRST_BRICK]: ([, y]) => -y },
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
