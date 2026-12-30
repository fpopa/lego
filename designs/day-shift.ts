import type { Design } from '../src/design/design.ts';
import { BRICKS, course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isBar, isStud, nth, type Builder, type Pick, type Placed, type Surface } from '../src/design/builder.ts';
import { add, compose, IDENTITY, scale, turn, type Mat3, type Transform, type Vec3 } from '../src/transform.ts';
import { inHand, person } from './people.ts';
import { SETS } from './more-sets.ts';

const [BLACK, BLUE, GREEN, RED, YELLOW, WHITE, TAN, ORANGE, PINK, BROWN, LIGHT, DARK, NOUGAT] = [0, 1, 2, 4, 14, 15, 19, 25, 29, 70, 71, 72, 84];
const [TURQUOISE, RUST, GILT, NAVY, SKY, AZURE, AQUA, SILVER, GOLD] = [3, 484, 191, 272, 322, 321, 323, 179, 297];
/** `H`, `h` and `x` are for what nobody looks at. */
const C: Palette = {
  K: BLACK, W: WHITE, A: AZURE, N: NAVY, P: PINK, Q: AQUA, O: GILT, R: RED, D: 320, B: BROWN, L: 226, T: [TAN, 28], V: 5, y: 46, E: WHITE,
  H: 84, h: [72, 0, 14, 2, 28, 322, 30, 15], G: [72, 0, 28], x: [84, 27, 5],
};
const NARROW = { part: '3010', long: 4, deep: 1 };
const isFoot: Pick = (c) => c.kind === 'cylinder' && c.gender === 'female' && c.axis[1] < -0.99;
const isPane: Pick = (c) => c.kind === 'generic' && c.group === 'win-1-2-2';
const isLeaf: Pick = (c) => c.kind === 'fingers' && c.group === 'door';
const near: Pick = facing(isStud, [0, 0, -1]);

/** The sky turns around this line, from front to back: in the middle of the house, 14 LDU above the brick at level 25. */
export const AXLE = { x: 240, y: -214 } as const;
const SKY_Z = 9;
/** Half the width of its rows, from the horizon up. */
const HALF = [9, 9, 9, 8, 8, 7, 5, 3];

/** Where the sky is when the crank has turned by an angle, in degrees. At 0 it is day. */
export function skyAt(turned: number): Transform {
  const a = (turned * Math.PI) / 180;
  const rotation: Mat3 = [Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a), 0, 0, 0, 1];
  const middle: Vec3 = [AXLE.x, AXLE.y, 0];
  return { rotation, position: add(middle, scale(turn(rotation, middle), -1)) };
}

/** Rows of the sky from the horizon out. Letters in the middle stand for clouds and stars; the rest is filled. */
const DAY = ['Q'.repeat(18), 'AAAAAAAAAAAAWWWWAA', '', 'AAAAAAAAAAAAAAAA', '', 'AWWWAAAAAAAAAA', '', ''];
const row = (k: number, fill: string, drawn = ''): string => drawn || fill.repeat(2 * HALF[k]!);

