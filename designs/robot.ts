import type { Design } from '../src/design/design.ts';
import { facing, isStud, nth, type Builder, type Pick, type Placed, type Surface } from '../src/design/builder.ts';
import type { Vec3 } from '../src/transform.ts';

const [BLACK, BLUE, GREEN, RED, PINK, BRIGHT, WHITE, TAN, ORANGE] = [0, 1, 2, 4, 5, 10, 15, 19, 25];
const [BROWN, LIGHT, GRAY, LILAC, SUN, MOSS, SEA, AZURE, RUST] = [70, 71, 72, 85, 191, 288, 321, 322, 484];
const toFront: Pick = facing(isStud, [0, 0, -1]);
const toBack: Pick = facing(isStud, [0, 0, 1]);
const isHole: Pick = (c) => c.kind === 'cylinder' && c.gender === 'female';
/** The hole under a part, which goes on a stud. */
const isFoot: Pick = (c) => c.kind === 'cylinder' && c.gender === 'female' && c.axis[1] < -0.99;
/** Quarter turns of what slopes down to the right, to the back, to the left. */
const [RIGHT, BACK, LEFT] = [1, 2, 3];

/** The head turns on its neck, to look at the flower in the hand. Its cell 0, 0 is behind the right half of the face. */
const LOOK = (14 * Math.PI) / 180;
const HEAD: Surface = {
  position: [60, -17 * 8, 140] as Vec3,
  rotation: [Math.cos(LOOK), 0, -Math.sin(LOOK), 0, 1, 0, Math.sin(LOOK), 0, Math.cos(LOOK)],
};

/** A flower on a stud, turned so that its petals point to the corners, where there is room. */
const flower = (b: Builder, on: Placed, stud: number | Pick, color: number, turn = 45): Placed =>
  b.join('33291', color, isFoot, on, typeof stud === 'number' ? nth(isStud, stud) : stud, { turn });
/** A plant of four leaves, which point along the studs. */
const leaves = (b: Builder, on: Placed, n: number): Placed => b.join('4727', BRIGHT, isFoot, on, nth(isStud, n), { turn: 45 });

function head(b: Builder): void {
  const on = HEAD;
  b.step('Mouth');
  for (const x of [-3, -1, 1]) b.put('3020', AZURE, x, -2, { level: 0, turn: 1, on });
  for (const x of [-3, 1]) b.put('3001', AZURE, x, -2, { turn: 1, on });
  b.put('2877', WHITE, -1, -2, { on });
  b.put('3003', ORANGE, -1, -1, { on });
  b.put('2877', WHITE, -1, 1, { on });
  b.step('Face');
  const face = b.put('30414', BLUE, -2, -2, { on });
  for (const x of [-3, 2]) b.put('3004', AZURE, x, -2, { turn: 1, on });
  const ears = [-3, 2].map((x) => b.put('47905', BLACK, x, 0, { turn: 1, on }));
  b.put('3004', ORANGE, -1, 0, { on });
  b.put('3010', AZURE, -3, 1, { on });
  b.put('3004', AZURE, 1, 1, { on });
  for (const x of [-3, -1, 1]) b.put('3003', AZURE, x, -2, { on });
  b.put('3001', AZURE, -3, 0, { on });
  b.put('3003', AZURE, 1, 0, { on });
  b.step('Eyes and ears');
  ears.forEach((ear, i) => b.put('14769', GRAY, i === 0 ? 0 : -1, 0, { on: b.surface(ear, i === 0 ? toBack : toFront) }));
  for (const x of [0, 2]) {
    const eye = b.put('30367c', WHITE, x, 0, { on: b.surface(face, nth(toFront, 0)) });
    b.join('98138p07', WHITE, isHole, eye, isStud);
  }
  b.step('The roof');
  b.put('3045', AZURE, 1, -2, { on });
  b.put('3045', AZURE, 1, 0, { turn: RIGHT, on });
  b.put('3045', AZURE, -3, 0, { turn: BACK, on });
  b.put('3045', AZURE, -3, -2, { turn: LEFT, on });
  for (const x of [-1, 0]) {
    b.put('3040b', AZURE, x, -2, { on });
    b.put('3040b', AZURE, x, 0, { turn: BACK, on });
  }
  b.step('The flowers');
  const soil = b.put('3020', GREEN, -2, -1, { on });
  const left = leaves(b, soil, 7);
  flower(b, left, 0, SUN);
  leaves(b, soil, 4);
  b.put('6141', LILAC, 1, -1, { on });
  const stem = b.put('3062b', RUST, 0, 0, { on });
  flower(b, flower(b, stem, 0, BRIGHT), 0, PINK, 0);
}

