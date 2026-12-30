import type { Design } from '../../src/design/design.ts';
import { course, PLATES, type Palette } from '../../src/design/courses.ts';
import type { Builder } from '../../src/design/builder.ts';
import { SKETCH_SETS } from '../more-sets.ts';

const C: Palette = { B: 70, W: 15, P: 5, L: 27, O: 191, A: 321, g: [2, 71, 72, 14, 0], T: 84, K: 0, G: 2 };

export default {
  title: 'Afraid of the Dark',
  description: 'There are monsters under the bed. They have left a light on, because of what is up there.',
  sets: SKETCH_SETS,
  design(b: Builder) {
    b.step('The floor');
    course(b, 0, Array.from({ length: 14 }, () => 'g'.repeat(24)), C, { kinds: PLATES });
    b.step('Bed posts');
    for (const x of [1, 21]) for (const z of [2, 10]) for (let i = 0; i < 6; i++) b.put('3003', 70, x, z, { level: 1 + i * 3 });
    b.step('The mattress and the quilt');
    course(b, 19, Array.from({ length: 10 }, () => 'g'.repeat(22)), C, { kinds: PLATES, x: 1, z: 2 });
    course(b, 20, Array.from({ length: 10 }, () => 'W'.repeat(20)), { W: [15, 71, 84, 5] }, { x: 2, z: 2 });
    course(b, 23, Array.from({ length: 10 }, (_, z) => Array.from({ length: 14 }, (_, x) => ['PP', 'LL', 'OO', 'AA'][((x >> 1) + (z >> 1)) % 4]![0]).join('')), C, { x: 8, z: 2 });
    b.step('Head and foot');
    for (let i = 0; i < 6; i++) course(b, 20 + i * 3, Array.from({ length: 10 }, () => 'B'), { B: [70, 84] }, { x: 1, z: 2 });
    b.step('The child');
    for (const z of [5, 7]) b.put('3003', 15, 3, z, { level: 23 });
    b.place('3626cp8b', 14, { position: [120, -200, 150], rotation: [0, 0, -1, 1, 0, 0, 0, -1, 0] });
    b.step('The monsters');
    const monster = (x: number, z: number, w: number, tall: number, color: string, eyes: number): void => {
      for (let i = 0; i < tall; i++) course(b, 1 + i * 3, [color.repeat(w), color.repeat(w)], C, { x, z });
      for (let e = 0; e < eyes; e++) b.place('98138p07', 15, { position: [(x + 1 + e * 1.5) * 20, -(1 + tall * 3) * 8 + 14, z * 20 - 8], rotation: [1, 0, 0, 0, 0, -1, 0, 1, 0] });
      for (const at of [x, x + w - 1]) b.put('59900', 4, at, z, { level: 1 + tall * 3 });
    };
    monster(5, 4, 4, 4, 'L', 2);
    monster(11, 5, 3, 3, 'P', 1);
    monster(15, 4, 4, 5, 'A', 3);
    b.step('Their lamp');
    b.put('3003', 70, 13, 2, { level: 1 });
    b.put('3941', 46, 13, 2, { level: 4 });
    b.put('4286', 70, 11, 2, { level: 1 });
  },
} satisfies Design;
