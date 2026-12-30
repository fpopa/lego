import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isBar, isClip, isStud, nth, type Builder, type Pick, type Placed, type Surface } from '../src/design/builder.ts';
import type { Mat3 } from '../src/transform.ts';
import { SETS } from './sets.ts';

const P = 8;
const [BLACK, WHITE, TURQUOISE, GRAY, LIGHT, BROWN, GLOW, SILVER, GREEN, ORANGE, BLUE, YELLOW, CORAL, STRAW, LIME, PINK, TULIP, RED, VEST, LAVENDER, AQUA] = [0, 15, 3, 72, 71, 70, 46, 179, 2, 25, 1, 14, 353, 226, 27, 29, 5, 4, 368, 30, 323];
/** `X` and `x` are for what nobody sees. */
const C: Palette = { W: WHITE, T: TURQUOISE, X: [191, 5, 27, 321], x: [14, 71, 2, 0, 27, 72, 272], B: BROWN };
const front: Pick = facing(isStud, [0, 0, -1]);
/** How far the pin of the wheel stands out of its bearing. */
const PIN = 20;
const WHEEL = 6;
const UPSIDE_DOWN: Mat3 = [1, 0, 0, 0, -1, 0, 0, 0, -1];
/** Turns a wheel's axle from front to back into left to right. */
const ACROSS: Mat3 = [0, 0, 1, 0, 1, 0, -1, 0, 0];
const isPin: Pick = (c) => c.kind === 'cylinder' && c.gender === 'male';
const isPinHole: Pick = (c) => c.kind === 'cylinder' && c.gender === 'female' && c.sections.length === 3 && c.sections[1]!.radius === 6;
const rows = (n: number, r: string): string[] => Array.from({ length: n }, () => r);

/** The table's top, in plates. The road's surface is two plates higher. */
const TABLE = 10;
/** The machine: the pillar's left side and the front; the arm's underside; the stud line where the needle comes down. */
const [X, Z] = [1, 14];
const ARM = TABLE + 25;
const NEEDLE = X + 18;
/** The curved edges of the arm run from here to here. */
const [EDGE, END] = [X + 5, X + 17];

function pillar(b: Builder): void {
  const lay = (level: number, r: readonly string[], kinds?: typeof PLATES): void => { course(b, level, r, C, { x: X, z: Z, ...(kinds && { kinds }) }); };

  b.step('The pillar');
  // Smooth where the panels stand, so that no stud shows under them.
  lay(TABLE, ['....W', 'WWWWW', 'WWWWW', '....W'], PLATES);
  for (const z of [0, 3]) for (const x of [0, 2]) b.put('3069b', WHITE, X + x, Z + z, { level: TABLE });
  // Its front and back are smooth panels, built sideways. Studs that point out stand level with theirs only every fifth brick.
  const [near, far] = [1, 2].map((z) => [TABLE + 1, TABLE + 16].map((level) => ({ z, level })));
  const walls: Placed[] = [];
  for (let level = TABLE + 1; level < TABLE + 22; level += 3) {
    b.put('3010', WHITE, X + 4, Z, { level, turn: 1 });
    if (level === near![0]!.level || level === near![1]!.level) {
      walls.push(b.put('30414', WHITE, X, Z + near![0]!.z, { level }), b.put('30414', WHITE, X, Z + far![0]!.z, { level, turn: 2 }));
    } else b.put('3001', WHITE, X, Z + 1, { level });
  }
  b.step('Its front and back');
  const [front0, back0] = [b.surface(walls[0]!, nth(front, 0)), b.surface(walls[1]!, nth(front, 0))];
  for (const x of [0, 2]) for (const z of [0, 4]) {
    b.put('3020', TURQUOISE, x, z, { on: front0, level: 0, turn: 1 });
    b.put('3020', GRAY, x, z, { on: back0, level: 0, turn: 1 });
  }
  b.step('Smooth in front, a vent behind');
  for (const z of [0, 4]) for (const x of [0, 1, 2, 3]) b.put('2431', TURQUOISE, x, z, { on: front0, level: 1, turn: 1 });
  for (let z = 0; z < 8; z += 1) for (const x of [0, 2]) b.put('2412b', SILVER, x, z, { on: back0, level: 1 });
  b.step('The shoulder');
  for (const z of [0, 2]) {
    b.put('3001', WHITE, X, Z + z, { level: TABLE + 22 });
    b.put('76959', WHITE, X + 4, Z + z, { level: TABLE + 22, turn: 1 });
  }
  b.put('2431', WHITE, X + 2, Z, { level: ARM });

}