function sky(b: Builder): void {
  const lay = (k: number, r: string): void => { course(b, 25 + 3 * k, [r], C, { x: 12 - HALF[Math.abs(k)]!, z: SKY_Z }); };
  const holder = (k: number): Placed => b.put('30414', k < 0 ? BLUE : WHITE, 10, SKY_Z, { level: 25 + 3 * k });
  const around = (k: number, r: string): Placed => {
    const from = HALF[Math.abs(k)]! - 2;
    lay(k, r.slice(0, from) + '....' + r.slice(from + 4));
    return holder(k);
  };
  b.step('Night');
  const stars = (k: number, ...at: number[]): string => [...row(k, 'K')].map((c, i) => (at.includes(i) ? 'y' : c)).join('');
  lay(-7, row(7, 'K'));
  lay(-6, stars(6, 2));
  lay(-5, '....KKKKKK....');
  const clouds = [5, 15].map((x) => b.put('30414', WHITE, x, SKY_Z, { level: 10 }));
  const moon = around(-4, row(4, 'K'));
  lay(-3, stars(3, 2, 13));
  for (let k = 2; k > 0; k--) lay(-k, row(k, 'N'));
  b.step('The horizon');
  b.put('32064c', AZURE, 11, SKY_Z, { level: 25 });
  lay(0, 'P'.repeat(8) + '..' + 'P'.repeat(8));
  b.step('Day');
  for (let k = 1; k < 4; k++) lay(k, row(k, 'A', DAY[k - 1]));
  const sun = around(4, row(4, 'A'));
  lay(5, row(5, 'A', DAY[5]));
  // Narrower than the night at its rim, for the balance.
  lay(6, '.AAAAAAAA.');
  lay(7, '.AAAA.');

  b.step('The sun goes on');
  b.assembly('sun', 'The sun', () => sunshine(b, b.surface(sun, nth(near, 0))));
  b.step('The moon');
  const under = b.surface(moon, nth(near, 0));
  b.put('4032a', GREEN, 1, 0, { on: under });
  b.put('44375b', WHITE, 1, 0, { on: under });
  // Asleep, and the right way up only on the stage.
  for (const x of [1, 2]) b.put('98138p0c', WHITE, x, 0, { on: under, turn: 2 });
  for (const x of [1, 2]) b.put('98138', 37, x, 1, { on: under });

  // By their weight as well: the sun is heavier than the moon, and would not stay up without them.
  b.step('Clouds for the night');
  for (const cloud of clouds) {
    const on = b.surface(cloud, nth(near, 0));
    b.put('3003', WHITE, 1, 0, { on });
    for (const [x, turn] of [[0, 3], [3, 1]] as const) b.put('37352', WHITE, x, 0, { on, turn });
    for (const z of [0, 1]) b.put('3069b', LIGHT, 1, z, { on });
  }
  b.step('The axle');
  b.place('87083', 72, { position: [AXLE.x, AXLE.y, SKY_Z * 20 - 2 + 40], rotation: [0, 0, 1, 0, 1, 0, -1, 0, 0] });
}

/** The sun has a face, and rays; it is put together on the table. */
function sunshine(b: Builder, on: Surface): void {
  b.step('The sun');
  for (const x of [-3, 3]) b.put('3710', YELLOW, x, 0, { on });
  b.put('3795', YELLOW, 1, -1, { on, turn: 1 });
  const flat = { on, level: 0 };
  for (const x of [-3, 3]) b.put('3710', YELLOW, x, -1, flat);
  b.put('3022', YELLOW, 1, -3, flat);
  b.put('3032', YELLOW, -1, -2, { on });
  for (const z of [-3, 2]) b.put('3710', YELLOW, 0, z, { on });
  for (const [x, z, turn] of [[1, 4, 2], [6, -1, 1], [-3, -1, 3]] as const) b.put('85984', YELLOW, x, z, { on, turn });
  b.step('Its face');
  for (const x of [0, 2]) for (const z of [-2, 0]) b.put('3022', YELLOW, x, z, { on });
  for (const x of [0, 3]) b.put('98138p07', WHITE, x, 0, { on });
  b.put('1748', PINK, 1, -1, { on });
  // Flat, or they would brush the tree as the sun goes by.
  for (const [x, z] of [[0, -3], [3, -3], [4, -2], [4, 1], [3, 2], [0, 2], [-1, 1], [-1, -2]] as const) b.put('6141', 57, x, z, { on });
}

function crank(b: Builder): void {
  b.step('The crank');
  const hub = b.place('3941', BROWN, { position: [AXLE.x, AXLE.y, 264], rotation: [1, 0, 0, 0, 0, 1, 0, -1, 0] });
  const on = b.surface(hub, nth(isStud, 0));
  b.put('11213', BROWN, -2, -2, { on });
  // A hub, and two handles across from each other.
  b.put('14769', DARK, 0, 0, { on });
  for (const [x, z] of [[-2, 0], [3, 1]] as const) b.put('3062b', BLACK, x, z, { on });
}

