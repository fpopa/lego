import type { Design } from '../src/design/design.ts';
import { BRICKS, course, PLATES, type Palette } from '../src/design/courses.ts';
import { TILES } from '../src/design/kinds.ts';
import { facing, isStud, isStudHole, nth, type Builder, type Pick, type Placed } from '../src/design/builder.ts';
import { inHand, person } from './people.ts';
import { SETS } from './more-sets.ts';

const [BLACK, GREEN, RED, YELLOW, WHITE, TAN, BROWN, LIGHT, DARK, GILT] = [0, 2, 4, 14, 15, 19, 70, 71, 72, 191];
const [BLUE, AZURE, PINK, NAVY, LIME, TURQUOISE, SILVER, DARK_ORANGE] = [1, 321, 5, 272, 27, 3, 179, 484];
const C: Palette = {
  W: WHITE, O: GILT, B: BROWN, R: RED, A: 321, P: 5, L: 27, T: TAN, D: DARK, G: LIGHT, K: BLACK, g: [GREEN, 10],
  /** Not seen: whatever there is most of. */
  h: [DARK, LIGHT, 1, 25, 14, 28, GREEN, 288, 3],
  m: DARK,
  k: [28, DARK, LIGHT],
};
const near: Pick = facing(isStud, [0, 0, -1]);

/** The house: 16 wide, 10 deep, walls two studs thick, open in front. */
const [WIDE, DEEP] = [16, 10];
/** The neck, and the hole in each floor for it: a stud of room in front, behind and to the right. */
const NECK = { x: 8, z: 4, wide: 3, deep: 2 } as const;
const HOLE = { x: 8, z: 3, wide: 4, deep: 4 } as const;
/** Lowest level of the walls of each floor, and how many courses they have. A band and a floor lie between them. */
const FLOORS = [{ at: 1, courses: 6 }, { at: 21, courses: 5 }, { at: 38, courses: 5 }] as const;
const ROOF = 54;
const HEAD = 67;

const inHole = (x: number, z: number): boolean => x >= HOLE.x && x < HOLE.x + HOLE.wide && z >= HOLE.z && z < HOLE.z + HOLE.deep;
const plan = (letter: (x: number, z: number) => string): string[] =>
  Array.from({ length: DEEP }, (_, z) => Array.from({ length: WIDE }, (_, x) => letter(x, z)).join(''));
/** Two studs of wall at the sides and the back; the front ends of the sides are white. */
const wallAt = (x: number, z: number): 'corner' | 'side' | 'back' | undefined => {
  const side = x < 2 || x >= WIDE - 2;
  if (side && (z < 2 || z >= DEEP - 2)) return 'corner';
  return side ? 'side' : z >= DEEP - 2 ? 'back' : undefined;
};

/** Something other than plain wall: the box it fills, in studs and courses, and how it is put there. */
interface Fitting {
  /** It hangs from the band above and goes on together with it. */
  readonly hangs?: boolean;
  /** What comes when the band is on. */
  readonly after?: () => void;
  readonly x: number; readonly z: number; readonly wide: number; readonly deep: number; readonly from: number; readonly high: number; readonly make?: (level: number) => void;
}

