import type { Design } from '../src/design/design.ts';
import { facing, isBar, isClip, isStud, nth, type Builder, type Pick } from '../src/design/builder.ts';
import type { Transform, Vec3 } from '../src/transform.ts';

const [BLACK, GREEN, RED, PINK, BRIGHT, YELLOW, WHITE, LIME, SACK, GUM, LIGHT, SHADE, NAVY, DARK, TONGUE, LEAF, TAN] = [0, 2, 4, 5, 10, 14, 15, 27, 28, 36, 71, 72, 272, 288, 320, 326, 19];
const front: Pick = facing(isStud, [0, 0, -1]);
/** Quarter turns of what slopes down to the right, to the back, to the left. */
const [RIGHT, BACK, LEFT] = [1, 2, 3];

/** How far the mouth is open, in degrees. The hinges click every 22.5. */
const OPEN = 45;
/** Where the hinges turn, in x and y. */
const AXIS = [170, -70] as const;

/** Where the head goes. It is built with its mouth shut, in the places of the build itself. */
export function headAt(open: number): Transform {
  const [c, s] = [Math.cos((open * Math.PI) / 180), Math.sin((open * Math.PI) / 180)];
  const [x, y] = AXIS;
  return { position: [x - c * x + s * y, y - s * x - c * y, 0], rotation: [c, -s, 0, s, c, 0, 0, 0, 1] };
}

type Put = (part: string, color: number, x: number, z: number, level: number, turn?: number) => ReturnType<Builder['put']>;
const putter = (b: Builder): Put => (part, color, x, z, level, turn = 0) => b.put(part, color, x, z, { level, turn });

function head(b: Builder): void {
  const put = putter(b);
  b.step('The roof of the mouth');
  put('3001', GREEN, 5, 0, 9, 1);
  put('3003', GREEN, 3, 1, 9);
  // Beside these studs the snout is narrow: there is room for the gold tooth when the mouth shuts.
  put('3039', GREEN, 4, 0, 12);
  put('3039', GREEN, 4, 2, 12, BACK);
  for (const z of [0, 2]) put('3004', DARK, 7, z, 9, 1);
  for (const z of [0, 2]) put('3003', GREEN, 6, z, 12);
  b.step('The snout');
  for (const x of [2, 3]) put('3004', BRIGHT, x, 1, 12, 1);
  put('3039', GREEN, 0, 1, 12, LEFT);
  put('3021', GREEN, 1, 1, 15);
  for (const x of [1, 2]) put('3004', BRIGHT, x, 1, 9, 1);
  // The square holes in the backs of these bricks are the nostrils.
  for (const z of [1, 2]) put('4070', GREEN, 0, z, 9, 1);
  b.step('One eye sleeps, one does not');
  const near = put('4070', GREEN, 6, 0, 15);
  const far = put('4070', GREEN, 6, 3, 15, BACK);
  put('3004', DARK, 6, 1, 15, 1);
  b.put('98138p0c', WHITE, 0, 0, { on: b.surface(near, front) });
  b.put('98138p07', WHITE, 0, 0, { on: b.surface(far, front) });
  put('2431', GREEN, 6, 0, 18, 1);
  b.step('Upper teeth');
  for (const z of [1, 2]) put('36841', WHITE, 0, z, 8, RIGHT);
  for (const [x, z] of [[2, 1], [5, 0]] as const) put('36841', WHITE, x, z, 8, BACK);
  for (const [x, z] of [[3, 2], [6, 3]] as const) put('36841', WHITE, x, z, 8);
  b.step('Its half of the hinges');
  for (const z of [0, 2]) put('60471', BLACK, 7, z, 8, 1);
}

