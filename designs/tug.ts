import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isStud, nth, type Builder, type Pick, type Placed } from '../src/design/builder.ts';
import { add, column, dot, scale, type Mat3, type Vec3 } from '../src/transform.ts';
import { SETS } from './sets.ts';

const P = 8;
/** Quarter turns: of the slopes that rise to the bow, and of the cannon, to point over it. */
const SLOPE = 3;
const CANNON = 1;
/** Where the hand and the line are on the fishing rod, from its origin toward the tip. */
const ROD = { grip: -194, tip: -6 };
const [BLACK, RED, WHITE, GRAY, BROWN, LIGHT] = [0, 4, 15, 72, 70, 71];
const [CLEAR, BLUE, YELLOW, GREEN, DARK_PINK] = [47, 43, 46, 2, 5];
/** `G` is for what nobody sees. */
const C: Palette = { K: BLACK, R: RED, W: WHITE, D: GRAY, B: BROWN, G: [321, 191, 5, 27, 84], g: [2, 71, 72, 3, 70, 14], L: 27, E: [70, 0, 72, 71] };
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

function hull(b: Builder): void {
  b.step('Keel');
  for (const [z, first] of [[0, 14], [10, 10]] as const) {
    b.put(first === 14 ? '91988' : '3832', BLACK, 0, z, { level: 0 });
    b.put(first === 14 ? '3832' : '91988', BLACK, first, z, { level: 0 });
  }
  for (const z of [2, 6]) b.put('3020', BLACK, 0, z, { level: 0, turn: 1 });
  course(b, 0, deck('g').slice(1, 9).map((r, z) => r.slice(1, z > 1 && z < 6 ? 25 : undefined)), C, { kinds: PLATES, x: 2, z: 2 });
  b.put('3020', BLACK, 27, 4, { level: 0, turn: 1 });
  b.step('Hull');
  const free = b.stock.hold('3010', RED, 8);
  const inside = deck('G').map((r, z) => (z > 2 && z < 7 ? r.slice(0, 11) + row(8, '.') + r.slice(19) : r)).map((r) => r.slice(0, 19) + r.slice(19).replaceAll('G', 'K'));
  course(b, 1, inside, C, { x: 1, z: 1 });
  course(b, 1, [row(24, 'R'), ...Array.from({ length: 10 }, () => 'R'), row(24, 'R')], C);
  free();
  b.put('3010', RED, 28, 4, { level: 1, turn: 1 });
  for (const [x, z] of POSTS) b.put('3062b', BLACK, x, z, { level: 1 });
  for (const w of [NEAR, FAR]) {
    onWall(b, w, '77845', BLACK, w === NEAR ? 0 : 2, 4, 0, 1);
    onWall(b, w, '35480', GRAY, w === NEAR ? 4 : 0, 2, 0, 1);
    onWall(b, w, '3010', RED, 1, 4, 1, 3);
    onWall(b, w, '3710', WHITE, 1, 4, 4, 1);
  }
  course(b, 4, [row(24, 'W'), ...Array.from({ length: 10 }, () => 'W'), row(24, 'W')], C, { kinds: PLATES });
  b.put('3710', WHITE, 28, 4, { level: 4, turn: 1 });
  for (const [x, z] of POSTS) b.put('6141', BLACK, x, z, { level: 4 });

  b.step('Deck');
  course(b, 4, Array.from({ length: 6 }, (_, z) => (z > 0 && z < 5 ? 'gg......gg' : row(10, 'g'))), C, { kinds: PLATES, x: 11, z: 3 });
  // The island stands on eight studs, so that it comes off in one piece.
  for (const x of [1, 5]) for (const z of [3, 7]) b.put('87079', GRAY, x, z, { level: 4 });
  b.put('87079', GRAY, 1, 5, { level: 4 });
  b.put('69729', GRAY, 9, 3, { level: 4, turn: 1 });
  b.put('3020', GRAY, 5, 5, { level: 4 });
  for (const z of [1, 9]) {
    for (let x = 1; x < 21; x += 4) b.put('87079', GRAY, x, z, { level: 4 });
    b.put('3068b', GRAY, 21, z, { level: 4 });
    b.put('3069b', GRAY, 23, z, { level: 4, turn: 1 });
    b.put('6141', BLACK, 24, z === 1 ? 2 : 9, { level: 4 });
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
    b.put('77845', BLACK, 21, z, { level: 8 });
    b.put('61409b', BLACK, 22, z, { level: 9, turn: SLOPE });
    b.put('3070b', BLACK, 21, z, { level: 9 });
    b.put('2431', GRAY, 17, z, { level: 8 });
    for (const x of [11, 13, 15]) b.put('3069b', GRAY, x, z, { level: 8 });
    b.put('3623', BLACK, 8, z, { level: 5 });
    b.put('61409b', BLACK, 9, z, { level: 6, turn: SLOPE });
    b.put('3070b', BLACK, 8, z, { level: 6 });
    for (const x of [0, 4]) b.put('2431', GRAY, x, z, { level: 5 });
  }
  for (let z = 1; z < 11; z += 2) b.put('2412b', BLACK, 0, z, { level: 5, turn: 1 });
  for (const [x, z] of POSTS) b.put('3062b', BLACK, x, z, { level: 5 });
  for (const w of [NEAR, STEM, FAR]) {
    if (w === STEM) {
      onWall(b, w, '3005', RED, 1, 1, 5, 3);
      fender(b, onWall(b, w, '11211', RED, 2, 2, 5, 3), '58090', '17485', BLACK);
      onWall(b, w, '3005', RED, 4, 1, 5, 3);
    } else for (const at of [1, 3]) onWall(b, w, '3004', RED, at, 2, 5, 3);
    // The middle stands a plate higher: a plate with round ends ties the two posts together.
    if (w === STEM) {
      onWall(b, w, '77845', BLACK, 0, 4, 8, 1);
      onWall(b, w, '35480', BLACK, 4, 2, 8, 1);
      onWall(b, w, '3010', RED, 1, 4, 9, 3);
      for (const at of [1, 3]) onWall(b, w, '3069b', GRAY, at, 2, 12, 1);
    } else {
      onWall(b, w, '3010', RED, 1, 4, 8, 3);
      onWall(b, w, '2431', GRAY, 1, 4, 11, 1);
    }
  }
  for (const [x, z] of POSTS) {
    b.put('3062b', BLACK, x, z, { level: 9 });
    b.put('98138', BLACK, x, z, { level: 12 });
  }
}