/** Red has plenty of these; its narrow bricks are for the curtain. */
const BIG = BRICKS.filter((k) => k.deep === 2);
const times = (n: number, c: string): string => c.repeat(n);
/** The front: x -2 to 25, z 0 and 1. The house behind it: x 0 to 23, z 2 to 11. The stage is the top of level 24. */
const [LEFT, STAGE] = [-2, 25];

/** The back of the house, with room for the post in the middle. */
const BACK = times(11, 'H') + '..' + times(11, 'H');
const BACK_KINDS = [...BIG, NARROW, { part: '3004', long: 2, deep: 1 }];

type Laid = readonly [part: string, color: number, x: number, z: number, turn?: number];

/** Strip by strip from the front, each tied to the one before by smooth slabs over the seams. */
function ground(b: Builder): void {
  const lay = (title: string, level: number, pieces: readonly Laid[]): void => {
    b.step(title);
    for (const [part, color, x, z, turn = 0] of pieces) b.put(part, color, x, z, { level, turn });
  };
  lay('The ground', 0, [
    ['91988', DARK, -2, -1], ['91988', DARK, 12, -1], ['3034', LIGHT, -2, 1], ['3034', ORANGE, 6, 1], ['3034', ORANGE, 14, 1],
  ]);
  lay('The edge of the cellar floor', 1, [2, 6, 10, 14, 18].map((x): Laid => ['87079', DARK, x, 0]));
  lay('More ground', 0, [['3020', LIGHT, 22, 1], ['3035', DARK, -2, 3], ['3035', DARK, 6, 3], ['3035', DARK, 14, 3], ['3020', LIGHT, 22, 3], ['3020', DARK, 22, 5]]);
  lay('The cellar floor', 1, [
    ...[2, 6, 10, 14, 18].map((x): Laid => ['87079', DARK, x, 2]), ['87079', LIGHT, -2, 2, 1], ['87079', LIGHT, 24, 2, 1],
  ]);
  lay('The ground at the back', 0, [['3029', DARK, -2, 7], ['3035', DARK, 10, 7], ['3035', DARK, 18, 7]]);
  lay('The cellar floor goes on', 1, [
    ...[2, 6, 10, 14, 18].map((x): Laid => ['87079', DARK, x, 6]), ...[10, 14].map((x): Laid => ['87079', DARK, x, 4]), ['3020', BLACK, 24, 6, 1],
  ]);
  lay('Grass', 0, [['3035', GREEN, -2, 11], ['3035', GREEN, 6, 11], ['3035', GREEN, 14, 11], ['3031', GREEN, 22, 11]]);
  b.step('The foot of the back wall');
  course(b, 1, [BACK, BACK], C, { z: 10, kinds: BACK_KINDS });
  lay('The edge of the pavement', 1, [-2, 2, 6, 10, 14, 18, 22].map((x): Laid => ['2431', DARK, x, -1]));
}

/** The moon hangs down here while the sun shines. */
function cellar(b: Builder): void {
  b.step('The moon is polished');
  b.put('3003', 28, 7, 4, { level: 1 });
  const him = person(b, { x: 8, z: 4, level: 4, turn: 1 }, {
    legs: ['73200b-f1', BLUE, { part: '970c28' }], torso: ['76382', BLUE, { part: '973c28h01' }], face: '3626cp72', hat: ['2514', LIGHT],
  });
  const mop = inHand(b, him, 1, '30374', LIGHT, [0, 58, 0], 'y');
  b.place('59900', WHITE, compose(mop, { position: [0, 0, 0], rotation: IDENTITY }));
  b.put('92926', LIGHT, 4, 4, { level: 1, turn: 1 });
  b.step('A table with the tea');
  for (const x of [18, 21]) for (const z of [4, 5]) b.put('3062b', RUST, x, z, { level: 1 });
  b.put('3020', TAN, 18, 4, { level: 4 });
  b.put('3899', SILVER, 19, 4, { level: 5 });
}