// The crocodile lies along x with its snout at 0. The front is z = 0. Its body is four studs wide.
export default {
  title: 'The Gold Tooth',
  description: 'A burglar tiptoes into the mouth of a sleeping crocodile, for the one tooth of gold. From this side it does sleep.',
  sets: [{ set: '10698-1', count: 1 }, { set: '60455-1', count: 1 }, { set: '40904-1', count: 1 }],
  perStep: 6,
  design(b: Builder) {
    const put = putter(b);
    b.step('The lower jaw');
    put('3029', SHADE, 1, 0, 0);
    for (const z of [0, 2]) put('3001', LIME, 2, z, 1);
    put('3001', LIME, 6, 0, 1, 1);
    for (const z of [0, 3]) put('3005', LIME, 1, z, 1);
    put('3660b', LIME, 0, 1, 1, LEFT);
    put('1748', LEAF, 0, 1, 4, LEFT);
    b.step('The belly');
    put('3034', LIGHT, 13, 1, 0);
    put('3001', LIME, 8, 0, 1, 1);
    for (const z of [0, 2]) put('3001', LIME, 10, z, 1);
    for (const x of [14, 16]) for (const z of [0, 2]) put('3003', LIME, x, z, 1);
    b.step('Arms and legs');
    for (const x of [8, 16]) put('2456', BRIGHT, x, -1, 4, 1);
    for (const x of [8, 16]) for (const z of [-2, 4]) {
      put('3040b', GREEN, x, z, 1, z < 0 ? 0 : BACK);
      put('32607', GREEN, x, z < 0 ? -2 : 5, 0, z < 0 ? 3 : 2);
    }
    b.step('The flanks');
    for (const z of [0, 2]) put('3001', GREEN, 10, z, 4);
    put('3001', GREEN, 14, 0, 4, 1);
    b.step('The back');
    for (const z of [0, 2]) put('3001', DARK, 10, z, 7);
    for (const x of [14, 16]) put('3001', DARK, x, 0, 7, 1);
    for (const x of [8, 16]) for (const z of [-1, 4]) put('85984', GREEN, x, z, 7, z < 0 ? 0 : BACK);
    b.step('The tail');
    put('3002', LIME, 18, 1, 1);
    for (const z of [1, 2]) put('3004', DARK, 18, z, 4);
    put('3005', LIME, 21, 1, 1);
    put('3004', LIME, 21, 2, 1);
    for (const z of [1, 2]) put('3004', DARK, 20, z, 4);
    put('3710', TAN, 22, 2, 0);
    put('3004', LIME, 23, 2, 1);
    put('3004', DARK, 22, 2, 4);
    b.step('One row of scales, from the neck to the tail');
    for (const [x, level] of [[11, 10], [14, 10], [17, 10], [20, 7]] as const) put('85984', RED, x, 1, level, RIGHT);
    for (const [x, level] of [[23, 7], [24, 4], [25, 1]] as const) put('54200', RED, x, 2, level, RIGHT);
    b.step('Lower teeth, and one of gold');
    put('69729', TONGUE, 2, 1, 4);
    for (const x of [1, 6, 7]) put('59900', WHITE, x, 0, 4);
    for (const x of [1, 3, 5, 7]) put('59900', WHITE, x, 3, 4);
    for (const x of [2, 3, 5]) put('54200', GUM, x, 0, 4);
    for (const x of [2, 4, 6]) put('54200', PINK, x, 3, 4, BACK);
    for (const level of [4, 7]) put('3005', YELLOW, 4, 0, level);
    b.step('The hinges');
    for (const z of [0, 2]) put('92582', BLACK, 8, z, 7, 2);
    put('2431', GREEN, 9, 0, 8, 1);
    b.step('The burglar');
    b.assembly('burglar', 'The burglar', () => {
      b.step('Legs and shirt');
      const feet = b.put('73200b-f1', NAVY, 1, 1, { level: 4, turn: 1, yours: { part: '970c05' } });
      const above = (y: number) => ({ rotation: feet.rotation, position: [feet.position[0], feet.position[1] - y, feet.position[2]] as Vec3 });
      const torso = b.place('76382', WHITE, above(32), { yours: { part: '973c27h01pr0068', look: 'the black stripes of a prison shirt' } });
      b.step('A crowbar, and a sack for the gold');
      b.place('92590', SACK, above(32));
      // The strap of the sack lies under the head.
      b.place('3626cp72', YELLOW, above(58));
      b.place('2514', LIGHT, above(58));
      b.join('92585', BLACK, isBar, torso, nth(isClip, 0), { slide: 10 });
    });
    b.step('The head');
    b.assembly('head', 'The head', () => head(b), headAt(OPEN));
  },
} satisfies Design;