function house(b: Builder): void {
  b.step('Deckhouse');
  const [x0, z0] = [11, 3];
  const walls = (level: number, side: string, front: string): void => {
    course(b, level, [side, front[1]! + row(8, '.') + front[2]!, 'W' + row(8, '.') + 'W', 'W' + row(8, '.') + 'W', front[1]! + row(8, '.') + front[2]!, side], C, { x: x0, z: z0 });
  };
  walls(5, 'W..WWWWWWW', 'WWWW');
  for (const [z, turn] of [[3, 0], [8, 2]] as const) {
    const frame = b.put('11211', WHITE, x0 + 1, z, { level: 5, turn });
    for (const at of [0, 1]) b.put('2431', BROWN, at, 0, { on: b.surface(frame, nth(outward, 0)), turn: 1, level: 0 });
  }
  walls(8, 'WWW.WW.W.W', 'WW.W');
  // The door's knob.
  for (const [z, turn] of [[3, 0], [8, 2]] as const) b.put('20482', 14, 0, 0, { on: b.surface(b.put('87087', WHITE, x0 + 3, z, { level: 8, turn }), outward), level: 0 });
  for (const [z, turn] of [[3, 0], [8, 2]] as const) for (const x of [6, 8]) {
    const hole = b.put('87087', WHITE, x0 + x, z, { level: 8, turn });
    b.put('98138', YELLOW, 0, 0, { on: b.surface(hole, outward) });
  }
  for (const z of [4, 7]) b.put('98138', BLUE, 0, 0, { on: b.surface(b.put('4070', WHITE, 20, z, { level: 8, turn: 1 }), outward) });
  walls(11, row(10, 'W'), 'WWWW');
  course(b, 5, Array.from({ length: 4 }, () => 'GGGG'), C, { x: 16, z: 4 });
  for (const level of [8, 9]) course(b, level, Array.from({ length: 4 }, () => 'gggg'), C, { kinds: PLATES, x: 16, z: 4 });
  // Laid by hand: each piece has to reach a wall, and there is one red plate of 1 x 2.
  for (const z of [3, 5, 7]) b.put('3020', RED, 11, z, { level: 14 });
  b.put('3022', RED, 15, 3, { level: 14 });
  b.put('3020', RED, 15, 5, { level: 14, turn: 1 });
  b.put('3023b', RED, 17, 3, { level: 14 });
  b.put('3069b', RED, 19, 3, { level: 14 });
  b.put('3710', RED, 17, 8, { level: 14 });
  b.put('3710', RED, 20, 4, { level: 14, turn: 1 });

  b.step('Captain');
  const legs = b.put('73200b-f1', BLACK, 18, 5, { level: 10, turn: 1 });
  const above = (y: number) => ({ ...legs, position: [legs.position[0], legs.position[1] - y, legs.position[2]] as const });
  b.place('76382p9r', BLACK, above(32));
  b.place('3626cp72', 14, above(56));
  b.place('2514', LIGHT, above(56));
  b.step('Wheelhouse');
  const [wx, wz] = [15, 3];
  const [cx, cz] = [(wx + 3) * 20, (wz + 3) * 20];
  for (const [x, z, turn] of [[0, 0, 3], [4, 0, 0], [4, 4, 1], [0, 4, 2]] as const) b.put('87620', WHITE, wx + x, wz + z, { level: 15, turn });
  for (const [z, color] of [[0, 34], [5, 36]] as const) {
    // Green to starboard and red to port, one each.
    const lamp = b.put('4070', WHITE, wx + 2, wz + z, { level: 15, turn: z === 0 ? 0 : 2 });
    b.put('98138', color, 0, 0, { on: b.surface(lamp, outward), level: 0 });
    b.put('3005', WHITE, wx + 3, wz + z, { level: 15 });
  }
  for (const x of [0, 5]) b.put('3004', WHITE, wx + x, wz + 2, { level: 15, turn: 1 });
  for (const rotation of TURNS) b.place('73878', BROWN, { position: [cx, -24 * P, cz], rotation });
  b.put('11213', BROWN, wx, wz, { level: 24 });
  // A ring of glass closes the slit between the windows and the roof.
  b.put('4032a', LIGHT, wx + 2, wz + 2, { level: 25 });
  for (const [x, z] of [[0, 2], [0, 3], [5, 2], [5, 3], [2, 0], [3, 0], [2, 5], [3, 5]] as const) b.put('98138', BLUE, wx + x, wz + z, { level: 25 });
  b.put('4032a', LIGHT, wx + 2, wz + 2, { level: 26 });
  b.place('44375b', WHITE, { position: [cx, -28 * P, cz], rotation: TURNS[0]! });
  for (const x of [2, 3]) b.put('15573', LIGHT, wx + x, wz + 2, { level: 28, turn: 1 });
  const middle = (x: number) => ({ position: [(wx + x) * 20, 0, (wz + 2.5) * 20] as const, rotation: TURNS[0]! });
  b.put('3957b', WHITE, 0, 0, { on: middle(2), level: 29 });
  const lamp = b.put('87087', BLACK, 0, 0, { on: middle(3), level: 29, turn: 1 });
  b.put('98138', CLEAR, 0, 0, { on: b.surface(lamp, outward) });
  b.put('54200', BLACK, 0, 0, { on: middle(3), level: 32, turn: 1 });
  b.step('Boat deck');
  for (const [x, z] of [[11, 3], [11, 7], [13, 7], [13, 5]] as const) b.put('3068b', BLACK, x, z, { level: 15 });
  b.put('3022', BLACK, 13, 3, { level: 15 });
  b.step('Funnel');
  b.put('92947', BLACK, 11, 5, { level: 15 });
  b.put('3941', WHITE, 11, 5, { level: 18 });
  b.put('92947', BLACK, 11, 5, { level: 21 });
  b.put('15535p07', BLACK, 11, 5, { level: 24 });
}

