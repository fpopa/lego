import type { Design } from '../src/design/design.ts';
import { facing, isBar, isBarHole, isClip, isStud, isStudHole, nth, type Builder, type Pick, type Surface } from '../src/design/builder.ts';
import type { Transform, Vec3 } from '../src/transform.ts';

const [BLACK, GREEN, RED, YELLOW, WHITE, TAN, BROWN, LIGHT, DARK, NOUGAT, CLEAR, DARK_BROWN, WOOD, SAND, BLUE, EGG, GOLD, DARK_GREEN] = [0, 2, 4, 14, 15, 19, 70, 71, 72, 84, 47, 308, 484, 28, 1, 326, 297, 288];
const [RIGHT, BACK, LEFT] = [1, 2, 3];
const front = facing(isStud, [0, 0, -1]);

/** An upright side that faces the front. Its cell 0, 0 has its lower left corner at x and y; `z` runs up. */
const upright = (x: number, y: number, z: number): Surface => ({ position: [x, y, z] as Vec3, rotation: [1, 0, 0, 0, 0, -1, 0, 1, 0] });

const isSide: Pick = (c, i) => isStud(c, i) && c.axis[2] < -0.99;
const fingers: Pick = (c) => c.kind === 'fingers';

/** Where half of the roof goes. It is built flat, with the eaves at x = 0, and turns on a bar. */
const SLOPE = 47.3;
const CLIP = [130, -6] as const;
function roofAt(side: 'left' | 'right', bar: readonly [number, number], z: number): Transform {
  const [c, s] = [Math.cos((SLOPE * Math.PI) / 180), Math.sin((SLOPE * Math.PI) / 180)];
  const way = side === 'left' ? 1 : -1;
  const rotation = [way * c, way * s, 0, -s, c, 0, 0, 0, way] as const;
  const [x, y] = CLIP;
  return { rotation, position: [bar[0] - rotation[0] * x - rotation[1] * y, bar[1] - rotation[3] * x - rotation[4] * y, z] };
}

/** The floor of the case, in plates above the table. */
const FLOOR = 16;

