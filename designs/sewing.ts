import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isBar, isClip, isStud, isStudHole, nth, type Builder, type Pick, type Placed, type Surface } from '../src/design/builder.ts';
import { IDENTITY, multiply, type Mat3, type Vec3 } from '../src/transform.ts';
import { SETS } from './sets.ts';

const P = 8;
const [BLACK, WHITE, TURQUOISE, GRAY, LIGHT, BROWN, GLOW, SILVER, GREEN, ORANGE, BLUE, YELLOW, CORAL, STRAW, LIME, PINK, TULIP, RED, VEST, AQUA, AZURE, NOUGAT] = [0, 15, 3, 72, 71, 70, 46, 179, 2, 25, 1, 14, 353, 226, 27, 29, 5, 4, 368, 323, 321, 84];
/** `X` and `x` are for what nobody sees. */
const C: Palette = { W: WHITE, T: TURQUOISE, X: [191, 5, 27, 321], x: [14, 71, 2, 0, 27, 72, 272], B: BROWN };
const front: Pick = facing(isStud, [0, 0, -1]);
/** How far the pin of the wheel stands out of its bearing. */
const PIN = 20;
const WHEEL = 6;
/** Stands the needle's bar on end: its plate on top, the plate's studs to the right. */
const HANGING: Mat3 = [0, -1, 0, 0, 0, 1, -1, 0, 0];
/** Studs to the right, and the part's own x along a direction in the plane that is left, given as y and z. */
const facingRight = (y: number, z: number): Mat3 => [0, -1, 0, y, 0, -z, z, 0, y];
/** Turns a wheel's axle from front to back into left to right. */
const ACROSS: Mat3 = [0, 0, 1, 0, 1, 0, -1, 0, 0];
/** The end of a flower's stem, and the hole for it. */
const isThin = (gender: 'male' | 'female'): Pick => (c) => c.kind === 'cylinder' && c.gender === gender && c.sections.at(-1)!.radius === 2;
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
  for (const z of [0, 3]) b.put('2431', LIGHT, X, Z + z, { level: TABLE });
  // Its front and back are smooth panels, built sideways. Studs that point out stand level with theirs only every fifth brick.
  const [near, far] = [1, 2].map((z) => [TABLE + 1, TABLE + 16].map((level) => ({ z, level })));
  const walls: Placed[] = [];
  for (let level = TABLE + 1; level < TABLE + 22; level += 3) {
    if (level === TABLE + 16) {
      // On and off, on the side of the needle.
      for (const z of [0, 3]) b.put('3005', WHITE, X + 4, Z + z, { level });
      const on = b.surface(b.put('11211', WHITE, X + 4, Z + 1, { level, turn: 1 }), nth(front, 0));
      b.put('98138', 34, 0, 0, { on, level: 0 });
      b.put('98138', 36, 1, 0, { on, level: 0 });
    } else if (level === TABLE + 1) for (const z of [0, 2]) b.put('3039', WHITE, X + 4, Z + z, { level, turn: 1 });
    else b.put('3010', WHITE, X + 4, Z, { level, turn: 1 });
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
}

/** The middle of the hand wheel's shaft: between the two middle rows of studs, in the holes of its three bearings. */
const SHAFT = { y: -(ARM + 1) * 8 - 14, z: (Z + 2) * 20 };
/** The needle's line, one stud behind the middle of the head: there the clips can hold it. */
const [NEEDLE_X, NEEDLE_Z] = [NEEDLE * 20, SHAFT.z + 10];
/** The crank: its pin is a stud of a round plate, off the middle by half a stud each way; the link is three studs long, two between its ends. */
const CRANK = { radius: Math.hypot(10, 10), link: 40, plate: 110 };
/** How far the hand wheel has turned since the needle was at its lowest, in degrees. */
const TURNED = 0;

/**
 * Where the crank, the link and the needle are when the wheel has turned by an angle, from the needle's lowest place.
 * `pin` is the crank's, `top` the link's upper end, `spin` where the shaft's upper side has gone, all as [y, z].
 */
function linkage(turned: number): { pin: readonly [number, number]; top: readonly [number, number]; spin: readonly [number, number] } {
  const lowest = Math.PI - Math.asin((NEEDLE_Z - SHAFT.z) / (CRANK.link - CRANK.radius));
  const a = lowest + turned;
  const pin = [SHAFT.y - CRANK.radius * Math.cos(a), SHAFT.z - CRANK.radius * Math.sin(a)] as const;
  // The round plate's own sides lie an eighth of a turn from its pin.
  const spin = [-Math.cos(a - Math.PI / 4), -Math.sin(a - Math.PI / 4)] as const;
  return { pin, top: [pin[0] - Math.sqrt(CRANK.link ** 2 - (NEEDLE_Z - pin[1]) ** 2), NEEDLE_Z], spin };
}

