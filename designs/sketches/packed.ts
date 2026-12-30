import type { Design } from '../../src/design/design.ts';
import { course, PLATES, type Palette } from '../../src/design/courses.ts';
import type { Builder, Surface } from '../../src/design/builder.ts';
import { SKETCH_SETS } from '../more-sets.ts';
import { somebody } from './somebody.ts';

const C: Palette = { N: 84, M: [70, 19, 28], B: 70, A: 321, S: [19, 28, 14], T: [3, 322, 1], W: 15, O: 191, Y: 14 };

export default {
  title: 'Everything Packed',
  description: 'Two shirts, a toothbrush, and the beach.',
  sets: SKETCH_SETS,
  design(b: Builder) {
    b.step('The case');
    course(b, 0, Array.from({ length: 12 }, () => 'M'.repeat(22)), C, { kinds: PLATES });
    for (let i = 0; i < 4; i++) course(b, 1 + i * 3, Array.from({ length: 12 }, (_, z) => (z === 0 || z === 11 ? 'NNN' + 'BB' + 'N'.repeat(12) + 'BB' + 'NNN' : 'N' + '.'.repeat(20) + 'N')), C);
    b.step('Handle and corners');
    b.put('6182', 70, 9, -1, { level: 4 });
    b.step('The beach');
    course(b, 1, Array.from({ length: 10 }, (_, z) => 'S'.repeat(13 - (z >> 2)) + 'T'.repeat(7 + (z >> 2))), C, { kinds: PLATES, x: 1, z: 1 });
    course(b, 2, Array.from({ length: 10 }, (_, z) => 'S'.repeat(10 - (z >> 2)) + 'T'.repeat(10 + (z >> 2))), C, { kinds: PLATES, x: 1, z: 1 });
    course(b, 3, Array.from({ length: 10 }, (_, z) => 'S'.repeat(8 - (z >> 2))), C, { kinds: PLATES, x: 1, z: 1 });
    b.step('Lid: the sky');
    const a = (-100 * Math.PI) / 180;
    const on: Surface = { position: [0, -13 * 8, 240], rotation: [1, 0, 0, 0, Math.cos(a), -Math.sin(a), 0, Math.sin(a), Math.cos(a)] };
    course(b, 9, Array.from({ length: 12 }, () => 'M'.repeat(22)), C, { kinds: PLATES, on, z: -12 });
    course(b, 6, Array.from({ length: 12 }, () => 'A'.repeat(22)), C, { on, z: -12 });
    for (let i = 0; i < 2; i++) course(b, i * 3, Array.from({ length: 12 }, (_, z) => (z === 0 || z === 11 ? 'N'.repeat(22) : 'N' + '.'.repeat(20) + 'N')), C, { on, z: -12 });
    b.step('On holiday');
    for (let i = 0; i < 6; i++) b.put('3062b', 70, 4, 7, { level: 4 + i * 3 });
    for (const t of [0, 1, 2, 3]) b.put('4727', 10, 3 + (t % 2), 6 + (t >> 1), { level: 22 + t });
    b.put('4079', 4, 7, 4, { level: 3 });
    somebody(b, 6, 2, 4, [1, 14]);
    b.put('90397', 27, 13, 5, { level: 4, turn: 1 });
  },
} satisfies Design;