export default {
  title: 'The Stand-in',
  description: 'The cuckoo has gone travelling. A frog does the hours.',
  sets: [{ set: '31010-1', count: 1 }, { set: '40904-1', count: 1 }],
  perStep: 6,
  design(b: Builder) {
    const put = (part: string, color: number, x: number, z: number, level: number, turn = 0) => b.put(part, color, x, z, { level, turn });
    b.step('The foot');
    for (const [x, z, t] of [[0, -2, 3], [4, -2, 0], [4, 2, 1], [0, 2, 2]] as const) put('30503', TAN, x, z, 0, t);
    put('3020', BROWN, 2, 1, 1);
    b.step('A plinth');
    for (const x of [2, 4]) put('3069b', LIGHT, x, -2, 1);
    put('6636', LIGHT, 1, -1, 1);
    for (const x of [2, 4]) put('3069b', LIGHT, x, 0, 1);
    for (const x of [1, 6]) put('54200', BROWN, x, 0, 1);
    for (const x of [0, 6]) put('3039', BROWN, x, 3, 1, BACK);
    b.step('Two posts');
    for (const x of [0, 6]) for (const [i, level] of [1, 4, 7, 10, 13].entries()) {
      if (x === 6 ? i > 2 : i === 4) for (const z of [1, 2]) put('3004', BROWN, x, z, level);
      else put('3003', BROWN, x, 1, level);
    }
    b.step('The floor');
    for (const x of [0, 4]) put('3031', TAN, x, 0, FLOOR);
    b.step('The case');
    const C = FLOOR + 1;
    const holders = [0, 5].flatMap((row) => [1, 5].map((x) => ({ x, level: C + 3 * row })));
    for (const { x, level } of holders) put('11211', RED, x, 0, level);
    put('3004', WHITE, 3, 0, C);
    put('3009', WHITE, 1, 0, C + 3);
    for (const x of [1, 5]) put('3004', WHITE, x, 0, C + 6);
    const shelf = put('11211', RED, 3, 0, C + 6, BACK);
    b.put('3068bp31', TAN, 0, -1, { on: b.surface(shelf, nth(isSide, 0)) });
    put('3009', WHITE, 1, 0, C + 9);
    for (const x of [1, 3, 5]) put('3004', WHITE, x, 0, C + 12);
    put('3004', WHITE, 3, 0, C + 15);
    for (const x of [1, 6]) for (let i = 0; i < 6; i++) put('3004', BROWN, x, 2, C + 3 * i, 1);
    for (const x of [0, 7]) put('60596', WOOD, x, 0, C, x === 0 ? LEFT : RIGHT);
    put('60596', WOOD, 2, 3, C);
    b.step('What the cuckoo left behind');
    put('64644', GOLD, 2, 2, C);
    put('24866', GREEN, 4, 2, C);
    put('32474', EGG, 4, 2, C + 1);
    b.step('The ceiling');
    const T = C + 18;
    for (const x of [0, 4]) for (const z of [0, 2]) put('3020', BROWN, x, z, T);
    b.step('The board of the dial');
    const D = upright(0, -(FLOOR - 1) * 8, 0);
    const on = (part: string, color: number, x: number, z: number, level: number, turn = 0) => b.put(part, color, x, z, { on: D, level, turn });
    for (const x of [0, 4]) for (const z of [0, 4]) on('3031', BROWN, x, z, 0);
    b.step('The hours');
    for (const level of [1, 2]) on('3022', BLUE, 3, 3, level);
    for (const [x, z, t] of [[3, 0, 0], [3, 7, 0], [0, 3, 1], [7, 3, 1]] as const) on('3069b', LIGHT, x, z, 1, t);
    const hours = [[2, 7], [5, 7], [7, 2], [7, 5], [5, 0], [2, 0], [0, 2], [0, 5]] as const;
    for (const [x, z] of hours) on(x === 5 && z === 7 ? '98138p0a' : '98138', x === 5 && z === 7 ? NOUGAT : LIGHT, x, z, 1);
    for (const x of [1, 6]) for (const z of [1, 6]) on('3070b', BROWN, x, z, 1);
    for (const [x, z, t] of [[1, 7, 0], [6, 7, 0], [1, 0, 2], [6, 0, 2], [0, 1, 3], [0, 6, 3], [7, 1, 1], [7, 6, 1], [0, 7, 0], [7, 7, 0], [0, 0, 2], [7, 0, 2]] as const) on('54200', BROWN, x, z, 1, t + 2);
    for (const [x, z] of [[1, 2], [2, 1], [1, 5], [2, 6], [5, 1], [6, 2], [5, 6], [6, 5]] as const) on('3070b', DARK, x, z, 1);
    b.step('The dial');
    on('44375b', WHITE, 3, 3, 3);
    b.step('The hands');
    const pivot = on('18674', WHITE, 3, 3, 4);
    const hand = (part: string, color: number, hole: number, to: ReturnType<typeof put>, theirs: number, turn: number) => b.join(part, color, nth(isStudHole, hole), to, nth(isStud, theirs), { turn });
    // Five to one.
    const hour = hand('49668', BROWN, 0, pivot, 0, 207.5);
    const minute = hand('3023b', BROWN, 0, hour, 0, 122.5);
    b.join('49668', BROWN, isStudHole, minute, nth(isStud, 1), { turn: 270 });
    b.join('6141', YELLOW, isStudHole, minute, nth(isStud, 0));
    b.step('A balcony');
    const A = T + 1;
    for (const x of [1, 3, 5]) put('3020', BROWN, x, -2, A, 1);
    for (const x of [0, 7]) for (const z of [0, 2]) put('3023b', BROWN, x, z, A, 1);
    put('3795', DARK_BROWN, 1, 2, A);
    b.step('The gable');
    for (const z of [0, 2]) {
      put('3039', RED, 0, z, A + 1, LEFT); put('3039', RED, 6, z, A + 1, RIGHT);
      put('3039', RED, 1, z, A + 4, LEFT); put('3039', RED, 5, z, A + 4, RIGHT);
    }
    for (const x of [2, 5]) put('3004', WHITE, x, 0, A + 1, 1);
    for (const level of [A + 1, A + 4]) put('3003', RED, 3, 1, level);
    for (const x of [2, 5]) put('3005', WHITE, x, 2, A + 1);
    put('3010', WHITE, 2, 3, A + 1);
    put('3004', WHITE, 3, 3, A + 4);
    b.step('The ridge and its hinges');
    put('3795', DARK_BROWN, 3, 0, A + 7, 1);
    put('48336', BLACK, 3, 4, A + 6, LEFT); put('48336', BLACK, 4, 4, A + 6, RIGHT);
    put('3795', DARK_BROWN, 3, -1, A + 8, 1);
    for (let z = -1; z < 5; z++) put('3069b', LIGHT, 3, z, A + 9);
    b.step('The roof');
    for (const side of ['left', 'right'] as const) {
      b.assembly(side, side === 'left' ? 'Half of the roof' : 'The other half', () => {
        b.step('A clip under the roof');
        const z = side === 'left' ? 5 : 0;
        put('63868', BLACK, 4, z, 0);
        put('3023b', BROWN, 4, z, 1);
        put('3036', SAND, 0, 0, 2);
      }, roofAt(side, [side === 'left' ? 50 : 110, -(A + 7) * 8 + 2], side === 'left' ? -20 : 100));
    }
    b.step('The frog');
    put('4032a', DARK_GREEN, 3, -2, A + 1);
    put('33320', GREEN, 3, -2, A + 2);
    b.step('Two weights');
    for (const x of [2, 5]) {
      b.assembly(`weight-${x}`, 'A weight', () => {
        b.step('A weight on its rod');
        put('59900', RED, x, 1, FLOOR - 3);
        const rod = b.place('30374', LIGHT, { position: [x * 20 + 10, -FLOOR * 8 + 2, 30], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] });
        b.join('59900', RED, isBarHole, rod, isBar, { slide: 24, flip: true });
      });
    }
    b.step('The pendulum');
    put('3005', BROWN, 3, 1, FLOOR - 3);
    const pin = put('32828', RED, 3, 1, FLOOR - 4, 3);
    const arm = b.join('59230', TAN, nth(isClip, 1), pin, isBar, { turn: 90 });
    const eye = b.join('26047', BROWN, isBar, arm, nth(isClip, 0), { turn: 180 });
    const boss = b.join('6141', YELLOW, isStudHole, eye, isStud);
    b.put('4150p02', YELLOW, 0, 0, { on: b.surface(boss, isStud) });
    b.step('A window on each side, and the door');
    const frame = b.pieces.filter((p) => p.part === '60596');
    for (const f of frame.slice(0, 2)) b.join('57895', CLEAR, fingers, f, fingers);
    b.join('60616b', CLEAR, fingers, frame[2]!, fingers);
  },
} satisfies Design;