/** Where the crank is turned from. */
function platform(b: Builder): void {
  b.step('The posts of the gallery');
  for (let level = 1; level < 16; level += 3) b.put('3062b', BLACK, 23, 14, { level });
  b.put('6141', BLACK, 23, 14, { level: 16 });
  b.step('And a ladder');
  for (const level of [1, 4, 7, 11, 14]) {
    if (level === 11) b.put('4175', DARK, 16, 13, { level: 10, turn: 3 });
    b.put('3004', BLACK, 16, 13, { level });
  }
  b.put('4175', DARK, 16, 13, { level: 17, turn: 3 });
  b.step('The gallery floor');
  course(b, 16, [times(5, 'x'), times(5, 'x')], { ...C, x: [72, 0, 14, 4] }, { x: 19, z: 10, kinds: PLATES });
  course(b, 17, Array.from({ length: 5 }, (_, z) => (z < 3 ? 'G' : '.') + times(7, 'G')), C, { x: 16, z: 10, kinds: PLATES });
  course(b, 18, Array.from({ length: 5 }, () => times(8, 'T')), C, { x: 16, z: 10, kinds: PLATES });
}

/** Two walls, two bricks thick: a pair of lit windows in each, and the stage door in the right one. */
function walls(b: Builder, from: number, to: number, free?: () => void): void {
  for (let level = from; level < to; level += 3) {
    const glass = level === 31 || level === 34;
    const door = level < 19;
    const band = level === 22;
    const gallery = level === 16;
    const rows = Array.from({ length: 8 }, (_, z) => {
      if (band) return 'W' + (z < 5 ? '.' : 'x') + times(20, '.') + (z < 5 ? '.' : 'x') + 'W';
      const pane = glass && z >= 2 && z < 6;
      const board = level === 10 && z < 4;
      const lamp = level === 19 && (z === 4 || z === 5);
      return (pane ? '.L' : board ? '..' : 'RR') + times(20, '.') + (pane ? 'L.' : lamp ? '..' : door && z >= 4 ? 'K.' : 'RR');
    });
    course(b, level, rows, C, { z: 2, ...(!band && { kinds: [...BIG, NARROW] }) });
    if (level === 10) {
      programme(b, b.put('30414', WHITE, 0, 2, { level, turn: 3 }));
      b.step('The walls, higher');
      b.put('3010', RED, 1, 2, { level, turn: 1 });
    }
    if (level === 19) b.put('3004', BLACK, 22, 6, { level, turn: 1 });
    if (level === 19) b.put('11477', 46, 0, 0, { on: b.surface(b.put('11211', RED, 23, 6, { level, turn: 1 }), nth(near, 0)) });
    if (level === 31) {
      for (const [x, color] of [[0, TAN], [23, WHITE]] as const) for (const z of [4, 6]) {
        const frame = b.put('60592', color, x, z, { level, turn: x === 0 ? 3 : 1 });
        b.join('38320', GOLD, isPane, frame, isPane);
      }
    }
    if (level === 1) b.join('60623', YELLOW, isLeaf, b.put('60596', BLACK, 23, 6, { level, turn: 1 }), isLeaf, { turn: 15 });
    // The back of the house is a frame around the sky.
    const half = level < 10 ? 10 : level < 13 ? 4 : level < 37 ? 2 : level < 43 ? 4 : level < 46 ? 6 : 10;
    const right = gallery ? '.' : 'H';
    const middle = times(20 - 2 * half, '.');
    // White stones around it, long and short in turn, so that each holds on to the wall; the longest reach over the opening.
    const stones = level < 13 ? '' : times(level === 37 || level === 43 ? 4 : level % 2 ? 2 : 1, 'W');
    const wall = times(half + 2 - stones.length, 'H');
    const line = wall + stones + middle + (gallery ? times(half + 2, right) : stones + wall);
    const back = [0, 1].map(() => (level < 10 ? BACK : level === 46 ? times(6, 'H') + times(12, '.') + times(6, 'H') : line));
    if (level > 1) course(b, level, back, C, { z: 10, resting: true, kinds: BACK_KINDS });
    if (level === 46) free?.();
    if (level === 46) for (const x of [6, 12]) b.put('2456', WHITE, x, 10, { level });
    if (gallery) platform(b);
  }
}