/** With `first`, the lowest course is these bricks, and the first of them goes on before the fittings. */
function walls(b: Builder, floor: number, color: string, fittings: readonly Fitting[], first?: readonly Laid[]): void {
  const { at, courses } = FLOORS[floor]!;
  const lay = ([part, x, z, turn = 0, tint]: Laid): void => { b.put(part, tint ?? (C[color] as number), x, z, { level: at, turn }); };
  if (first) lay(first[0]!);
  for (let i = 0; i < courses; i++) {
    for (const f of fittings) if (f.from === i && !f.hangs) f.make?.(at + 3 * i);
    if (i === 0 && first) {
      first.slice(1).forEach(lay);
      continue;
    }
    course(b, at + 3 * i, plan((x, z) => {
      const wall = wallAt(x, z);
      if (!wall || fittings.some((f) => x >= f.x && x < f.x + f.wide && z >= f.z && z < f.z + f.deep && i >= f.from && i < f.from + f.high)) return '.';
      // White at the front, and corner stones at the back: every second one is white.
      return z < 2 || (floor === 0 && z < 4) || (wall === 'corner' && i % 2 === 0) ? 'W' : color;
    }), C);
  }
  // A band that is smooth but for the left side, so that the floor above comes off easily.
  // One side at a time, each with what hangs from it.
  const top = at + 3 * courses;
  const sideOf = (x: number, z: number): number => (z >= DEEP - 2 ? 2 : x < 2 ? 0 : 1);
  for (const side of [0, 1, 2]) {
    b.step('A band all around');
    for (const f of fittings) if (f.hangs && sideOf(f.x, f.z) === side) f.make?.(at + 3 * f.from);
    if (side === 0) {
      for (const [x, z] of [[0, 0], [0, 4], [1, 0]] as const) {
        if (floor === 2 && x === 1) for (const i of [0, 2]) b.put('3069b', DARK, x, z + i, { level: top, turn: 1 });
        else b.put('2431', DARK, x, z, { level: top, turn: 1 });
      }
      b.put('3710', [DARK, DARK, BLACK][floor]!, 1, 4, { level: top, turn: 1 });
    } else course(b, top, plan((x, z) => (wallAt(x, z) && sideOf(x, z) === side ? 'm' : '.')), C, { kinds: TILES });
  }
  if (fittings.some((f) => f.after)) b.step('The last roses');
  for (const f of fittings) f.after?.();
}

type Laid = readonly [part: string, x: number, z: number, turn?: number, color?: number];
/** What is below a room. Several reach out under the walls, which hold edge and room together. */
const BELOW: readonly Laid[] = [
  ['3031', 1, 2], ['3022', 2, 6], ['3021', 4, 6, 1], ['3023b', 6, 6], ['3666', 5, 2], ['3024', 11, 2], ['3623', 5, 3], ['3021', 5, 4], ['3795', 6, 7],
  ['3021', 12, 2], ['3021', 12, 4], ['3021', 12, 6],
];
/** The edge of the second floor, with a balcony. The plates along the back are chosen so that the box of flowers is soon held. */
const SECOND_EDGE: readonly Laid[] = [...([
  ['3031', 6, -2], ['3795', 0, 0], ['3795', 10, 0], ['3710', 0, 2, 1], ['3020', 0, 6, 1], ['3020', 2, 6, 1], ['3020', 4, 6, 1], ['3710', 6, 9],
  ['3023b', 10, 9], ['3020', 12, 8], ['3710', 15, 4, 1], ['3021', 13, 2],
] as const).map(([part, x, z, turn = 0]): Laid => [part, x, z, turn, WHITE]), ['3023b', 12, 2], ['3023b', 12, 3]];
/** The edge of the roof, a stud further out at the front. What is not at the edge may have any color. */
const ROOF_EDGE: readonly Laid[] = [
  ...([['3034', 0, -1], ['3034', 8, -1], ['3710', 0, 1], ['3710', 4, 1], ['3710', 8, 1], ['3710', 12, 1], ['3710', 0, 2, 1], ['3710', 0, 6, 1], ['3710', 15, 2, 1], ['3710', 15, 6, 1],
    ['3710', 2, 9], ['3710', 6, 9], ['3710', 10, 9], ['3024', 14, 9]] as const).map(([part, x, z, turn = 0]): Laid => [part, x, z, turn, WHITE]),
  ['3710', 1, 6, 1, WHITE], ['3023b', 2, 8], ['3623', 12, 8],
];
/** The floors one sees, each in its own color; the seams are never above those below. */
const BROWN_FLOOR: readonly Laid[] = [
  ['3020', 2, 0, 1], ['3020', 2, 4, 1], ['3031', 4, 0], ['3031', 4, 4], ['3023b', 8, 0], ['3023b', 10, 0], ['3020', 8, 1], ['3023b', 8, 7], ['3023b', 10, 7], ['3020', 12, 0, 1], ['3020', 12, 4, 1],
];
const TAN_FLOOR: readonly Laid[] = [
  ['3795', 2, 0], ['3958', 2, 2], ['3710', 8, 0], ['3020', 8, 1], ['3710', 8, 7], ['3020', 12, 0, 1], ['3022', 12, 4], ['3022', 12, 6],
];
const GREEN_FLOOR: readonly Laid[] = [
  ['3034', 2, 0, 1], ['3031', 4, 0], ['3031', 4, 4], ['3021', 8, 0, 1], ['3021', 10, 0, 1], ['3034', 12, 0, 1], ['3024', 8, 7], ['3024', 9, 7], ['3024', 10, 7], ['3024', 11, 7],
];

