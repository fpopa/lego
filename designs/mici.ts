import type { Design } from '../src/design/design.ts';
import { facing, isBar, isBarHole, isClip, isStud, isStudHole, nth, type Builder, type Pick, type Placed } from '../src/design/builder.ts';

const [BLACK, BLUE, RED, YELLOW, WHITE, BROWN, LIGHT, SILVER, CLEAR, GLOW, EMBER, ORANGE, CHAR] = [0, 1, 4, 14, 15, 70, 71, 179, 47, 57, 36, 25, 308];
const [RIGHT, BACK, LEFT] = [1, 2, 3];
const front = facing(isStud, [0, 0, -1]);
const isPin: Pick = (c) => c.kind === 'cylinder' && c.gender === 'male';

/** The bars of the grate are two wide, with a gap of one between them. */
const BARS = [0, 3, 6, 9, 12];
const GAPS = [2, 5, 8, 11];
const FLAMES = [[2, 6], [5, 6], [8, 6], [11, 6]] as const;
/** The top of the bars, in plates. */
const GRATE = 11;

// The front is z = 0. The grill is 14 wide and 8 deep.
export default {
  title: 'Well Done',
  description: 'Three mici, small Romanian sausages, sunbathe on a grill. One has put on mustard, one fell asleep, and one has just noticed where they are.',
  sets: ['10698-1', '11036-1', '31010-1', '40904-1', '60304-1', '60447-1', '60509-1'].map((set) => ({ set, count: 1 })),
  perStep: 6,
  design(b: Builder) {
    const put = (part: string, color: number, x: number, z: number, level: number, turn = 0) => b.put(part, color, x, z, { level, turn });

    const sockets: Placed[] = [];
    b.step('The grill');
    b.assembly('grill', 'The grill', () => {
      b.step('The bottom of the grill');
      put('91988', BLACK, 0, 2, 6);
      put('3832', BLACK, 0, 4, 6); put('3020', BLACK, 10, 4, 6);
      for (const x of GAPS) put('3710', RED, x, 2, 7, 1);
      for (const z of [0, 6]) put('91988', BLACK, 0, z, 6);
      for (const x of [0, 12]) for (const z of [0, 4]) put('3001', BLACK, x, z, 7, 1);
      b.step('Air holes in front and behind');
      for (const x of [2, 8]) { put('3633', BLACK, x, 0, 7); put('3010', ORANGE, x, 1, 7); }
      put('2877', BLACK, 6, 0, 7);
      for (const x of [2, 4, 6, 8, 10]) put('2877', BLACK, x, 7, 7, 2);
      b.step('Embers');
      for (const x of GAPS) {
        for (const z of [2, 4]) put('6141', (x + z) % 3 ? EMBER : GLOW, x, z, 8);
        sockets.push(put('3062b', BLACK, x, 6, 7));
        for (const z of [1, 7]) put('6141', GLOW, x, z, 10);
      }
      b.step('The grate');
      for (const x of BARS) put('3034', LIGHT, x, 0, 10, 1);
      for (const x of BARS) for (const i of [0, 1]) {
        put('2412b', SILVER, x + i, 0, GRATE, 1);
        if (x === 6) put('2412b', SILVER, x + i, 2, GRATE, 1);
        if (x + i !== 10) put('2412b', SILVER, x + i, 4, GRATE, 1);
        if (x !== 3 && x !== 9) put('2412b', SILVER, x + i, 6, GRATE, 1);
      }
      b.step('Four legs, and a shelf');
      for (const x of [0, 13]) for (const z of [0, 7]) put('3062b', BLACK, x, z, 3);
      for (const x of [0, 13]) for (const z of [0, 7]) put('3062b', BLACK, x, z, 0);
      put('3020', BROWN, -3, 3, 5);
    });
    b.step('It is getting warm');
    for (const socket of sockets) b.join('6126b', GLOW, isPin, socket, isBarHole, { flip: true, turn: 90 });

    b.step('Mustard');
    b.assembly('mustard', 'The mustard', () => {
      put('3003', YELLOW, -3, 3, 6); put('3003', YELLOW, -3, 3, 9); put('3022', YELLOW, -3, 3, 12);
      put('18674', WHITE, -3, 3, 13);
      b.put('59900', RED, -2.5, 3.5, { level: 14 });
    });
    put('3069b', LIGHT, -1, 3, 6, 1);

    /**
     * The lower half of a mic, 8 long and 4 deep, round below on all sides: `h` is where its belly is.
     * The plate under it holds the round ends, and the two strips below are the marks of the grate.
     */
    const belly = (x: number, z: number, h: number, black: boolean, marks: number[]) => {
      const color = black ? BLACK : BROWN;
      put('3795', black ? CHAR : BROWN, x + 1, z + 1, h - 1);
      if (black) for (const k of [1, 2]) { put('3665b', CHAR, x, z + k, h, LEFT); put('3665b', CHAR, x + 6, z + k, h, RIGHT); }
      else { put('3660b', BROWN, x, z + 1, h, LEFT); put('3660b', BROWN, x + 6, z + 1, h, RIGHT); }
      if (black) for (const i of [2, 3, 4, 5]) put('32802', BLACK, x + i, z, h);
      else for (const i of [2, 4]) put('4871', BROWN, x + i, z, h);
      for (const up of [1, 2]) put('3020', color, x + 2, z + 1, h + up);
      for (const i of marks) put('3023b', BLACK, x + i, z + 1, h - 2, 1);
      put('3039', color, x, z + 1, h + 3, LEFT); put('3039', color, x + 6, z + 1, h + 3, RIGHT);
    };
    /** A round edge, one wide: a low piece with a slope on it. */
    const edge = (x: number, z: number, level: number, turn: number) => put('54200', BROWN, x, z, level + 1, turn);

    b.step('The one with the mustard');
    b.assembly('cool', 'The one with the mustard', () => {
      const [x, z, h] = [-1, 1, GRATE + 2];
      b.step('Belly');
      belly(x, z, h, false, [1, 5]);
      b.step('Face');
      const face = [4, 5].map((i) => put('87087', BLACK, x + i, z, h + 3));
      put('3040b', YELLOW, x + 2, z, h + 3);
      put('3004', BROWN, x + 3, z + 1, h + 3, 1); put('3004', BROWN, x + 4, z + 1, h + 3);
      for (const i of [2, 5]) put('3005', BROWN, x + i, z + 2, h + 3);
      put('3040b', YELLOW, x + 4, z + 2, h + 3, BACK);
      put('3023b', BROWN, x + 2, z + 3, h + 3); put('6141', BROWN, x + 5, z + 3, h + 3); put('6141', BROWN, x + 3, z, h + 3);
      edge(x + 3, z, h + 3, 0); for (const i of [2, 3, 5]) edge(x + i, z + 3, h + 3, BACK);
      b.step('Mustard, and sunglasses');
      put('3069b', YELLOW, x + 2, z + 1, h + 6); put('3069b', YELLOW, x + 3, z + 2, h + 6);
      for (const [i, k] of [[4, 1], [5, 1], [2, 2], [5, 2]] as const) put('3070b', BROWN, x + i, z + k, h + 6);
      for (const i of [1, 6]) for (const k of [1, 2]) put('3070b', BLACK, x + i, z + k, h + 6);
      put('3069b', BLACK, x + 4, z, h + 6);
      for (const [i, f] of face.entries()) b.put('85984', BLACK, i - 1, 0, { on: b.surface(f, front) });
    });

    b.step('The one who fell asleep');
    let hole: Placed;
    b.assembly('asleep', 'The one who fell asleep', () => {
      const [x, z, h] = [8, 1, GRATE + 2];
      b.step('Belly');
      belly(x, z, h, true, [1, 5]);
      b.step('Face');
      const eyes = [3, 4].map((i) => put('87087', BLACK, x + i, z, h + 3));
      for (const i of [2, 5]) put('3040b', BLACK, x + i, z, h + 3);
      put('3004', BLACK, x + 3, z + 1, h + 3);
      put('3039', BLACK, x + 2, z + 2, h + 3, BACK); put('3040b', BLACK, x + 4, z + 2, h + 3, BACK);
      hole = put('3062b', BLACK, x + 5, z + 2, h + 3); put('6141', BLACK, x + 5, z + 3, h + 3); put('54200', BLACK, x + 5, z + 3, h + 4, BACK);
      b.step('Still glowing');
      for (const eye of eyes) b.put('98138p0c', WHITE, 0, 0, { on: b.surface(eye, front) });
      for (const i of [2, 3, 4]) put('3069b', EMBER, x + i, z + 1, h + 6, 1);
      for (const i of [1, 6]) put('2412b', BLACK, x + i, z + 1, h + 6, 1);
      put('2412b', BLACK, x + 3, z, h + 6); put('6141', EMBER, x + 5, z + 1, h + 6);
    });

    b.step('Ice cubes');
    for (const x of [3, 9]) for (const up of [0, 3]) put('3003', CLEAR, x, 6, GRATE + up);
    b.step('The one who has noticed');
    b.assembly('worried', 'The one who has noticed', () => {
      const [x, z, h] = [3, 5, GRATE + 8];
      b.step('Belly');
      belly(x, z, h, false, [1, 6]);
      b.step('Face');
      const eyes = [3, 4].map((i) => put('87087', BLACK, x + i, z, h + 3));
      for (const i of [2, 5]) put('3040b', BROWN, x + i, z, h + 3);
      put('3004', BROWN, x + 3, z + 1, h + 3); put('3010', BROWN, x + 2, z + 2, h + 3);
      for (const i of [2, 4]) put('3023b', BROWN, x + i, z + 3, h + 3);
      for (const i of [2, 3, 4, 5]) edge(x + i, z + 3, h + 3, BACK);
      b.step('Back');
      for (const eye of eyes) b.put('98138p07', WHITE, 0, 0, { on: b.surface(eye, front) });
      for (const k of [1, 2]) put('2431', BROWN, x + 2, z + k, h + 6);
      for (const i of [1, 6]) put('3069b', BLACK, x + i, z + 1, h + 6, 1);
      put('2412b', BLACK, x + 3, z, h + 6);
    });

    b.step('The umbrella');
    b.assembly('umbrella', 'The umbrella', () => {
      const feet = [0, 3, 6].map((up) => put('3062b', up ? BROWN : BLACK, 10, 5, GRATE + up));
      const pole = b.join('3957b', WHITE, isStudHole, feet[2]!, isStud);
      const hub = b.join('59900', RED, isBarHole, pole, (c) => c.kind === 'cylinder' && c.gender === 'male', { slide: 38 });
      const shade = b.join('44375b', WHITE, (c) => c.kind === 'cylinder' && c.gender === 'female' && c.position[0] === 0, hub, isStud, { slide: 4 });
      for (const i of [0, 1]) for (const k of [0, 1]) b.put('54200', RED, i, k, { on: b.surface(shade, isStud), turn: i ? RIGHT : LEFT });
    });

    b.step('A flag on a toothpick');
    b.assembly('flag', 'The flag', () => {
      const stick = b.join('30374', LIGHT, isBar, hole, isBarHole, { slide: 30 });
      let last = b.join('15712', BLACK, isClip, stick, isBar, { slide: 24, turn: 90 });
      last = b.join('3004', BLUE, nth(isStud, 0), last, isStudHole, { turn: 90 });
      for (const color of [YELLOW, RED]) last = b.join('3004', color, nth(isStud, 0), last, nth(isStudHole, 1));
    });
  },
} satisfies Design;