/** A poster, upright on the four studs of a brick in the front. */
function poster(b: Builder, x: number, level: number, night: boolean): void {
  const on = b.surface(b.put('30414', WHITE, x, 0, { level }), nth(near, 0));
  b.put('3010', WHITE, x, 1, { level });
  b.put('3031', night ? NAVY : BLUE, 0, -2, { on });
  if (night) {
    for (const z of [-2, 1]) b.put('2431', NAVY, 0, z, { on });
    b.put('14769', WHITE, 1, -1, { on });
    for (const x of [0, 3]) for (const z of [-1, 0]) b.put('98138', 46, x, z, { on });
  } else {
    // The one on the stage, but small.
    for (const z of [-1, 0]) b.put('3023b', YELLOW, 1, z, { on });
    for (const [x, z, turn] of [[1, 1, 2], [3, -1, 1], [0, -1, 3]] as const) b.put('85984', YELLOW, x, z, { on, turn });
    b.put('3069b', YELLOW, 1, -2, { on });
    for (const x of [0, 3]) for (const z of [-2, 1]) b.put('98138', 43, x, z, { on });
    for (const x of [1, 2]) b.put('98138p07', WHITE, x, 0, { on });
  }
}

function piers(b: Builder, from: number, to: number): void {
  for (let level = from; level < to; level += 3) {
    const c = level < 22 ? 'W' : 'O';
    const box = level === 28;
    if (level === 13) { poster(b, -2, level, false); poster(b, 22, level, true); }
    else if (box) {
      for (const x of [-2, 0, 22, 24]) b.put('3001', GILT, x, -2, { level, turn: 1 });
    } else {
      // A niche, so that there is room to stand.
      const niche = level >= 31;
      course(b, level, [niche ? (level >= 40 ? 'W..W' : 'O..O') : times(4, c), niche ? 'WWWW' : times(4, c)].map((r) => r + times(20, '.') + r), C, { x: LEFT });
    }
  }
}

/** The boxes for the best seats, one on each side of the stage. */
function boxes(b: Builder): void {
  b.step('Under the best seats');
  for (const x of [-2, 0, 22, 24]) b.put('3660b', RED, x, -2, { level: 25 });
  b.step('The best seats');
  for (const x of [-1, 23]) {
    b.put('3004', GILT, x, -1, { level: 31 });
    b.put('3023b', BLACK, x, -1);
  }
  for (const x of [-2, 22]) {
    b.put('15332', WHITE, x, -2, { level: 31 });
    b.put('3710', RED, x, -2);
  }
  const lady = person(b, { x: -1, z: -1, level: 35 }, {
    legs: ['73200b-f1', NAVY, { part: '970c05' }], torso: ['76382', 28, { part: '973c34h01pr0002', look: 'an orange shirt under the jacket' }], face: '3626cp76', hat: ['87990', 308], look: -35,
  });
  inHand(b, lady, 1, '30162', LIGHT, [-6, 0, -0.5], 'z', 0);
  person(b, { x: 23, z: -1, level: 35 }, {
    legs: ['73200b-f1', NAVY, { part: '970c05' }], torso: ['76382', WHITE, { part: '973c27h01pr0068', look: 'black stripes on the shirt' }], face: '3626cp73', hat: ['87991', TAN], look: 35,
  });
}