/** The arm with its head, built in the hand and set onto the pillar. */
function arm(b: Builder): void {
  const lay = (level: number, r: readonly string[], kinds?: typeof PLATES): void => { course(b, level, r, C, { x: X, z: Z, ...(kinds && { kinds }) }); };
  const foot = [b.stock.hold('3020', LIGHT, 1), b.stock.hold('3710', LIGHT, 2)];
  b.step('The arm');
  lay(ARM, ['..............WWWWWW', ...rows(3, '..' + 'W'.repeat(18))], PLATES);
  lay(ARM + 1, ['', '.' + 'x'.repeat(18), '.' + 'x'.repeat(18), '..' + 'T'.repeat(12)], PLATES);
  b.step('The bearing of the wheel');
  b.put('3020', WHITE, X, Z, { level: ARM, turn: 1 });
  const bearing = b.put('3700', GRAY, X, Z + 1, { level: ARM + 1, turn: 1 });
  lay(ARM + 1, ['WW', '', '', 'WW']);

  b.step('The inside of the arm');
  lay(ARM + 2, ['', '.' + 'x'.repeat(18), '.' + 'x'.repeat(18), '..' + 'T'.repeat(12)], PLATES);
  lay(ARM + 3, ['', '.x', '.x'], PLATES);
  const holders = [2, 6, 10].map((x) => b.put('30414', WHITE, X + x, Z + 1, { level: ARM + 3 }));
  lay(ARM + 3, ['', '..............XXXXX', '..' + 'X'.repeat(17), '..' + 'T'.repeat(12)]);
  // Around the head the bricks are below and the plates above.
  lay(ARM + 1, ['..............WWWWWW', '...................W', '...................W', '..............WWWWWW']);
  for (const level of [ARM + 4, ARM + 5]) lay(level, ['..............WWWWWW', '...................W', '...................W', '..............WWWWWW'], PLATES);

  b.step('The front');
  const panel = b.surface(holders[0]!, nth(front, 0));
  for (let x = 0; x < 12; x += 3) b.put('3021', TURQUOISE, x, -1, { on: panel, level: 0 });
  b.step('Which stitch would you like?');
  for (const z of [-1, 0]) for (const x of [4, 8]) b.put('2431', TURQUOISE, x, z, { on: panel, level: 1 });
  ['98138p2o', '98138p2n', '98138p2k', '98138p2i'].forEach((part, x) => b.put(part, WHITE, x, 0, { on: panel, level: 1 }));
  ['98138p2j', '98138p2l', '98138p2i', '98138p2n'].forEach((part, x) => b.put(part, WHITE, x, -1, { on: panel, level: 1 }));

  b.step('The round top');
  b.put('88930', WHITE, X, Z, { level: ARM + 4, turn: 3 });
  for (const x of [X + 4, X + 17]) b.put('3710', WHITE, x, Z, { level: ARM + 6, turn: 1 });
  for (const z of [0, 2]) {
    b.put('24309', WHITE, X + 2, Z + z, { level: ARM + 6, turn: 3 });
    b.put('24309', WHITE, X + 17, Z + z, { level: ARM + 6, turn: 1 });
  }
  for (let x = EDGE; x < EDGE + 8; x += 2) {
    b.put('6215', WHITE, x, Z, { level: ARM + 6, turn: 3 });
    b.put('37352', WHITE, x, Z + 3, { level: ARM + 6, turn: 2 });
  }
  b.put('3001', WHITE, EDGE + 8, Z + 1, { level: ARM + 6 });
  for (const x of [8, 10]) {
    b.put('37352', WHITE, EDGE + x, Z, { level: ARM + 6 });
    b.put('37352', WHITE, EDGE + x, Z + 3, { level: ARM + 6, turn: 2 });
  }

  b.step('The head');
  for (const f of foot) f();
  b.assembly('head', 'The head', () => head(b));
  b.step('A band along the top');
  const top = ARM + 9;
  b.put('87079', TURQUOISE, EDGE, Z + 1, { level: top });
  for (const z of [1, 2]) b.put('2431', TURQUOISE, EDGE + 6, Z + z, { level: top });
  // Here the thread goes into the machine, straight above the needle.
  b.put('3023b', BLACK, EDGE + 10, Z + 1, { level: top, turn: 1 });
  b.put('15712', BLACK, EDGE + 10, Z + 1, { level: top + 1, turn: 1 });
  b.put('3070b', BLACK, EDGE + 10, Z + 2, { level: top + 1 });
  b.put('3069b', TURQUOISE, EDGE + 11, Z + 1, { level: top, turn: 1 });
  spool(b, EDGE + 4, Z + 1, top);
  wheel(b, bearing);
}