/** A white edge under the walls, and inside them a floor of one color. */
function slab(b: Builder, level: number, color: number, floor: readonly Laid[], front: readonly Laid[]): void {
  const taken = new Set<string>();
  for (const [part, x, z, turn = 0, seen] of [...front, ...BELOW]) {
    const kind = PLATES.find((k) => k.part === part)!;
    const cells = Array.from({ length: kind.long * kind.deep }, (_, n) => [n % kind.long, Math.floor(n / kind.long)] as const)
      .map(([i, k]) => (turn ? `${x + k} ${z + i}` : `${x + i} ${z + k}`));
    if (cells.some((c) => taken.has(c))) continue;
    for (const c of cells) taken.add(c);
    // Whatever color there is most of: nobody sees it.
    const spare = [0, 321, 323, PINK, 402, 36, 288, 3, YELLOW, BLUE, LIGHT, NAVY, 28, LIME, RED, DARK, 25].reduce((a, c) => (b.stock.left(part, c) > b.stock.left(part, a) ? c : a));
    b.put(part, seen ?? spare, x, z, { level, turn });
  }
  course(b, level, plan((x, z) => (inHole(x, z) || taken.has(`${x} ${z}`) ? '.' : 'W')), C, { kinds: PLATES, tries: 200 });
  for (const [part, x, z, turn = 0] of floor) b.put(part, color, x, z, { level: level + 1, turn });
}

function giraffe(b: Builder): void {
  b.step('Four long legs');
  for (const x of [-4, 7]) for (const z of [3, 6]) for (let i = 0; i < 3; i++) b.put('3004', i === 0 ? BLACK : GILT, x, z, { level: 1 + 3 * i });
  b.step('A belly');
  course(b, 10, ['OOOBBBBOOOOOOO', 'OOOOOOOOOOOBBO', 'OOOOOOOOOOOBBO', 'OOOOOOOBBBBOOO'], C, { x: -4, z: 3 });
  course(b, 13, ['OBBOOOOOOBBOOO', 'OBBOOOOOOBBOOO', 'OOOOBBOOOOOOOO', 'OOOOBBOOOOOOOO'], C, { x: -4, z: 3 });
  course(b, 16, ['..OBBBBOOOOOO.', '..OOOOOOOOOOOO', '..OOOOOOOOOOOO', '..OOOOOOBBBBO.'], C, { x: -4, z: 3 });
  for (const z of [3, 5]) b.put('3039', GILT, -4, z, { level: 16, turn: 3 });
  b.step('A long neck, a scarf');
  let map: Placed | undefined;
  // A spot on the left or on the right, and never a seam above a seam for long. On the first floor it wears a scarf, on the second somebody has hung up a map.
  for (const [i, c] of [...'lrrRWSrlrMrlrllr'].entries()) {
    const level = 19 + 3 * i;
    if (c === 'M') {
      const nail = b.put('11211', YELLOW, NECK.x, NECK.z, { level });
      b.put('3004', GILT, NECK.x, NECK.z + 1, { level });
      b.put('3004', BROWN, NECK.x + 2, NECK.z, { level, turn: 1 });
      map = nail;
      continue;
    }
    if (c === 'S') {
      b.put('3002', RED, NECK.x + 1, NECK.z - 1, { level, turn: 1 });
      b.put('3004', RED, NECK.x, NECK.z, { level, turn: 1 });
      continue;
    }
    // Where one sees it from behind, above the roof, a mane goes up the neck.
    if (i === 12 || i === 14) {
      course(b, level, ['OBO', 'OBO'], C, { x: NECK.x, z: NECK.z });
      continue;
    }
    const drawn = { l: ['BOO', 'BOO'], r: ['OOB', 'OOB'], R: ['RRR', 'RRR'], W: ['WWW', 'WWW'] }[c]!;
    course(b, level, drawn, C, { x: NECK.x, z: NECK.z });
  }
  b.step('The end of the scarf');
  for (const [color, level] of [[RED, 31], [WHITE, 28], [RED, 25]] as const) b.put('3005', color, 10, 3, { level });
  b.step('A map on the neck');
  b.put('3068bp31', TAN, 0, -1, { on: b.surface(map!, nth(near, 0)) });
}