/** The arm, built in the hand: a shaft runs through it, from the hand wheel to the crank over the needle. */
function arm(b: Builder): void {
  const lay = (level: number, r: readonly string[], kinds?: typeof PLATES): void => { course(b, level, r, C, { x: X, z: Z, ...(kinds && { kinds }) }); };
  const T = (n: number): string => 'T'.repeat(n);
  b.step('The arm');
  for (const [part, x, z] of [['3034', 0, 0], ['3034', 8, 0], ['3022', 0, 2], ['3034', 2, 2], ['3795', 10, 2]] as const) b.put(part, WHITE, X + x, Z + z, { level: ARM });
  b.step('Two bearings');
  for (const x of [X, X + 12]) b.put('3700', GRAY, x, Z + 1, { level: ARM + 1, turn: 1 });
  b.step('The walls');
  lay(ARM + 1, ['WW............WW', '', '', 'WW............WW']);
  const panel = [2, 4].map((x) => b.put('99207', TURQUOISE, X + x, Z, { level: ARM + 1 }));
  lay(ARM + 1, ['......' + T(8), '', '', '..' + T(12)], PLATES);
  lay(ARM + 2, ['..' + T(12), '', '', '..' + T(12)]);
  b.step('The head');
  b.assembly('head', 'The head and its needle', () => head(b));
  b.step('A third bearing');
  b.put('3700', GRAY, X + 15, Z + 1, { level: ARM + 1, turn: 1 });
  const { spin: [sy, sz] } = linkage(TURNED * Math.PI / 180);
  const turned: Mat3 = [1, 0, 0, 0, sy, -sz, 0, sz, sy];
  const along = (part: string, color: number, middle: number, rotation: Mat3): void => { b.place(part, color, { position: [middle, SHAFT.y, SHAFT.z], rotation: multiply(turned, rotation) }); };
  b.step('The shaft, from the needle to the wheel');
  along('3706', BLACK, 292, IDENTITY);
  along('42195', BLACK, 222, ACROSS);
  along('4519', YELLOW, 182, IDENTITY);
  b.step('Its other end');
  along('42195', BLACK, 142, ACROSS);
  along('32062', BLACK, 112, IDENTITY);
  // Its thick middle turns between the studs of the floor.
  along('32034', BLACK, 80, ACROSS);
  along('32073', YELLOW, 20, IDENTITY);
  b.step('The hand wheel');
  along('55423', BLACK, 4, ACROSS);
  along('3713', BLACK, -8.5, ACROSS);

  b.step('A lid on the shaft');
  for (const level of [ARM + 4, ARM + 5]) b.put('3020', WHITE, X + 14, Z, { level, turn: 1 });
  lay(ARM + 5, rows(4, '..' + 'W'.repeat(12)), BIG);
  b.step('Which stitch would you like?');
  const buttons = b.surface(panel[0]!, nth(front, 0));
  [['98138p2o', '98138p2n', '98138p2k', '98138p2i'], ['98138p2j', '98138p2l', '98138p2i', '98138p2n']].forEach((row, i) => {
    row.forEach((part, x) => b.put(part, WHITE, x - 1, 1 - i, { on: buttons, level: 0 }));
  });

  b.step('The round top');
  b.put('88930', WHITE, X, Z, { level: ARM + 4, turn: 3 });
  b.put('3710', WHITE, X + 4, Z, { level: ARM + 6, turn: 1 });
  for (const z of [0, 2]) b.put('24309', WHITE, X + 2, Z + z, { level: ARM + 6, turn: 3 });
  // The reel stands on a round brick, whose hole holds its axle.
  b.put('3941', BROWN, EDGE + 8, Z + 1, { level: ARM + 6 });
  b.put('37352', WHITE, EDGE + 8, Z, { level: ARM + 6 });
  b.put('37352', WHITE, EDGE + 8, Z + 3, { level: ARM + 6, turn: 2 });
  for (let x = EDGE; x < EDGE + 8; x += 2) {
    b.put('6215', WHITE, x, Z, { level: ARM + 6, turn: 3 });
    b.put('37352', WHITE, x, Z + 3, { level: ARM + 6, turn: 2 });
  }
  // It reaches over the crank and closes the head on this side.
  b.put('3003', WHITE, EDGE + 10, Z + 1, { level: ARM + 6 });
  for (const z of [0, 3]) b.put('3005', WHITE, EDGE + 10, Z + z, { level: ARM + 6 });
  casing(b);
  b.step('A band along the top');
  const top = ARM + 9;
  for (const z of [1, 2]) b.put('2431', TURQUOISE, EDGE, Z + z, { level: top });
  b.put('87079', TURQUOISE, EDGE + 4, Z + 1, { level: top });
  for (const z of [0, 2]) b.put('3069b', WHITE, EDGE + 10, Z + z, { level: top, turn: 1 });
  spool(b, EDGE + 8, Z + 1, top);
}