/** The grass, seen from above, on the studs from x = -4 and z = -3: too big for the tug on every side. */
const GRASS = [
  '......LLLLLL....',
  '..LLLLLLLLLLLL..',
  '..LLLLLLLLLLLL..',
  '.LLLLLLLLLLLLLL.',
  '.LLLLLLLLLLLLLLL',
  '.LLLLLLLLLLLLLL.',
  '.LLLLLLLLLLLLLL.',
  'LLLLLLLLLLLLLLL.',
  'LLLLLLLLLLLLLLL.',
  'LLLLLLLLLLLLLLL.',
  '.LLLLLLLLLLLLLL.',
  '.LLLLLLLLLLLLLL.',
  '.LLLLLLLLLLLLLLL',
  '..LLLLLLLLLLLLLL',
  '..LLLLLLLLLLLLL.',
  '..LLLLLLLLLLLL..',
  '..LLLLLLLLLLLL..',
  '....LLLLLL......',
];

type Kinds = readonly (readonly [part: string, long: number, deep: number])[];
const FLAT: Kinds = [['3795', 6, 2], ['3020', 4, 2], ['3021', 3, 2], ['3031', 4, 4], ['3034', 8, 2], ['3022', 2, 2]];
const TURF: Kinds = [['3003', 2, 2], ['3004', 2, 1], ['3002', 3, 2], ['3010', 4, 1], ['3001', 4, 2]];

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
          const score = 2 * loose + 1.5 * Math.min(held, loose, 4) - 0.5 * Math.max(0, held - loose) + (attempt / 10) * chance();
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