/** It looks out of the picture: put together on the table, and set on the neck. */
function head(b: Builder): void {
  const level = HEAD;
  b.step('The chin');
  course(b, level, ['OOOO', 'OOOO', 'OOOO', 'OOOO'], C, { x: 8, z: 2 });
  b.put('3660b', TAN, 9, -1, { level });
  b.put('3004', TAN, 9, 1, { level });
  b.step('The nose');
  b.put('3002', TAN, 9, 0, { level: level + 3, turn: 1 });
  course(b, level + 3, ['O..O', 'OOOO', 'BOOB', 'OBBO'], C, { x: 8, z: 2 });
  b.put('11211', TAN, 9, -1, { level: level + 3 });
  for (const x of [9, 10]) b.put('3040b', TAN, x, -1, { level: level + 6 });
  b.step('The eyes');
  b.put('3039', GILT, 9, 1, { level: level + 6 });
  for (const x of [8, 11]) b.put('98138p07', WHITE, 0, 0, { on: b.surface(b.put('87087', 226, x, 2, { level: level + 6 }), nth(near, 0)) });
  course(b, level + 6, ['OOOO', 'OOOO', 'OBBO'], C, { x: 8, z: 3 });
  b.step('A fringe and two ears');
  for (const x of [9, 10]) b.put('4286', BROWN, x, 1, { level: level + 9 });
  for (const x of [8, 11]) for (const z of [2, 3]) b.put('3005', GILT, x, z, { level: level + 9 });
  b.put('4286', BROWN, 6, 4, { level: level + 9, turn: 3 });
  b.put('4286', BROWN, 11, 4, { level: level + 9, turn: 1 });
  for (const x of [9, 10]) b.put('54200', BROWN, x, 4, { level: level + 9, turn: 2 });
  b.step('Two horns');
  for (const x of [8, 11]) { b.put('3062b', 484, x, 3); b.put('6141', BLACK, x, 3); }
}

const isGlass: Pick = (c) => c.kind === 'generic' && c.group === 'win-1-2-2';
const isLeaf: Pick = (c) => c.kind === 'fingers' && c.group === 'door';
const back: Pick = facing(isStud, [0, 0, 1]);

/** A flower on the back wall: a brick with a stud on its side, and what grows on it. */
const rose = (b: Builder, x: number, from: number, part: string, color: number): Fitting => {
  let brick: Placed | undefined;
  const flower = (): void => { b.put(part, color, 0, 0, { on: b.surface(brick!, nth(near, 0)) }); };
  const hangs = from === 5 && x > 4 && x < 9;
  return {
    x, z: DEEP - 1, wide: 1, deep: 1, from, high: 1, hangs, ...(hangs ? { after: flower } : {}),
    make: (level) => { brick = b.put('87087', AZURE, x, DEEP - 1, { level, turn: 2 }); if (!hangs) flower(); },
  };
};

/** A box of flowers under the back window. */
const flowerBox = (b: Builder, x: number, flowers: readonly (readonly [part: string, color: number])[]): Fitting => ({
  x, z: DEEP - 1, wide: 4, deep: 1, from: 0, high: 1,
  make: (level) => {
    const box = b.put('30414', WHITE, x, DEEP - 1, { level, turn: 2 });
    // Turned by half a petal, so that each has room beside the next.
    for (const [i, [part, color]] of flowers.entries()) b.join(part, color, isStudHole, box, nth(near, i), { turn: 45 });
  },
});

