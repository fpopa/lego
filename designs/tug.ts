import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isBar, isClip, isStud, nth, type Builder, type Pick, type Placed } from '../src/design/builder.ts';
import { add, column, compose, IDENTITY, multiply, scale, type Mat3, type Transform, type Vec3 } from '../src/transform.ts';
import { SETS } from './sets.ts';

const P = 8;
/** Quarter turns: of the slopes that rise to the bow, and of the cannon, to point over it. */
const SLOPE = 3;
const CANNON = 1;
/** Where the claws stand along the deck, and how far they lean in, in degrees. */
const CLAWS = [0, 3, 6];
const CLAW = Number(process.env['CLAW'] ?? -35);
const SPIN = Number(process.env['SPIN'] ?? 0);
const SILVER = 179;
/** Where the hand is on the fishing rod, from its origin at the tip. */
const ROD_GRIP = -194;
const [BLACK, RED, WHITE, GRAY, BROWN, LIGHT] = [0, 4, 15, 72, 70, 71];
const [TAN, DARK_TAN, TURQUOISE, LIME] = [19, 28, 3, 27];
const [CLEAR, BLUE, YELLOW, GREEN, DARK_PINK] = [47, 43, 46, 2, 5];
/** `G` is for what nobody sees. */
const C: Palette = { K: BLACK, R: RED, W: WHITE, D: GRAY, B: BROWN, G: [321, 191, 5, 27, 84], g: [2, 71, 72, 3, 70, 14], L: 27, E: [70, 0, 72] };
const TURNS: readonly Mat3[] = [[1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, -1, 0, 1, 0, 1, 0, 0], [-1, 0, 0, 0, 1, 0, 0, 0, -1], [0, 0, 1, 0, 1, 0, -1, 0, 0]];
const outward: Pick = facing(isStud, [0, 0, -1]);
const row = (n: number, c: string): string => c.repeat(n);

/**
 * A wall of the bow: from the middle of one stud, five studs on in some direction. The slanting ones
 * go 3 across and 4 along, so that they end on a stud again. Its outside is on the left hand.
 */
interface Wall { readonly x: number; readonly z: number; readonly dx: number; readonly dz: number }
const NEAR: Wall = { x: 24, z: 0, dx: 0.8, dz: 0.6 };
const STEM: Wall = { x: 28, z: 3, dx: 0, dz: 1 };
const FAR: Wall = { x: 28, z: 8, dx: -0.8, dz: 0.6 };
const POSTS = [[24, 0], [28, 3], [28, 8], [24, 11]] as const;

function onWall(b: Builder, w: Wall, part: string, color: number, from: number, long: number, level: number, tall: number): Placed {
  const at = from + (long - 1) / 2;
  const rotation: Mat3 = [w.dx, 0, -w.dz, 0, 1, 0, w.dz, 0, w.dx];
  return b.place(part, color, { rotation, position: [(w.x + 0.5 + w.dx * at) * 20, -(level + tall) * P, (w.z + 0.5 + w.dz * at) * 20] });
}

/** A tire around a round brick on two studs of a wall. It has no wheel in it: the lip sits in the brick's waist. */
function fender(b: Builder, on: Placed, tire: string, hub: string, color: number): void {
  const core = b.put(hub, color, 0, -1, { on: b.surface(on, nth(outward, 0)), level: 0 });
  const out: Vec3 = column(core.rotation, 1).map((n) => -n) as unknown as Vec3;
  b.place(tire, BLACK, {
    position: core.position.map((n, i) => n - out[i]! * 7.2) as unknown as Vec3,
    rotation: [out[2], 0, out[0], 0, 1, 0, -out[0], 0, out[2]],
  });
}

function rubber(b: Builder, on: Placed): void {
  for (const at of [0, 1]) b.put('49307', BLACK, at, 0, { on: b.surface(on, nth(outward, 0)), level: 0 });
}

/** Rows of the hull inside the bow, from one side to the other. */
const deck = (c: string): string[] => [23, 24, 26, 27, 27, 27, 27, 26, 24, 23].map((to) => row(to, c));