/** A bar in the right hand of somebody who looks to -z, held `grip` LDU from its lower end, pointing forward and up. */
function held(b: Builder, body: Placed, part: string, color: number, grip: number): Placed {
  const long = Math.hypot(0.09, 0.5, 0.86);
  const [x, y, z] = [-0.09 / long, 0.5 / long, 0.86 / long];
  const side = Math.hypot(x, y);
  const rotation: Mat3 = [y / side, x, -x * z / side, -x / side, y, -y * z / side, 0, z, side];
  return b.place(part, color, { rotation, position: [body.position[0] - 25.25 + x * grip, body.position[1] + 35.84 + y * grip, body.position[2] - 12.74 + z * grip] });
}

/**
 * The plates under the grass, in blocks of 2 x 2, since there are no dark plates of one stud:
 * earth where it can be seen, anything further in.
 */
const SOIL = GRASS.map((line, z) => [...line].map((_, x) => {
  const [bx, bz] = [x - (x % 2), z - (z % 2)];
  const block = (dx: number, dz: number): boolean => [0, 1].every((i) => [0, 1].every((k) => GRASS[bz + dz + k]?.[bx + dx + i] === 'L'));
  if (!block(0, 0)) return '.';
  return [-2, 0, 2].every((dx) => [-2, 0, 2].every((dz) => block(dx, dz))) ? 'g' : 'E';
}).join(''));

