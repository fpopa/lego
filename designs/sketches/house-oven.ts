import type { Design } from '../../src/design/design.ts';
import { course, PLATES, type Palette } from '../../src/design/courses.ts';
import type { Builder } from '../../src/design/builder.ts';
import { SKETCH_SETS } from '../more-sets.ts';
import { somebody } from './somebody.ts';

const C: Palette = { R: 4, D: 320, W: 15, T: [19, 28, 71], G: 71, g: [72, 71, 0], Y: 14, O: 191, K: 0, B: 70 };

export default {
  title: 'House Specialty',
  description: 'The pizzeria never replaced its oven. It hired somebody.',
  sets: SKETCH_SETS,
  design(b: Builder) {
    b.step('Ground');
    course(b, 0, Array.from({ length: 16 }, () => 'g'.repeat(26)), C, { kinds: PLATES });
    b.step('The oven');
    for (let i = 0; i < 2; i++) course(b, 1 + i * 3, Array.from({ length: 6 }, () => 'T'.repeat(8)), C, { x: 2, z: 5 });
    for (let i = 2; i < 5; i++) course(b, 1 + i * 3, ['T' + (i < 4 ? '....' : 'TTTT') + 'TTT', ...Array.from({ length: 4 }, () => 'T' + '.'.repeat(6) + (i < 4 ? '.' : 'T')), 'TTTTTTTT'], C, { x: 2, z: 5 });
    course(b, 16, ['.TTTTTT.', 'TTTTTTTT', 'TTTTTTTT', 'TTTTTTTT', 'TTTTTTTT', '.TTTTTT.'], C, { x: 2, z: 5 });
    course(b, 19, ['TTTT', 'TTTT'], C, { x: 4, z: 7 });
    for (const x of [4, 5]) for (const z of [7, 8]) b.put('3062b', 0, x, z, { level: 22 });
    b.put('14769p15', 19, 4, 5, { level: 7 });
    b.step('The dragon: tail and body');
    course(b, 1, ['....RRRRRRRR', '..RRRRRRRRRR', '..RRRRRRRRRR', '....RRRRRRRR'], C, { x: 13, z: 6 });
    for (let i = 1; i < 4; i++) course(b, 1 + i * 3, ['..RRRRRRR'.slice(0, 9 - i), 'RRRRRRRRR'.slice(0, 10 - i), 'RRRRRRRRR'.slice(0, 10 - i), '..RRRRRRR'.slice(0, 9 - i)], C, { x: 15, z: 6 });
    for (let i = 4; i < 8; i++) course(b, 1 + i * 3, ['RRRR', 'RRRR'], C, { x: 17 - (i > 5 ? 1 : 0), z: 7 });
    course(b, 1, ['RRRRRRRRRR', 'RRRRRRRRRR'], C, { x: 14, z: 1 });
    course(b, 1, ['RR', 'RR', 'RR', 'RR'], C, { x: 24, z: 2 });
    b.put('6239p03', 4, 12, 1, { level: 2, turn: 1 });
    b.step('Its head');
    course(b, 22, ['RRRRRR', 'RRRRRR'], C, { x: 11, z: 7 });
    b.put('4445', 4, 13, 6, { level: 25 });
    for (const x of [15, 17]) b.put('59900', 15, x, 7, { level: 28 });
    b.put('3039', 4, 9, 7, { level: 22, turn: 3 });
    for (const x of [9, 11]) b.place('6126b', 57, { position: [(x - 0.5) * 20, -170, 160], rotation: [0, 1, 0, -1, 0, 0, 0, 0, 1] });
    b.step('Its wings');
    for (const [z, s] of [[5, 0], [10, 2]] as const) for (const x of [17, 20]) b.put('90194', 4, x, z, { level: 14 + s, turn: s });
    b.step('The cook');
    somebody(b, 3, 2, 1, [272, 15], 2, '3626cp79', ['3941', 15]);
    b.put('14769p15', 19, 7, 1, { level: 1 });
  },
} satisfies Design;
