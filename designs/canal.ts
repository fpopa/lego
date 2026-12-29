import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isStud, type Builder, type Pick } from '../src/design/builder.ts';
import { SETS } from './sets.ts';

const ANY = [27, 321, 84, 191, 5, 4, 0, 15];
const front: Pick = facing(isStud, [0, 0, -1]);
const C: Palette = {
  a: 321, o: 191, p: 5, l: 27, n: 84, K: 0, W: 15, V: 47, Y: 46, R: 4, T: 3, D: 72, B: 43,
  F: 4, H: ANY, u: [27, 5, 191, 321], G: [72, 2, 0, 71, 15, 4, 27, 14, 3],
};

/** Fronts, from the top down. A house is as high as its drawing; dots are sky, or the way in. */
interface House {
  readonly x: number;
  readonly wall: string;
  /** Rows that belong to the gable: the roof behind them is black and stepped. */
  readonly gable: number;
  readonly front: readonly string[];
}
const HOUSES: readonly House[] = [
  { x: 0, wall: 'a', gable: 3, front: ['..WW..', '.aYYa.', 'WaaaaW', 'aaaaaa', '.VVVV.', '.VVVV.', 'aaaaaa', '.VVVV.', '.VVVV.', '-', 'a....a', 'aRRVVa', 'aRRVVa'] },
  { x: 6, wall: 'o', gable: 2, front: ['.oooo.', 'ooYYoo', 'oooooo', 'YYooYY', 'YYooYY', 'oooooo', 'oooooo', 'VVooVV', 'VVooVV', '-', 'o....o', 'VVVVKK', 'VVVVKK'] },
  { x: 14, wall: 'p', gable: 3, front: ['..pp..', '..pp..', 'WppppW', 'pppppp', 'pYYVVp', 'pYYVVp', 'pppppp', 'pVVVVp', 'pVVVVp', '-', 'p....p', 'pVVWWp', 'pVVWWp'] },
  { x: 20, wall: 'l', gable: 2, front: ['.WllW.', 'llYYll', 'llllll', 'lBBBBl', 'lBBBBl', 'llllll', '-', 'llllll', 'KKVVVV', 'KKVVVV'] },
  { x: 26, wall: 'n', gable: 4, front: ['..nn..', '.nVVn.', '.nnnn.', 'nnVVnn', 'nnnnnn', 'nYnnYn', 'nYnnYn', 'nnnnnn', 'nVVVVn', 'nVVVVn', '-', 'nnnnnn', 'nnRRnn', 'nnRRnn'] },
];