function spool(b: Builder, x: number, z: number, level: number): void {
  b.step('A reel of thread');
  b.put('4032a', BLACK, x, z, { level });
  for (const up of [1, 4]) b.put('3941', WHITE, x, z, { level: level + up });
  b.put('4032a', BLACK, x, z, { level: level + 7 });
  b.put('15535p07', BLACK, x, z, { level: level + 8 });
  b.place('3957b', WHITE, { position: [(x + 1) * 20 + 28, -(level + 2) * P - 6, (z + 0.5) * 20], rotation: [0, -1, 0, 1, 0, 0, 0, 0, 1] });
}

/** It turns on a pin without friction. */
function wheel(b: Builder, bearing: Placed): void {
  b.step('The hand wheel');
  const pin = b.join('65249', WHITE, isPin, bearing, isPinHole, { slide: PIN });
  const [px, py, pz] = pin.position;
  b.place('55423', BLACK, { position: [px - WHEEL, py, pz], rotation: ACROSS });
  b.place('3713', BLACK, { position: [px - WHEEL - 12.5, py, pz], rotation: ACROSS });
}

/** Below the arm: bricks around a hollow, with the needle and the presser foot. */
function head(b: Builder): void {
  const [x, z] = [X + 16, Z];
  const lay = (level: number, r: readonly string[], kinds?: typeof PLATES): void => { course(b, level, r, C, { x, z, ...(kinds && { kinds }) }); };
  b.step('The head');
  for (const i of [0, 3]) b.put('3710', WHITE, x + i, z, { level: TABLE + 19, turn: 1 });
  b.put('4032a', LIGHT, x + 1, z + 2, { level: TABLE + 19 });
  const eye = b.put('4032a', LIGHT, x + 1, z, { level: TABLE + 19 });
  for (const level of [TABLE + 20, TABLE + 21]) b.put('3031', WHITE, x, z, { level });
  for (const i of [0, 1, 2, 3]) b.put('3665b', WHITE, x - 1, z + i, { level: TABLE + 22, turn: 3 });
  const dial = b.put('11211', WHITE, x + 1, z, { level: TABLE + 22 });
  lay(TABLE + 22, ['...W', '.XXW', '.XXW', '.WWW']);
  b.put('15535p07', BLACK, 0, 0, { on: b.surface(dial, nth(front, 0)), level: 0 });
  b.step('The needle');
  const line: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const [cx, cz] = [NEEDLE * 20, (z + 1) * 20];
  const y = eye.position[1] + 8;
  b.place('66909', BLACK, { position: [cx, y, cz], rotation: line });
  b.place('3957b', WHITE, { position: [cx, y + 40 + 8, cz], rotation: UPSIDE_DOWN });
  b.step('The presser foot');
  // Its two toes lie on the cloth, to the left and right of the needle.
  b.place('98549', LIGHT, { position: [cx, -(TABLE + 19) * P + 112, cz + 40], rotation: line });
  b.put('3020', LIGHT, x, z + 2, { level: TABLE + 3 });
  for (const i of [0, 3]) b.put('3710', LIGHT, x + i, z - 1, { level: TABLE + 2, turn: 1 });
}