/** Around the crank: thin walls in front and behind, since the link swings wider than two studs. */
function casing(b: Builder): void {
  const [x, z] = [X + 16, Z];
  b.step('Room for the crank');
  b.put('87544', WHITE, x, z, { level: ARM, turn: 2 });
  b.put('87544', WHITE, x, z + 3, { level: ARM });
  const lay = (level: number, r: readonly string[], kinds?: typeof PLATES): void => { course(b, level, r, C, { x, z, ...(kinds && { kinds }) }); };
  const knob = b.put('11211', WHITE, x + 3, z + 1, { level: ARM, turn: 1 });
  const vent = b.put('11211', WHITE, x + 2, z + 3, { level: ARM, turn: 2 });
  lay(ARM, ['..WW']);
  for (const level of [ARM + 3, ARM + 6]) lay(level, ['..WW', '...W', '...W', '..WW']);
  b.step('A band around the head');
  lay(ARM + 9, ['TTTT', 'T..T', 'T..T', 'TTTT'], PLATES);
  const dial = b.surface(knob, nth(front, 0));
  b.put('4032a', BLACK, 0, 0, { on: dial, level: 0 });
  b.put('14769', WHITE, 0, 0, { on: dial, level: 1 });
  b.step('The lid comes off, to see the crank');
  b.assembly('lid', 'The lid', () => {
    b.step('The lid');
    for (const i of [0, 3]) {
      b.put('3710', WHITE, x + i, z, { level: ARM + 10, turn: 1 });
      b.put('3023b', WHITE, x + 1, z + i, { level: ARM + 10 });
    }
    b.put('45677', WHITE, x, z, { level: ARM + 11, turn: 1 });
    b.put('3069b', WHITE, x, z + 1, { level: ARM + 13, turn: 1 });
  });
  b.step('A vent behind');
  const behind = b.surface(vent, nth(front, 0));
  b.put('3031', WHITE, 0, -3, { on: behind, level: 0 });
  for (let i = -3; i < 1; i++) for (const k of [0, 2]) b.put('2412b', SILVER, k, i, { on: behind, level: 1 });
}

/** Below the arm: the needle in its two clips, with the crank on top of it. */
function head(b: Builder): void {
  const [x, z, low] = [X + 16, Z, ARM - 8];
  const lay = (level: number, r: readonly string[], kinds?: typeof PLATES): void => { course(b, level, r, C, { x, z, ...(kinds && { kinds }) }); };
  const side = (level: number): void => { for (const i of [0, 3]) b.put('3710', WHITE, x + i, z, { level, turn: 1 }); };
  // A clip on half a stud: the needle comes down in the middle of the road. A tile covers its stud, which fits nothing.
  const guide = (level: number): void => {
    b.put('15573', LIGHT, x + 1, z + 3, { level });
    b.place('60897', LIGHT, { position: [NEEDLE_X, -(level + 2) * 8, NEEDLE_Z + 20], rotation: IDENTITY });
    b.place('3070b', BLACK, { position: [NEEDLE_X, -(level + 3) * 8, NEEDLE_Z + 20], rotation: IDENTITY });
  };
  b.step('The back of the head');
  b.put('3710', WHITE, x, z + 3, { level: low });
  for (const i of [0, 3]) b.put('3023b', WHITE, x + i, z + 1, { level: low, turn: 1 });
  b.put('3010', WHITE, x + 3, z, { level: low + 1, turn: 1 });
  for (const level of [low + 1, low + 2, low + 3]) b.put('3710', WHITE, x, z, { level, turn: 1 });
  guide(low + 1);
  for (const i of [0, 1, 2, 3]) b.put('3665b', WHITE, x - 1, z + i, { level: low + 4, turn: 3 });
  b.put('2420', WHITE, x + 2, z + 2, { level: low + 4, turn: 2 });
  b.put('3023b', WHITE, x + 3, z, { level: low + 4, turn: 1 });
  guide(low + 5);
  b.put('3010', WHITE, x + 3, z, { level: low + 5, turn: 1 });
  // Between these the crank has room.
  for (const i of [0, 3]) b.put('3023b', WHITE, x - 1, z + i, { level: low + 7 });
  b.put('3023b', BLACK, x - 1, z + 1, { level: low + 7, turn: 1 });
  b.step('The needle');
  const { pin, top, spin } = linkage(TURNED * Math.PI / 180);
  // Its plate stands on end, with the studs away from the crank.
  b.place('42445', LIGHT, { position: [NEEDLE_X + 4, top[0] + CRANK.plate, NEEDLE_Z], rotation: HANGING });
  b.step('The crank that lifts it');
  // The link's length runs from the crank's pin to the needle. A round plate on either side keeps it clear of the other studs.
  const link = facingRight((top[0] - pin[0]) / CRANK.link, (top[1] - pin[1]) / CRANK.link);
  const at = (part: string, color: number, side: number, [y, z]: readonly [number, number], rotation: Mat3): void => { b.place(part, color, { position: [NEEDLE_X + side, y, z], rotation }); };
  at('6141', LIGHT, -4, top, link);
  at('77850', BLACK, -12, [(pin[0] + top[0]) / 2, (pin[1] + top[1]) / 2], link);
  at('6141', LIGHT, -20, pin, link);
  at('4032a', LIGHT, -28, [SHAFT.y, SHAFT.z], facingRight(...spin));
  b.step('The front of the head');
  b.put('3710', WHITE, x, z, { level: low });
  b.put('3004', WHITE, x + 1, z, { level: low + 1 });
  const holder = b.put('11211', WHITE, x + 1, z, { level: low + 4 });
  b.put('3023b', BLACK, x + 1, z, { level: low + 7 });
  b.step('Its round front');
  const nose = b.put('93604', WHITE, -1, 0, { on: b.surface(holder, nth(front, 0)), level: 0 });
  // It counts the stitches.
  b.join('3069bpcd', LIGHT, nth(isStudHole, 0), nose, nth(isStud, 0), { turn: -90 });
}