/** Fills in the deck and the hull; gives back the handles for the claws. */
function hull(b: Builder): Placed[] {
  const hinges: Placed[] = [];
  // Three parts from stern to bow. The bricks of each reach over the seam to the plates of the last, so that nothing lies loose for long.
  const inside = deck('G').map((r, z) => (z > 2 && z < 7 ? r.slice(0, 11) + row(8, '.') + r.slice(19) : r)).map((r) => r.slice(0, 19) + r.slice(19).replaceAll('G', 'K'));
  // Two bricks by hand tie the plate in the point of the bow.
  const bricks = [row(24, 'R'), ...inside.map((r, z) => 'R' + (z > 2 && z < 7 ? r.slice(0, 21) : r)), row(24, 'R')];
  const plates = deck('g').slice(1, 9).map((r, z) => '..' + r.slice(1, z > 1 && z < 6 ? 25 : undefined));
  const part = (rows: readonly string[], from: number, to: number): string[] => rows.map((r) => [...r].map((c, x) => (x >= from && x < to ? c : '.')).join(''));
  const free = [b.stock.hold('3010', RED, 8), b.stock.hold('3004', RED, 6), b.stock.hold('3005', RED, 4)];
  b.step('The stern');
  b.put('91988', BLACK, 0, 0, { level: 0 });
  b.put('3832', BLACK, 0, 10, { level: 0 });
  for (const z of [2, 6]) b.put('3020', BLACK, 0, z, { level: 0, turn: 1 });
  course(b, 0, part(plates, 0, 10), C, { kinds: PLATES, z: 2 });
  course(b, 1, part(bricks, 0, 8), C);
  b.step('Midships');
  b.put('91988', BLACK, 10, 10, { level: 0 });
  course(b, 0, part(plates, 10, 18), C, { kinds: PLATES, z: 2 });
  course(b, 1, part(bricks, 8, 12), C);
  b.put('3832', BLACK, 14, 0, { level: 0 });
  course(b, 1, part(bricks, 12, 16), C);
  b.step('The bow');
  course(b, 0, part(plates, 18, 40), C, { kinds: PLATES, z: 2 });
  b.put('3020', BLACK, 27, 4, { level: 0, turn: 1 });
  for (const z of [4, 6]) b.put('2456', GRAY, 22, z, { level: 1 });
  course(b, 1, part(bricks, 16, 40), C);
  for (const f of free) f();
  b.put('3010', RED, 28, 4, { level: 1, turn: 1 });
  b.step('A white band');
  for (const z of [0, 11]) course(b, 4, [row(24, 'W')], C, { kinds: PLATES, z });
  // The stern has a smooth lip: the island reaches over it.
  for (const z of [1, 7]) b.put('2431', LIGHT, 0, z, { level: 4, turn: 1 });
  b.put('3069b', LIGHT, 0, 5, { level: 4, turn: 1 });
  b.put('3710', WHITE, 28, 4, { level: 4, turn: 1 });

  b.step('Deck');
  course(b, 4, Array.from({ length: 6 }, (_, z) => (z > 0 && z < 5 ? 'gg......gg' : row(10, 'g'))), C, { kinds: PLATES, x: 11, z: 3 });
  // The island stands on eight studs, so that it comes off in one piece.
  for (const z of [3, 7]) b.put('3022', GRAY, 3, z, { level: 4 });
  for (const z of [3, 5, 7]) { b.put('3068b', BLACK, 1, z, { level: 4 }); b.put('87079', GRAY, 5, z, { level: 4 }); }
  for (const z of [5, 6]) b.put('2412b', SILVER, 3, z, { level: 4 });
  b.put('69729', GRAY, 9, 3, { level: 4, turn: 1 });
  for (const z of [1, 9]) {
    for (let x = 1; x < 21; x += 4) b.put('87079', GRAY, x, z, { level: 4 });
    b.put('3068b', GRAY, 21, z, { level: 4 });
    b.put('3069b', GRAY, 23, z, { level: 4, turn: 1 });
    b.put('6141', LIGHT, 24, z === 1 ? 2 : 9, { level: 4 });
  }
  b.put('10202', BROWN, 21, 3, { level: 4 });
  b.put('3710', GRAY, 27, 4, { level: 4, turn: 1 });

  b.step('Bulwark');
  for (const z of [0, 11]) {
    const turn = z === 0 ? 0 : 2;
    // One long rubber along the side, eight studs of it.
    const holders = [12, 15, 18].map((x) => b.put('11211', RED, x, z, { level: 5, turn }));
    b.put('79756', BLACK, -1, 0, { on: b.surface(holders[1]!, nth(outward, 0)), level: 0 });
    for (const holder of [holders[0]!, holders[2]!]) rubber(b, holder);
    course(b, 5, ['R..R..R..RRRR'], C, { x: 11, z });
    b.put('2431', GRAY, 17, z, { level: 8 });
    b.put('2431', GRAY, 13, z, { level: 8 });
    b.put('3069b', GRAY, 11, z, { level: 8 });
    b.put('3623', BLACK, 8, z, { level: 5 });
    // A tile fills the slot under the high end of each curve.
    b.put('3070b', BLACK, 10, z, { level: 6 });
    b.put('50950', GRAY, 8, z, { level: 6, turn: SLOPE });
    // Blocks with a handle over the side, for the claws that will hold the island.
    for (const x of CLAWS) {
      b.put('2877', GRAY, x, z, { level: 5 });
      hinges.push(b.put('48336', BLACK, x, z, { level: 8, turn }));
      b.put('2412b', SILVER, x, z, { level: 9 });
    }
    for (const x of [2, 5]) b.put('54200', BLACK, x, z, { level: 5, turn });
  }
  // The slanting walls of the bow are built on their own, each with its two posts, and set in from the side. The rail then holds them.
  for (const w of [NEAR, FAR]) {
    b.step(w === NEAR ? 'The bow, starboard' : 'The bow, port');
    b.assembly(w === NEAR ? 'starboard' : 'port', w === NEAR ? 'Bow wall, starboard' : 'Bow wall, port', () => {
      b.step('A slanting wall');
      onWall(b, w, '77845', BLACK, w === NEAR ? 0 : 2, 4, 0, 1);
      onWall(b, w, '35480', GRAY, w === NEAR ? 4 : 0, 2, 0, 1);
      onWall(b, w, '3010', RED, 1, 4, 1, 3);
      onWall(b, w, '3710', WHITE, 1, 4, 4, 1);
      for (const at of [1, 3]) onWall(b, w, '3004', RED, at, 2, 5, 3);
      for (const [x, z] of POSTS.filter(([, z]) => (z < 6) === (w === NEAR))) {
        b.put('3062b', BLACK, x, z, { level: 1 });
        // The band goes on around the posts.
        b.put('6141', LIGHT, x, z, { level: 4 });
        b.put('3062b', BLACK, x, z, { level: 5 });
      }
    });
    b.put('77845', BLACK, 21, w === NEAR ? 0 : 11, { level: 8 });
    onWall(b, w, '3010', RED, 1, 4, 8, 3);
  }
  b.step('The rail around the bow');
  // The middle stands a plate higher: a plate with round ends ties the two posts together.
  onWall(b, STEM, '3005', RED, 1, 1, 5, 3);
  fender(b, onWall(b, STEM, '11211', RED, 2, 2, 5, 3), '58090', '17485', BLACK);
  onWall(b, STEM, '3005', RED, 4, 1, 5, 3);
  onWall(b, STEM, '77845', BLACK, 0, 4, 8, 1);
  onWall(b, STEM, '35480', BLACK, 4, 2, 8, 1);
  onWall(b, STEM, '3010', RED, 1, 4, 9, 3);
  for (const at of [1, 3]) onWall(b, STEM, '3069b', GRAY, at, 2, 12, 1);
  for (const w of [NEAR, FAR]) onWall(b, w, '2431', GRAY, 1, 4, 11, 1);
  for (const z of [0, 11]) {
    b.put('3070b', BLACK, 23, z, { level: 9 });
    b.put('50950', GRAY, 21, z, { level: 9, turn: SLOPE });
  }
  for (const [x, z] of POSTS) {
    b.put('3062b', BLACK, x, z, { level: 9 });
    b.put('98138', BLACK, x, z, { level: 12 });
  }
  return hinges;
}