/** Folds: every second one stands a stud back and is darker. A golden cord holds each half aside, and carries the wide part above it. */
function curtains(b: Builder): void {
  b.step('The curtain');
  const CORD = 34;
  for (let level = STAGE; level < 49; level += 3) {
    if (level === CORD) {
      for (const x of [2, 18]) b.put('3001', GILT, x, 2, { level });
      continue;
    }
    const side = (z: number): string => [z > 0 ? 'B' : '.', z < 2 ? 'R' : '.', z > 0 && level > CORD ? 'D' : '.', z < 2 && level > CORD ? 'R' : '.'].join('');
    course(b, level, [0, 1, 2].map((z) => side(z) + times(12, '.') + [...side(z)].reverse().join('')), C, { x: 2, z: 2 });
  }
}

/** The stage is put together on the table, and comes down between the walls. */
function floor(b: Builder): void {
  b.step('Under the stage');
  course(b, 21, Array.from({ length: 6 }, (_, z) => times(20, z < 2 ? 'E' : 'h')), C, { kinds: PLATES, x: 2, z: 1 });
  course(b, 22, Array.from({ length: 5 }, () => times(22, 'h')), C, { kinds: PLATES, x: 1, z: 2 });
  b.step('The edge of the stage');
  for (const x of [2, 6, 10, 14, 18]) {
    const on = b.surface(b.put('30414', WHITE, x, 1, { level: 22 }), nth(near, 0));
    for (const i of [0, 2]) b.put('2412b', SILVER, i, 0, { on });
  }
  b.step('The stage');
  course(b, 23, Array.from({ length: 5 }, () => times(22, 'h')), C, { kinds: PLATES, x: 1, z: 2 });
  course(b, 24, Array.from({ length: 5 }, () => 'h' + times(20, 'B') + 'h'), C, { kinds: PLATES, x: 1, z: 2 });
  b.step('Footlights');
  for (const x of [2, 6, 10, 14, 18]) b.put('3710', RED, x, 1);
  for (let x = 2; x < 22; x += 2) b.put('49307', BLACK, x, 1);
  for (let x = 3; x < 22; x += 2) b.put('3024', 46, x, 1);
}

function scenery(b: Builder): void {
  b.step('A painted landscape');
  b.put('3039', GREEN, 9, 5, { turn: 3 });
  b.put('3003', GREEN, 11, 5);
  b.put('3001', GREEN, 13, 5);
  b.put('3004', GREEN, 17, 5, { turn: 1 });
  b.put('3039', GREEN, 18, 5, { turn: 1 });
  b.put('3039', GREEN, 11, 5, { turn: 3 });
  b.put('3039', GREEN, 13, 5, { turn: 1 });
  b.put('2435', GREEN, 6, 3);
  b.step('A house in it');
  for (const x of [15, 16]) b.put('3005', x === 15 ? 46 : WHITE, x, 5);
  b.put('3004', WHITE, 15, 6);
  b.put('3039', RED, 15, 5);
}

/** A face of a mask: two eyes, and below them a mouth in the middle. */
function mask(b: Builder, on: Surface, x: number, smiles: boolean): void {
  b.put('3022', WHITE, x, 0, { on });
  b.put('3023b', WHITE, x, 1, { on });
  const jaw = b.put('15573', WHITE, x, 0, { on });
  b.join('98138p2n', WHITE, isFoot, jaw, isStud, { turn: smiles ? 0 : 180 });
  for (const i of [0, 1]) b.put(smiles ? '98138p0b' : '98138p0c', WHITE, x + i, 1, { on });
}

