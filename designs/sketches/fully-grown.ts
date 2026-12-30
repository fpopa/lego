import type { Design } from '../../src/design/design.ts';
import { course, PLATES, type Palette } from '../../src/design/courses.ts';
import type { Builder } from '../../src/design/builder.ts';
import { SKETCH_SETS } from '../more-sets.ts';
import { somebody } from './somebody.ts';

const C: Palette = { D: 320, c: 47, W: 15, g: [2, 10], L: 27, P: 5, M: 26, R: 4, G: 2 };
const ring = (c: string, w: number, d: number): string[] => Array.from({ length: d }, (_, z) => (z === 0 || z === d - 1 ? 'W' + c.repeat(w - 2) + 'W' : c + '.'.repeat(w - 2) + c));

export default {
  title: 'Fully Grown',
  description: 'The label said: up to thirty centimeters. The gardener is late for lunch. So is lunch.',
  sets: SKETCH_SETS,
  design(b: Builder) {
    b.step('Ground');
    course(b, 0, Array.from({ length: 14 }, () => 'g'.repeat(22)), C, { kinds: PLATES });
    b.step('The greenhouse');
    for (let i = 0; i < 2; i++) course(b, 1 + i * 3, ring('D', 14, 10).map((r) => r.replaceAll('W', 'D')), C, { x: 1, z: 2 });
    for (let i = 2; i < 7; i++) course(b, 1 + i * 3, ring('c', 14, 10), C, { x: 1, z: 2 });
    b.step('The roof');
    for (const x of [1, 3, 5, 11, 13]) for (let i = 0; i < 4; i++) {
      b.put('3039', 47, x, 2 + i, { level: 22 + i * 3 });
      b.put('3039', 47, x, 9 - i, { level: 22 + i * 3, turn: 2 });
    }
    b.step('The plant');
    for (let i = 0; i < 12; i++) b.put('3003', i % 3 === 1 ? 2 : 27, 8 + (i > 3 && i < 9 ? 1 : 0), 6, { level: 1 + i * 3 });
    course(b, 37, ['.LLLLLL.', 'LLLLLLLL', 'LLLLLLLL', '.LLLLLL.'], C, { x: 7, z: 5 });
    course(b, 40, ['.MMMMMM.', 'MMMMMMMM', 'MMMMMMMM', '.MMMMMM.'], { M: [5, 26, 29] }, { x: 7, z: 5 });
    for (const x of [9, 11, 13]) for (const z of [5, 8]) b.put('59900', 15, x, z, { level: 43 });
    for (let i = 0; i < 3; i++) course(b, 46 + i * 3, ['LLLLLLLL'.slice(i), 'LLLLLLLL'.slice(i), 'LLLLLLLL'.slice(i), 'LLLLLLLL'.slice(i)], C, { x: 7, z: 5 });
    for (const [x, z] of [[3, 4], [5, 8], [12, 4], [17, 5], [17, 9], [19, 7]] as const) b.put('2435', 2, x, z, { level: 1 });
    b.step('A visitor');
    somebody(b, 17, 1, 1, [1, 15], 1);
  },
} satisfies Design;