function house(b: Builder): void {
  b.step('Deckhouse');
  const [x0, z0] = [11, 3];
  const walls = (level: number, side: string, front: string): void => {
    course(b, level, [side, front[1]! + row(8, '.') + front[2]!, 'W' + row(8, '.') + 'W', 'W' + row(8, '.') + 'W', front[1]! + row(8, '.') + front[2]!, side], C, { x: x0, z: z0 });
  };
  // A black door on each side: a knob on the door, and a window in it.
  const sides = [[3, 0], [8, 2]] as const;
  walls(5, 'W..WWWWWWW', 'WWWW');
  for (const [z] of sides) b.put('3004', BLACK, x0 + 1, z, { level: 5 });
  walls(8, 'W..WWW.W.W', 'WW.W');
  for (const [z, turn] of sides) {
    b.put('3005', BLACK, x0 + 1, z, { level: 8 });
    b.put('6141', 14, 0, 0, { on: b.surface(b.put('87087', BLACK, x0 + 2, z, { level: 8, turn }), outward), level: 0 });
  }
  for (const [z, turn] of [[3, 0], [8, 2]] as const) for (const x of [6, 8]) {
    const hole = b.put('87087', WHITE, x0 + x, z, { level: 8, turn });
    b.put('98138', YELLOW, 0, 0, { on: b.surface(hole, outward) });
  }
  for (const z of [4, 7]) b.put('98138', BLUE, 0, 0, { on: b.surface(b.put('4070', WHITE, 20, z, { level: 8, turn: 1 }), outward) });
  walls(11, 'W..WWWWWWW', 'WWWW');
  for (const [z] of sides) b.put('3065', BLUE, x0 + 1, z, { level: 11 });
  // Laid by hand: each piece has to reach a wall, and there is one red plate of 1 x 2.
  for (const z of [3, 5, 7]) b.put('3020', RED, 11, z, { level: 14 });
  b.put('3022', RED, 15, 3, { level: 14 });
  b.put('3020', RED, 15, 5, { level: 14, turn: 1 });
  b.put('3023b', RED, 17, 3, { level: 14 });
  b.put('3069b', RED, 19, 3, { level: 14 });
  b.put('3710', RED, 17, 8, { level: 14 });
  b.put('3710', RED, 20, 4, { level: 14, turn: 1 });

  b.step('Wheelhouse');
  // The captain stands on a pillar inside, and looks out over the bow.
  for (const level of [1, 4, 7, 10]) b.put('3003', 191, 17, 5, { level });
  const ring = (level: number, side: string, back: string, front: string): void => {
    course(b, level, [side, ...[0, 1, 2, 3].map((i) => back[i]! + '....' + front[i]!), side], C, { x: 15, z: 3 });
  };
  ring(15, 'WWWWWW', 'WWWW', 'WWWW');
  ring(18, 'WW.WWW', 'WWWW', '.WW.');
  for (const [z, color] of [[3, 34], [8, 36]] as const) {
    // Green to starboard and red to port, one each.
    const lamp = b.put('87087', WHITE, 17, z, { level: 18, turn: z === 3 ? 0 : 2 });
    b.put('98138', color, 0, 0, { on: b.surface(lamp, outward), level: 0 });
  }
  for (const z of [4, 7]) b.put('98138', BLUE, 0, 0, { on: b.surface(b.put('4070', WHITE, 20, z, { level: 18, turn: 1 }), outward) });
  person(b, { x: 17, z: 5, level: 13, turn: 1 }, ['73200bp71', BLACK], ['76382', WHITE, { part: '973c27h01pr4202', look: 'blue overalls' }], '3626cp72', ['2514', LIGHT]);
  b.step('Boat deck');
  for (const [x, z] of [[11, 3], [11, 7], [13, 7], [13, 5]] as const) b.put('3068b', BLACK, x, z, { level: 15 });
  b.put('3022', BLACK, 13, 3, { level: 15 });
  b.step('Funnel');
  b.put('92947', BLACK, 11, 5, { level: 15 });
  b.put('3941', WHITE, 11, 5, { level: 18 });
  b.put('92947', BLACK, 11, 5, { level: 21 });
  b.put('15535p07', BLACK, 11, 5, { level: 24 });
  sailor(b);
  b.step('Bridge windows');
  for (const [x, turn] of [[19, 1], [15, 3]] as const) {
    const frame = b.put('13760', BLACK, x, 3, { level: 21, turn });
    b.place('13756', CLEAR, frame);
  }
  // The side windows stand open, with a smooth sill: the captain can be seen.
  for (const z of [3, 8]) b.put('3069b', GRAY, 17, z, { level: 21 });
  b.step('Its white roof');
  b.put('3032', WHITE, 16, 3, { level: 27, turn: 1 });
  for (const x of [15, 17, 19]) b.put('3034', WHITE, x, 2, { level: 28, turn: 1 });
  b.put('3032', WHITE, 15, 4, { level: 29 });
  for (const [z, turn] of [[2, 0], [8, 2]] as const) {
    b.put('88930', WHITE, 16, z, { level: 29, turn });
    for (const x of [15, 20]) b.put('3069b', WHITE, x, z, { level: 29, turn: 1 });
  }
  // Curved from a ridge to the bow and to the stern; the ridge carries the mast and the searchlight.
  for (const x of [16, 17, 18]) b.put('3710', WHITE, x, 4, { level: 30, turn: 1 });
  b.put('3710', WHITE, 17, 4, { level: 31, turn: 1 });
  for (const z of [4, 6]) {
    b.put('15573', LIGHT, 17, z, { level: 32, turn: 1 });
    for (const [x, turn] of [[18, 1], [14, 3]] as const) b.put('24309', WHITE, x, z, { level: 30, turn });
  }
  const middle = (z: number) => ({ position: [17 * 20, 0, (z + 0.5) * 20] as const, rotation: TURNS[0]! });
  b.put('3957b', WHITE, 0, 0, { on: middle(6), level: 33 });
  const lamp = b.put('87087', BLACK, 0, 0, { on: middle(4), level: 33, turn: 1 });
  b.put('98138', CLEAR, 0, 0, { on: b.surface(lamp, outward) });
  b.put('54200', BLACK, 0, 0, { on: middle(4), level: 36, turn: 1 });
}