/** The table: 29 studs wide and 24 deep. */
const [WIDE, DEEP] = [29, 24];
/** Rows of studs under the table's top that carry it. */
const RIBS = [4, 9, 14, 19];
/** Where the quilt starts, and the road in it. */
const [QUILT, ROAD] = [7, 15];
const BIG: typeof PLATES = [{ part: '3028', long: 12, deep: 6 }, { part: '3033', long: 10, deep: 6 }, { part: '3958', long: 6, deep: 6 }, { part: '4282', long: 16, deep: 2 }, { part: '91988', long: 14, deep: 2 }, { part: '3832', long: 10, deep: 2 }, ...PLATES];

function table(b: Builder): void {
  const grid = (cell: (x: number, z: number) => string): string[] =>
    Array.from({ length: DEEP }, (_, z) => Array.from({ length: WIDE }, (__, x) => cell(x, z)).join(''));
  const ring = (x: number, z: number, from: number, wide: number): boolean =>
    x >= from && z >= from && x < WIDE - from && z < DEEP - from && !(x >= from + wide && z >= from + wide && x < WIDE - from - wide && z < DEEP - from - wide);
  // Four ribs across, each on three posts, hold the top.
  const rib = (z: number, x: number): boolean => RIBS.some((p) => z >= p && z < p + 2) || (x < 8 && (z === 16 || z === 17));
  const post = (x: number, z: number): boolean => rib(z, x) && [4, 12, 21].some((p) => x >= p && x < p + 2);
  const inDrape = (x: number, z: number): boolean => (z === 0 && x >= QUILT) || (z === DEEP - 1 && x >= ROAD && x < ROAD + 8) || (x === WIDE - 1 && z < DEEP - 1);
  b.step('The table');
  const cupboard = (x: number, z: number): boolean => x < 6 && z < 2;
  // What hangs from the table is held by the lowest bricks, whose studs point out.
  for (let x = QUILT; x < WIDE; x += 2) b.put('11211', x === WIDE - 2 ? GRAY : x < 22 ? PINK : RED, x, 0, { level: 0 });
  for (let x = ROAD; x < ROAD + 8; x += 2) b.put('11211', RED, x, DEEP - 1, { level: 0, turn: 2 });
  for (let z = 1; z < DEEP - 1; z += 2) b.put('11211', z < 13 ? YELLOW : WHITE, WIDE - 1, z, { level: 0, turn: 1 });
  for (const level of [0, 3, 6]) {
    course(b, level, grid((x, z) => {
      if ((level === 0 && inDrape(x, z)) || (level > 0 && cupboard(x, z))) return '.';
      if (post(x, z)) return 'X';
      if (!ring(x, z, 0, 2)) return '.';
      if ((z < 2 && x > 7 && x < WIDE - 1) || (z > DEEP - 3 && x > ROAD && x < ROAD + 7)) return 'X';
      return level === 0 ? 'K' : 'N';
    }), { ...C, N: 84, K: BLACK });
    if (level === 0) for (const x of [0, 3]) {
      const { position: [cx, cy, cz] } = b.put('92410', RED, x, 0, { level: 3 });
      b.place('4533', GRAY, { position: [cx - 24, cy + 4, cz - 17], rotation: ACROSS });
    }
  }
  b.step('Its top');
  course(b, 9, grid((x, z) => (ring(x, z, 0, 2) ? 'K' : rib(z, x) && x < WIDE - 3 ? 'x' : '.')), { ...C, K: BLACK, x: [3, 4, 15, 71, 72, 2, 326, 14, 272, 27] }, { kinds: BIG, resting: true, tries: 600 });
  b.step('The wood');
  for (const z of [0, 8, 18]) b.put('10202', BROWN, 1, z, { level: TABLE });
  for (let z = 0; z < DEEP; z += 4) b.put('2431', BROWN, 0, z, { level: TABLE, turn: 1 });
  b.put('2431', BROWN, 6, Z, { level: TABLE, turn: 1 });
  b.step('Reels for the next roads');
  b.put('3795', BROWN, 1, 6, { level: TABLE });
  for (const [x, color, tall] of [[1, GLOW, 2], [3, BROWN, 1], [5, GLOW, 1]] as const) {
    for (let i = 0; i < tall; i++) b.put('3941', color, x, 6, { level: TABLE + 1 + 3 * i });
    b.put(x === 5 ? '14769p06' : '15535p07', x === 5 ? LIGHT : BLACK, x, 6, { level: TABLE + 1 + 3 * tall });
  }
}