/** A lamp on the front end of a wall. */
const lamp = (b: Builder, x: number, from: number): Fitting => ({
  x, z: 0, wide: 1, deep: 1, from, high: 1,
  make: (level) => { b.put('98138', 46, 0, 0, { on: b.surface(b.put('87087', WHITE, x, 0, { level }), nth(near, 0)) }); },
});

/** A window in the back wall with a golden pane, two studs wide. */
const small = (b: Builder, x: number, color: number): Fitting => ({
  x, z: 8, wide: 2, deep: 2, from: 1, high: 2,
  make: (level) => { b.join('38320', 297, isGlass, b.put('60592', color, x, 9, { level, turn: 2 }), isGlass); },
});

function garden(b: Builder): void {
  b.step('The garden and the street');
  b.put('91405', 10, -6, -3, { level: 0 });
  for (const z of [-3, 1, 5]) b.put('3035', DARK, 10, z, { level: 0 });
  b.put('3022', BLACK, 16, 4, { level: 1 });
  const path = b.stock.hold('3069b', DARK, 3);
  b.step('Smooth stones');
  const leg = (x: number, z: number): boolean => x >= 7 && x < 9 && (z === 3 || z === 6);
  course(b, 1, Array.from({ length: 8 }, (_, i) => Array.from({ length: 24 }, (_, k) => {
    const [x, z] = [k - 6, i - 3];
    if (z < 0) return x > 15 && z < -1 ? '.' : 'G';
    // Studs only where somebody stands, and under the table.
    const studs = z < 2 && (x === 3 || x === 4 || x >= 12);
    return wallAt(x, z) || x < 0 || x >= WIDE || leg(x, z) || studs ? '.' : 'k';
  }).join('')), C, { kinds: TILES, x: -6, z: -3 });
  for (const [x, z] of [[3, 0], [12, 0], [16, -3]] as const) b.put('3022', DARK, x, z, { level: 1 });
  b.step('A path across the lawn');
  b.put('3031', 10, 10, 9, { level: 0 });
  for (const x of [14, 16]) b.put('3020', 10, x, 9, { level: 0, turn: 1 });
  path();
  // The stones hold the lawn together until the walls stand on it.
  for (const [x, z] of [[9, 10], [13, 11], [15, 10]] as const) b.put('3069b', DARK, x, z, { level: 1 });
  for (const [x, flower] of [[-2, GILT], [6, undefined], [11, PINK]] as const) { b.put('4727', 10, x, 11, { level: 1 }); if (flower) b.put('33291', flower, x, 11); }
}

/** The end of the house that is a giraffe, and who looks after it. */
function behind(b: Builder): void {
  b.step('A tail');
  // It goes up a little before it hangs down.
  b.put('3023b', BROWN, -4, 4, { level: 19 });
  b.put('3023b', BROWN, -5, 4, { level: 20 });
  for (const level of [17, 14, 11]) b.put('3062b', BROWN, -5, 4, { level });
  b.put('3062b', BLACK, -5, 4, { level: 8 });
  for (const [x, z] of [[-3, 3], [-3, 6], [-2, 5], [-1, 3]] as const) b.put('3070b', BROWN, x, z, { level: 19 });
  b.step('What the tail is for');
  for (const [x, z] of [[-6, 3], [-6, 5], [-5, 6]] as const) b.put('53119', BROWN, x, z, { level: 1 });
  const him = person(b, { x: -5, z: 0, level: 1, turn: 2 }, {
    legs: ['73200b-f1', BLUE, { part: '970c28' }], torso: ['76382', BLUE, { part: '973c28h01' }], face: '3626cp72', hat: ['30124b', WHITE], // For what may fall.
  });
  inHand(b, him, 1, '3837', SILVER, [0, 0, 0], 'y');
}

