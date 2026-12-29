import type { Design } from '../src/design/design.ts';
import { course, PLATES, type Palette } from '../src/design/courses.ts';
import { facing, isBar, isBarHole, isStud, type Builder, type Pick } from '../src/design/builder.ts';
import { SETS } from './sets.ts';

const C: Palette = {
  W: 15, T: 3, G: 2, R: 4, K: 0, V: 47, P: 5, O: 191, N: 84, Y: 46,
  F: [27, 321, 84, 191, 0], H: [71, 72, 14, 4, 0, 2, 27, 3, 15],
};
/** Rows from the near side to the middle; the far side is the same. */
const mirror = (half: string[]): string[] => [...half, ...[...half].reverse()];
const near: Pick = facing(isStud, [0, 0, -1]);
const WHITE = 15;

/** A row of one course: runs of letters with where they start. x = -5 is the first cell. */
const row = (...runs: [string, number, number][]): string => {
  const cells = Array.from({ length: 34 }, () => '.');
  for (const [letter, from, to] of runs) for (let x = from; x <= to; x++) cells[x + 5] = letter;
  return cells.join('');
};

// The whale looks to +x, and is 8 wide: z 0 to 7.
export default {
  title: 'The White Whale Who Came Home',
  description: 'The whale that once sank ships now carries a lighthouse on its back, to bring them home.',
  sets: SETS,
  design(b: Builder) {
    const at = (level: number, half: string[], tries = 150): void => void course(b, level, mirror(half), C, { x: -5, tries });
    const plates = (level: number, half: string[]): void =>
      void course(b, level, mirror(half), C, { x: -5, tries: 200, kinds: [{ part: '3033', long: 10, deep: 6 }, ...PLATES] });
    const forTower = [b.stock.hold('3001', WHITE, 4), b.stock.hold('3004', WHITE, 8)];

    b.step('Sea');
    for (const z of [-1, 7]) {
      b.put('91988', 0, 5, z, { level: 0 });
      b.put('3020', 0, 19, z, { level: 0 });
      b.put('3022', 0, 23, z, { level: 0 });
    }
    b.put('91988', 0, 6, 3, { level: 0 });
    b.put('3020', 0, 2, 3, { level: 0 });
    b.put('3795', 0, 22, 3, { level: 0 });
    course(b, 1, mirror([
      '......TTTTTTTTTTTTTT......',
      '..TTTTTTTTTTTTTTTTTTTTTT..',
      '.TTTTTTTTTTTTTTTTTTTTTTTT.',
      '.TTTTTTTTTTTTTTTTTTTTTTTT.',
      'TTTTTTTTTTTTTTTTTTTTTTTTTT',
      'TTTTTTTTTTTTTTTTTTTTTTTTTT',
    ]), C, { kinds: [{ part: '3033', long: 10, deep: 6 }, ...PLATES], x: 2, z: -2, tries: 400 });

    b.step('Belly and jaw');
    at(2, ['', row(['W', 8, 25]), row(['W', 7, 26]), row(['F', 7, 10], ['F', 16, 25], ['W', 26, 26])]);
    at(5, [row(['W', 8, 17]), row(['W', 6, 7], ['F', 8, 17]), row(['W', 5, 7], ['P', 16, 17]), row(['W', 5, 7], ['P', 16, 17])]);
    course(b, 5, ['PPPPPP', 'PPPPPP', 'PPPPPP', 'PPPPPP'], { P: [5, 29, 4, 353] }, { kinds: PLATES, x: 18, z: 2 });
    for (const x of [19, 21, 24]) for (const z of [1, 6]) b.put('59900', WHITE, x, z, { level: 5 });
    b.put('59900', WHITE, 26, 2, { level: 5 });
    b.put('59900', WHITE, 26, 5, { level: 5 });
    for (const z of [0, 7]) {
      const root = b.put('30414', WHITE, 11, z, { level: 8, turn: z ? 2 : 0 });
      b.put('88930', WHITE, 0, -1, { on: b.surface(root, near) });
    }
    at(8, [row(['W', 7, 10], ['W', 15, 17]), row(['W', 5, 6], ['F', 7, 17]), row(['W', 3, 4], ['F', 5, 7], ['P', 16, 17]), row(['W', 3, 4], ['F', 5, 7], ['P', 16, 17])]);

    b.step('Head and body');
    plates(11, [row(['W', 5, 26]), row(['W', 4, 27]), row(['W', 2, 27]), row(['W', 2, 27])]);
    const corners = (level: number): void => {
      b.put('87620', WHITE, 26, 0, { level });
      b.put('87620', WHITE, 26, 6, { level, turn: 1 });
    };
    corners(12);
    for (const z of [0, 7]) {
      const socket = b.put('87087', WHITE, 18, z, { level: 12, turn: z ? 2 : 0 });
      b.put('98138', 0, 0, 0, { on: b.surface(socket, near) });
    }
    at(12, [row(['W', 5, 17], ['W', 19, 25]), row(['W', 4, 25]), row(['W', 1, 3], ['F', 4, 6], ['F', 19, 25], ['W', 26, 27]), row(['W', 1, 3], ['F', 4, 6], ['F', 19, 25], ['W', 26, 27])]);
    corners(15);
    at(15, [row(['W', 5, 25]), row(['W', 3, 25]), row(['W', -1, 2], ['F', 3, 6], ['F', 19, 25], ['W', 26, 27]), row(['W', -1, 2], ['F', 3, 6], ['F', 19, 25], ['W', 26, 27])]);
    corners(18);
    at(18, [row(['W', 17, 25]), row(['W', 4, 25]), row(['W', -3, 4], ['F', 5, 16], ['W', 17, 20], ['F', 21, 25], ['W', 26, 27]), row(['W', -3, 4], ['F', 5, 16], ['W', 17, 20], ['F', 21, 25], ['W', 26, 27])]);
    for (let x = 5; x < 17; x += 2) for (const z of [0, 7]) if (x < 13) b.put('37352', WHITE, x, z, { level: 18 });
    b.step('Brow');
    b.put('5651', WHITE, 24, 0, { level: 21 });
    b.put('5651', WHITE, 24, 4, { level: 21, turn: 1 });
    for (const x of [21, 22, 23]) {
      b.put('3040b', WHITE, x, 0, { level: 21 });
      b.put('3040b', WHITE, x, 6, { level: 21, turn: 2 });
    }
    at(21, ['', '', row(['W', 19, 25]), row(['W', 19, 25])]);
    const hole = b.put('85861', 0, 25, 3);
    b.join('64647', 43, isBar, hole, isBarHole, { flip: true, slide: 4 });

    b.step('Tail');
    at(21, ['', '', row(['W', -4, 0]), row(['W', -4, 0])]);
    b.put('22888', WHITE, -6, -4, { level: 24, turn: 1 });
    b.put('22888', WHITE, -6, 4, { level: 24, turn: 1 });
    b.put('3032', WHITE, -4, 1, { level: 25, turn: 1 });

    b.step('Island');
    b.put('3035', 2, 5, 2, { level: 21 });
    b.put('3031', 2, 13, 2, { level: 21 });
    b.step('Lighthouse');
    for (const free of forTower) free();
    const slim = ['.XX.', 'XXXX', 'XXXX', '.XX.'];
    const foot = 22;
    [...'WWRRWWRR'].forEach((c, i) => {
      const rows = slim.map((r) => r.replaceAll('X', c));
      if (i === 0) rows[0] = '.KK.';
      if (i === 3 || i === 6) rows[0] = '.YY.';
      course(b, foot + 3 * i, rows, C, { x: 7, z: 2 });
    });
    const top = foot + 24;
    b.put('11213', 70, 6, 1, { level: top });
    for (const level of [top + 1, top + 4]) {
      b.put('3941', 46, 8, 3, { level });
      course(b, level, ['.VV.', 'V..V', 'V..V', '.VV.'], C, { x: 7, z: 2 });
    }
    b.put('3031', 0, 7, 2, { level: top + 7 });
    b.put('3262', 322, 8, 3);
    b.put('85984', 4, 8, 2, { turn: 0 });
    b.put('85984', 4, 8, 5, { turn: 2 });
    b.put('85984', 0, 7, 3, { turn: 3 });
    b.put('85984', 0, 10, 3, { turn: 1 });
    b.step('Keeper');
    for (const z of [1, 6]) for (const x of [5, 9, 13]) b.put('3710', 27, x, z, { level: 21 });
    course(b, 22, ['OKKO', 'O..O', 'O..O', 'OOOO'], C, { x: 13, z: 2 });
    course(b, 25, ['OYYO', 'O..O', 'O..O', 'OOOO'], C, { x: 13, z: 2 });
    for (const x of [13, 15]) {
      b.put('3039', 0, x, 2, { level: 28 });
      b.put('3039', 0, x, 4, { level: 28, turn: 2 });
    }
    b.put('2431', 72, 13, 3);
    b.put('2431', 72, 13, 4);
    for (const [x, z] of [[5, 2], [11, 1], [6, 5], [12, 6]] as const) b.put('24866', 5, x, z);
    b.step('Waves');
    for (const [x, z] of [[27, 2], [27, 5], [6, 1], [6, 6]] as const) b.put('53119', WHITE, x, z, { level: 2 });
    for (const x of [9, 12, 15, 18]) {
      b.put('54200', 43, x, 0, { level: 2 });
      b.put('54200', 43, x, 7, { level: 2, turn: 2 });
    }
    for (const x of [10, 13, 16, 20, 23]) {
      b.put('54200', 47, x, 0, { level: 2 });
      b.put('54200', 47, x, 7, { level: 2, turn: 2 });
    }
    b.put('4871', 70, 12, -2, { turn: 1 });
    b.put('6141', 57, 12, -2);
  },
} satisfies Design;
void near;
