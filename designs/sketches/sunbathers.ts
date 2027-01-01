import type { Design } from '../../src/design/design.ts';
import { type Builder } from '../../src/design/builder.ts';
import { course, PLATES } from '../../src/design/courses.ts';
import { SKETCH_SETS } from '../more-sets.ts';
const [BLACK, YEL, WHITE, BROWN, LBG, DBG, TO, TR, RED] = [0, 14, 15, 70, 71, 72, 57, 36, 4];
export default {
  title: 'Sketch: Sunbathers',
  description: 'Three mici lie on the grill and work on their tan. One has put on mustard.',
  sets: SKETCH_SETS,
  design(b: Builder) {
    b.step('all');
    const put = (p: string, c: number, x: number, z: number, level: number, turn = 0) => b.put(p, c, x, z, { level, turn });
    b.loosely(() => {
      for (const x of [0, 11]) for (const z of [0, 7]) for (const l of [0, 3]) put('3062b', BLACK, x, z, l);
      course(b, 6, Array.from({ length: 8 }, () => 'XXXXXXXXXXXX'), { X: BLACK }, { kinds: PLATES });
      course(b, 7, Array.from({ length: 8 }, (_, z) => (z % 7 ? 'X..........X' : 'XXXXXXXXXXXX')), { X: DBG });
      for (let x = 1; x < 11; x++) for (let z = 1; z < 7; z++) put('6141', (x * 7 + z * 3) % 5 > 1 ? TO : TR, x, z, 7);
      for (let x = 0; x < 12; x++) if (x % 4 !== 3) put('3460', LBG, x, 0, 10, 1);
      const mic = (x: number, eyes: readonly [string, number], sauce: boolean) => {
        put('3003', BROWN, x, 1, 11); put('3003', BROWN, x, 3, 11); put('3003', BROWN, x, 5, 11);
        put('37352', BROWN, x, 1, 14, 0); put('3023b', sauce ? YEL : BROWN, x, 2, 14); put('3023b', sauce ? YEL : BROWN, x, 3, 14);
        put('3022', BROWN, x, 4, 14); for (const i of [0, 1]) put(eyes[0], eyes[1], x + i, 4, 15);
        put('37352', BROWN, x, 6, 14, 2);
        if (sauce) { put('6141', YEL, x, 2, 15); put('53119', YEL, x + 1, 3, 15); }
      };
      mic(0, ['98138p0c', WHITE], false); mic(4, ['98138', BLACK], true); mic(8, ['98138p07', WHITE], false);
      put('3957b', WHITE, 11, 7, 10); put('44375b', RED, 8, 4, 23);
    });
  },
} satisfies Design;