/** The ground of the island, seen from above, on the studs from x = -4 and z = -1. `E` is earth, `L` lawn; the beach is laid by hand. */
const [GX, GZ] = [-4, -1];
const SOIL = [
  '...............',
  '.....EEEEEEEEE.',
  '....EEEEEEEEEE.',
  '....EEEEEEEEEEE',
  '....EEEEEEEEEEE',
  '....EEEEEEEEEEE',
  '....EEEEEEEEEEE',
  '....EEEEEEEEEEE',
  '....EEEEEEEEEEE',
  '....EEEEEEEEEEE',
  '....EEEEEEEEEEE',
  '....EEEEEEEEEE.',
  '....EEEEEEEEEE.',
  '...............',
];
/** Where the slopes under the earth have a stud on top. */
const SLOPES = [
  '...............',
  '...............',
  '.....KKKKKKKK..',
  '...............',
  '....K........KK',
  '....KKKKKKKKKKK',
  '.....KKKKKKKKKK',
  '.....KKKKKKKKKK',
  '....KKKKKKKKKKK',
  '....K........KK',
  '...............',
  '.....KKKKKKKK..',
  '...............',
  '...............',
];

type Kinds = readonly (readonly [part: string, long: number, deep: number])[];
const FLAT: Kinds = [['3035', 8, 4], ['3795', 6, 2], ['3020', 4, 2], ['3021', 3, 2], ['3031', 4, 4], ['3034', 8, 2], ['3022', 2, 2], ['3710', 4, 1]];