/** White thread between two wide rims, all on one axle that stands in the arm. */
function spool(b: Builder, x: number, z: number, level: number): void {
  b.step('A reel of thread');
  const foot = b.put('4032a', LIGHT, x, z, { level });
  const [px, py, pz] = foot.position;
  const up = (part: string, color: number, height: number, rotation: Mat3): void => { b.place(part, color, { position: [px, py - height, pz], rotation }); };
  up('32073', LIGHT, 24, [0, -1, 0, 1, 0, 0, 0, 0, 1]);
  // The wheels stand on the studs below them; their flanges are the rims.
  const upright: Mat3 = [1, 0, 0, 0, 0, 1, 0, -1, 0];
  up('55423', BLACK, 14, upright);
  for (const height of [40.5, 64.5]) up('3941', WHITE, height, IDENTITY);
  up('55423', BLACK, 71, [1, 0, 0, 0, 0, -1, 0, 1, 0]);
}

/** The foot lies on the road, around the place where the needle comes down. */
function foot(b: Builder): void {
  b.step('The foot');
  b.put('2420', BLACK, NEEDLE - 2, Z + 2, { level: TABLE + 2, turn: 3 });
  b.put('2420', BLACK, NEEDLE, Z + 2, { level: TABLE + 2, turn: 2 });
  b.put('87580', BLACK, NEEDLE - 1, Z + 3, { level: TABLE + 3 });
  for (const x of [NEEDLE - 2, NEEDLE + 1]) {
    b.put('85861', BLACK, x, Z + 3, { level: TABLE + 3 });
    b.put('11477', BLACK, x, Z + 2, { level: TABLE + 3 });
  }
}

/** The table: 29 studs wide and 24 deep. */
const [WIDE, DEEP] = [29, 24];
/** What carries the table's top: rows of long plates that reach from wall to wall, and posts under their joints. */
const RIBS = [
  { z: 4, plates: [['91988', BLACK, 14], ['3832', BLACK, 10], ['3021', TURQUOISE, 3]], posts: [6, 14, 24] },
  { z: 9, plates: [['91988', BLACK, 14], ['3832', BLACK, 10], ['3021', TURQUOISE, 3]], posts: [6, 14, 24] },
  { z: 14, plates: [['4282', GRAY, 16], ['3034', LIGHT, 8], ['3021', TURQUOISE, 3]], posts: [4, 16, 24] },
  { z: 18, plates: [['4282', GRAY, 16], ['3034', LIGHT, 8], ['3021', TURQUOISE, 3]], posts: [8, 16, 24] },
] as const;
/** Where the quilt starts, and the road in it. */
const [QUILT, ROAD] = [7, 15];
/** A door whose hinge is at its right, opened by so many degrees. */
const ajar = (degrees: number): Mat3 => {
  const [c, s] = [Math.cos(degrees * Math.PI / 180), Math.sin(degrees * Math.PI / 180)];
  return [-s, 0, -c, 0, 1, 0, c, 0, -s];
};
/** From here to here it hangs over the right side. */
const SIDE = [0, 8] as const;
const BIG: typeof PLATES = [{ part: '3028', long: 12, deep: 6 }, { part: '3033', long: 10, deep: 6 }, { part: '3958', long: 6, deep: 6 }, { part: '4282', long: 16, deep: 2 }, { part: '91988', long: 14, deep: 2 }, { part: '3832', long: 10, deep: 2 }, ...PLATES];

