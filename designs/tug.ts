import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isStud, nth, type Builder, type Pick, type Placed } from '../src/design/builder.ts';
import { add, column, compose, IDENTITY, multiply, scale, type Mat3, type Vec3 } from '../src/transform.ts';
import { SETS } from './sets.ts';

const P = 8;
/** Quarter turns: of the slopes that rise to the bow, and of the cannon, to point over it. */
const SLOPE = 3;
const CANNON = 1;
const SILVER = 179;
const [BLACK, RED, WHITE, GRAY, BROWN, LIGHT] = [0, 4, 15, 72, 70, 71];
const [TAN, TURQUOISE, LIME] = [19, 3, 27];
const [CLEAR, BLUE, YELLOW, GREEN, DARK_PINK] = [47, 43, 46, 2, 5];
/** `G` is for what nobody sees. */
const C: Palette = { K: BLACK, R: RED, W: WHITE, D: GRAY, B: BROWN, G: [321, 191, 5, 27, 84], g: [2, 71, 72, 3, 70, 14], L: 27, E: [70, 0, 72] };
const TURNS: readonly Mat3[] = [[1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, -1, 0, 1, 0, 1, 0, 0], [-1, 0, 0, 0, 1, 0, 0, 0, -1], [0, 0, 1, 0, 1, 0, -1, 0, 0]];
/** Where a window pane sits in its frame. */
const isPane: Pick = (c) => c.kind === 'generic' && c.group === 'win-1-2-2';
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
  // Three parts from stern to bow. The bricks of each reach over the seam to the plates of the last, so that nothing lies loose for long.
  const inside = deck('G').map((r, z) => (z > 2 && z < 7 ? r.slice(0, 11) + row(8, '.') + r.slice(19) : r)).map((r) => r.slice(0, 19) + r.slice(19).replaceAll('G', 'K'));
  // Two bricks by hand tie the plate in the point of the bow.
  const side = row(STRAP, 'R') + '.' + row(23 - STRAP, 'R');
  const bricks = [side, ...inside.map((r, z) => 'R' + (z > 2 && z < 7 ? r.slice(0, 21) : z === 7 ? r.slice(0, 22) : r)), side];
  const plates = deck('g').slice(1, 9).map((r, z) => '..' + r.slice(1, z > 1 && z < 6 ? 25 : undefined));
  const part = (rows: readonly string[], from: number, to: number): string[] => rows.map((r) => [...r].map((c, x) => (x >= from && x < to ? c : '.')).join(''));
  const free = [b.stock.hold('3010', RED, 8), b.stock.hold('3004', RED, 6), b.stock.hold('3005', RED, 4)];
  b.step('The stern');
  b.put('91988', BLACK, 0, 0, { level: 0 });
  b.put('3832', BLACK, 0, 10, { level: 0 });
  for (const z of [2, 6]) b.put('3020', BLACK, 0, z, { level: 0, turn: 1 });
  course(b, 0, part(plates, 0, 10), C, { kinds: PLATES, z: 2 });
  for (const z of [0, 11]) b.put('4070', WHITE, STRAP, z, { level: 1, turn: z === 0 ? 0 : 2 });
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
  for (const z of [4, 6]) b.put('2456', RED, 22, z, { level: 1 });
  b.put('3010', BLACK, 23, 8, { level: 1 });
  course(b, 1, part(bricks, 16, 40), C);
  for (const f of free) f();
  b.put('3010', RED, 28, 4, { level: 1, turn: 1 });
  b.step('A white band');
  for (const z of [0, 11]) course(b, 4, [row(24, 'W')], C, { kinds: PLATES, z });
  // The stern has a smooth lip: the island reaches over it.
  for (const z of [1, 7, 9]) b.put('3069b', WHITE, 0, z, { level: 4, turn: 1 });
  b.put('2431', WHITE, 0, 3, { level: 4, turn: 1 });
  b.put('3710', WHITE, 28, 4, { level: 4, turn: 1 });

  b.step('Deck');
  course(b, 4, Array.from({ length: 6 }, (_, z) => (z > 0 && z < 5 ? 'gg......gg' : row(10, 'g'))), C, { kinds: PLATES, x: 11, z: 3 });
  // The island stands on eight studs, so that it comes off in one piece.
  for (const x of [1, 5]) b.put('3022', GRAY, x, 5, { level: 4 });
  for (const z of [3, 7]) for (const x of [1, 5]) b.put('87079', GRAY, x, z, { level: 4 });
  b.put('3068b', BLACK, 7, 5, { level: 4 });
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
    b.put('2431', LIGHT, 0, z, { level: 5 });
    b.put('2431', GRAY, 4, z, { level: 5 });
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
}

