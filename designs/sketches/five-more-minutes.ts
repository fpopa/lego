import type { Design } from '../../src/design/design.ts';
import { facing, isStud, nth, type Builder } from '../../src/design/builder.ts';
const [BLACK, RED, WHITE, TAN, BROWN, LBG, DBG, NOUGAT, BLY, AZ, MAG] = [0, 4, 15, 19, 70, 71, 72, 84, 226, 322, 26];
const F = facing(isStud, [0, 0, -1]);
export default {
  title: 'Sketch: Five More Minutes',
  description: 'A toaster in the morning: one slice is up and wide awake, the other is still asleep.',
  sets: [{ set: '10698-1', count: 1 }],
  design(b: Builder) {
    b.step('all');
    b.put('3028', 10, -2, -1, { level: 0 });
    for (const x of [0, 6]) b.put('3022', TAN, x, 1, { level: 1 });
    b.put('3034', LBG, 0, 0, { level: 2 }); b.put('3034', LBG, 0, 2, { level: 2 }); b.put('3460', AZ, 0, 4, { level: 2 });
    for (let r = 0; r < 4; r++) {
      const L = 3 + 3 * r;
      for (const z of [0, 2, 4]) { if (z !== 2) { b.put('3010', AZ, r % 2 ? 2 : 0, z, { level: L }); if (r % 2) { b.put('3004', AZ, 0, z, { level: L }); b.put('3004', AZ, 6, z, { level: L }); } else b.put('3010', AZ, 4, z, { level: L }); } else b.put('3009', DBG, 1, 2, { level: L }); }
      for (const x of [0, 7]) { b.put('3622', AZ, x, 1, { level: L, turn: 1 }); }
    }
    const T = 15;
    for (const z of [0, 4]) for (let x = 0; x < 8; x++) b.put('54200', AZ, x, z, { level: T, turn: z ? 2 : 0 });
    const slice = (z: number, base: number, awake: boolean) => {
      for (let r = 0; r < 5; r++) {
        const L = base + 3 * r;
        b.put('3005', NOUGAT, 1, z, { level: L }); b.put('3005', NOUGAT, 6, z, { level: L });
        const f = b.put(r === 3 ? '30414' : '3010', r === 3 ? TAN : BLY, 2, z, { level: L });
        if (r === 3) for (const i of [0, 3]) b.put(awake ? '98138p07' : '98138p0c', WHITE, i, 0, { on: b.surface(f, nth(F, 0)) });
      }
      b.put('6091', TAN, 1, z, { level: base + 15, turn: 3 }); b.put('6091', TAN, 5, z, { level: base + 15, turn: 1 }); b.put('3004', TAN, 3, z, { level: base + 15 });
    };
    slice(1, 9, true); slice(3, 3, false);
    const h = b.put('3005', BLACK, 8, 2, { level: 9 });
    b.put('3021', DBG, 8, 1, { level: 12, turn: 1 });
    b.put('3031', WHITE, -2, -5, { level: 0 }); b.put('3003', BLY, -1, -4, { level: 1 });
  },
} satisfies Design;