const FRAME = 'The frame of the table';
const POSTS = 'Three posts';
/** Around the table, from the front left corner by the right: how far along the wall a place is. */
const around = ([px, , pz]: Vec3): number => {
  const [x, z] = [px / 20, pz / 20];
  if (z < 3) return x;
  if (x > WIDE - 3) return WIDE + z;
  if (z > DEEP - 3) return WIDE + DEEP + WIDE - x;
  return 2 * (WIDE + DEEP) - z;
};
const HIDDEN = [3, 4, 15, 71, 72, 2, 326, 14, 272, 27];

function table(b: Builder): void {
  const grid = (cell: (x: number, z: number) => string): string[] =>
    Array.from({ length: DEEP }, (_, z) => Array.from({ length: WIDE }, (__, x) => cell(x, z)).join(''));
  const ring = (x: number, z: number, from: number, wide: number): boolean =>
    x >= from && z >= from && x < WIDE - from && z < DEEP - from && !(x >= from + wide && z >= from + wide && x < WIDE - from - wide && z < DEEP - from - wide);
  const onSide = (z: number): boolean => z >= SIDE[0] && z < SIDE[1];
  const inDrape = (x: number, z: number): boolean => (z === 0 && x >= QUILT && x < WIDE - 2) || (z === DEEP - 1 && x >= ROAD && x < ROAD + 8) || (x === WIDE - 1 && onSide(z));
  // It stands on legs; between them the wall is black and one stud further in.
  const recess = (x: number, z: number): boolean => (x === 0 && z > 1 && z < DEEP - 2) || (z === 0 && x > 1 && x < 5)
    || (z === DEEP - 1 && ((x > 1 && x < ROAD) || (x > ROAD + 7 && x < WIDE - 2))) || (x === WIDE - 1 && z >= SIDE[1] && z < DEEP - 2);
  const leg = (x: number, z: number): boolean => (x < 2 || x >= WIDE - 2) && (z < 2 || z >= DEEP - 2) && !(x === WIDE - 1 && onSide(z));
  b.step(FRAME);
  // What hangs from the table is held by the lowest bricks, whose studs point out.
  for (let x = QUILT; x < WIDE - 2; x += 2) b.put('11211', x < 22 ? PINK : RED, x, 0, { level: 0 });
  for (let x = ROAD; x < ROAD + 8; x += 2) b.put('11211', GRAY, x, DEEP - 1, { level: 0, turn: 2 });
  for (let z = SIDE[0]; z < SIDE[1]; z += 2) b.put('11211', YELLOW, WIDE - 1, z, { level: 0, turn: 1 });
  // And a small cupboard, with a door that opens.
  const cupboard = b.put('92410', RED, 2, 0, { level: 0 });
  // The front corners by hand, so that each leg is locked to both walls beside it.
  const corners = [
    ['3003', NOUGAT, 0, 0, 0, 0], ['3004', BLACK, 1, 1, 3, 1], ['3010', BLACK, 2, 2, 3, 0], ['3004', NOUGAT, 0, 0, 3, 0], ['3005', NOUGAT, 0, 1, 3, 0], ['3001', NOUGAT, 0, 0, 6, 0],
    ['3004', AZURE, WIDE - 2, 0, 0, 1], ['3001', AZURE, WIDE - 5, 0, 3, 0], ['3004', NOUGAT, WIDE - 1, 0, 3, 1], ['3001', NOUGAT, WIDE - 2, 0, 6, 1],
    // Where the wall steps back beside the cloth.
    ['3001', BLACK, WIDE - 3, SIDE[1] - 2, 3, 1],
  ] as const;
  const taken = new Set([2, 3, 4].flatMap((x) => [0, 3].flatMap((level) => [0, 1].map((z) => `${level} ${x} ${z}`))));
  for (const [part, color, x, z, level, turned] of corners) {
    b.put(part, color, x, z, { level, turn: turned });
    const [long, deep] = ({ 3001: [4, 2], 3003: [2, 2], 3004: [2, 1], 3005: [1, 1], 3010: [4, 1] } as const)[part];
    for (let i = 0; i < long; i++) for (let k = 0; k < deep; k++) taken.add(`${level} ${x + (turned ? k : i)} ${z + (turned ? i : k)}`);
  }
  for (const level of [0, 3, 6]) {
    course(b, level, grid((x, z) => {
      if (taken.has(`${level} ${x} ${z}`)) return '.';
      if ((level === 0 && inDrape(x, z)) || (level < 6 && recess(x, z))) return '.';
      // Where the wall stands back, it is two studs thick all the same.
      const back = level < 6 && (recess(0, z) && x === 2 || recess(WIDE - 1, z) && x === WIDE - 3 || recess(x, DEEP - 1) && z === DEEP - 3 || recess(x, 0) && z === 2);
      if (!ring(x, z, 0, 2) && !back) return '.';
      if (level < 6 && x > WIDE - 3 && onSide(z)) return 'X';
      if ((z < 2 && x > 7 && x < WIDE - 1) || (z > DEEP - 3 && x > ROAD && x < ROAD + 7)) return 'X';
      return level === 6 || leg(x, z) ? 'N' : 'K';
    }), { ...C, N: NOUGAT, K: BLACK });
  }
  for (const { z, plates, posts } of RIBS) {
    b.step(POSTS);
    for (const x of posts) for (const level of [0, 3, 6]) course(b, level, ['XX', 'XX'], C, { x, z });
    b.step('What they carry');
    let x = 1;
    for (const [part, color, long] of plates) {
      b.put(part, color, x, z, { level: 9 });
      x += long;
    }
  }
  b.step('One more post, for the pillar');
  for (const level of [0, 3, 6]) course(b, level, ['XX', 'XX'], C, { x: 4, z: 16 });
  b.step('What it carries');
  b.put('3795', LIGHT, 1, 16, { level: 9 });
  b.step('Its top');
  const rib = (z: number): boolean => RIBS.some((r) => z >= r.z && z < r.z + 2);
  // Black where it is seen: one stud wide at the sides, since the ribs lie on the studs further in.
  for (const z of [2, 6, 10, 14, 18]) b.put('3710', BLACK, 0, z, { level: 9, turn: 1 });
  for (const [part, z] of [['3710', 2], ['3623', 6], ['3623', 9], ['3623', 12], ['3623', 15], ['3710', 18]] as const) b.put(part, BLACK, WIDE - 1, z, { level: 9, turn: 1 });
  course(b, 9, grid((x, z) => {
    if (z < 2) return x > QUILT && x < WIDE - 1 ? 'x' : 'K';
    if (z > DEEP - 3) return 'K';
    return (x === 1 && !rib(z) && z !== 16 && z !== 17) || (x === WIDE - 2 && !rib(z)) ? 'x' : '.';
  }), { ...C, K: BLACK, x: HIDDEN }, { kinds: BIG, tries: 600 });
  b.step('The wood');
  for (const z of [0, 8, 18]) b.put('10202', BROWN, 1, z, { level: TABLE });
  for (let z = 0; z < DEEP; z += 4) b.put('2431', BROWN, 0, z, { level: TABLE, turn: 1 });
  b.put('2431', BROWN, 6, Z, { level: TABLE, turn: 1 });
  b.step('A door');
  const [cx, cy, cz] = cupboard.position;
  b.place('4533', GRAY, { position: [cx + 24, cy + 4, cz - 17], rotation: ajar(0) });
  b.step('Bobbins and cloth');
  b.put('3795', BROWN, 1, 6, { level: TABLE });
  for (const [x, z, color] of [[1, 6, BLUE], [2, 6, YELLOW], [1, 7, YELLOW], [2, 7, BLUE]] as const) {
    b.put('6141', LIGHT, x, z, { level: TABLE + 1 });
    if (color === BLUE) b.put('3062b', BLUE, x, z, { level: TABLE + 2 });
    else for (const i of [0, 1, 2]) b.put('6141', YELLOW, x, z, { level: TABLE + 2 + i });
    b.put('6141', LIGHT, x, z, { level: TABLE + 5 });
  }
  for (const z of [6, 7]) b.put('3710', CORAL, 3, z, { level: TABLE + 1 });
  b.put('3020', AQUA, 3, 6, { level: TABLE + 2 });
  for (const z of [6, 7]) b.put('3710', PINK, 3, z, { level: TABLE + 3 });
  b.put('3068b', RED, 3, 6, { level: TABLE + 4 });
  for (const x of [5, 6]) b.put('3069b', RED, x, 6, { level: TABLE + 4, turn: 1 });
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
  for (const z of [5, 10]) roadway(b, undefined, ROAD, z, flat);
  for (const x of [0, 4]) b.put('2431', GRAY, ROAD + x, 9, { level: flat });
  for (const x of [0, 6]) b.put('3068b', GRAY, ROAD + x, Z, { level: flat });
  for (const x of [2, 5]) b.put('3069b', GRAY, ROAD + x, Z, { level: flat, turn: 1 });
  // The only studs in the road, for the foot.
  b.put('3710', GRAY, ROAD + 2, 17, { level: flat });
  for (const x of [2, 4]) b.put('3069b', GRAY, ROAD + x, 18, { level: flat });
  // The needle's own plate.
  for (const x of [3, 4]) b.put('3069b', GRAY, ROAD + x, Z, { level: flat, turn: 1 });
  b.put('3069b', LIGHT, ROAD + 3, 16, { level: flat });
  for (const x of [2, 5]) b.put('3070b', BLACK, ROAD + x, 16, { level: flat });
  // Beside the tongues of the two curved pieces.
  for (const x of [0, 6]) for (const z of [4, 19]) {
    b.put('3023b', BLACK, ROAD + x, z, { level: TABLE });
    if (z === 4) b.put('3069b', GRAY, ROAD + x, z, { level: flat });
    else b.put('87079', GRAY, ROAD + x, 16, { level: flat, turn: 1 });
  }
}