/** Four squares of two triangles each, turned around the middle. */
function pinwheel(b: Builder, on: Surface, x: number, z: number, colors: readonly [number, number]): void {
  [[0, 0], [2, 0], [2, 2], [0, 2]].forEach(([dx, dz], i) => {
    colors.forEach((color, k) => { b.put('35787', color, x + dx!, z + dz!, { on, level: 1, turn: i + 2 * k }); });
  });
}

function road(b: Builder): void {
  b.step('The road');
  const flat = TABLE + 1;
  // Behind the needle a stitch, a gap, a stitch; before it the road is bare.
  for (const z of [5, 11]) roadway(b, undefined, ROAD, z, flat);
  for (const z of [9, 15, 17]) for (const x of [0, 4]) b.put('87079', GRAY, ROAD + x, z, { level: flat });
  // Beside the tongues of the two curved pieces.
  for (const x of [0, 6]) for (const z of [4, 19]) {
    b.put('3023b', BLACK, ROAD + x, z, { level: TABLE });
    b.put('3069b', GRAY, ROAD + x, z, { level: flat });
  }
}

function quilt(b: Builder, kept: readonly (() => void)[]): void {
  b.step('The quilt');
  const base = Array.from({ length: DEEP }, (_, z) => Array.from({ length: WIDE - QUILT }, (__, i) => {
    const x = i + QUILT;
    if (z < 2 || ((z < 5 || z > 18) && x >= ROAD && x < ROAD + 8)) return '.';
    return z === DEEP - 1 && (x < ROAD || x > ROAD + 7) || x === QUILT || x === WIDE - 1 ? 'Y' : 'x';
  }).join(''));
  course(b, TABLE, base, { Y: YELLOW, x: [15, 71, 0, 72, 4, 272, 2, 3, 28, 19] }, { kinds: BIG, x: QUILT, tries: 1500, resting: true });
  for (const f of kept) f();
  fields(b);
}

/** What hangs from the table's edges: plates on the lowest bricks, tiles on the plates. */
function drape(b: Builder): void {
  b.step('Over the edge');
  const ahead = b.surface(b.under(QUILT, 0, 3)!, nth(front, 0));
  b.put('3035', GREEN, 0, 0, { on: ahead, level: 0 });
  b.put('3035', GRAY, 8, 0, { on: ahead, level: 0 });
  b.put('3032', LIGHT, 16, 0, { on: ahead, level: 0 });
  pinwheel(b, ahead, 0, 0, [TURQUOISE, WHITE]);
  pinwheel(b, ahead, 4, 0, [ORANGE, WHITE]);
  roadway(b, ahead, 8, 0, 1);
  pinwheel(b, ahead, 16, 0, [TURQUOISE, ORANGE]);
  for (const z of [0, 2]) {
    b.put('3022', YELLOW, 20, z, { on: ahead, level: 1 });
    b.put('24866', z === 0 ? AQUA : TULIP, 20 + z / 2, z + 1, { on: ahead, level: 2 });
  }
  const behind = b.surface(b.under(ROAD + 7, DEEP - 1, 3)!, nth(front, 0));
  b.put('3035', GRAY, 0, 0, { on: behind, level: 0 });
  for (const x of [0, 2, 4, 6]) b.put('87079', GRAY, x, 0, { on: behind, level: 1, turn: 1 });
  const beside = b.surface(b.under(WIDE - 1, 1, 3)!, nth(facing(isStud, [0, 0, -1]), 0));
  b.put('3032', ORANGE, 0, 0, { on: beside, level: 0 });
  b.put('3035', GREEN, 6, 0, { on: beside, level: 0 });
  b.put('3035', AQUA, 14, 0, { on: beside, level: 0 });
  for (const [x, z] of [[0, 0], [2, 0], [4, 0], [1, 2], [3, 2], [5, 2]] as const) b.put('6141', YELLOW, x, z, { on: beside, level: 1 });
  for (const [x, z] of [[7, 1], [9, 2], [12, 1]] as const) b.put('24866', AQUA, x, z, { on: beside, level: 1 });
  for (const [x, z] of [[15, 0], [16, 0], [17, 0], [18, 2], [19, 2], [20, 2]] as const) b.put('98138', 43, x, z, { on: beside, level: 1 });
  b.step('The edge');
  for (const x of [0, 4]) b.put('88930', GREEN, QUILT + x, 0, { level: TABLE });
  b.put('71771', GRAY, ROAD, 0, { level: TABLE });
  for (let x = 0; x < 6; x++) b.put('11477', TULIP, ROAD + 8 + x, 0, { level: TABLE });
  b.put('71771', GRAY, ROAD, 19, { level: TABLE, turn: 2 });
}