// The front is z = 0. The robot sits on x = 0 to 5; its arms are one stud wider on each side. The meadow is x = -1 to 6.
export default {
  title: 'Just for a Minute',
  description: 'A robot sat down in the meadow, just for a minute. That was some summers ago, and the flowers have moved in.',
  sets: [{ set: '10698-1', count: 1 }, { set: '31058-1', count: 1 }],
  perStep: 7,
  design(b: Builder) {
    b.step('The ground');
    for (const x of [1, 3]) {
      b.put('3022', GREEN, x, 0, { level: 0 });
      b.put('3795', BROWN, x, 2, { level: 0, turn: 1 });
      b.put('3021', GREEN, x, 9, { level: 0, turn: 1 });
    }
    b.put('3710', TAN, 1, 8, { level: 0 });
    const grass = b.put('3028', BRIGHT, 0, 0, { level: 1, turn: 1 });
    b.step('The edge of the meadow');
    for (const x of [-1, 5]) {
      const left = x < 0;
      b.put(left ? '41769a' : '41770a', GREEN, x, 0, { level: 0 });
      b.put('3020', GREEN, x, 4, { level: 0, turn: 1 });
      b.put(left ? '41770a' : '41769a', GREEN, x, 8, { level: 0, turn: 2 });
    }

    b.step('Hips and legs');
    for (const x of [0, 2, 4]) {
      b.put('3002', BLACK, x, 7, { turn: 1 });
      b.put('3004', BLACK, x, 6);
    }
    for (const x of [0, 4]) {
      b.put('3001', GRAY, x, 2, { turn: 1 });
      b.put('2431', LIGHT, x === 0 ? 1 : 4, 2, { turn: 1 });
      b.put('54200', GREEN, x === 0 ? 0 : 5, 2);
    }
    b.step('Feet');
    for (const x of [0, 4]) {
      b.put('3003', RED, x, 0);
      flower(b, b.put('30165', RED, x, 0), x === 0 ? 1 : 0, SUN);
    }

    b.step('The body');
    for (const z of [6, 8]) b.put('3001', SEA, 1, z);
    for (const x of [1, 4]) b.put('3004', SEA, x, 6, { turn: 1 });
    b.put('30136', RUST, 2, 7);
    for (const x of [1, 3]) b.put('3004', SEA, x, 8);
    const back = b.put('30414', BLUE, 1, 9, { turn: BACK });
    b.step('A flower where the lamp was');
    const stem = b.put('3062b', BROWN, 2, 6);
    flower(b, flower(b, stem, 0, BRIGHT), 0, PINK, 0);
    b.put('6141', LILAC, 3, 6);
    b.step('Chest and back');
    for (const x of [1, 4]) b.put('3004', SEA, x, 6, { turn: 1 });
    b.put('30136', RUST, 2, 7);
    b.put('3001', SEA, 1, 8);
    b.put('87079', LIGHT, 0, 0, { on: b.surface(back, toFront) });

    b.step('Arms');
    for (const x of [-1, 5]) {
      b.put('3001', LIGHT, x, 5, { turn: 1 });
      b.put('3003', RED, x, 3);
      b.put('54200', GREEN, x < 0 ? 0 : 5, 9, { turn: BACK });
      for (const i of [0, 1]) b.put('3245c', LIGHT, x + i, 7, { turn: 1 });
      // A plate fills the slot under the high end of the curve.
      b.put('3023b', GREEN, x, 6);
      b.put('15068', GREEN, x, 5);
    }
    b.step('Shoulders');
    for (const z of [7, 8]) b.put('3460', AZURE, -1, z);
    for (const z of [6, 9]) for (const x of [1, 3]) b.put('3023b', SEA, x, z);
    b.put('2431', GREEN, 1, 9);
    for (const x of [-1, 5]) {
      b.put('85984', RED, x, 7, { turn: LEFT });
      b.put('85984', RED, x + 1, 7, { turn: RIGHT });
    }
    b.step('The neck');
    const base = b.put('3680', BLUE, 2, 6);
    b.place('3679', LIGHT, { position: base.position, rotation: HEAD.rotation });
    b.put('4032a', MOSS, -1, -1, { on: HEAD, level: -1 });

    b.step('The head');
    b.assembly('head', 'The head', () => head(b));

    b.step('The meadow');
    for (const x of [0, 2, 4]) b.put('3039', GREEN, x, 10, { turn: BACK });
    // Between the feet, one stud to the left of the middle.
    flower(b, grass, (c, i) => isStud(c, i) && c.position[0] === -90 && c.position[2] === 10, BRIGHT);
    b.step('One for you');
    const hand = b.under(5, 3, 8)!;
    const plant = leaves(b, hand, 1);
    flower(b, plant, 0, PINK);
    for (const x of [-1, 0]) b.put('54200', RED, x, 3);
    b.put('6141', LILAC, 0, 4);
  },
} satisfies Design;
