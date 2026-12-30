import type { Design } from '../../src/design/design.ts';
import { course, PLATES, type Palette } from '../../src/design/courses.ts';
import type { Builder, Surface } from '../../src/design/builder.ts';
import { SKETCH_SETS } from '../more-sets.ts';
import { somebody } from './somebody.ts';

const C: Palette = { K: 0, W: 15, D: 72, y: 46, N: [272, 0], G: 71, Q: [0, 72, 71] };
/** How far the case reaches to the right, row by row from the keys to the tail. */
const WIDE = [16, 16, 16, 16, 16, 16, 14, 14, 12, 12, 10, 10, 8, 8];

export default {
  title: 'Nocturne',
  description: 'Lift the lid of the piano, and it is night in there. The keys are the zebra crossing.',
  sets: SKETCH_SETS,
  design(b: Builder) {
    b.step('Legs');
    for (const [x, z] of [[1, 3], [13, 3], [3, 14]] as const) for (let i = 0; i < 4; i++) b.put('3003', 0, x, z, { level: i * 3 });
    b.step('The case');
    const rows = WIDE.map((w) => 'K'.repeat(w));
    course(b, 12, rows.map((r) => r.replaceAll('K', 'Q')), C, { kinds: PLATES, z: 3 });
    for (const l of [13, 16]) course(b, l, WIDE.map((w, z) => (z === 0 || z === WIDE.length - 1 ? 'K'.repeat(w) : 'K' + '.'.repeat(w - (z > 4 ? 3 : 2)) + (z > 4 ? 'KK' : 'K'))), C, { z: 3 });
    b.step('The keys');
    course(b, 12, ['Q'.repeat(16), 'Q'.repeat(16), 'Q'.repeat(16)], C, { kinds: PLATES, z: 0 });
    for (let x = 1; x < 15; x++) b.put('3710', x % 2 ? 15 : 15, x, 0, { level: 13, turn: 1 });
    for (const x of [1, 2, 4, 5, 6, 8, 9, 11, 12, 13]) b.place('3069b', 0, { position: [(x + 1) * 20, -13 * 8 - 16, 50], rotation: [0, 0, 1, 0, 1, 0, -1, 0, 0] });
    for (const x of [0, 15]) b.put('3622', 0, x, 0, { level: 13, turn: 1 });
    b.step('The city in it');
    for (const [x, z, w, d, tall] of [[2, 6, 3, 2, 5], [6, 5, 2, 2, 8], [9, 6, 3, 2, 4], [3, 10, 3, 2, 7], [7, 9, 2, 3, 4], [12, 5, 2, 2, 6]] as const) {
      for (let i = 0; i < tall; i++) course(b, 13 + i * 3, Array.from({ length: d }, (_, j) => Array.from({ length: w }, (_, k) => ((i * 7 + j * 3 + k * 5 + x) % 4 === 0 ? 'y' : x % 2 ? 'N' : 'K')).join('')), C, { x, z });
    }
    b.step('The lid');
    const a = (62 * Math.PI) / 180;
    const on: Surface = { position: [0, -19 * 8, 60], rotation: [Math.cos(a), Math.sin(a), 0, -Math.sin(a), Math.cos(a), 0, 0, 0, 1] };
    course(b, 0, WIDE.map((w) => 'Q'.repeat(w)), C, { kinds: PLATES, on });
    b.step('Somebody crosses');
    somebody(b, 6, 0, 14, [1, 4], 1);
  },
} satisfies Design;