/** Patches of 4 studs to the left of the road, of 6 to the right, each another field. */
function fields(b: Builder): void {
  b.step('The fields');
  const level = TABLE + 1;
  const fill = (part: string, color: number, x: number, z: number, turn: number, steps: readonly (readonly [number, number])[]): void => {
    for (const [dx, dz] of steps) b.put(part, color, x + dx, z + dz, { level, turn });
  };
  const lines = [[0, 0], [0, 1], [0, 2], [0, 3]] as const;
  const two = [[0, 0], [0, 2]] as const;
  const [a, c, r] = [QUILT, QUILT + 4, ROAD + 8];
  fill('3031', GREEN, a, 2, 0, [[0, 0]]);
  fill('87079', BLUE, c, 2, 0, two);
  for (const [z, turn] of [[6, 0], [8, 2]] as const) b.put('88930', YELLOW, a, z, { level, turn });
  fill('3710', LIME, c, 6, 0, lines);
  fill('3031', BROWN, a, 10, 0, [[0, 0]]);
  fill('3031', GREEN, c, 10, 0, [[0, 0]]);
  fill('3031', LIME, a, 14, 0, [[0, 0]]);
  fill('3710', CORAL, c, 14, 0, lines);
  fill('3795', BROWN, a, 18, 1, [[0, 0], [2, 0]]);
  fill('3795', LIME, c, 18, 1, [[0, 0], [2, 0]]);
  fill('3795', STRAW, r, 2, 0, two);
  fill('3666', TULIP, r, 6, 0, lines);
  fill('3710', LIME, r, 10, 0, lines);
  fill('3022', LIME, r + 4, 10, 0, two);
  fill('3795', LAVENDER, r, 14, 0, two);
  fill('3031', GREEN, r, 18, 0, [[0, 0]]);
  fill('3020', STRAW, r + 4, 18, 1, [[0, 0]]);
  fill('3795', BROWN, r, 22, 0, [[0, 0]]);
  b.step('What grows on them');
  const up = level + 1;
  // Rows of cabbage on the plowed fields.
  for (const x of [0, 1, 2, 3]) for (const z of [10, 12]) b.put('24866', GREEN, a + x, z, { level: up });
  for (const [x, z] of [[a, 3], [a + 2, 2], [a + 3, 4], [c + 1, 11], [c + 3, 12]] as const) b.put('24866', TULIP, x, z, { level: up });
  for (const [x, z] of [[a + 1, 18], [a + 3, 20], [a + 1, 22], [r + 2, 22], [r + 4, 22]] as const) b.put('32607', GREEN, x, z, { level: up });
  b.put('2435', GREEN, r + 4, 17, { level: up });
  b.put('2435', GREEN, a + 1, 15, { level: up });
}