function header(b: Builder): void {
  b.step('The top of the front');
  for (const x of [-2, 22]) b.put('3001', GILT, x, 0, { level: 49 });
  for (let x = 2; x < 22; x += 2) b.put('3001', GILT, x, 0, { level: 49, turn: 1 });
  b.step('A cornice');
  for (const x of [-2, 6, 14]) b.put('3034', WHITE, x, -1, { level: 52 });
  b.put('3020', WHITE, 22, -1, { level: 52 });
  course(b, 52, [times(28, 'W')], C, { x: LEFT, z: 1, kinds: PLATES });
  for (let x = LEFT; x < 26; x += 2) b.put('2412b', SILVER, x, -1);
  b.step('The gable');
  for (const x of [-2, 24]) b.put('3003', GILT, x, 0, { level: 53 });
  for (const [x, turn] of [[2, 3], [19, 1]] as const) b.put('24309', WHITE, x, 0, { level: 53, turn });
  course(b, 53, [times(14, 'O'), times(14, 'O')], C, { x: 5 });
  // The slopes on top are hollow at their high ends.
  for (const x of [8, 15]) b.put('3023b', ORANGE, x, 0, { level: 56, turn: 1 });
  for (const [x, turn] of [[6, 3], [15, 1]] as const) b.put('24309', WHITE, x, 0, { level: 56, turn });
  const holder = b.put('30414', WHITE, 10, 0, { level: 56 });
  course(b, 56, ['O....O', 'OOOOOO'], C, { x: 9 });
  const on = b.surface(holder, nth(near, 0));
  mask(b, on, 0, true);
  mask(b, on, 2, false);
  for (const [x, turn] of [[10, 3], [12, 1]] as const) b.put('3039', GILT, x, 0, { level: 59, turn });
  b.step('Flags');
  for (const x of [-2, 25]) {
    b.put('3062b', BLACK, x, 0);
    b.place('4495b', GOLD, { position: [x * 20 + 10, -62 * 8, 10], rotation: x < 0 ? [0, 0, 1, 0, 1, 0, -1, 0, 0] : [0, 0, -1, 0, 1, 0, 1, 0, 0] });
  }
}

/** The roof lifts off in one piece: it is put together on the table. */
function roof(b: Builder): void {
  b.step('The frame of the roof');
  for (const z of [2, 10]) {
    b.put('4282', DARK, 0, z, { level: 52 });
    b.put('3034', LIGHT, 16, z, { level: 52 });
  }
  // The slopes leave two holes between them; these close them from below.
  for (const x of [6, 14]) b.put('3031', BLACK, x, 5, { level: 52 });
  b.step('The roof');
  for (const x of [0, 8, 16]) {
    b.put('71771', DARK, x, 2, { level: 53 });
    b.put('71771', DARK, x, 7, { level: 53, turn: 2 });
  }
  for (const x of [6, 14]) {
    b.put('3020', BLACK, x, 6, { level: 53 });
    b.put('87079', DARK, x, 6);
  }
}

function chimneys(b: Builder): void {
  b.step('Two chimneys');
  // So that no studs show below the edge of the roof.
  for (const x of [0, 22]) for (const z of [4, 8]) b.put('3022', DARK, x, z, { level: 52 });
  for (const x of [0, 22]) {
    for (const level of [52, 55]) b.put('3003', NOUGAT, x, 6, { level });
    b.put('3022', BLACK, x, 6);
  }
}

/** What is on: a sun and a moon, each with its time, and somebody who reads it. */
function programme(b: Builder, holder: Placed): void {
  b.step('The programme');
  const on = b.surface(holder, nth(near, 0));
  b.put('3031', BROWN, 0, -2, { on });
  for (const [z, dot, color] of [[0, '6141', YELLOW], [-1, '98138', LIGHT]] as const) {
    b.put(dot, color, 0, z, { on });
    b.put('3069b', LIGHT, 1, z, { on });
    b.put('98138p2k', WHITE, 3, z, { on });
  }
  for (const z of [-2, 1]) b.put('2431', TURQUOISE, 0, z, { on });
  b.put('3020', 28, -2, 6, { level: 1, turn: 1 });
  person(b, { x: -2, z: 7, level: 2, turn: 1 }, {
    legs: ['73200b-f1', 379, { part: '970c24' }], torso: ['76382', ORANGE, { part: '973c34h03pr0003', look: 'a print on the front' }], face: '3626cp0c', hat: ['87991', TAN],
  });
}

/** Somebody small waits at the stage door, with a flower. */
function stageDoor(b: Builder): void {
  b.step('The stage door');
  const fan = person(b, { x: 25, z: 8, level: 2, turn: 3 }, {
    legs: ['37364', BLUE], torso: ['76382', 10, { part: '973c06h01pr6965', look: 'a yellow flash on the chest' }], face: '3626cp8b', hat: ['23186', BLACK],
  });
  inHand(b, fan, 1, '32606', RED, [0, -2, 0], 'y');
}