function quilt(b: Builder, kept: readonly (() => void)[]): void {
  b.step('The quilt');
  const base = Array.from({ length: DEEP }, (_, z) => Array.from({ length: WIDE - QUILT }, (__, i) => {
    const x = i + QUILT;
    if (z < 2 || x > WIDE - 3 || ((z < 5 || z > 18) && x >= ROAD && x < ROAD + 8)) return '.';
    return x === QUILT || z === DEEP - 1 || (z > DEEP - 5 && x < ROAD) ? '.' : 'x';
  }).join(''));
  // Its left edge lies behind the wood. At the back it is seen: there it has the color of the field above.
  for (const z of [2, 6, 10, 14]) b.put('3710', RED, QUILT, z, { level: TABLE, turn: 1 });
  b.put('3023b', TURQUOISE, QUILT, 18, { level: TABLE, turn: 1 });
  for (const x of [0, 4]) b.put('3031', GREEN, QUILT + x, DEEP - 4, { level: TABLE });
  b.put('3710', LIME, ROAD + 8, DEEP - 1, { level: TABLE });
  course(b, TABLE, base, { x: [15, 71, 0, 72, 4, 272, 2, 3, 28, 19, 326, 321, 1, 25, 84, 14] }, { kinds: BIG, x: QUILT, tries: 3000, resting: true });
  for (const f of kept) f();
  fields(b);
}