/** The studs of the earth below, drawn like the grass: the brown slopes are hollow in their middle. */
const EARTH = [
  '................',
  '......ssssssss..',
  '......ssssssss..',
  '......ssssssss..',
  '....ssssssssss..',
  '....ss.ssssssss.',
  ...Array.from({ length: 6 }, () => '...s..sssssssss.'),
  '....ss.ssssssss.',
  '....ss.ssssss...',
  '................',
  '................',
  '.......ssssss...',
  '................',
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

/** The one on board who has noticed. */
function sailor(b: Builder): void {
  b.step('The sailor has seen him');
  const legs = b.put('73200bp71', BLACK, 14, 3, { level: 16, turn: 3 });
  const above = (y: number) => ({ ...legs, position: [legs.position[0], legs.position[1] - y, legs.position[2]] as const });
  b.place('76382p9r', BLACK, above(32));
  b.place('3626cp79', 14, above(56));
  b.place('3833', WHITE, above(56));
}

function island(b: Builder): void {
  b.step('Rock');
  course(b, 5, Array.from({ length: 6 }, () => row(10, 'K')), C, { x: 1, z: 3 });
  b.put('3006', BLACK, 0, 1, { level: 8, turn: 1 });
  course(b, 8, ['........K', '........K', row(9, 'K'), row(9, 'K'), '........K', '........K'], C, { x: 2, z: 3 });
  for (const x of [2, 6]) { b.put('43713', GRAY, x, -1, { level: 8 }); b.put('43713', GRAY, x, 7, { level: 8, turn: 2 }); }
  b.step('Earth');
  for (const x of [3, 7]) for (const z of [-2, 10]) b.put('4871', BROWN, x, z, { level: 11 });
  b.step('One face of rock');
  // Black ones close the gaps. Nothing is under them: they hang from the plate in the hollow.
  for (const x of [2, 5, 6, 9]) b.put('32802', BLACK, x, -2, { level: 11 });
  for (const level of [12, 13]) b.put('3034', LIGHT, 2, -1, { level });
  b.step('And at the back');
  for (const x of [5, 6]) b.put('32802', BLACK, x, 10, { level: 11 });
  b.put('3795', LIGHT, 3, 11, { level: 12 });
  b.step('Earth');
  for (const z of [3, 5, 7]) b.put('4871', BROWN, -1, z, { level: 11, turn: 1 });
  for (const x of [3, 5, 7, 9]) for (const z of [2, 6]) b.put('3001', BLACK, x, z, { level: 11, turn: 1 });
  for (const z of [1, 9]) b.put('3003', BLACK, 0, z, { level: 11 });
  b.step('Soil');
  // The front edge is what the eye meets first: brown, before the other plates are dealt out.
  b.put('3795', BROWN, 2, -3, { level: 14 });
  const soil = SOIL.map((line, z) => (z < 2 ? line.slice(0, 6) + row(6, '.') + line.slice(12) : line));
  course(b, 14, overhang(b, 14, soil, EARTH, FLAT, [BROWN, BLACK, GRAY, LIGHT], -4, -3), { ...C, g: [2, 72, 71, 0, 70, 3, 14] }, { kinds: PLATES, x: -4, z: -3, tries: 400 });
  b.step('Grass');
  course(b, 15, overhang(b, 15, GRASS, SOIL, TURF, [27], -4, -3), C, { x: -4, z: -3, tries: 400 });
  b.step('A tree');
  b.put('3941', BROWN, 5, 7, { level: 18 });
  b.put('2435', GREEN, 5, 7, { level: 21 });
  b.step('Somebody lives here');
  const legs = b.put('37364', 1, 1, -2, { level: 18 });
  const above = (y: number) => ({ ...legs, position: [legs.position[0], legs.position[1] - y, legs.position[2]] as const });
  const body = b.place('76382puj', RED, above(32));
  b.place('3626cp76', 14, above(56));
  b.place('87991', 19, above(56));
  const rod = held(b, body, '71505', BLACK, ROD.grip);
  // The line hangs from the rod's tip at a right angle, with a red float at its end.
  const rodAxis = column(rod.rotation, 1);
  const fall = scale([0, 1, 0], 1 / Math.hypot(rodAxis[0], rodAxis[2]));
  const down = add(fall, scale(rodAxis, -dot(fall, rodAxis)));
  const side = cross(down, rodAxis);
  const hang: Mat3 = [side[0], down[0], rodAxis[0], side[1], down[1], rodAxis[1], side[2], down[2], rodAxis[2]];
  const tip = add(rod.position, scale(rodAxis, -ROD.tip));
  b.place('3484', BROWN, { rotation: hang, position: tip });
  b.place('59900', RED, { rotation: hang, position: add(tip, scale(down, 22)) });
  b.put('3062b', BROWN, 7, 1, { level: 18 });
  const box = b.put('4345b', LIGHT, 7, 1, { level: 21 });
  b.place('4346', LIGHT, box);
  b.put('3068b', RED, 7, 1, { level: 27 });
  // His bucket, with water in it.
  b.put('3062b', LIGHT, 4, -1, { level: 18 });
  b.put('98138', 1, 4, -1, { level: 21 });
  b.step('Flowers');
  for (const [x, z] of [[-2, 2], [9, 9], [0, 9], [8, 11], [3, 5], [-2, 7]] as const) b.put('24866', GREEN, x, z, { level: 18 });
  for (const [x, z] of [[0, 4], [6, 12], [9, 7], [2, 11]] as const) b.put('32607', GREEN, x, z, { level: 18 });
  for (const [x, z] of [[-1, 3], [8, 10], [1, 9], [4, 12], [10, 1], [2, 2]] as const) b.put('24866', DARK_PINK, x, z, { level: 18 });
}

export default {
  title: 'The Tug That Brought an Island Home',
  description: 'An island broke loose in the night. The fire brigade\'s tug is bringing it home, and the man who lives on it has not noticed.',
  sets: SETS,
  perStep: 8,
  design(b: Builder) {
    hull(b);
    house(b);
    foredeck(b);
    sailor(b);
    b.assembly('island', 'The island', () => island(b));
  },
} satisfies Design;
