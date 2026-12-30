import type { Design } from '../../src/design/design.ts';
import type { Builder } from '../../src/design/builder.ts';
import { course } from '../../src/design/courses.ts';
const [WHITE, RED, BROWN, TB, AZ, DAZ, CLEAR] = [15, 4, 70, 43, 322, 321, 47];
export default {
  title: 'Sketch: A Storm in a Teacup',
  description: 'A ship in trouble, in a cup of tea.',
  sets: [{ set: '11045-1', count: 1 }, { set: '11040-1', count: 1 }, { set: '40904-1', count: 1 }, { set: '11198-1', count: 1 }],
  design(b: Builder) {
    b.step('all');
    b.put('22888', WHITE, 0, 4, { level: 0 }); b.put('22888', WHITE, 0, 0, { level: 0, turn: 2 });
    course(b, 1, ['.WWWW.', 'WWWWWW', 'WWWWWW', 'WWWWWW', 'WWWWWW', '.WWWW.'], { W: WHITE }, { x: 1, z: 1 });
    for (const l of [4, 7, 10]) course(b, l, ['..WWWW..', '.WW..WW.', 'WW....WW', 'W......W', 'W......W', 'WW....WW', '.WW..WW.', '..WWWW..'], { W: l === 7 ? DAZ : WHITE });

    course(b, 13, ['..BBBB..', '.BBBBBB.', '.BBBBBB.', '.BBBBBB.', '.BBBBBB.', '..BBBB..'].map((r) => r), { B: TB }, { x: 0, z: 1 });
    b.put('3010', BROWN, 2, 3, { level: 16 }); b.put('3665b', BROWN, 6, 3, { level: 16, turn: 3 }); b.put('3010', RED, 2, 3, { level: 19 }); b.put('4460b', WHITE, 3, 3, { level: 22, turn: 1 });
    b.place('30374', BROWN, { position: [80, -26 * 8, 70], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] });
    for (const [x, z] of [[1, 1], [5, 5], [5, 1]] as const) b.put('3039', TB, x, z, { level: 16, turn: 1 });
    b.put('3009', WHITE, 8, 3, { level: 7 }); b.put('3004', WHITE, 10, 3, { level: 4, turn: 1 });
  },
} satisfies Design;