/** What hangs from the table's edges: plates on the lowest bricks, tiles on the plates. */
function drape(b: Builder): void {
  b.step('Over the edge');
  const ahead = b.surface(b.under(QUILT, 0, 3)!, nth(front, 0));
  b.put('3035', AQUA, 0, 0, { on: ahead, level: 0 });
  b.put('3035', GRAY, 8, 0, { on: ahead, level: 0 });
  b.put('3032', ORANGE, 16, 0, { on: ahead, level: 0 });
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
  b.step('And over the side');
  const beside = b.surface(b.under(WIDE - 1, SIDE[0], 3)!, nth(front, 0));
  for (let x = 0; x < 8; x++) b.put('3710', YELLOW, x, 0, { on: beside, level: 0, turn: 1 });
  b.step('Smooth strips');
  for (const x of [0, 4]) for (const z of [0, 3]) b.put('2431', TURQUOISE, x, z, { on: beside, level: 1 });
  b.put('6636', ORANGE, 2, 1, { on: beside, level: 1 });
  b.put('3069b', WHITE, 0, 1, { on: beside, level: 1 });
  b.put('6636', ORANGE, 0, 2, { on: beside, level: 1 });
  b.put('3069b', WHITE, 6, 2, { on: beside, level: 1 });
  b.step('The edge');
  for (const x of [0, 4]) b.put('88930', GREEN, QUILT + x, 0, { level: TABLE });
  b.put('71771', GRAY, ROAD, 0, { level: TABLE });
  b.put('3666', TULIP, ROAD + 8, 1, { level: TABLE });
  for (let x = 0; x < 6; x++) b.put('11477', TULIP, ROAD + 8 + x, 0, { level: TABLE });
  b.put('71771', GRAY, ROAD, 19, { level: TABLE, turn: 2 });
  b.step('Its rounded side');
  const side = WIDE - 2;
  for (const [part, color, z] of [['3710', YELLOW, 10], ['3710', PINK, 14], ['3023b', TULIP, 18], ['3023b', ORANGE, 20], ['3023b', ORANGE, 22]] as const) b.put(part, color, side, z, { level: TABLE, turn: 1 });
  for (const z of [2, 6]) b.put('88930', YELLOW, side, z, { level: TABLE, turn: 1 });
  for (const z of [10, 12]) b.put('15068', YELLOW, side, z, { level: TABLE, turn: 1 });
  for (let z = 14; z < 20; z++) b.put('11477', PINK, side, z, { level: TABLE, turn: 1 });
  for (const z of [20, 22]) b.put('15068', ORANGE, side, z, { level: TABLE, turn: 1 });
}