function groundFloor(b: Builder): void {
  b.step('The ground floor');
  walls(b, 0, 'A', [
    { x: 0, z: 2, wide: 2, deep: 6, from: 0, high: 0 },
    { x: 0, z: 3, wide: 2, deep: 4, from: 0, high: 6 },
    { x: 14, z: 4, wide: 2, deep: 4, from: 0, high: 6, make: (level) => { b.join('60623', YELLOW, isLeaf, b.put('60596', DARK_ORANGE, 15, 4, { level, turn: 1 }), isLeaf, { turn: 15 }); } },
    { x: 5, z: 8, wide: 4, deep: 2, from: 2, high: 3, make: (level) => { b.put('60598', RED, 5, 8, { level, turn: 2 }); } },
    lamp(b, 1, 4), lamp(b, 14, 4),
    // A climbing rose around the window.
    ...([[10, 1, GREEN], [10, 2, PINK], [11, 3, GREEN], [10, 4, GREEN], [9, 5, PINK], [8, 5, GREEN], [5, 5, GREEN], [3, 5, PINK], [4, 0, GREEN]] as const).map(([x, from, color]) => rose(b, x, from, '24866', color)),
  ]);
}

/** Down here nobody has seen its face yet. */
function outside(b: Builder): void {
  b.step('A tree and a frog');
  b.put('2435', GREEN, -5, 9, { level: 1 });
  b.put('33320', GREEN, 1, 11, { level: 1 });
  b.step('A street lamp');
  for (let i = 0; i < 6; i++) b.put('3062b', BLACK, 17, 1, { level: 1 + 3 * i });
  b.put('4032a', 288, 16, 1, { level: 19 });
  b.put('3941', 46, 16, 1);
  b.put('4032a', 288, 16, 1);
}

function doorstep(b: Builder): void {
  b.step('The landlord counts heads');
  const him = person(b, { x: 16, z: -3, level: 2, turn: 2 }, {
    legs: ['73200b-f1', DARK, { part: '970c12' }], torso: ['76382', 28, { part: '973c34h01pr0002', look: 'an orange shirt under the jacket' }], face: '3626cp73', hat: ['2514', LIGHT],
  });
  inHand(b, him, -1, '64644', 297, [0, 10, 0], 'y');
}

function kitchen(b: Builder): void {
  b.step('Breakfast on the ground floor');
  b.put('3941', BROWN, 3, 0, { level: 2 });
  b.put('30503', TAN, 2, -1, { level: 5 });
  b.put('14769p15', TAN, 3, 0, { level: 6 });
  b.put('3899', SILVER, 4, 2, { level: 6 });
  const kid = person(b, { x: 12, z: 0, level: 2, turn: 3 }, {
    legs: ['37364', BLUE], torso: ['76382', 10, { part: '973c06h01pr6965', look: 'a yellow flash on the chest' }], face: '3626cp8b', hat: ['87991', TAN],
  });
  inHand(b, kid, 1, '33085', YELLOW, [-6, 0, 0], 'x', 90);
}

function sittingRoom(b: Builder): void {
  walls(b, 1, 'P', [
    ...[0, 15].map((x): Fitting => ({ x: x === 0 ? 0 : 14, z: 4, wide: 2, deep: 2, from: 1, high: 2, make: (level) => { b.join('38320', 297, isGlass, b.put('60592', BLACK, x, 4, { level, turn: x === 0 ? 3 : 1 }), isGlass); } })),
    small(b, 13, TAN), small(b, 3, TAN), flowerBox(b, 8, [['33291', PINK], ['6141', LIME], ['33291', PINK], ['6141', LIME]]),
    { x: 8, z: 8, wide: 4, deep: 2, from: 1, high: 3, make: (level) => { b.put('60598', WHITE, 8, 8, { level, turn: 2 }); } },
  ]);
  const floor = 22;
  b.step('An awning over the street');
  for (let i = 0; i < 6; i++) b.put('3039', i % 2 === 0 ? RED : WHITE, 2 + 2 * i, -2, { level: floor - 1 });
  b.step('An armchair');
  for (const z of [3, 4, 5, 6]) b.put('3004', TURQUOISE, 2, z, { level: floor });
  b.put('3010', TURQUOISE, 2, 3, { level: floor + 3, turn: 1 });
  b.put('15068', YELLOW, 3, 4, { level: floor + 3, turn: 3 });
  b.step('Somebody knits');
  const her = person(b, { x: 4, z: 0, level: floor, turn: 1 }, {
    legs: ['73200b-f1', NAVY, { part: '970c05' }], torso: ['76382', 25, { part: '973c34h03pr0003', look: 'a print on the front' }], face: '3626cp76', hat: ['87990', 308],
  });
  for (const side of [1, -1] as const) inHand(b, her, side, '30374', LIGHT, [0, 62, 0], 'y');
  b.step('A cupboard and a lamp');
  b.put('92410', RED, 12, 4, { level: floor, turn: 3 });
  b.put('3941', 46, 12, 4);
  b.put('4032a', GREEN, 12, 4);
}

