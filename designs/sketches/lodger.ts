import type { Design } from '../../src/design/design.ts';
import { course, PLATES, type Palette } from '../../src/design/courses.ts';
import type { Builder } from '../../src/design/builder.ts';
import { SKETCH_SETS } from '../more-sets.ts';
import { somebody } from './somebody.ts';

const C: Palette = { O: 191, B: 70, P: 5, W: 15, A: 321, T: 84, K: 0, g: [2, 71, 72, 14, 0], w: [15, 71, 70, 2, 14, 0], n: [27, 326, 10], G: 72 };
const [WIDE, DEEP] = [14, 8];

/** A floor's back and side walls, with a window in each side; open in front. */
function walls(b: Builder, from: number, courses: number, color: string): void {
  for (let i = 0; i < courses; i++) {
    const open = i > 0 && i < 4;
    const rows = Array.from({ length: DEEP }, (_, z) => {
      if (z === DEEP - 1) return color.repeat(WIDE);
      const side = open && z > 2 && z < 5 ? '.' : color;
      return side + '.'.repeat(WIDE - 2) + side;
    });
    course(b, from + i * 3, rows, C);
  }
}
const slab = (hole: readonly [number, number, number, number]): string[] => Array.from({ length: DEEP }, (_, z) =>
  Array.from({ length: WIDE }, (_, x) => (x >= hole[0] && x < hole[1] && z >= hole[2] && z < hole[3] ? '.' : 'w')).join(''));

export default {
  title: 'The Lodger',
  description: 'He asked for one room. He lives on every floor.',
  sets: SKETCH_SETS,
  design(b: Builder) {
    b.step('Ground');
    course(b, 0, Array.from({ length: 10 }, () => 'g'.repeat(20)), C, { kinds: PLATES, z: -1 });
    b.step('The giraffe');
    for (const x of [4, 10]) for (const z of [2, 5]) for (let i = 0; i < 4; i++) b.put('3005', i === 0 ? 70 : 191, x, z, { level: 1 + i * 3 });
    course(b, 13, ['OBBOOBBO', 'OOOOOOOO', 'OOOOOOOO', 'OBBOOBBO'], C, { x: 4, z: 2 });
    course(b, 16, ['OOBBOOOO', 'OOOOOOOO', 'OOOOOOOO', 'OOBBOOOO'], C, { x: 4, z: 2 });
    for (let i = 0; i < 13; i++) course(b, 19 + i * 3, i % 3 === 1 ? ['BO', 'BO'] : i % 3 === 2 ? ['OB', 'OB'] : ['OO', 'OO'], C, { x: 10, z: 3 });
    b.put('3001', 191, 10, 3, { level: 58 });
    b.put('3001', 191, 10, 3, { level: 61 });
    b.put('3039', 191, 14, 3, { level: 58, turn: 1 });
    for (const z of [3, 4]) b.put('3062b', 70, 10, z, { level: 64 });
    b.step('The house');
    walls(b, 1, 6, 'P');
    course(b, 19, slab([10, 12, 3, 5]), C, { kinds: PLATES });
    walls(b, 20, 5, 'A');
    course(b, 35, slab([10, 12, 3, 5]), C, { kinds: PLATES });
    walls(b, 36, 3, 'T');
    b.step('The roof');
    for (let i = 0; i < 3; i++) for (const x of [0, 4]) b.put('3037', 14, x, 5 - i, { level: 45 + i * 3, turn: 2 });
    b.step('Who lives there');
    somebody(b, 4, 2, 36, [272, 4], 0);
    somebody(b, 6, 3, 20, [1, 15], 0);
    b.put('3037', 26, 2, 3, { level: 20, turn: 2 });
    b.put('2435', 2, 16, 2, { level: 1 });
    somebody(b, 1, 1, 1, [0, 1], 0);
  },
} satisfies Design;