/** Six large fields, three on each side of the road. */
function fields(b: Builder): void {
  const level = TABLE + 1;
  const field = (color: number, x: number, z: number, wide: number, deep: number): void => {
    course(b, level, rows(deep, 'F'.repeat(wide)), { F: color }, { kinds: PLATES, x, z, tries: 400 });
  };
  const [a, r] = [QUILT, ROAD + 8];
  b.step('A lake and a plowed field');
  for (const x of [0, 4]) for (const z of [2, 4]) b.put('87079', BLUE, a + x, z, { level });
  field(BROWN, a, 6, 8, 8);
  b.step('A meadow');
  for (const z of [14, 18]) b.put('3035', GREEN, a, z, { level });
  b.put('3034', GREEN, a, 22, { level });
  b.step('Grain, tulips and grass');
  field(STRAW, r, 2, 4, 8);
  for (const z of [10, 11, 12, 13]) for (const x of [0, 2]) b.put('3023b', TULIP, r + x, z, { level });
  field(LIME, r, 14, 4, 10);
}

function plants(b: Builder): void {
  const [a, r, up] = [QUILT, ROAD + 8, TABLE + 2];
  b.step('What grows on it');
  for (const x of [0, 2, 4, 6]) for (const z of [9, 12]) b.put('24866', GREEN, a + x, z, { level: up });
  for (const [x, z, color] of [[a + 1, 21, TULIP], [a + 3, 22, AQUA], [r + 3, 15, TULIP], [r + 3, 21, TULIP]] as const) b.put('24866', color, x, z, { level: up });
  b.put('2435', GREEN, r + 3, 17, { level: up });
  b.put('2435', GREEN, a + 1, 16, { level: up });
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
  b.step('Somebody watches the needle');
  const guard = worker(b, ROAD + 9, 14, 3, 'gray', [GRAY, '970c12'], '3626cp79', ['3833', WHITE]);
  b.join('30162', LIGHT, nth(isBar, 1), guard, nth(isClip, 1), { slide: -2, turn: 180 });
  b.step('Somebody clears the way');
  const digger = worker(b, QUILT + 4, 19, 1, 'gray', [GRAY, '970c12'], '3626cp76', ['16178p01', RED]);
  b.join('92585', BLACK, isBar, digger, nth(isClip, 0));
  b.step('Somebody has picked flowers');
  const flagger = worker(b, ROAD + 10, 3, 0, 'blue', [272, '970c05'], '3626cp72', ['3833', WHITE]);
  const stem = b.join('24855', GREEN, isBar, flagger, nth(isClip, 1), { slide: 3, turn: 270 });
  for (const [color, i] of [[RED, 0], [191, 2]] as const) b.join('32606', color, isThin('female'), stem, nth(isThin('male'), i));
  b.step('A sign and cones');
  const post = b.put('3957b', WHITE, ROAD + 9, 21, { level: TABLE + 2 });
  b.join('30261p02', WHITE, isClip, post, isBar, { slide: 32, turn: 180 });
  [13, 15, 17, 19, 21].forEach((z, i) => b.put('59900', i % 2 ? WHITE : RED, ROAD - 1, z, { level: TABLE + 2 }));
  [12, 17, 19].forEach((z, i) => b.put('59900', i % 2 ? WHITE : RED, ROAD + 8, z, { level: TABLE + 2 }));
}

export default {
  title: 'The Seam', description: 'A sewing machine sews the white line of a road into a country made of patchwork, and a road crew looks after the seam.', sets: SETS, perStep: 8, along: { [FRAME]: around, [POSTS]: ([x]) => x },
  design(b: Builder) {
    const free = [b.stock.hold('3795', WHITE, 6), b.stock.hold('3034', WHITE, 4), b.stock.hold('3032', WHITE, 2), b.stock.hold('3029', WHITE, 1), b.stock.hold('3031', WHITE, 2), b.stock.hold('3710', WHITE, 24), b.stock.hold('3023b', WHITE, 10)];
    const kept = ([['3795', LIME, 2], ['3031', LIME, 2], ['3710', LIME, 7], ['3022', LIME, 2], ['3031', BROWN, 1], ['3795', BROWN, 4], ['3021', BROWN, 8],
      ['3035', GREEN, 2], ['3034', GREEN, 1], ['3795', STRAW, 2], ['3020', STRAW, 4], ['3023b', TULIP, 8], ['3666', TULIP, 1], ['3710', PINK, 3], ['3710', CORAL, 4], ['3023b', ORANGE, 1], ['3023b', BLACK, 6], ['2420', BLACK, 2], ['3022', YELLOW, 2], ['3710', YELLOW, 9], ['3035', AQUA, 1], ['3032', ORANGE, 1], ['11211', YELLOW, 6],
      ['3032', LIGHT, 1], ['3020', AQUA, 1]] as const).map(([p, c, n]) => b.stock.hold(p, c, n));
    table(b);
    quilt(b, kept);
    for (const f of free) f();
    drape(b); plants(b); road(b); foot(b);
    pillar(b);
    b.step('The machine');
    b.assembly('arm', 'The arm', () => arm(b));
    crew(b);
  },
} satisfies Design;
