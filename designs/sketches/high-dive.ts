import type { Design } from '../../src/design/design.ts';
import type { Builder } from '../../src/design/builder.ts';
const [BLACK, BLUE, GREEN, RED, WHITE, TAN, BROWN, LBG, DBG, LIME] = [0, 1, 2, 4, 15, 19, 70, 71, 72, 27];
export default {
  title: 'Sketch: The High Dive',
  description: 'A frog on the highest board, and a very small pool.',
  sets: [{ set: '31010-1', count: 1 }],
  design(b: Builder) {
    b.step('all');
    b.put('91405', 10, 0, 0, { level: 0 });
    for (const x of [10, 13]) for (const z of [6, 9]) for (let i = 0; i < 12; i++) b.put(i % 3 ? '3005' : '3005', i % 4 < 2 ? WHITE : RED, x, z, { level: 1 + 3 * i });
    for (const L of [13, 25]) b.put('3031', BROWN, 10, 6, { level: L + 0 });
    b.put('3031', BROWN, 10, 6, { level: 37 });
    b.put('3795', WHITE, 4, 7, { level: 38 }); b.put('3795', WHITE, 8, 7, { level: 39 });
    b.put('33320', GREEN, 4, 7, { level: 39, turn: 1 });
    b.put('4032a', BLUE, 2, 7, { level: 1 });
    for (const [x, z, t] of [[1, 6, 0], [4, 6, 1], [4, 9, 2], [1, 9, 3]] as const) b.put('6231', RED, x, z, { level: 1, turn: t });
    for (const [x,z,t] of [[2,7,0]] as const) b.put('4032a', BLUE, x, z, { level: 2 });
    for (let i = 0; i < 3; i++) for (const [x, z] of [[8, 13], [5, 13], [2, 13]] as const) b.put('6141', LIME, x, z, { level: 1 + i });
  },
} satisfies Design;