function house(b: Builder): void {
  b.step('Deckhouse');
  const [x0, z0] = [11, 3];
  const walls = (level: number, side: string, front: string): void => {
    course(b, level, [side, front[1]! + row(8, '.') + front[2]!, 'W' + row(8, '.') + 'W', 'W' + row(8, '.') + 'W', front[1]! + row(8, '.') + front[2]!, side], C, { x: x0, z: z0 });
  };
  // A black door on each side, with a knob and a window in it, and one long window.
  const sides = [[3, 0], [8, 2]] as const;
  walls(5, 'W..WWWWWWW', 'WWWW');
  for (const [z] of sides) b.put('3004', BLACK, x0 + 1, z, { level: 5 });
  walls(8, 'W..WWWWWWW', 'WWWW');
  for (const [z, turn] of sides) {
    b.put('3005', BLACK, x0 + 1, z, { level: 8 });
    b.put('6141', 14, 0, 0, { on: b.surface(b.put('87087', BLACK, x0 + 2, z, { level: 8, turn }), outward), level: 0 });
  }
  walls(11, 'W..WK..' + '..K', 'WWWW');
  for (const [z] of sides) for (const x of [1, 5, 7]) b.put('3065', BLUE, x0 + x, z, { level: 11 });
  // Laid by hand: each piece has to reach a wall, and the captain needs a hole.
  b.put('3034', RED, 11, 3, { level: 14 });
  b.put('3022', RED, 19, 3, { level: 14 });
  for (const z of [5, 7]) b.put('3020', RED, 11, z, { level: 14 });
  b.put('3020', RED, 15, 7, { level: 14 });
  b.put('3020', RED, 19, 5, { level: 14, turn: 1 });

  b.step('Wheelhouse');
  // It stands a stud back from the front of the deckhouse. The captain is on a pillar inside, and looks out over the bow.
  for (const level of [1, 4, 7, 10]) b.put('3003', 191, 16, 5, { level });
  const ring = (level: number, side: string, back: string): void => {
    course(b, level, [side, ...[0, 1, 2, 3].map((i) => back[i]! + '....W'), side], C, { x: 14, z: 3 });
  };
  ring(15, 'WWWWWW', 'W..W');
  b.put('3004', BLACK, 14, 5, { level: 15, turn: 1 });
  ring(18, 'WW.WWW', 'W..W');
  b.put('3065', BLUE, 14, 5, { level: 18, turn: 1 });
  for (const [z, color] of [[3, 34], [8, 36]] as const) {
    // Green to starboard and red to port, one each.
    const lamp = b.put('87087', WHITE, 16, z, { level: 18, turn: z === 3 ? 0 : 2 });
    b.put('98138', color, 0, 0, { on: b.surface(lamp, outward), level: 0 });
  }
  person(b, { x: 16, z: 5, level: 13, turn: 1 }, ['73200bp71', BLACK], ['76382', WHITE, { part: '973c27h01pr4202', look: 'blue overalls' }], '3626cp72', ['2514', LIGHT]);
  b.step('Boat deck');
  b.put('3022', BLACK, 12, 3, { level: 15 });
  b.put('2412b', BLACK, 12, 5, { level: 15 });
  b.put('2412b', BLACK, 12, 8, { level: 15 });
  b.step('Railings');
  b.put('3633', BLACK, 11, 3, { level: 15, turn: 1 });
  b.put('3633', BLACK, 20, 4, { level: 15, turn: 1 });
  b.put('54200', BLACK, 20, 3, { level: 15, turn: 2 });
  b.put('54200', BLACK, 20, 8, { level: 15 });
  b.step('Funnel');
  b.put('92947', BLACK, 12, 6, { level: 15 });
  b.put('3941', WHITE, 12, 6, { level: 18 });
  b.put('92947', BLACK, 12, 6, { level: 21 });
  b.put('15535p07', BLACK, 12, 6, { level: 24 });
  sailor(b);
  b.step('Bridge windows');
  for (const [x, turn] of [[18, 1], [14, 3]] as const) {
    const frame = b.put('13760', BLACK, x, 3, { level: 21, turn });
    b.place('13756', CLEAR, frame);
  }
  // The side windows stand open, with a smooth sill: the captain can be seen.
  for (const z of [3, 8]) b.put('3069b', GRAY, 16, z, { level: 21 });
  b.step('Its white roof');
  // One curve from side to side. Its ridge carries the mast and the searchlight.
  b.put('3032', WHITE, 15, 3, { level: 27, turn: 1 });
  for (const x of [15, 17]) b.put('3034', WHITE, x, 2, { level: 28, turn: 1 });
  for (const z of [4, 7]) b.put('3710', WHITE, 15, z, { level: 29 });
  b.step('Curved from side to side');
  for (const x of [15, 17]) for (const [z, turn] of [[2, 0], [7, 2]] as const) b.put('24309', WHITE, x, z, { level: 29, turn });
  b.put('3001', WHITE, 15, 5, { level: 29 });
  for (const x of [15, 17]) b.put('3069b', WHITE, x, 5, { level: 32, turn: 1 });
  for (const x of [16, 18]) b.put('15573', WHITE, x, 5, { level: 32, turn: 1 });
  const middle = (x: number) => ({ position: [x * 20, 0, 5.5 * 20] as const, rotation: TURNS[0]! });
  b.put('3957b', WHITE, 0, 0, { on: middle(16), level: 33 });
  const lamp = b.put('87087', BLACK, 0, 0, { on: middle(18), level: 33, turn: 1 });
  b.put('98138', CLEAR, 0, 0, { on: b.surface(lamp, outward) });
  b.put('54200', BLACK, 0, 0, { on: middle(18), level: 36, turn: 1 });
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

/** Studs apart from the stern at which the straps run. */
const STRAP = 5;

/** A strap up each side, on a stud of the hull and one of the rock: it has to come off before the island does. */
function straps(b: Builder): void {
  b.step('Strapped down');
  for (const side of [-1, 1] as const) {
    const rotation: Mat3 = [0, 0, -side, 1, 0, 0, 0, -side, 0];
    const at = (out: number, up: number): Vec3 => [(STRAP + 0.5) * 20, -up, side < 0 ? -out : 240 + out];
    b.place('3710', BLACK, { position: at(8, 48), rotation });
    b.place('2412b', SILVER, { position: at(16, 48), rotation });
  }
}

/** The one on board who has noticed. */
function sailor(b: Builder): void {
  b.step('Somebody looks astern');
  const him = person(b, { x: 12, z: 2, level: 16, turn: 3 }, ['73200b-f1', BLACK], ['76382', 368, { part: '973c14h04pr5982', look: 'a safety vest' }], '3626cp79', ['3833', WHITE]);
  inHand(b, him, 1, '30162', LIGHT, [-6, 0, -0.5], 'z', 90);
}

/** The level things stand at on the island. */
const GRASS = 15;

/** The sea around the island. */
const SEA = 321;
const WATER = 43;

function island(b: Builder): void {
  // Four curved wedges stand on the deck: their points clear the rail by a hair, so that the rock seems to rise from it.
  b.step('Rock');
  const wedges = (z: number, turn: number): void => {
    for (const x of [0, 4]) b.put('43713', GRAY, x, z, { level: 5, turn });
    for (const level of [6, 7]) for (const x of [1, 5]) b.put('3022', level === 6 ? 14 : turn === 0 ? WHITE : BLACK, x, z + 2, { level });
    b.put('3001', LIME, 2, z + (turn === 0 ? 4 : 0), { level: 8 });
  };
  wedges(0, 0);
  wedges(6, 2);
  for (const x of [0, 6]) b.put('3001', LIME, x, 4, { level: 8, turn: 1 });
  b.step('Layers of rock');
  // Plates, dark and light: the rock is cut through where the island tore loose.
  for (const z of [0, 10]) for (const level of [8, 9, 10]) {
    if (z === 0 && level === 10) b.put('3710', LIGHT, 1, 1, { level });
    else if (level !== 9) b.put('3020', GRAY, 1, z, { level });
    else if (z === 0) b.put('3020', LIGHT, 1, z, { level });
    else { b.put('3710', LIGHT, 1, 11, { level }); b.put('3710', LIME, 1, 10, { level }); }
  }
  b.step('More rock');
  for (const z of [0, 11]) {
    b.put('3004', GRAY, 6, z, { level: 8 });
    b.put('87087', BLACK, STRAP, z, { level: 8, turn: z === 0 ? 0 : 2 });
  }
  for (const z of [1, 10]) b.put('3010', GRAY, 5, z, { level: 8 });
  b.put('3002', 4, 0, 2, { level: 8 });
  b.put('3001', LIME, 3, 2, { level: 8 });
  b.put('3001', BLACK, 0, 8, { level: 8 });
  b.put('3001', LIME, 4, 8, { level: 8 });
  b.step('A strip of sea');
  // It came along with the island. At the corner it hangs from the sand, which reaches over it.
  for (const x of [1, 2]) b.put('3023b', SEA, x, -1, { level: 10, turn: 1 });
  b.put('3023b', SEA, 3, 0, { level: 10 });
  b.step('A beach');
  b.put('3021', TAN, -1, 0, { level: 11 });
  b.put('15573', TAN, 2, 0, { level: 11, turn: 1 });
  b.put('3062b', LIGHT, 0, 1, { level: 8 });
  for (const x of [-1, 0]) b.put('3023b', SEA, x, -1, { level: 10, turn: 1 });
  b.step('Sand around the corner');
  b.put('3021', TAN, -2, 2, { level: 11 });
  for (const z of [2, 3]) b.put('3665b', LIGHT, -2, z, { level: 8, turn: 3 });
  b.put('3023b', TAN, 1, 2, { level: 11 });
  b.put('3023b', 84, 1, 3, { level: 11 });
  b.put('3003', TAN, 1, 2, { level: 12 });
  b.step('Sand at the stern');
  for (const z of [4, 6]) {
    b.put('3003', BROWN, -1, z, { level: 11 });
    b.put('3747b', TAN, -3, z, { level: 8, turn: 3 });
  }
  for (const level of [7, 6, 5]) b.put('3710', level === 6 ? LIGHT : GRAY, -1, 4, { level, turn: 1 });
  for (const [x, z] of [[-2, 4], [-2, 6], [-3, 5]] as const) b.put('15573', TAN, x, z, { level: 11, turn: 1 });
  for (const [z, turn] of [[4, 3], [7, 2]] as const) b.put('25269', TAN, -3, z, { level: 11, turn });
  b.step('Earth');
  // One layer of it all around; at the sides it slopes in under the edge of the lawn.
  b.put('3003', BROWN, 1, 4, { level: 11 });
  b.put('3003', LIME, 3, 3, { level: 11 });
  b.put('3004', LIGHT, 0, 10, { level: 8, turn: 1 });
  b.put('3002', BROWN, -1, 8, { level: 11, turn: 1 });
  for (const [x, z] of [[5, 3], [1, 6]] as const) b.put('3003', LIME, x, z, { level: 11 });
  for (const z of [5, 7]) b.put('3001', LIME, 3, z, { level: 11 });
  b.step('The edge, starboard');
  for (const x of [3, 5]) b.put('3003', BROWN, x, 1, { level: 11 });
  b.put('7835', GRAY, 7, 0, { level: 11 });
  b.step('The shore');
  for (const x of [3, 5]) b.put('3021', SEA, x, -2, { level: 11, turn: 1 });
  b.put('51739', TAN, 3, -1, { level: 12 });
  for (const x of [3, 5]) b.put('98138', WATER, x, -2, { level: 12 });
  for (const x of [4, 6]) b.put('54200', WATER, x, -2, { level: 12, turn: 2 });
  b.step('The edge, port');
  b.put('3003', BROWN, 1, 11, { level: 11 });
  b.put('49307', GRAY, 0, 11, { level: 11 });
  b.put('3003', LIME, 1, 9, { level: 11 });
  for (const x of [3, 5]) b.put('4871', BROWN, x, 9, { level: 11 });
  b.put('7835', GRAY, 7, 11, { level: 11, turn: 2 });
  b.put('3004', LIME, 1, 8, { level: 11 });
  b.step('Rock and earth at the end');
  b.put('2456', GRAY, 9, 1, { level: 8, turn: 1 });
  b.put('3021', BROWN, 7, 1, { level: 11, turn: 1 });
  b.put('3795', BROWN, 9, 1, { level: 11, turn: 1 });
  b.put('2450', BROWN, 8, 1, { level: 12, turn: 2 });
  b.step('Layers of earth');
  b.put('3003', LIGHT, 9, 7, { level: 8 });
  b.put('3004', BLACK, 9, 9, { level: 8 });
  b.put('3021', BROWN, 9, 7, { level: 11, turn: 1 });
  for (const z of [4, 7]) b.put('3021', BROWN, 9, z, { level: 12, turn: 1 });
  b.put('3795', BROWN, 9, 4, { level: 13, turn: 1 });
  b.step('The last of the earth');
  for (const x of [7, 9]) b.put('3021', BROWN, x, 1, { level: 13, turn: 1 });
  b.step('Under the hill');
  b.put('3004', LIME, 7, 4, { level: 11 });
  b.put('3003', LIME, 7, 5, { level: 11 });
  b.put('3004', LIGHT, 9, 10, { level: 8 });
  b.put('3004', BLACK, 9, 10, { level: 11 });
  b.put('4871', BROWN, 7, 7, { level: 11 });
  for (const z of [3, 7]) b.put('3031', GREEN, 7, z, { level: 14 });
  b.step('Grass');
  b.put('3034', GREEN, 3, 1, { level: 14 });
  b.put('3795', LIME, 1, 11, { level: 14 });
  for (const [x, z] of [[-1, 4], [3, 3], [3, 4]] as const) b.put('3710', LIME, x, z, { level: 14 });
  b.put('3035', GREEN, -1, 5, { level: 14 });
  b.put('3034', GREEN, -1, 9, { level: 14 });

  cottage(b, -1, 5);

  b.step('The hill');
  for (const x of [7, 9]) b.put('3298', GREEN, x, 2, { level: GRASS });
  for (const x of [7, 9]) b.put('3001', GREEN, x, 5, { level: GRASS, turn: 1 });
  for (const x of [7, 8, 9]) b.put('3040b', GREEN, x, 9, { level: GRASS, turn: 2 });
  b.step('A tree');
  b.put('3941', BROWN, 8, 6, { level: GRASS + 3 });
  b.put('2435', GREEN, 8, 6, { level: GRASS + 6 });
  b.step('A boardwalk to the beach');
  for (const x of [1, 2]) b.put('2431', BROWN, x, 1, { level: GRASS, turn: 1 });
  b.step('Somebody lives here');
  for (const level of [GRASS, GRASS + 3]) b.put('3062b', BROWN, 6, 1, { level });
  b.place('37352', RED, { position: [6.5 * 20, -(GRASS + 9) * P, 1.5 * 20], rotation: TURNS[1]! });
  const gardener = person(b, { x: -1, z: 0, level: 12, turn: 0 }, ['37364', 1], ['76382puj', RED], '3626cp76', ['87991', 19]);
  const stem = inHand(b, gardener, -1, '24855', GREEN, [0, 18, 0], 'y', 240);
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
  for (const [x, z] of [[5, 1], [6, 2], [4, 3]] as const) b.put('24866', GREEN, x, z, { level: GRASS });
  for (const [x, z] of [[4, 4], [5, 4], [3, 1], [4, 1], [6, 4]] as const) b.put('24866', DARK_PINK, x, z, { level: GRASS });
}

/** The cottage: a red door deep in a stone arch, framed windows with light behind them, and a curved roof that reaches over the walls. */
function cottage(b: Builder, x: number, z: number): void {
  const floor = GRASS;
  const top = floor + 15;
  b.step('The cottage');
  const wood: Palette = { M: 84, Y: YELLOW, G: [84, 191, 5, 321], S: LIGHT, R: RED };
  for (let k = 0; k < 5; k++) {
    if (k === 1) {
      b.put('60594', TURQUOISE, x, z + 1, { level: floor + 3, turn: 1 });
      b.put('60594', TURQUOISE, x + 1, z + 5, { level: floor + 3 });
      const bay = b.put('73878', BROWN, x + 5, z + 3, { level: floor + 3, turn: 1 });
      for (const n of [0, 1]) b.join('38320', 297, isPane, bay, nth(isPane, n));
    }
    const framed = k > 0 && k < 4;
    const front = k < 3 ? `MS..S${k === 0 ? 'MM' : 'YY'}M` : 'M....MMM';
    const west = framed ? '.' : 'M';
    const inner = framed ? 'Y' : k === 0 ? 'G' : '.';
    const bay = k === 1 || k === 2;
    const side = (n: number): string => west + inner + (n === 3 && k < 4 ? (framed ? 'YYY.' : 'GGG.') : '....') + (bay && n > 1 ? '..' : (k === 0 ? 'G' : '.') + (k === 3 && n > 0 ? '.' : 'M'));
    course(b, floor + 3 * k, [front, side(0), side(1), side(2), side(3), !framed ? 'MMMMMMMM' : bay ? 'M.......' : 'M....MM.'], wood, { x, z });
    // One brick over the rounded corner, from wall to wall.
    if (k === 3) b.put('3010', 84, x + 7, z + 2, { level: floor + 9, turn: 1 });
    if (k !== 2) b.put('3003', RED, x + 2, z + 1, { level: floor + 3 * k });
    else b.put('3005', RED, x + 3, z + 1, { level: floor + 6 });
    if (k === 2) b.put('6141', 14, 0, 0, { on: b.surface(b.put('4070', RED, x + 2, z + 1, { level: floor + 6 }), outward), level: 0 });
    if (k === 3) b.put('6182', LIGHT, x + 1, z, { level: floor + 9 });
  }
  b.step('Its roof');
  b.put('3033', TURQUOISE, x - 1, z, { level: top });
  b.put('3020', WHITE, x + 3, z + 1, { level: top + 1, turn: 1 });
  b.put('71771', GRAY, x - 1, z - 1, { level: top + 1, turn: 3 });
  b.put('71771', GRAY, x + 4, z - 1, { level: top + 1, turn: 1 });
  // Between the two, tiles close the ridge at the front, and the chimney at the back.
  b.put('3022', GRAY, x + 3, z - 1, { level: top + 1 });
  for (const k of [-1, 0]) b.put('3069b', GRAY, x + 3, z + k, { level: top + 2 });
  b.put('3022', GRAY, x + 3, z + 5, { level: top + 1 });
  for (const k of [0, 1]) b.put('98283', 320, x + 3, z + 5, { level: top + 2 + 3 * k });
  b.put('2412b', BLACK, x + 3, z + 5, { level: top + 8 });
  b.put('85984', BLACK, x + 3, z + 6, { level: top + 2, turn: 2 });
}

export default {
  title: 'The Tug That Brought an Island Home',
  description: 'An island broke loose in the night. A tug is bringing it home, and the person who lives on it is out picking flowers and has not noticed.',
  sets: SETS,
  perStep: 8,
  design(b: Builder) {
    hull(b);
    house(b);
    foredeck(b);
    b.step('The island goes on board');
    b.assembly('island', 'The island', () => island(b));
    straps(b);
  },
} satisfies Design;