/**
 * Lays what hangs over the edge first: every cell without a stud below gets a piece that also reaches
 * studs, the cell with the fewest ways to do so before the others. It plans until a plan works out, then
 * places it. Gives back what is left for `course`.
 */
function overhang(b: Builder, level: number, rows: readonly string[], below: readonly string[], kinds: Kinds, colors: readonly number[], x0: number, z0: number): string[] {
  interface Way { readonly score: number; readonly part: string; readonly color: number; readonly turn: number; readonly cells: readonly (readonly [number, number])[] }
  const firm = (x: number, z: number): boolean => (below[z]?.[x] ?? '.') !== '.';
  let seed = level;
  const chance = (): number => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) / 16777216;
  let stuck = '';
  for (let attempt = 0; attempt < 60; attempt++) {
    const left = rows.map((line) => [...line]);
    const open = (x: number, z: number): boolean => (left[z]?.[x] ?? '.') !== '.';
    const used = new Map<string, number>();
    const ways = (x: number, z: number): Way[] => kinds.flatMap(([part, long, deep]) => {
      const color = colors.find((c) => b.stock.left(part, c) > (used.get(`${part} ${c}`) ?? 0));
      if (color === undefined) return [];
      return [0, 1].flatMap((turn) => {
        const [w, d] = turn === 0 ? [long, deep] : [deep, long];
        return Array.from({ length: w * d }, (_, from) => {
          const cells = Array.from({ length: w * d }, (__, i) => [x - (from % w) + (i % w), z - Math.floor(from / w) + Math.floor(i / w)] as const);
          const held = cells.filter(([cx, cz]) => firm(cx, cz)).length;
          const loose = cells.length - held;
          const score = 2 * loose + 1.5 * Math.min(held, loose, 4) - 0.5 * Math.max(0, held - loose) + (color === colors[0] ? 2 : 0) + (attempt / 10) * chance();
          return { score: held > 0 && cells.every(([cx, cz]) => open(cx, cz)) ? score : -Infinity, part, color, turn, cells };
        }).filter((way) => way.score > -Infinity);
      });
    });
    const plan: Way[] = [];
    for (;;) {
      const loose = left.flatMap((line, z) => line.flatMap((_, x) => (open(x, z) && !firm(x, z) ? [{ x, z, ways: ways(x, z) }] : [])));
      const next = loose.sort((a, c) => a.ways.length - c.ways.length)[0];
      if (!next) {
        for (const way of plan) b.put(way.part, way.color, way.cells[0]![0] + x0, way.cells[0]![1] + z0, { level, turn: way.turn });
        return left.map((line) => line.join(''));
      }
      const reachable = (x: number, z: number): boolean => !open(x, z) || firm(x, z) || ways(x, z).length > 0;
      const way = next.ways.sort((a, c) => c.score - a.score).find((w) => {
        // Not one that leaves a neighbor with nothing to reach for.
        for (const [x, z] of w.cells) left[z]![x] = '.';
        const good = w.cells.every(([x, z]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => reachable(x + dx!, z + dz!)));
        if (!good) for (const [x, z] of w.cells) left[z]![x] = rows[z]![x]!;
        return good;
      });
      if (!way) { stuck = `${next.x + x0}, ${next.z + z0}`; break; }
      plan.push(way);
      const key = `${way.part} ${way.color}`;
      used.set(key, (used.get(key) ?? 0) + 1);
    }
  }
  throw new Error(`Level ${level}: nothing reaches from the studs to ${stuck}`);
}

