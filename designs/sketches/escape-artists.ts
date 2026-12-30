import type { Design } from '../../src/design/design.ts';
import { course, PLATES, type Palette } from '../../src/design/courses.ts';
import type { Builder } from '../../src/design/builder.ts';
import { SKETCH_SETS } from '../more-sets.ts';
import { somebody } from './somebody.ts';

const C: Palette = { P: 5, A: 321, c: 47, W: 15, Y: 14, g: [2, 71, 72, 14, 0], K: 0, L: 27, O: 191, R: 4 };
const ring = (c: string, n = 12): string[] => Array.from({ length: n }, (_, z) => (z === 0 || z === n - 1 ? c.repeat(n) : c + '.'.repeat(n - 2) + c));

export default {
  title: 'Escape Artists',
  description: 'Nobody ever wins at the claw machine. The toys have found another way out.',
  sets: SKETCH_SETS,
  design(b: Builder) {
    b.step('The cabinet');
    course(b, 0, Array.from({ length: 12 }, () => 'g'.repeat(12)), C, { kinds: PLATES });
    for (let i = 0; i < 6; i++) course(b, 1 + i * 3, ring(i % 3 === 2 ? 'A' : 'P'), C);
    course(b, 19, Array.from({ length: 12 }, () => 'g'.repeat(12)), C, { kinds: PLATES });
    b.step('Glass');
    for (let i = 0; i < 7; i++) course(b, 20 + i * 3, Array.from({ length: 12 }, (_, z) => (z === 0 || z === 11 ? 'P' + 'c'.repeat(10) + 'P' : 'c' + '.'.repeat(10) + 'c')), { ...C, c: 47 });
    course(b, 41, Array.from({ length: 12 }, () => 'P'.repeat(12)), C);
    course(b, 44, ['YYYYYYYYYYYY', 'YYYYYYYYYYYY'], C);
    b.step('Toys');
    for (const [x, z, c] of [[1, 3, 'L'], [3, 2, 'O'], [7, 2, 'A'], [9, 4, 'R'], [5, 6, 'L'], [2, 7, 'R'], [8, 8, 'O']] as const) course(b, 20, [c.repeat(2), c.repeat(2)], C, { x, z });
    for (const [x, z, c] of [[3, 2, 'L'], [7, 2, 'R']] as const) course(b, 23, [c.repeat(2), c.repeat(2)], C, { x, z });
    b.step('The claw');
    for (let i = 0; i < 4; i++) b.put('3062b', 0, 5, 4, { level: 38 - i * 3 });
    for (const t of [0, 1, 2]) b.place('3171', 4, { position: [110 + 10 * Math.cos(t * 2.1), -232, 90 + 10 * Math.sin(t * 2.1)], rotation: [Math.cos(t * 2.1), 0, Math.sin(t * 2.1), 0, 1, 0, -Math.sin(t * 2.1), 0, Math.cos(t * 2.1)] });
    b.step('Lever');
    b.put('3020', 0, 4, -2, { level: 16 });
    b.put('73587p01', 71, 4, -2, { level: 17 });
    b.put('3941', 36, 6, -2, { level: 17 });
    somebody(b, 14, 3, 0, [1, 4]);
  },
} satisfies Design;
