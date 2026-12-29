import type { Design } from '../src/design/design.ts';
import { course, PLATES } from '../src/design/courses.ts';
import { facing, isStud, type Builder, type Pick } from '../src/design/builder.ts';
import { SETS } from './sets.ts';

const C = { N: 84, Y: 46, P: 37, B: 43, V: 47, K: 0, O: 191, W: 15, A: 321, S: 71, M: 5, F: [191, 27, 5, 321, 0] };
const toFront: Pick = facing(isStud, [0, 0, -1]);

// The front is z = 0; x runs from the left (0) to the right (13).
export default {
  title: 'The Last Jukebox',
  description: 'A jukebox that still glows. Behind its back door, the band is playing.',
  sets: SETS,
  design(b: Builder) {
    b.step('Base');
    for (const z of [0, 2, 4]) b.put('91988', C.K, 0, z, { level: 0 });
    course(b, 1, Array.from({ length: 6 }, () => 'KKKKKKKKKKKKKK'), C);

    /** The two glowing tubes on each side, and the cabinet behind them. */
    const body = (level: number, back: string, tubes = true, inner = back): void => {
      const [l, r] = tubes ? ['YP', 'PY'] : ['WW', 'WW'];
      course(b, level, [`${l}..........${r}`, `${l}..........${r}`, 'NN..........NN', 'NN..........NN', inner, back], C);
    };
    const open = 'NNN........NNN';
    const shut = 'NNNNNNNNNNNNNN';
    /** Ten side studs in a row. */
    const studs = (level: number, z: number): ReturnType<Builder['put']> => {
      const first = b.put('30414', C.W, 2, z, { level });
      b.put('30414', C.W, 6, z, { level });
      b.put('11211', C.W, 10, z, { level });
      return first;
    };
    const line = (level: number, letter: string, z: number): void => void course(b, level, [letter.repeat(10)], C, { kinds: PLATES, x: 2, z });

    b.step('Speaker');
    for (let i = 0; i < 4; i++) body(4 + 3 * i, i < 3 ? open : shut, i < 3, i < 3 ? open : 'NN..........NN');
    const low = studs(4, 1);
    line(7, 'W', 1);
    line(8, 'W', 1);
    studs(9, 1);
    for (const l of [12, 13, 14]) line(l, l === 13 ? 'K' : 'W', 1);
    const face = b.surface(low, toFront);
    for (const row of [0, 2]) b.put('3832', C.K, 0, row, { on: face });
    for (let row = 0; row < 4; row++) for (let x = 0; x < 10; x += 2) b.put('2412b', 179, x, row, { on: face });

    b.step('The band in the back');
    course(b, 4, ['MMMMMMMMMM'], C, { x: 2, z: 2 });
    course(b, 7, ['MMMMMMMMMM'], C, { x: 2, z: 2 });
    course(b, 10, ['MMMMMMMMMM'], C, { x: 2, z: 2 });
    course(b, 13, ['MMMMMMMMMM'], C, { x: 2, z: 2, kinds: PLATES });
    course(b, 14, ['MMMMMMMMMM'], C, { x: 2, z: 2, kinds: PLATES });

    for (const [x, z, color] of [[4, 3, 4], [6, 4, 0], [9, 3, 14]] as const) {
      b.put(color === 14 ? '3005' : '3062b', color === 4 ? 1 : color === 14 ? 191 : 0, x, z);
      b.put('6141', 14, x, z);
      b.put('98138', color === 4 ? 36 : color === 0 ? 0 : 43, x, z);
    }
    b.put('3941', 70, 7, 3);
    b.put('14769', 15, 7, 3);
    b.step('Buttons');
    for (let x = 2; x < 12; x += 2) b.put('3795', C.W, x, -1, { level: 15, turn: 1 });
    const keys: [string, number][] = [
      ['98138p2i', 15], ['98138', 36], ['98138p2k', 15], ['98138', 43], ['98138p2j', 15],
      ['98138p2j', 15], ['98138', 46], ['98138p2k', 15], ['98138', 37], ['98138p2i', 15],
    ];
    keys.forEach(([part, color], i) => b.put(part, color, 2 + i, -1));

    b.step('Records');
    for (let i = 4; i < 9; i++) body(4 + 3 * i, shut);
    const wall = (i: number): void => void course(b, 4 + 3 * i, ['OOOOOOOOOO'], C, { x: 2, z: 3 });
    [4, 5, 7, 8].forEach(wall);
    const shelf = b.surface(studs(22, 3), toFront);
    for (const x of [1, 4, 7]) b.put('15535p07', 0, x, 0, { on: shelf });
    b.put('4032a', 71, 6, 0);
    b.put('15535p07', 0, 6, 0);

    b.step('Dome');
    const dome = (level: number, e: number, inside: string[]): void => {
      [C.Y, C.P, C.B].forEach((color, i) => {
        b.put('3039', color, e, 2 * i, { level, turn: 3 });
        b.put('3039', color, 12 - e, 2 * i, { level, turn: 1 });
      });
      course(b, level, inside, C, { x: e + 2 });
    };
    dome(31, 0, ['PPBBBBBBPP', 'PPBBBBBBPP', 'WWWWWWWWWW', 'VVV....VVV', 'VVV....VVV', 'VVVVVVVVVV']);
    b.put('u9158', 47, 5, 3, { level: 31 });
    dome(34, 1, ['PPBBBBPP', 'PPBBBBPP', 'WWWWWWWW', 'VV....VV', 'VV....VV', 'VVVVVVVV']);
    dome(37, 2, ['PPPPPP', 'PPPPPP', 'WWWWWW', 'VVVVVV', 'VVVVVV', 'VVVVVV']);
    b.step('Crown');
    for (const z of [0, 1]) {
      b.put('11477', C.Y, 3, z, { turn: 3 });
      b.put('11477', C.Y, 9, z, { turn: 1 });
      for (const x of [5, 7]) b.put('2412b', 179, x, z);
    }
  },
} satisfies Design;