const cross = (a: Vec3, c: Vec3): Vec3 => [a[1] * c[2] - a[2] * c[1], a[2] * c[0] - a[0] * c[2], a[0] * c[1] - a[1] * c[0]];

/**
 * Puts a bar into somebody's right hand (`side` -1) or left hand (1): `at` is the middle of the bar in the part, `along` its
 * direction, and `spin` turns the part around it. The library rounds the direction of a hand, so it is squared up here.
 */
function inHand(b: Builder, body: Placed, side: 1 | -1, part: string, color: number, at: Vec3, along: 'x' | 'y' | 'z', spin: number): Placed {
  const long = Math.hypot(0.09, 0.5, 0.86);
  const out: Vec3 = [(side * 0.09) / long, 0.5 / long, 0.86 / long];
  const over = Math.hypot(out[0], out[1]);
  const right: Vec3 = [out[1] / over, -out[0] / over, 0];
  const back = cross(right, out);
  const hand: Mat3 = [right[0], out[0], back[0], right[1], out[1], back[1], right[2], out[2], back[2]];
  const a = (spin * Math.PI) / 180;
  const turned: Mat3 = [Math.cos(a), 0, Math.sin(a), 0, 1, 0, -Math.sin(a), 0, Math.cos(a)];
  const rotation = multiply(multiply(hand, turned), along === 'y' ? IDENTITY : along === 'x' ? [0, -1, 0, 1, 0, 0, 0, 0, 1] : [1, 0, 0, 0, 0, 1, 0, -1, 0]);
  const grip: Vec3 = add([side * 25.25, 35.84, -12.74], scale(out, -5.5));
  const [x, y, z] = [0, 1, 2].map((i) => column(rotation, 0)[i]! * at[0] + column(rotation, 1)[i]! * at[1] + column(rotation, 2)[i]! * at[2]) as [number, number, number];
  return b.place(part, color, compose(body, { rotation, position: add(grip, [-x, -y, -z]) }));
}

/** The three stalks of a flower stem that is turned half around: where each starts, where it points, and how far up the flower sits. */
const STEMS: readonly (readonly [from: Vec3, along: Vec3, tall: number])[] = [
  [[7.5752, 0, 4.3735], [0.4967312, -0.8191521, 0.2867891], 27.5],
  [[-7.5752, 0, 4.3735], [-0.4967312, -0.8191521, 0.2867891], 22.5],
  [[0, 0, -8.747], [0, -0.8191498, -0.5735797], 16],
];

function foredeck(b: Builder): void {
  b.step('Foredeck');
  // Two bitts for the tow rope in the point of the bow.
  for (const z of [4, 7]) { b.put('3062b', BLACK, 27, z, { level: 5 }); b.put('6141', LIGHT, 27, z, { level: 8 }); }
  // The water cannon between them: this tug belongs to the fire brigade, like the vests of its crew.
  b.put('15573', LIGHT, 27, 5, { level: 5, turn: 1 });
  const mount = { position: [27 * 20, 0, 5.5 * 20] as const, rotation: TURNS[0]! };
  for (const level of [6, 9]) b.put('3005', RED, 0, 0, { on: mount, level });
  b.put('59900', RED, 0, 0, { on: mount, level: 12 });
  b.place('4349', BLACK, { position: [27.5 * 20, -(15 * P + 11), 6 * 20], rotation: TURNS[CANNON]! });
}

type Wear = readonly [part: string, color: number, yours?: { readonly part: string; readonly look: string }];

/** Somebody who stands on two studs: the legs' cell and turn, then legs, torso, face and what is on the head. Gives back the torso. */
function person(b: Builder, at: { x: number; z: number; level: number; turn: number }, legs: Wear, torso: Wear, face: string, hat: Wear): Placed {
  const low = b.put(legs[0], legs[1], at.x, at.z, { level: at.level, turn: at.turn });
  const above = (y: number) => ({ ...low, position: [low.position[0], low.position[1] - y, low.position[2]] as const });
  const body = b.place(torso[0], torso[1], above(32), { yours: torso[2] });
  b.place(face, 14, above(56));
  b.place(hat[0], hat[1], above(56));
  return body;
}

