import type { Design } from '../src/design/design.ts';
import { facing, isStud, isStudHole, nth, type Builder } from '../src/design/builder.ts';

const [RED, WHITE, TAN, AZURE, LIGHT, DARK, CRUST, CRUMB, BLACK, BLUE, DARK_AZURE, YELLOW, ORANGE, DARK_ORANGE] = [4, 15, 19, 322, 71, 72, 84, 226, 0, 1, 321, 14, 25, 484];
const [RIGHT, LEFT] = [1, 3];
const front = facing(isStud, [0, 0, -1]);

/** The slots are one stud deep, at these places from front to back. */
const [NEAR, FAR] = [1, 4];

export default {
  title: 'Five More Minutes',
  description: 'A toaster in the morning. One slice is wide awake. The other is not.',
  sets: [{ set: '10698-1', count: 1 }],
  perStep: 5,
  design(b: Builder) {
    const put = (part: string, color: number, x: number, z: number, level: number, turn = 0) => b.put(part, color, x, z, { level, turn });

    b.step('Four feet');
    for (const [x, z, t] of [[0, 0, 3], [8, 0, 0], [8, 4, 1], [0, 4, 2]] as const) put('3676', DARK, x, z, 0, t);
    b.step('The bottom');
    for (const x of [0, 9]) put('3666', AZURE, x, 0, 3, 1);
    for (const z of [0, 5]) put('3460', AZURE, 1, z, 3);
    for (const z of [1, 3]) put('3034', LIGHT, 1, z, 3);

    /** A row of the azure wall: two ends of 2 x 6, and the long sides between them. */
    const row = (level: number, flip: boolean) => {
      for (const x of [0, 8]) {
        put('3001', AZURE, x, flip ? 2 : 0, level, 1);
        put('3003', AZURE, x, flip ? 0 : 4, level);
      }
      for (const z of [0, 5]) {
        put('3010', AZURE, flip ? 2 : 4, z, level);
        put('3004', AZURE, flip ? 6 : 2, z, level);
      }
      put('3001', BLUE, flip ? 4 : 2, 2, level);
      put('3003', BLUE, flip ? 2 : 6, 2, level);
    };
    b.step('The first row');
    row(4, false);
    b.step('A block to stand on');
    for (const level of [4, 7]) put('3009', RED, 2, FAR, level);
    put('3010', ORANGE, 2, FAR, 10); put('3004', ORANGE, 6, FAR, 10);
    put('3710', BLUE, 2, NEAR, 4); put('3023b', ORANGE, 6, NEAR, 4);
    b.step('A band of chrome');
    put('3010', LIGHT, 0, 0, 7); put('3010', LIGHT, 4, 0, 7);
    const knob = put('47905', BLACK, 8, 0, 7);
    put('3005', LIGHT, 9, 0, 7);
    put('3010', LIGHT, 0, 5, 7); put('3004', LIGHT, 4, 5, 7); put('3010', LIGHT, 6, 5, 7);
    put('3001', LIGHT, 0, 1, 7, 1);
    for (const z of [1, 4]) put('3005', LIGHT, 9, z, 7);
    const pins = [2, 3].map((z) => put('47905', BLACK, 9, z, 7, 1));
    put('3003', BLUE, 2, 2, 7); put('3001', BLUE, 4, 2, 7);
    b.step('The last row');
    row(10, true);

    b.step('Round shoulders');
    for (const [x, z, t] of [[0, 0, 3], [8, 0, 0], [8, 4, 1], [0, 4, 2]] as const) put('3045', AZURE, x, z, 13, t);
    for (const z of [2, 3]) { put('3040b', AZURE, 0, z, 13, LEFT); put('3040b', AZURE, 8, z, 13, RIGHT); }
    b.step('The rim');
    for (const x of [2, 4, 6]) put('3069b', WHITE, x, 0, 13);
    put('87079', LIGHT, 3, 2, 13);
    for (const x of [2, 7]) put('3023b', DARK_AZURE, x, 2, 13, 1);
    put('2431', LIGHT, 3, 5, 13);
    put('54200', AZURE, 2, 5, 13, RIGHT); put('54200', AZURE, 7, 5, 13, LEFT);
    for (const x of [1, 8]) { put('3023b', DARK_AZURE, x, 2, 16, 1); put('93273', AZURE, x, 1, 16); }

    b.step('The lever and the knob');
    b.put('85984', RED, 0, 0, { on: b.surface(pins[0]!, front) });
    b.join('14769', DARK, isStudHole, knob, front);

    /** A slice of bread: there are eight bricks for a thin crust, and they go where it shows. */
    const slice = (z: number, base: number, awake: boolean) => {
      b.step('A slice of bread');
      put('3009', DARK_ORANGE, 2, z, base);
      for (const level of [base + 3, base + 6]) {
        if (awake) {
          put('3005', CRUST, 2, z, level); put('3010', CRUMB, 3, z, level); put('3005', CRUST, 7, z, level);
        } else {
          put('3004', CRUST, 2, z, level); put('3004', CRUMB, 4, z, level); put('3004', CRUST, 6, z, level);
        }
      }
      put('3005', CRUST, 2, z, base + 9); put('3005', CRUST, 7, z, base + 9);
      const face = put('30414', TAN, 3, z, base + 9);
      for (const eye of [0, 3]) b.put(awake ? '98138p07' : '98138p0c', WHITE, 0, 0, { on: b.surface(face, nth(front, eye)) });
      put('3040b', TAN, 2, z, base + 12, LEFT); put('3040b', TAN, 6, z, base + 12, RIGHT);
      put('3004', TAN, 4, z, base + 12); put('3023b', TAN, 4, z, base + 15);
      put('93273', YELLOW, 3, z, base + 15, 1);
    };
    b.step('Good morning');
    b.assembly('awake', 'The one that is awake', () => slice(FAR, 13, true));
    b.step('Five more minutes');
    b.assembly('asleep', 'The one that is asleep', () => slice(NEAR, 5, false));
  },
} satisfies Design;