/** The long one ties the edge at the back, on which the flowers stand, to the rest of the floor. */
const BEDROOM_FIRST: readonly Laid[] = [
  ['3001', 3, 8], ['3004', 0, 0, 0, WHITE], ['3004', 14, 0, 0, WHITE], ['3004', 0, 1, 0, WHITE], ['3004', 14, 1, 0, WHITE], ['2456', 0, 2, 1], ['3001', 14, 2, 1], ['3003', 14, 6],
  ['3004', 0, 8, 0, WHITE], ['3004', 2, 8, 1], ['3004', 7, 8, 1], ['3004', 8, 8], ['3010', 10, 8], ['3004', 14, 8, 1, WHITE], ['3004', 15, 8, 1, WHITE], ['3004', 0, 9, 0, WHITE], ['3004', 12, 9],
];

function bedroom(b: Builder): void {
  walls(b, 2, 'A', [
    ...[0, 15].flatMap((x): Fitting[] => [{ x: x === 0 ? 0 : 14, z: 4, wide: 2, deep: 2, from: 1, high: 3, make: (level) => {
      b.put('3020', RED, x === 0 ? -2 : 14, 4, { level });
      b.put('30044', BROWN, x, 4, { level: level + 1, turn: x === 0 ? 3 : 1 });
      for (const z of [4, 5]) b.put('24866', 323, x === 0 ? -2 : 17, z, { level: level + 1 });
    } }, { x: x === 0 ? 0 : 14, z: 4, wide: 2, deep: 2, from: 4, high: 1, hangs: true, make: (level) => {
      // The window has one stud, in the middle: only a brick without a pin inside goes on it.
      b.put('3065', 46, x, 4, { level, turn: 1 });
      b.put('3004', 322, x === 0 ? 1 : 14, 4, { level, turn: 1 });
    } }]),
    small(b, 13, WHITE), small(b, 3, WHITE), flowerBox(b, 8, [['33291', GILT], ['6141', LIME], ['33291', GILT], ['6141', LIME]]),
    { x: 8, z: 8, wide: 4, deep: 2, from: 1, high: 3, make: (level) => { b.put('60598', WHITE, 8, 8, { level, turn: 2 }); } },
  ], BEDROOM_FIRST);
  const floor = 39;
  b.step('A balcony');
  b.put('3633', BLACK, 6, -2, { level: floor - 1 });
  for (const x of [6, 8]) b.put('3069b', RED, x, -1, { level: floor - 1 });
  b.step('A bed');
  for (const z of [4, 6]) b.put('2456', WHITE, 2, z, { level: floor });
  b.put('3010', BROWN, 2, 4, { level: floor + 3, turn: 1 });
  for (const z of [4, 6]) b.put('15068', WHITE, 3, z, { level: floor + 3, turn: 3 });
  for (const x of [5, 6, 7]) b.put('2431', TURQUOISE, x, 4, { level: floor + 3, turn: 1 });
  b.step('Somebody in pyjamas');
  const him = person(b, { x: 5, z: 0, level: floor, turn: 1 }, {
    legs: ['73200b-f1', LIGHT, { part: '970c14' }], torso: ['76382', WHITE, { part: '973c27h01pr0068', look: 'black stripes on the shirt' }], face: '3626cp79', hat: ['23186', BLACK],
  });
  inHand(b, him, 1, '4006', SILVER, [0, 0, 0], 'y');
  b.step('A lamp');
  b.put('3003', LIGHT, 12, 6, { level: floor });
  b.put('3941', 57, 12, 6);
  b.put('4032a', GREEN, 12, 6);
}