/** Four studs of road with a stitch in the middle. */
function roadway(b: Builder, on: Surface | undefined, x: number, z: number, level: number): void {
  const at = { level, turn: 1, ...(on && { on }) };
  b.put('87079p0f', GRAY, x + 3, z, at);
  for (const dx of [0, 6]) b.put('87079', GRAY, x + dx, z, at);
  for (const dx of [2, 5]) b.put('2431', GRAY, x + dx, z, at);
}

const VESTS = {
  gray: { part: '973c14h04pr5982', look: 'a safety vest with crossed stripes, over a gray shirt' },
  blue: { part: '973c05h12pr6892', look: 'a safety vest with a zipper and pockets, over a blue shirt' },
};

/** Somebody of the road crew. `turn` 0 looks to the front. */
function worker(b: Builder, x: number, z: number, turn: number, vest: keyof typeof VESTS, legs: readonly [color: number, real: string], face: string, hat: readonly [string, number]): Placed {
  const feet = b.put('73200b-f1', legs[0], x, z, { level: TABLE + 2, turn, yours: { part: legs[1] } });
  const above = (y: number) => ({ rotation: feet.rotation, position: [feet.position[0], feet.position[1] - y, feet.position[2]] as const });
  const torso = b.place('76382', VEST, above(32), { yours: VESTS[vest] });
  b.place(face, YELLOW, above(56));
  b.place(hat[0], hat[1], above(56));
  return torso;
}

function crew(b: Builder): void {
  b.step('The road crew');
  worker(b, ROAD + 9, 14, 3, 'gray', [GRAY, '970c12'], '3626cp79', ['3833', WHITE]);
  const digger = worker(b, QUILT + 5, 19, 1, 'gray', [GRAY, '970c12'], '3626cp76', ['16178p01', RED]);
  const flagger = worker(b, ROAD + 11, 3, 0, 'blue', [272, '970c05'], '3626cp72', ['3833', WHITE]);
  b.join('92585', BLACK, isBar, digger, nth(isClip, 0));
  b.join('19220', BLACK, isBar, flagger, nth(isClip, 1), { turn: 180 });
  const post = b.put('98549', LIGHT, ROAD - 2, 6, { level: TABLE + 2 });
  b.join('30261p02', WHITE, isClip, post, isBar, { slide: 32, turn: 180 });
  // Cones along the stretch that is still to be sewn.
  [13, 15, 17, 19, 21].forEach((z, i) => b.put('59900', i % 2 ? WHITE : RED, ROAD - 1, z, { level: TABLE + 2 }));
  [12, 17, 19, 21].forEach((z, i) => b.put('59900', i % 2 ? WHITE : RED, ROAD + 8, z, { level: TABLE + 2 }));
}

export default {
  title: 'The Seam', description: 'A sewing machine sews the white line of a road into a country made of patchwork, and a road crew looks after the seam.', sets: SETS, perStep: 8,
  design(b: Builder) {
    const free = [b.stock.hold('3795', WHITE, 6), b.stock.hold('3034', WHITE, 4), b.stock.hold('3032', WHITE, 2), b.stock.hold('3029', WHITE, 1), b.stock.hold('3031', WHITE, 2), b.stock.hold('3710', WHITE, 24), b.stock.hold('3023b', WHITE, 10), b.stock.hold('3020', LIGHT, 1), b.stock.hold('3710', LIGHT, 2)];
    const kept = ([['3795', LIME, 2], ['3031', LIME, 2], ['3031', GREEN, 3], ['3031', BROWN, 1], ['3795', BROWN, 4], ['3023b', BLACK, 5], ['3022', LIME, 2], ['3035', GREEN, 2], ['3035', AQUA, 1], ['3032', LIGHT, 1], ['3022', YELLOW, 2]] as const).map(([p, c, n]) => b.stock.hold(p, c, n));
    table(b);
    quilt(b, kept);
    for (const f of free) f();
    drape(b); road(b);
    pillar(b);
    b.step('The machine');
    b.assembly('arm', 'The arm', () => arm(b));
    crew(b);
  },
} satisfies Design;
