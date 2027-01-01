import type { Design } from '../src/design/design.ts';
import { facing, isBarHole, isStud, isStudHole, type Builder, type Pick, type Placed } from '../src/design/builder.ts';

const [BLACK, RED, YELLOW, WHITE, BROWN, LIGHT, DARK, SILVER, CLEAR, GLOW, EMBER, ORANGE, CHAR] = [0, 4, 14, 15, 70, 71, 72, 179, 47, 57, 36, 25, 308];
const [RIGHT, BACK, LEFT] = [1, 2, 3];
const front = facing(isStud, [0, 0, -1]);
const isPin: Pick = (c) => c.kind === 'cylinder' && c.gender === 'male';

/** The bars of the grate are two wide, with a gap of one between them. */
const BARS = [0, 3, 6, 9, 12];
const GAPS = [2, 5, 8, 11];
const FLAMES = [[2, 4], [5, 3], [8, 3], [11, 4]] as const;
/** The top of the bars, in plates. */
const GRATE = 11;

// The front is z = 0. The grill is 14 wide and 8 deep.
export default {
  title: 'Well Done',
  description: 'Three mici, small Romanian sausages, sunbathe on a grill. One has put on mustard, one fell asleep, and one has just noticed where they are.',
  sets: ['10698-1', '11036-1', '31010-1', '40904-1'].map((set) => ({ set, count: 1 })),
  perStep: 6,
  design(b: Builder) {
    const put = (part: string, color: number, x: number, z: number, level: number, turn = 0) => b.put(part, color, x, z, { level, turn });

    const sockets: Placed[] = [];
    b.step('The grill');
    b.assembly('grill', 'The grill', () => {
      b.step('The bottom of the grill');
      for (const x of [0, 6, 12]) for (const z of [0, 4]) put('3020', BLACK, x, z, 6, 1);
      for (const x of [2, 8]) put('3035', DARK, x, 0, 6, 1);
      b.step('Air holes in front and behind');
      for (const x of [0, 13]) for (const z of [0, 7]) put('3005', BLACK, x, z, 7);
      for (const x of [1, 9]) put('3633', BLACK, x, 0, 7);
      for (const x of [5, 7]) put('2877', DARK, x, 0, 7);
      for (const x of [1, 5, 7, 11]) put('2877', DARK, x, 7, 7, 2);
      for (const x of [3, 9]) put('3004', DARK, x, 7, 7);
      for (const x of [0, 12]) put('3001', BLACK, x, 2, 7, 1);
      for (const x of [0, 13]) for (const z of [1, 6]) put('3005', BLACK, x, z, 7);
      b.step('Embers');
      for (const x of [1, 9]) put('3010', ORANGE, x, 1, 7);
      for (const x of GAPS) { put('3710', RED, x, 2, 7, 1); put('6141', EMBER, x, 6, 7); }
      for (const x of GAPS) for (const z of x === 2 || x === 11 ? [3, 5] : [3]) if (!FLAMES.some(([a, c]) => a === x && c === z)) put('6141', (x + z) % 3 ? EMBER : GLOW, x, z, 8);
      for (const [x, z] of FLAMES) sockets.push(put('3062b', BLACK, x, z, 8));
      for (const x of GAPS) { put('6141', GLOW, x, x === 2 || x === 11 ? 1 : 0, 10); put('3070b', DARK, x, 7, 10); }
      b.step('The grate');
      for (const x of BARS) put('3034', LIGHT, x, 0, 10, 1);
      for (const x of BARS) {
        if (x !== 6) for (const z of [0, 3]) put('3069b', LIGHT, x, z, GRATE);
        for (const i of [0, 1]) {
          for (const z of x === 6 ? [0, 2] : [4]) put('2412b', SILVER, x + i, z, GRATE, 1);
          if (!(x === 6 && i === 1)) put('2412b', SILVER, x + i, 6, GRATE, 1);
        }
      }
      put('3070b', DARK, 7, 7, GRATE);
      put('3069b', LIGHT, 13, 1, GRATE, 1);
      b.step('Four legs, and a shelf');
      for (const x of [0, 13]) for (const z of [0, 7]) for (const level of [3, 0]) put('3062b', BLACK, x, z, level);
      put('3020', BROWN, -3, 3, 5);
    });
    b.step('It is getting warm');
    for (const socket of sockets) b.join('6126b', GLOW, isPin, socket, isBarHole, { flip: true });

    b.step('Mustard');
    b.assembly('mustard', 'The mustard', () => {
      put('3003', YELLOW, -3, 3, 6); put('3003', YELLOW, -3, 3, 9); put('3022', YELLOW, -3, 3, 12);
      put('18674', WHITE, -3, 3, 13);
      b.put('59900', RED, -2.5, 3.5, { level: 14 });
    });
    put('3069b', LIGHT, -1, 3, 6, 1);

    /** The marks of the grate under each of them are what holds them on it. */
    const mark = (x: number, z: number, level: number) => put('3023b', BLACK, x, z, level, 1);
    /** The top of a brown one, with its round ends. */
    const back = (x: number, z: number, level: number) => {
      put('3795', BROWN, x + 1, z, level);
      for (const k of [0, 1]) { put('54200', BROWN, x, z + k, level, LEFT); put('54200', BROWN, x + 7, z + k, level, RIGHT); }
    };
    const belly = (x: number, z: number, level: number) => {
      put('3660b', BROWN, x, z, level, LEFT); put('3660b', BROWN, x + 6, z, level, RIGHT);
      for (const i of [2, 4]) put('3003', BROWN, x + i, z, level);
    };

    b.step('The one with the mustard');
    b.assembly('cool', 'The one with the mustard', () => {
      const [x, z, level] = [-1, 1, GRATE + 1];
      b.step('Belly');
      belly(x, z, level);
      put('3010', BROWN, x + 1, z + 1, level + 3); put('3004', BROWN, x + 5, z + 1, level + 3);
      mark(x + 1, z, GRATE); mark(x + 5, z, GRATE);
      b.step('Face');
      for (const i of [0, 7]) put('3004', BROWN, x + i, z, level + 3, 1);
      const face = b.surface(put('11211', YELLOW, x + 3, z, level + 3), front);
      for (const i of [1, 5]) put('3004', BROWN, x + i, z, level + 3);
      back(x, z, level + 6);
      b.step('Mustard, and sunglasses');
      for (const i of [1, 5]) { put('85984', YELLOW, x + i, z, level + 7); for (const k of [0, 1]) put('54200', BROWN, x + i + k, z + 1, level + 7, BACK); }
      for (const k of [3, 4]) put('54200', BROWN, x + k, z, level + 7);
      put('85984', YELLOW, x + 3, z + 1, level + 7, BACK);
      for (const i of [-1, 1]) b.put('85984', BLACK, i, 0, { on: face });
    });

    b.step('The one who fell asleep');
    b.assembly('asleep', 'The one who fell asleep', () => {
      const [x, z, level] = [8, 1, GRATE + 1];
      b.step('Belly');
      put('3001', BLACK, x + 2, z, level);
      for (const k of [0, 1]) { put('3665b', CHAR, x, z + k, level, LEFT); put('3665b', CHAR, x + 6, z + k, level, RIGHT); }
      for (const i of [1, 5]) for (const k of [0, 1]) put('3004', BLACK, x + i, z + k, level + 3);
      mark(x + 1, z, GRATE); mark(x + 4, z, GRATE);
      put('4865b', BLACK, x + 3, z + 1, level + 3);
      b.step('Face');
      for (const i of [0, 7]) for (const k of [0, 1]) put('3005', BLACK, x + i, z + k, level + 3);
      const eyes = [3, 4].map((i) => put('47905', BLACK, x + i, z, level + 3));
      put('3020', BLACK, x + 1, z, level + 6); for (const i of [5, 6]) mark(x + i, z, level + 6);
      b.step('Still glowing');
      for (const eye of eyes) b.put('98138p0c', WHITE, 0, 0, { on: b.surface(eye, front) });
      for (const k of [0, 1]) { put('11477', BLACK, x, z + k, level + 6, LEFT); put('11477', BLACK, x + 6, z + k, level + 6, RIGHT); }
      for (const i of [2, 3, 4, 5]) put('3069b', EMBER, x + i, z, level + 7, 1);
    });

    b.step('Ice cubes');
    for (const x of [5, 7]) for (const up of [0, 3]) put('3003', CLEAR, x, 4, GRATE + up);
    b.step('The one who has noticed');
    b.assembly('worried', 'The one who has noticed', () => {
      const [x, z, level] = [3, 4, GRATE + 7];
      b.step('Belly');
      belly(x, z, level);
      for (const i of [1, 5]) put('3004', BROWN, x + i, z, level + 3);
      put('15207', BROWN, x + 2, z + 1, level + 3);
      mark(x + 2, z, level - 1); mark(x + 5, z, level - 1);
      b.step('Face');
      const eyes = [3, 4].map((i) => put('47905', BLACK, x + i, z, level + 3));
      for (const i of [0, 7]) put('3005', BROWN, x + i, z, level + 3);
      for (const i of [0, 6]) put('3004', BROWN, x + i, z + 1, level + 3);
      b.step('Back');
      for (const eye of eyes) b.put('98138p07', WHITE, 0, 0, { on: b.surface(eye, front) });
      back(x, z, level + 6);
      for (const k of [0, 1]) {
        for (const i of [1, 6]) put('3070b', BROWN, x + i, z + k, level + 7);
        put('3023b', BROWN, x + 3, z + k, level + 7); put('93273', BROWN, x + 2, z + k, level + 7, 1);
      }
    });

    b.step('The umbrella');
    b.assembly('umbrella', 'The umbrella', () => {
      const feet = [0, 3, 6].map((up) => put('3062b', up ? BROWN : BLACK, 7, 6, GRATE + up));
      const pole = b.join('3957b', WHITE, isStudHole, feet[2]!, isStud);
      const hub = b.join('59900', WHITE, isBarHole, pole, (c) => c.kind === 'cylinder' && c.gender === 'male', { slide: 38 });
      const shade = b.join('44375b', WHITE, (c) => c.kind === 'cylinder' && c.gender === 'female' && c.position[0] === 0, hub, isStud, { slide: 4 });
      b.put('14769', WHITE, 0, 0, { on: b.surface(shade, isStud) });
    });
  },
} satisfies Design;