function roofGarden(b: Builder): void {
  b.step('The roof');
  slab(b, ROOF, GREEN, GREEN_FLOOR, ROOF_EDGE);
  b.step('A wall around the garden');
  const corner = (x: number, z: number): boolean => (x < 2 || x > 13) && (z < 2 || z > 7);
  course(b, ROOF + 1, plan((x, z) => (wallAt(x, z) && !corner(x, z) ? 'W' : '.')), C);
  course(b, ROOF + 4, plan((x, z) => (wallAt(x, z) && !corner(x, z) ? 'G' : '.')), C, { kinds: TILES });
  b.step('Pots at the corners');
  for (const x of [0, 14]) for (const z of [-1, 8]) {
    b.put('3003', PINK, x, z, { level: ROOF + 1 });
    b.put(z < 0 ? '30367c' : '14769', WHITE, x, z);
  }
  for (const x of [0, 14]) b.put('3004', PINK, x, 1, { level: ROOF + 1 });
  b.step('A fence on the edge');
  for (const x of [2, 10]) b.put('15332', WHITE, x, -1, { level: ROOF + 1 });
  for (const x of [6, 8]) b.put('3069b', WHITE, x, -1, { level: ROOF + 1 });
  b.step('Flowers, some of them eaten');
  b.put('2435', GREEN, 3, 5, { level: ROOF + 2 });
  for (const x of [5, 7, 9]) b.put(x < 6 ? '24866' : '6141', x < 6 ? PINK : LIME, x, 7, { level: ROOF + 2 });
  b.step('A chimney');
  for (let i = 0; i < 3; i++) b.put('3003', 84, 12, 6, { level: ROOF + 2 + 3 * i });
  b.put('3022', BLACK, 12, 6);
  b.step('Somebody came up to see');
  const him = person(b, { x: 5, z: 2, level: ROOF + 2, turn: 1 }, {
    legs: ['73200b-f1', 379, { part: '970c24' }], torso: ['76382', 368, { part: '973c05h12pr6892', look: 'a safety vest' }], face: '3626cp79', hat: ['86035', RED],
  });
  inHand(b, him, -1, '32606', RED, [0, -2, 0], 'y');
}

export default {
  title: 'The Lodger',
  description: 'He asked for one room. He lives on every floor.',
  sets: SETS,
  perStep: 8,
  design(b: Builder) {
    // Kept for where nothing else fits.
    const forHead = [b.stock.hold('3795', BROWN, 1), b.stock.hold('3003', GILT, 1)];
    // The gray of the bands and of the wall on the roof: the street makes do with the rest.
    const forBands = [b.stock.hold('87079', LIGHT, 5), b.stock.hold('3069b', LIGHT, 4), b.stock.hold('87079', DARK, 18), b.stock.hold('2431', DARK, 8), b.stock.hold('3069b', DARK, 2)];
    garden(b);
    for (const free of forBands) free();
    giraffe(b);
    behind(b);
    groundFloor(b);
    kitchen(b);
    doorstep(b);
    outside(b);
    b.step('The first floor goes on');
    b.assembly('first', 'The first floor', () => { b.step('The floor'); slab(b, FLOORS[1].at - 1, BROWN, BROWN_FLOOR, [['3031', 2, -2, 0, BROWN], ['3031', 6, -2, 0, BROWN], ['3031', 10, -2, 0, BROWN], ['3020', 14, 0, 1, WHITE], ['3022', 12, 2]]); b.step('The walls'); sittingRoom(b); });
    b.step('The second floor goes on');
    b.assembly('second', 'The second floor', () => { b.step('The floor'); slab(b, FLOORS[2].at - 1, TAN, TAN_FLOOR, SECOND_EDGE); b.step('The walls'); bedroom(b); });
    b.step('The roof goes on');
    b.assembly('roof', 'The roof', () => roofGarden(b));
    for (const free of forHead) free();
    b.step('The head goes on last. To lift the floors, take it off first');
    b.assembly('head', 'The head', () => head(b));
  },
} satisfies Design;