/** Somebody turns the sky up here. */
function gallery(b: Builder): void {
  b.step('The railing');
  b.put('4083', BLACK, 20, 14, { level: 19 });
  b.put('3633', BLACK, 16, 14, { level: 19 });
  b.step('Somebody turns the sky');
  person(b, { x: 16, z: 12, level: 19, turn: 3 }, {
    legs: ['73200b-f1', LIGHT, { part: '970c14' }], torso: ['76382', 368, { part: '973c05h12pr6892', look: 'a safety vest' }], face: '3626cp79', hat: ['86035', RED],
  });
}

/** What the theater needs on other evenings. */
function yard(b: Builder): void {
  b.step('A cloud for the second act');
  course(b, 1, ['WWWWWW', 'WWWWWW'], C, { x: 2, z: 12, kinds: BIG });
  b.put('3003', WHITE, 4, 12);
  for (const [x, turn] of [[2, 3], [6, 1]] as const) b.put('15068', WHITE, x, 12, { turn });
  for (const z of [12, 13]) b.put('37352', WHITE, 4, z, { turn: z === 12 ? 0 : 2 });
  b.step('Thunder, and a crate of stars');
  const crate = b.put('30150', DARK, -2, 12, { level: 1, turn: 1 });
  for (const n of [1, 3, 5]) b.join('33291', GILT, isFoot, crate, nth(isStud, n));
  for (const z of [12, 13]) b.place('27256', 43, { position: add(b.put('3062b', BLACK, 9, z, { level: 1 }).position, [0, 4, 0]), rotation: IDENTITY });
}

export default {
  title: 'The Day Shift',
  description: 'In the smallest theater in town the sun goes up on time, because somebody behind the stage turns the sky. While it shines, the moon is polished in the cellar.',
  sets: SETS,
  perStep: 7,
  along: { 'The walls': ([x]) => x, 'The walls, higher': ([x]) => x, 'The house goes up': ([x]) => x },
  design(b: Builder) {
    // Kept for where they show, or where nothing else fits.
    const forSky = [b.stock.hold('3795', BROWN, 1), b.stock.hold('3032', YELLOW, 1)];
    const forTop = [b.stock.hold('3034', WHITE, 3), b.stock.hold('3031', BLACK, 2), b.stock.hold('3001', GILT, 14)];
    const forLintel = b.stock.hold('2456', WHITE, 2);
    ground(b);
    b.step('The post');
    for (let level = 1; level < 25; level += 3) b.put('3003', BLACK, 11, 10, { level });
    for (const z of [10, 11]) b.put('3700', YELLOW, 11, z, { level: 25 });
    b.put('3003', BLACK, 11, 10, { level: 28 });
    b.step('The walls');
    walls(b, 1, 25);
    b.step('The front');
    piers(b, 1, 25);
    for (const free of forSky) free();
    b.step('The sky goes in');
    b.assembly('sky', 'The sky', () => sky(b));
    b.step('The crank goes on');
    b.assembly('crank', 'The crank', () => crank(b));
    cellar(b);
    b.step('The stage goes in');
    b.assembly('stage', 'The stage', () => floor(b));
    scenery(b);
    b.step('The house goes up');
    walls(b, 25, 52, forLintel);
    b.step('The front goes up');
    piers(b, 25, 49);
    boxes(b);
    curtains(b);
    for (const free of forTop) free();
    b.step('The top goes on');
    b.assembly('top', 'The top of the front', () => header(b));
    b.step('Arches of cloth');
    for (const x of [6, 10, 14]) b.put('3659', RED, x, 2, { level: 46 });
    chimneys(b);
    b.step('The roof goes on');
    b.assembly('roof', 'The roof', () => roof(b));
    gallery(b);
    stageDoor(b);
    yard(b);
  },
} satisfies Design;
