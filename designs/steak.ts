import type { Design } from '../src/design/design.ts';
import { facing, isBarHole, isStud, type Builder, type Pick, type Placed } from '../src/design/builder.ts';
import { IDENTITY, type Transform, type Vec3 } from '../src/transform.ts';

const [BLACK, RED, WHITE, TAN, BROWN, LIGHT, DARK, SILVER, GLOW, EMBER, ORANGE, PINK, CORAL] = [0, 4, 15, 19, 70, 71, 72, 179, 57, 36, 25, 29, 353];
const [RIGHT, BACK, LEFT] = [1, 2, 3];
const front = facing(isStud, [0, 0, -1]);
const isPin: Pick = (c) => c.kind === 'cylinder' && c.gender === 'male';

/** The bars of the grate are two wide, with a gap of one between them. */
const BARS = [0, 3, 6, 9, 12];
const GAPS = [2, 5, 8, 11];
/** The studs of the bars, in plates. A tile on them ends one higher. */
const GRATE = 11;

/** Where the hinge under the steak turns, in the build and in the steak's own frame: y and z. */
const AXIS = { there: [-(GRATE * 8 + 14), 50], own: [-14, 50] } as const;
/** It leans back by two clicks of the hinge, which is also the angle of the slope behind it. */
const LEAN: Transform = (() => {
  const c = Math.SQRT1_2;
  const [y, z] = AXIS.own;
  return { position: [-20, AXIS.there[0] - c * (y + z), AXIS.there[1] - c * (z - y)], rotation: [1, 0, 0, 0, c, c, 0, -c, c] };
})();

/** Studs to the front. */
const TO_THE_FRONT = [1, 0, 0, 0, 0, -1, 0, 1, 0] as const;

/** A quarter of a circle each. */
const QUARTERS = [[1, 0, 0, 0, 1, 0, 0, 0, 1], [0, 0, -1, 0, 1, 0, 1, 0, 0], [-1, 0, 0, 0, 1, 0, 0, 0, -1], [0, 0, 1, 0, 1, 0, -1, 0, 0]] as const;

