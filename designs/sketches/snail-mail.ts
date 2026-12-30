import type { Design } from '../../src/design/design.ts';
import { facing, isStud, nth, type Builder } from '../../src/design/builder.ts';
const [RED, WHITE, TAN, BROWN, NOUGAT, BLY, YEL, LBG, BLACK, GREEN] = [4, 15, 19, 70, 84, 226, 14, 71, 0, 2];
const F = facing(isStud, [0, 0, -1]);
export default {
  title: 'Sketch: Snail Mail',
  description: 'A snail that carries the post office on its back.',
  sets: [{ set: '31010-1', count: 1 }, { set: '10698-1', count: 1 }],
  design(b: Builder) {
    b.step('all');
    // foot, along x, head to the right
    for (const [x, p] of [[0, '3020'], [4, '3020'], [8, '3020'], [12, '3020']] as const) b.put(p, NOUGAT, x, 1, { level: 0 });
    for (const x of [2, 4, 6, 8, 10]) b.put('3003', NOUGAT, x, 1, { level: 1 });
    b.put('3040b', NOUGAT, 0, 1, { level: 1, turn: 3 }); b.put('3040b', NOUGAT, 0, 2, { level: 1, turn: 3 });
    // neck and head
    for (let i = 0; i < 4; i++) b.put('3003', NOUGAT, 12 + (i > 1 ? 1 : 0), 1, { level: 1 + 3 * i });
    b.put('6215', NOUGAT, 13, 1, { level: 13, turn: 1 });
    for (const z of [1, 2]) { b.put('3062b', NOUGAT, 14, z, { level: 17 }); b.put('3062b', WHITE, 14, z, { level: 20 }); }
    // the post office
    b.put('3036', BROWN, 2, -1, { level: 4 });
    for (let r = 0; r < 4; r++) { const L = 5 + 3 * r; for (const z of [-1, 4]) { for (const x of [2, 4, 6, 8]) if (!(z < 0 && x === 6 && r < 3)) b.put('3004', r === 3 ? RED : YEL, x, z, { level: L }); } for (const x of [2, 9]) for (const z of [0, 2]) b.put('3004', r === 3 ? RED : YEL, x, z, { level: L, turn: 1 }); }
    for (const [z, t, L] of [[-2, 0, 17], [4, 2, 17], [-1, 0, 20], [3, 2, 20], [0, 0, 23], [2, 2, 23]] as const) b.put('4445', RED, 2, z, { level: L, turn: t });
    b.put('60592', WHITE, 6, -1, { level: 8 }); b.put('3069b', WHITE, 6, -1, { level: 5 });
  },
} satisfies Design;
