import type { Design } from '../../src/design/design.ts';
import { facing, isStud, nth, type Builder, type Pick } from '../../src/design/builder.ts';
import { course, PLATES } from '../../src/design/courses.ts';
import { SKETCH_SETS } from '../more-sets.ts';
const [RED, YEL, WHITE, GREEN, LIME, BROWN, DBROWN, PALE, TO, BOARD, GOLD, AZURE, PINK] = [4, 14, 15, 2, 27, 70, 308, 326, 57, 28, 297, 322, 29];
const F = facing(isStud, [0, 0, -1]);
const isPane: Pick = (c) => c.group === 'win-1-2-2';
export default {
  title: 'Sketch: Hot Tub',
  description: 'Sarmale soak in their clay pot. Somebody let the hot pepper in.',
  sets: SKETCH_SETS,
  design(b: Builder) {
    b.step('all');
    const put = (p: string, c: number, x: number, z: number, level: number, turn = 0) => b.put(p, c, x, z, { level, turn });
    b.loosely(() => {
      // A board, and the foot of the pot
      put('3036', BOARD, -1, 0, -1, 1); put('3036', BOARD, 5, 0, -1, 1);
      for (const [x, z, t] of [[3, 1, 0], [5, 3, 1], [3, 5, 2], [1, 3, 3]] as const) put('3660b', BROWN, x, z, 0, t);
      for (const x of [2, 5]) { put('3665b', DBROWN, x, 1, 0); put('3665b', DBROWN, x, 5, 0, 2); }
      const disc = ['..XXXX..', '.XXXXXX.', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', 'XXXXXXXX', '.XXXXXX.', '..XXXX..'];
      course(b, 3, disc, { X: BROWN }, { kinds: PLATES });
      // Round corners with lattice, and straight pieces between
      for (const [x, z, t] of [[5, 0, 0], [5, 5, 1], [0, 5, 2], [0, 0, 3]] as const) {
        const w = put('73878', BROWN, x, z, 4, t);
        for (const n of [0, 1]) b.join('38320', GOLD, isPane, w, nth(isPane, n));
      }
      for (const l of [4, 7]) { for (const z of [0, 7]) put('3004', BROWN, 3, z, l); for (const x of [0, 7]) put('3004', BROWN, x, 3, l, 1); }
      for (const [x, t] of [[-1, 3], [8, 1]] as const) for (const z of [3, 4]) { put('3665b', DBROWN, x === 8 ? 7 : -1, z, 7, t); }
      for (const z of [0, 7]) put('2431', BROWN, 2, z, 10);
      for (const x of [0, 7]) put('2431', BROWN, x, 2, 10, 1);
      // The sauce
      for (const l of [4, 7]) course(b, l, ['.XX.', 'XXXX', 'XXXX', '....'], { X: RED }, { x: 2, z: 1 });
      course(b, 9, ['..XX..', '.XXXX.', 'XXXXXX', 'XXXXXX', '.X..X.', '......'], { X: RED }, { x: 1, z: 1, kinds: PLATES });
      for (const [x, z] of [[3, 2], [4, 3], [3, 1], [4, 1]] as const) put('6141', TO, x, z, 10);
      const face = (x: number, z: number, l: number, c: number, eye: string) => {
        for (const i of [0, 1]) b.put(eye, WHITE, 0, 0, { on: b.surface(put('4070', c, x + i, z, l), F) });
        put('3004', c, x, z + 1, l);
      };
      // Asleep, a folded leaf on its head
      put('3003', GREEN, 1, 3, 10); face(1, 3, 13, GREEN, '98138p0c'); put('3022', LIME, 1, 3, 16); put('3068b', LIME, 1, 3, 17);
      // Wide awake
      for (const x of [3, 4]) put('3062b', LIME, x, 5, 4);
      put('3003', AZURE, 3, 5, 7); put('3003', LIME, 3, 5, 10); put('3003', LIME, 3, 5, 13);
      const e = [3, 4].map((x) => put('32952', PALE, x, 5, 16));
      for (const p of e) b.put('98138p07', WHITE, 0, 0, { on: b.surface(p, F) });
      b.put('1748', PINK, 0, -1, { on: b.surface(e[0]!, F), turn: 2 });
      put('3004', PALE, 3, 6, 16); put('3023b', LIME, 3, 6, 19); put('3023b', LIME, 3, 6, 20);
      put('85984', GREEN, 3, 5, 21); put('85984', GREEN, 3, 6, 21, 2);
      // Sour cream
      put('3003', GREEN, 5, 3, 10); face(5, 3, 13, GREEN, '98138p0b'); put('65700', WHITE, 5, 3, 16); put('53119', WHITE, 5, 3, 17);
      // The pepper, afloat
      const left = put('47905', RED, 2, 1, 11, 1), mid = put('11211', RED, 3, 1, 11), right = put('47905', RED, 5, 1, 11, 1);
      for (const i of [0, 1]) b.put('98138p07', WHITE, i, 0, { on: b.surface(mid, F) });
      const r = b.surface(left, nth(isStud, 1)), l = b.surface(right, nth(isStud, 2));
      b.put('59900', RED, 0, 0, { on: r }); b.put('59900', RED, 0, 0, { on: r, level: 3 });
      b.put('24866', GREEN, 0, 0, { on: l }); b.put('3062b', GREEN, 0, 0, { on: l, level: 1 });
      put('85984', RED, 2, 1, 14, 3); put('85984', RED, 4, 1, 14, 1);
      // Polenta
      put('3005', YEL, 9, 1, 0); const m = put('11211', YEL, 10, 1, 0); put('3005', YEL, 12, 1, 0);
      for (const i of [0, 1]) b.put('98138p0c', WHITE, i, 0, { on: b.surface(m, F) });
      put('3010', YEL, 9, 2, 0); put('53119', WHITE, 10, 2, 6); put('53119', WHITE, 11, 3, 6); put('3001', YEL, 9, 3, 0);
      put('6081', YEL, 9, 1, 3, 3); put('6081', YEL, 11, 1, 3, 1);
    });
  },
} satisfies Design;