/** The one on board who has noticed. */
function sailor(b: Builder): void {
  b.step('Somebody looks astern');
  const him = person(b, { x: 13, z: 2, level: 16, turn: 3 }, ['73200b-f1', BLACK], ['76382', 368, { part: '973c14h04pr5982', look: 'a safety vest' }], '3626cp79', ['3833', WHITE]);
  inHand(b, him, 1, '30162', LIGHT, [-6, 0, -0.5], 'z', 90);
}

function island(b: Builder): void {
  const at = { x: GX, z: GZ, tries: 400 };
  // Four curved wedges, pointed at bow and stern; two layers of plates in their hollows tie them together.
  for (const z of [2, 6]) {
    b.step(z === 2 ? 'Rock' : 'The other half of the rock');
    b.put('43713', GRAY, -1, z, { level: 5, turn: 3 });
    b.put('43713', GRAY, 5, z, { level: 5, turn: 1 });
    for (const level of [6, 7]) b.put('3034', level === 6 ? 326 : LIGHT, 1, z + 1, { level });
  }
  b.step('Slopes of earth');
  // The bricks across the middle come first: they join the two halves.
  b.put('3001', 5, 1, 5, { level: 8 });
  b.put('3001', 5, 5, 5, { level: 8 });
  b.put('2456', BLACK, 9, 3, { level: 8, turn: 1 });
  for (const x of [1, 3, 5, 7]) for (const z of [1, 7]) b.put('4871', BROWN, x, z, { level: 8 });
  for (const z of [3, 7]) {
    b.put('3747b', TAN, -3, z, { level: 8, turn: 3 });
    b.put('3004', BLACK, 0, z, { level: 8, turn: 1 });
  }
  b.step('A beach');
  b.put('3021', TAN, -4, 1, { level: 11, turn: 1 });
  b.put('3020', DARK_TAN, -2, 1, { level: 11, turn: 1 });
  b.put('3021', TAN, -4, 4, { level: 11, turn: 1 });
  b.put('3020', DARK_TAN, -2, 5, { level: 11, turn: 1 });
  b.step('Earth');
  course(b, 11, overhang(b, 11, SOIL, SLOPES, FLAT, [BROWN, BLACK, 272], GX, GZ), { ...C, E: [2, 72, 71, 0, 3, 14, 15, 272, 226] }, { ...at, kinds: PLATES });
  b.step('Grass');
  // Laid by hand: few green plates, and every one has to reach the earth. Lime ones make lighter edges.
  b.put('3031', LIME, -1, 0, { level: 12 });
  b.put('3031', GREEN, 3, 0, { level: 12 });
  b.put('3031', LIGHT, 7, 0, { level: 12 });
  b.put('3035', GREEN, 6, 4, { level: 12, turn: 1 });
  for (const z of [4, 10]) b.put('3795', LIME, 0, z, { level: 12 });
  b.put('3032', 25, 0, 6, { level: 12 });
  for (const [x, z, turn] of [[-1, 4, 1], [-1, 8, 1], [10, 4, 1]] as const) b.put('3710', LIME, x, z, { level: 12, turn });

  cottage(b, -1, 5);

  b.step('The hill');
  b.put('3298', GREEN, 7, 3, { level: 13 });
  b.put('3003', LIME, 9, 4, { level: 13 });
  b.put('3004', LIME, 9, 3, { level: 13 });
  for (const x of [7, 9]) b.put('3001', 27, x, 6, { level: 13, turn: 1 });
  for (const x of [7, 8, 9]) b.put('3040b', GREEN, x, 10, { level: 13, turn: 2 });
  b.step('Rock comes through');
  b.put('7835', GRAY, 7, 0, { level: 13 });
  b.put('3039', GRAY, 9, 1, { level: 13 });
  for (const x of [7, 8]) b.put('11477', GRAY, x, 1, { level: 13 });
  b.step('A tree');
  b.put('3941', BROWN, 8, 7, { level: 16 });
  b.put('2435', GREEN, 8, 7, { level: 19 });
  b.step('A boardwalk to the beach');
  for (const x of [1, 2]) b.put('2431', BROWN, x, 1, { level: 13, turn: 1 });
  for (const z of [1, 2]) b.put('2431', BROWN, -3, z, { level: 13 });
  b.step('Somebody lives here');
  for (const level of [13, 16]) b.put('3062b', BROWN, 6, 0, { level });
  b.place('37352', RED, { position: [6.5 * 20, -22 * P, 0.5 * 20], rotation: TURNS[1]! });
  const gardener = person(b, { x: -1, z: 0, level: 13, turn: 0 }, ['37364', 1], ['76382puj', RED], '3626cp76', ['87991', 19]);
  const stem = inHand(b, gardener, -1, '24855', GREEN, [0, 18, 0], 'y', SPIN);
  for (const [from, along, tall] of STEMS) {
    const up = scale(along, 1 / Math.hypot(...along));
    const right = scale([up[1], -up[0], 0], 1 / Math.hypot(up[0], up[1]));
    const back = cross(right, scale(up, -1));
    b.place('32606', RED, compose(compose(stem, { position: [0, 0, 0], rotation: TURNS[2]! }), {
      position: add(from, scale(up, tall)),
      rotation: [right[0], -up[0], back[0], right[1], -up[1], back[1], right[2], -up[2], back[2]],
    }));
  }
  b.step('Flowers');
  for (const [x, z] of [[4, 0], [6, 2]] as const) b.put('24866', GREEN, x, z, { level: 13 });
  for (const [x, z] of [[4, 2]] as const) b.put('32607', GREEN, x, z, { level: 13 });
  for (const [x, z] of [[4, 4], [5, 4], [0, 3], [3, 0], [6, 4]] as const) b.put('24866', DARK_PINK, x, z, { level: 13 });
}

