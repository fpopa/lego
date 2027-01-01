import type { Design } from '../../src/design/design.ts';
import { facing, isStud, type Builder } from '../../src/design/builder.ts';
import { SKETCH_SETS } from '../more-sets.ts';
const [RED, YEL, WHITE, DRED, BROWN, LBG, BLUE, TAN] = [4, 14, 15, 320, 70, 71, 1, 19];
const F = facing(isStud, [0, 0, -1]);
export default {
  title: 'Sketch: Hora',
  description: 'Sausages dance the hora around a polenta. They cannot let go: they are still one string.',
  sets: SKETCH_SETS,
  design(b: Builder) {
    b.step('all');
    b.loosely(() => {
      b.put('3680', BLUE, -1, -1, { level: 0 });
      b.put('11213', BROWN, -3, -3, { level: 1 });
      b.put('22888', WHITE, -4, 0, { level: 2 }); b.put('22888', WHITE, -4, -4, { level: 2, turn: 2 });
      b.put('3941', YEL, -1, -1, { level: 3 }); b.put('3941', YEL, -1, -1, { level: 6 }); b.put('30367c', YEL, -1, -1, { level: 9 });
      // Each one stands on its own side of the plate and looks outward.
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a);
        const on = { position: [0, -24, 0] as const, rotation: [c, 0, s, 0, 1, 0, -s, 0, c] as const };
        const col = i % 2 ? DRED : BROWN;
        const at = (p: string, k: number, x: number, z: number, level: number, turn = 0) => b.put(p, k, x, z, { level, turn, on });
        at('3062b', col, -1, -4, 0); at('3062b', col, 0, -4, 0);
        at('3004', col, -1, -4, 3); at('3004', col, -1, -4, 6);
        const e = [0, 1].map((n) => at('4070', col, -1 + n, -4, 9));
        for (const p of e) b.put('98138p07', WHITE, 0, 0, { on: b.surface(p, F) });
        at('37352', col, -1, -4, 12);
        at('3062b', col, 1, -4, 6); at('6141', TAN, 1, -4, 9); at('6141', TAN, 1, -4, 5);
      }
    });
  },
} satisfies Design;
