// Well Done as it was first, kept for the record. `steak.ts` replaced it, with a steak and mushrooms on the same grill: `docs/steak.md`.
import type { Design } from '../src/design/design.ts';
import { facing, isBar, isBarHole, isClip, isStud, isStudHole, nth, type Builder, type Pick, type Placed } from '../src/design/builder.ts';

const [BLACK, BLUE, RED, YELLOW, WHITE, BROWN, LIGHT, DARK, SILVER, CLEAR, GLOW, EMBER, ORANGE, CHAR] = [0, 1, 4, 14, 15, 70, 71, 72, 179, 47, 57, 36, 25, 308];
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
  sets: ['10698-1', '11036-1', '31010-1', '40904-1', '60304-1', '60447-1', '10713-1'].map((set) => ({ set, count: 1 })),
  perStep: 6,
  design(b: Builder) {
    const put = (part: string, color: number, x: number, z: number, level: number, turn = 0) => b.put(part, color, x, z, { level, turn });

    const sockets: Placed[] = [];
    b.step('The grill');
    b.assembly('grill', 'The grill', () => {
      b.step('The bottom of the grill');
      const ember = (x: number) => put('3710', RED, x, 3, 7, 1);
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
      b.step('A shelf for the mustard');
      put('3020', BROWN, -3, 3, 5);
      b.step('Embers');
      for (const x of GAPS) {
        for (const z of [3, 4]) put('6141', (x + z) % 3 ? EMBER : GLOW, x, z, 8);
        sockets.push(put('3062b', BLACK, x, 6, 8));
        for (const z of [1, 7]) put('6141', GLOW, x, z, 10);
      }
      b.step('The grate');
      for (const x of BARS) put('3034', LIGHT, x, 0, 10, 1);
      for (const x of BARS) for (const i of [0, 1]) {
        put('2412b', SILVER, x + i, 0, GRATE, 1);
        if (x === 6) put('2412b', SILVER, x + i, 2, GRATE, 1);
        if (x + i !== 10) {
          if (x === 9) continue; // here stands the umbrella
          if (x === 3) put('3069b', LIGHT, x + i, 4, GRATE, 1);
          else put('2412b', SILVER, x + i, 4, GRATE, 1);
        }
        if (x !== 3 && x !== 9) put('2412b', SILVER, x + i, 6, GRATE, 1);
      }
    });
    b.step('It is getting warm');
    for (const socket of sockets) b.join('6126b', GLOW, isPin, socket, isBarHole, { flip: true, turn: 90 });

    b.step('Mustard');
    b.assembly('mustard', 'The mustard', () => {
      b.step('A bottle with a red tip');
      put('3003', YELLOW, -3, 3, 6); put('3003', YELLOW, -3, 3, 9); put('3022', YELLOW, -3, 3, 12);
      put('18674', WHITE, -3, 3, 13);
      b.put('59900', RED, -2.5, 3.5, { level: 14 });
    });
    put('3069b', LIGHT, -1, 3, 6, 1);

    /**
     * A brown one is 8 long and 4 deep, and slopes away on every side, above and below: `h` is where its belly is.
     * The plate under it holds it together, and the two strips below are the marks of the grate.
     */
    const belly = (x: number, z: number, h: number, marks: number[], hidden: boolean) => {
      put('3795', BROWN, x + 1, z + 1, h - 1);
      for (const i of [2, 4]) put('3660b', BROWN, x + i, z, h);
      for (const k of hidden ? [1] : [1, 2]) { put('3665b', CHAR, x, z + k, h, LEFT); put('3665b', CHAR, x + 6, z + k, h, RIGHT); }
      if (hidden) for (const i of [1, 6]) put('3005', BROWN, x + i, z + 2, h);
      for (const up of [0, 1]) for (const i of [2, 4]) put('3023b', BROWN, x + i, z + 2, h + up);
      put('3020', BROWN, x + 2, z + 2, h + 2);
      for (const i of marks) put('3023b', BLACK, x + i, z + 1, h - 2, 1);
    };
    /** The ends, and as many long slopes side by side as make the back. They leave one row of studs on top. */
    const back = (x: number, z: number, h: number, slopes: number) => {
      put('3039', BROWN, x, z + 1, h + 3, LEFT); put('3039', BROWN, x + 6, z + 1, h + 3, RIGHT);
      for (let i = 2; i < 2 + slopes; i++) put('4286', BROWN, x + i, z + 1, h + 3, BACK);
      for (const i of [1, 6]) put('3069b', DARK, x + i, z + 1, h + 6, 1);
    };

    b.step('The one with the mustard');
    b.assembly('cool', 'The one with the mustard', () => {
      const [x, z, h] = [-1, 1, GRATE + 2];
      b.step('Belly');
      belly(x, z, h, [1, 5], true);
      b.step('Face');
      const face = [4, 5].map((i) => put('87087', BLACK, x + i, z, h + 3));
      put('3023b', BROWN, x + 2, z, h + 3);
      back(x, z, h, 3);
      put('3005', BROWN, x + 5, z + 1, h + 3); put('3040b', BROWN, x + 5, z + 2, h + 3, BACK);
      b.step('Mustard, and sunglasses');
      put('85984', YELLOW, x + 2, z, h + 4);
      put('3069b', YELLOW, x + 2, z + 1, h + 6); put('1748', YELLOW, x + 4, z + 1, h + 6); put('3070b', DARK, x + 5, z + 2, h + 6);
      for (const i of [4, 5]) put('3070b', BROWN, x + i, z, h + 6);
      for (const f of face) b.put('54200', BLACK, 0, 0, { on: b.surface(f, front) });
    });

    b.step('The one who fell asleep');
    let hole: Placed;
    b.assembly('asleep', 'The one who fell asleep', () => {
      const [x, z, h] = [8, 1, GRATE + 2];
      b.step('Belly');
      put('3795', CHAR, x + 1, z + 1, h - 1);
      for (const k of [1, 2]) { put('3665b', CHAR, x, z + k, h, LEFT); put('3665b', CHAR, x + 6, z + k, h, RIGHT); }
      for (const i of [2, 4]) put('3660b', ORANGE, x + i, z, h);
      for (const i of [2, 4]) put('3004', BLACK, x + i, z + 2, h);
      for (const i of [1, 5]) put('3023b', BLACK, x + i, z + 1, h - 2, 1);
      put('3039', BLACK, x, z + 1, h + 3, LEFT); put('3039', BLACK, x + 6, z + 1, h + 3, RIGHT);
      b.step('Face');
      const eyes = [3, 4].map((i) => put('87087', BLACK, x + i, z, h + 3));
      for (const i of [2, 5]) put('3040b', BLACK, x + i, z, h + 3);
      put('3005', BLACK, x + 3, z + 1, h + 3); hole = put('3062b', BLACK, x + 4, z + 1, h + 3);
      for (const i of [2, 4]) put('3039', BLACK, x + i, z + 2, h + 3, BACK);
      b.step('Still glowing');
      for (const eye of eyes) b.put('98138p0c', WHITE, 0, 0, { on: b.surface(eye, front) });
      for (const i of [1, 2, 3, 5, 6]) put('3069b', EMBER, x + i, z + 1, h + 6, 1);
      put('6141', EMBER, x + 4, z + 2, h + 6); put('3069b', EMBER, x + 3, z, h + 6);
    });

    b.step('Ice cubes');
    for (const x of [3, 9]) for (const up of [0, 3]) put('3003', CLEAR, x, 6, GRATE + up);
    b.step('The one who has noticed');
    b.assembly('worried', 'The one who has noticed', () => {
      const [x, z, h] = [3, 5, GRATE + 8];
      b.step('Belly');
      belly(x, z, h, [1, 6], false);
      b.step('Face');
      const eyes = [3, 4].map((i) => put('87087', BLACK, x + i, z, h + 3));
      for (const i of [2, 5]) put('54200', BROWN, x + i, z, h + 3);
      b.step('Back');
      for (const eye of eyes) b.put('98138p07', WHITE, 0, 0, { on: b.surface(eye, front) });
      back(x, z, h, 4);
      for (const i of [2, 5]) put('3070b', BROWN, x + i, z + 1, h + 6);
      put('3069b', BLACK, x + 3, z + 1, h + 6);
      put('3069b', BLACK, x + 3, z, h + 6);
    });

    b.step('The umbrella');
    b.assembly('umbrella', 'The umbrella', () => {
      b.step('The pole');
      put('3004', BLACK, 9, 5, GRATE);
      const feet = [3, 6].map((up) => put('3062b', BROWN, 10, 5, GRATE + up));
      const pole = b.join('3957b', WHITE, isStudHole, feet[1]!, isStud);
      b.step('The shade');
      const hub = b.join('59900', RED, isBarHole, pole, (c) => c.kind === 'cylinder' && c.gender === 'male', { slide: 38 });
      const shade = b.join('44375b', WHITE, (c) => c.kind === 'cylinder' && c.gender === 'female' && c.position[0] === 0, hub, isStud, { slide: 4 });
      for (const i of [0, 1]) for (const k of [0, 1]) b.put('54200', RED, i, k, { on: b.surface(shade, isStud), turn: i ? RIGHT : LEFT });
    });

    b.step('A flag on a toothpick');
    b.assembly('flag', 'The flag', () => {
      b.step('Two clips on a stick');
      const stick = b.join('30374', LIGHT, isBar, hole, isBarHole, { slide: 30 });
      const clips = [14, 34].map((slide) => b.join('15712', BLACK, isClip, stick, isBar, { slide, turn: 90 }));
      b.step('Blue, yellow and red');
      const blue = b.join('3004', BLUE, nth(isStud, 0), clips[0]!, isStudHole, { turn: 90 });
      const yellow = [0, 1].map((i) => b.join('3005', YELLOW, isStud, blue, nth(isStudHole, i)));
      b.join('3004', RED, nth(isStud, 0), yellow[0]!, isStudHole, { turn: 270 });
    });
  },
} satisfies Design;