/** The cottage: a red door deep in a stone arch, framed windows with light behind them, and a curved roof that reaches over the walls. */
function cottage(b: Builder, x: number, z: number): void {
  const floor = 13;
  const top = floor + 15;
  b.step('The cottage');
  const wood: Palette = { M: 84, Y: YELLOW, G: [84, 191, 5, 321], S: LIGHT, R: RED };
  for (let k = 0; k < 5; k++) {
    if (k === 1) for (const at of [0, 7]) b.put('60594', TURQUOISE, x + at, z + 1, { level: floor + 3, turn: 1 });
    const framed = k > 0 && k < 4;
    const front = k < 3 ? `MS..S${k === 0 ? 'MM' : 'YY'}M` : 'M....MMM';
    const side = (inside: string): string => (framed ? `.Y${inside}Y.` : k === 0 ? `MG${inside}GM` : `M.${inside}.M`);
    course(b, floor + 3 * k, [front, side('....'), side('....'), side('....'), side('....'), k === 2 || k === 1 ? 'MMMYYMMM' : 'MMMMMMMM'], wood, { x, z });
    if (k !== 2) b.put('3003', RED, x + 2, z + 1, { level: floor + 3 * k });
    else b.put('3005', RED, x + 3, z + 1, { level: floor + 6 });
    if (k === 2) b.put('6141', 14, 0, 0, { on: b.surface(b.put('4070', RED, x + 2, z + 1, { level: floor + 6 }), outward), level: 0 });
    if (k === 3) b.put('6182', LIGHT, x + 1, z, { level: floor + 9 });
  }
  b.step('Its roof');
  b.put('3033', WHITE, x - 1, z, { level: top });
  b.put('3020', WHITE, x + 3, z + 1, { level: top + 1, turn: 1 });
  b.put('71771', GRAY, x - 1, z - 1, { level: top + 1, turn: 3 });
  b.put('71771', GRAY, x + 4, z - 1, { level: top + 1, turn: 1 });
  for (const at of [-1, 5]) b.put('3022', GRAY, x + 3, z + at, { level: top + 1 });
  for (const at of [3, 4]) b.put('3069b', GRAY, x + at, z - 1, { level: top + 2, turn: 1 });
  for (const k of [0, 1]) b.put('98283', 320, x + 3, z + 5, { level: top + 2 + 3 * k });
  b.put('2412b', BLACK, x + 3, z + 5, { level: top + 8 });
  b.put('85984', BLACK, x + 3, z + 6, { level: top + 2, turn: 2 });
}

export default {
  title: 'The Tug That Brought an Island Home',
  description: 'An island broke loose in the night. The fire brigade\'s tug is bringing it home, and the man who lives on it has not noticed.',
  sets: SETS,
  perStep: 8,
  design(b: Builder) {
    const hinges = hull(b);
    house(b);
    foredeck(b);
    b.step('The island goes on board');
    b.assembly('island', 'The island', () => island(b));
    b.step('The claws close');
    for (const hinge of hinges) b.join('3171', RED, isClip, hinge, nth(isBar, 0), { turn: CLAW, flip: true });
  },
} satisfies Design;