// The front is z = 0. The grill is 14 wide and 8 deep.
export default {
  title: 'Well Done',
  description: 'A T-bone steak sunbathes on a grill, red in front and well done behind. The mushroom beside it has just noticed where they are.',
  sets: ['10698-1', '10713-1', '11036-1', '31010-1', '40904-1'].map((set) => ({ set, count: 1 })),
  perStep: 6,
  design(b: Builder) {
    const put = (part: string, color: number, x: number, z: number, level: number, turn = 0) => b.put(part, color, x, z, { level, turn });

    const sockets: Placed[] = [];
    b.step('The grill');
    b.assembly('grill', 'The grill', () => {
      b.step('The bottom of the grill');
      const ember = (x: number) => put('3710', CORAL, x, 3, 7, 1); // the red ones are in the steak
      // The seam behind is at the other end than the one in front, so that no half lies loose.
      put('3832', BLACK, 4, 6, 6); ember(5); ember(8); put('3035', DARK, 2, 2, 6);
      ember(11); put('3020', BLACK, 10, 2, 6, 1); ember(2); put('3020', BLACK, 0, 6, 6);
      for (const x of [0, 12]) { put('3001', BLACK, x, 4, 7, 1); put('3020', BLACK, x, 2, 6, 1); }
      for (const x of [0, 12]) put('3001', BLACK, x, 0, 7, 1);
      put('3832', BLACK, 0, 0, 6); put('3020', BLACK, 10, 0, 6);
      b.step('Air holes in front and behind');
      for (const x of [2, 8]) { put('3633', BLACK, x, 0, 7); put('3010', ORANGE, x, 1, 7); }
      put('2877', DARK, 6, 0, 7);
      for (const x of [2, 4, 6, 8, 10]) put('2877', DARK, x, 7, 7, 2);
      b.step('Turn it over: four legs');
      for (const x of [0, 13]) for (const z of [0, 7]) put('3062b', BLACK, x, z, 3);
      b.step('The lower half of each leg');
      for (const x of [0, 13]) for (const z of [0, 7]) put('3062b', BLACK, x, z, 0);
      b.step('Embers');
      for (const x of GAPS) {
        for (const z of [3, 4]) put('6141', (x + z) % 3 ? EMBER : GLOW, x, z, 8);
        sockets.push(put('3062b', BLACK, x, 6, 8));
        for (const z of [1, 7]) put('6141', GLOW, x, z, 10);
      }
      b.step('The grate');
      for (const x of BARS) put('3034', LIGHT, x, 0, 10, 1);
      const free = new Set(['6 0', '0 2', '1 2', '3 4', '4 4', '12 2', '13 2']);
      const plain = new Set(['9 0', '3 2', '4 2', '0 4', '1 4', '6 4', '7 4', '9 4', '12 4']);
      for (const x of BARS) for (const i of [0, 1]) for (const z of [0, 2, 4, 6]) {
        if (free.has(`${x + i} ${z}`)) continue;
        // Plain under the steak and the big cap, and at one end in front: there are only 24 of the others.
        const hidden = plain.has(`${x + i} ${z}`);
        put(hidden ? '3069b' : '2412b', hidden ? LIGHT : SILVER, x + i, z, GRATE, 1);
      }
      b.step('A deck chair');
      // Half a stud further back than the grid, so that its slope meets the back of the steak: 0.14 LDU are left.
      for (const x of [3, 4]) put('15573', LIGHT, x, 4, GRATE, 1);
      for (const level of [1, 4]) put('92947', BLACK, 3, 4.5, GRATE + level);
      put('3022', BLACK, 3, 4.5, GRATE + 7);
      put('3039', BLACK, 3, 4.5, GRATE + 8);
    });
    b.step('It is getting warm');
    for (const socket of sockets) b.join('6126b', GLOW, isPin, socket, isBarHole, { flip: true, turn: 90 });

    /** Ten wide and two deep: red in front, brown behind. It is built upright, and leans back on its hinge. */
    const meat = () => {
      const both = (part: string, color: number, x: number, level: number, turn = 0) => { for (const z of [0, 1]) put(part, color, x, z, level, turn); };
      const row = (z: number, level: number, color: number, pieces: readonly (readonly [string, number])[]) => { for (const [part, x] of pieces) put(part, color, x, z, level); };
      b.step('The lower edge, with half a hinge');
      for (const x of [1, 3]) b.place('11203', TAN, { position: [(x + 1) * 20, -8, 20], rotation: IDENTITY }); // smooth below
      put('60471', BLACK, 1, 1, 1, BACK); put('3023b', BROWN, 3, 1, 1);
      for (const x of [1, 3]) put('3023b', BROWN, x, 0, 1);
      b.step('Red in front, brown behind');
      put('3660b', TAN, 0, 0, 2, LEFT); put('3660b', TAN, 4, 0, 2, RIGHT);
      row(0, 2, RED, [['3004', 2]]); row(1, 2, BROWN, [['3004', 2]]);
      b.step('The first mark of the grate');
      put('3023b', TAN, 0, 0, 5, 1);
      both('3710', BLACK, 1, 5); put('3023b', BROWN, 5, 0, 5, 1);
      b.step('The tail grows wider');
      put('3004', TAN, 0, 0, 6, 1); put('3747b', TAN, 5, 0, 6, RIGHT);
      row(0, 6, RED, [['3010', 1]]); row(1, 6, BROWN, [['3010', 1]]);
      b.step('The second mark');
      put('3020', BLACK, 0, 0, 9);
      row(0, 9, RED, [['3710', 4]]); row(1, 9, BLACK, [['3710', 4]]);
      b.step('Wider still');
      put('3004', TAN, 0, 0, 10, 1); put('3747b', TAN, 7, 0, 10, RIGHT);
      row(0, 10, RED, [['3009', 1]]); row(1, 10, BROWN, [['3004', 1], ['3010', 3]]);
      b.step('The third mark');
      put('3023b', TAN, 0, 0, 13, 1); put('3020', BLACK, 5, 0, 13); put('3023b', BROWN, 9, 0, 13, 1);
      row(0, 13, RED, [['3710', 1]]); row(1, 13, BLACK, [['3710', 1]]);
      b.step('The bone begins');
      for (const x of [0, 1]) put('3004', TAN, x, 0, 14, 1);
      put('3004', WHITE, 4, 0, 14, 1);
      row(0, 14, RED, [['3004', 2], ['3010', 5]]); row(1, 14, BROWN, [['3004', 2], ['3010', 5]]);
      both('3005', TAN, 9, 14);
      b.step('Face');
      const eyes = [3, 5].map((x) => put('87087', PINK, x, 0, 17));
      put('3004', WHITE, 4, 0, 17, 1); both('3005', TAN, 0, 17);
      row(0, 17, RED, [['3004', 1], ['3004', 6]]); row(1, 17, BROWN, [['3004', 1], ['3005', 3], ['3005', 5], ['3004', 6]]);
      both('3040b', TAN, 8, 17, RIGHT);
      b.step('The T of the bone');
      both('3040b', TAN, 0, 20, LEFT);
      both('3009', WHITE, 2, 20); put('3004', WHITE, 8, 0, 20, 1);
      b.step('Half asleep');
      for (const eye of eyes) b.put('98138p0b', WHITE, 0, 0, { on: b.surface(eye, front) });
      for (const x of [1, 5]) put('88930', WHITE, x, 0, 23);
    };
    b.step('The steak');
    b.assembly('steak', 'The steak', () => {
      b.step('The foot, with the other half of the hinge');
      put('92582', BLACK, 0, 2, GRATE, LEFT);
      b.step('Two clicks back');
      b.assembly('meat', 'The meat', meat, LEAN);
    });

    b.step('A small one');
    b.assembly('small', 'The small mushroom', () => {
      const over = (up: number): Transform => ({ position: [130, -GRATE * 8 - up, 20], rotation: IDENTITY });
      put('15573', LIGHT, 6, 0, GRATE, 1); // holds on two studs, and has the one in the middle that the stem needs
      b.place('59900', WHITE, over(32));
      b.place('18674', WHITE, over(40));
      b.place('14769', WHITE, over(48));
    });
    b.step('The mushroom that has noticed');
    b.assembly('mushroom', 'The big mushroom', () => {
      const [x, z] = [12, 2];
      /** Where the cap begins: two plates above the round stem, so that the face is not in its shadow. */
      const cap = GRATE + 9;
      const at = (up: number): Vec3 => [(x + 1) * 20, -cap * 8 - up, (z + 1) * 20];
      b.step('The stem');
      put('3941', WHITE, x, z, GRATE);
      const bracket = put('36841', WHITE, x, z, GRATE + 3); put('36841', WHITE, x + 1, z, GRATE + 3);
      for (const i of [0, 1]) put('36841', WHITE, x + i, z + 1, GRATE + 3, BACK);
      put('3941', WHITE, x, z, GRATE + 4);
      for (const i of [0, 1]) put('3023b', TAN, x + i, z, GRATE + 7, 1);
      put('3022', TAN, x, z, GRATE + 8);
      b.step('Two eyes, a plate further out than the brackets');
      const [left, above, ahead] = bracket.position;
      const middle = above + 10;
      b.place('3023b', WHITE, { position: [left + 10, middle, ahead - 22], rotation: TO_THE_FRONT });
      for (const i of [0, 1]) b.place('98138p07', WHITE, { position: [left + i * 20, middle, ahead - 30], rotation: TO_THE_FRONT });
      b.step('The cap');
      put('22888', WHITE, x - 3, z - 3, cap); put('22888', WHITE, x - 3, z + 1, cap, BACK);
      put('3003', WHITE, x, z, cap + 1);
      for (const rotation of QUARTERS) b.place('5651', WHITE, { position: at(32), rotation });
      b.step('Round on top');
      put('3022', TAN, x, z, cap + 4); // seen through the hole in the dish
      b.place('44375b', WHITE, { position: at(48), rotation: QUARTERS[0] });
    });
  },
} satisfies Design;