export default {
  title: 'Number Five and a Half',
  description: 'Five houses on a canal, and a sixth that is on no map.',
  sets: SETS,
  design(b: Builder) {
    b.step('Water and ground');
    b.put('3033', 3, 0, 0, { level: 0 });
    b.put('3033', 3, 10, 0, { level: 0 });
    for (let x = 20; x < 28; x += 2) for (const z of [0, 3]) b.put('3021', 3, x, z, { level: 0, turn: 1 });
    b.put('3020', 3, 28, 0, { level: 0 });
    for (const x of [28, 30]) b.put('3020', 3, x, 2, { level: 0, turn: 1 });
    course(b, 0, Array.from({ length: 8 }, () => 'G'.repeat(32)), C, { kinds: PLATES, z: 6 });
    b.step('Quay');
    course(b, 1, ['K'.repeat(32), 'K'.repeat(32), 'H'.repeat(32), 'H'.repeat(32), 'H'.repeat(32), 'H'.repeat(32), '.'.repeat(32), 'F'.repeat(32), 'F'.repeat(32)], C, { z: 5 });
    for (let x = 0; x < 32; x += 4) {
      b.put('87079', 72, x, 7);
      if (x % 12 !== 4) b.put('87079', 72, x, 5);
    }
    for (const x of [4, 16, 28]) {
      b.put('98549', 71, x, 5, { level: 4 });
      b.put('3068b', x === 28 ? 0 : 72, x + 2, 5);
    }

    const rows = HOUSES.map((h) => {
      const all = [...h.front].reverse();
      const line = all.indexOf('-');
      return { ...h, up: all.filter((_, i) => i !== line) };
    });
    const top = Math.max(...rows.map((h) => h.up.length));
    for (let i = 0; i < top; i++) {
      const level = 4 + 3 * i + (i >= 3 ? 1 : 0);
      if (i === 0) b.step('Ground floor');
      if (i === 3) {
        b.step('First floor');
        // The white band is two deep: it ties the fronts to the walls behind them.
        course(b, 13, [0, 1, 2, 3, 4].map((z) => (z < 2 ? 'W' : 'G').repeat(12) + '..' + (z < 2 ? 'W' : 'G').repeat(18)), C, { kinds: PLATES, z: 9 });
      }
      const plan = Array.from({ length: 5 }, () => Array.from({ length: 32 }, () => '.'));
      for (const h of rows) {
        const row = h.up[i];
        if (row === undefined) continue;
        const roof = i >= h.up.length - h.gable;
        const cells = [...row];
        cells.forEach((c, k) => {
          plan[0]![h.x + k] = c;
          if (c === '.' && (roof || (k > 0 && k < 5))) return;
          const wide = cells.filter((q) => q !== '.').length;
          if (roof) {
            const above = [...(h.up[i + 1] ?? '')].filter((q) => q !== '.').length;
            if (above < 4 || k < 2 || k > 3) for (let z = 1; z < 5; z++) plan[z]![h.x + k] = 'K';
          } else if (k === 0 || k === 5) {
            const next = rows.find((o) => o.x === (k === 0 ? h.x - 6 : h.x + 6));
            const hidden = (next && i < next.up.length - next.gable) || (h.x === 6 && k === 5) || (h.x === 14 && k === 0);
            for (let z = 1; z < 5; z++) plan[z]![h.x + k] = hidden ? 'F' : h.wall;
            // The two end walls show, and are two thick: there are more wide bricks than narrow ones.
            if (h.x + k === 0 || h.x + k === 31) for (let z = 1; z < 5; z++) plan[z]![k === 0 ? 1 : 30] = h.wall;
          }
        });
      }
      course(b, level, plan.map((r) => r.join('')), C, { z: 9, tries: 150 });
    }
    b.step('Signs and shutters');
    const sign = (x: number, part: string, color: number, tile: number): void => {
      const left = b.put(part, color, x, 9, { level: 10 });
      b.put(part, color, x + 2, 9, { level: 10 });
      b.put('2431', tile, 0, 0, { on: b.surface(left, front) });
    };
    sign(1, '11211', 15, 70);
    sign(7, '11211', 4, 3);
    sign(15, '11211', 29, 70);
    for (const x of [0, 5]) {
      for (const level of [14, 23]) {
        const lower = b.put('87087', 321, x, 9, { level });
        b.put('3005', 321, x, 9, { level: level + 3 });
        b.put('3069b', 15, 0, 0, { on: b.surface(lower, front), turn: 1 });
      }
    }

    b.step('Number five and a half');
    // It stands on one stud, so it slides out of the row.
    b.put('87580', 14, 12, 11, { level: 4 });
    b.put('3069b', 72, 12, 9, { level: 4 });
    b.put('3069b', 72, 12, 10, { level: 4 });
    b.put('3069b', 72, 12, 13, { level: 4 });
    const glow = [37, 43, 47];
    for (let i = 0; i < 12; i++) {
      const level = 5 + 3 * i;
      const c = i % 2 ? 15 : 0;
      if (i % 2 === 0) {
        b.put(i === 0 ? '3004' : i === 4 || i === 8 ? '3065' : '3004', i === 0 ? 4 : i === 4 || i === 8 ? 46 : c, 12, 9, { level });
        b.put('3001', c, 12, 10, { level, turn: 1 });
      } else {
        b.put('3003', c, 12, 9, { level });
        b.put('3004', c, 12, 11, { level });
        b.put('3003', glow[((i - 1) / 2) % 3]!, 12, 12, { level });
      }
    }
    b.put('3039', 0, 12, 9, { level: 41 });
    b.put('3003', 0, 12, 11, { level: 41 });
    b.put('3004', 0, 12, 13, { level: 41 });

    b.step('Life on the water');
    for (const [x, z] of [[2, 1], [7, 3], [9, 1], [13, 1], [16, 2]] as const) b.put('2431', 3, x, z);
    for (const x of [20, 25, 27, 29, 31]) b.put('2431', 3, x, 1, { turn: 1 });
    for (const [x, z] of [[3, 3], [21, 2]] as const) {
      b.put('4871', 70, x, z, { turn: 1 });
    }
    for (const [x, z, color] of [[3, 3, 5], [4, 3, 5], [5, 4, 5], [6, 4, 5], [4, 4, 323], [22, 2, 323], [23, 2, 5], [24, 3, 323], [23, 3, 5]] as const) b.put('24866', color, x, z);
    b.step('Lamps, roofs and chimneys');
    b.put('3710', 0, 28, 7, { turn: 1 });
    b.put('3062b', 0, 28, 7, { level: 41 });
    b.put('59900', 4, 28, 7, { level: 38 });
    for (const [x, z] of [[1, 12], [11, 12], [15, 12], [24, 12], [27, 12]] as const) {
      b.put('3005', 4, x, z);
      b.put('3062b', 0, x, z);
    }
    for (const [x, z, color] of [[2, 9, 15], [16, 9, 72], [22, 9, 72]] as const) b.put('3069b', color, x, z);
    b.put('2431', 71, 7, 9);
    for (const x of [4, 16, 28]) b.put('6141', 57, 0, 0, { on: { position: [(x + 0.5) * 20, 0, 110], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] } });
  },
} satisfies Design;
