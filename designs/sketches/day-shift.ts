import type { Design } from '../../src/design/design.ts';
import { course, PLATES, type Palette } from '../../src/design/courses.ts';
import type { Builder, Surface } from '../../src/design/builder.ts';
import { SKETCH_SETS } from '../more-sets.ts';

const C: Palette = { P: [84], A: 321, K: 0, N: 272, Y: 46, R: 4, O: 191, G: 72, D: 320, B: 70, L: 71, T: [84, 70, 71, 226, 72, 19], x: [27, 5, 15], g: [2, 71, 14, 0], W: 15 };
/** The sky's middle: between two studs, at the height of the stage. */
const [CX, CL, CZ] = [13, 24, 8];
const TURNED = Number(process.env['TURN'] ?? 0);

function sky(b: Builder): void {
  const a = (TURNED * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  const on: Surface = { position: [CX * 20, -CL * 8, CZ * 20], rotation: [c, -s, 0, s, c, 0, 0, 0, 1] };
  // Half widths of the rows, from the middle out.
  const half = [9, 9, 8, 8, 7, 6, 4];
  b.step('Day');
  half.forEach((w, i) => course(b, i * 3, ['A'.repeat(2 * w)], C, { x: -w, z: 0, on }));
  b.step('Night');
  half.forEach((w, i) => {
    const row = [...(i < 2 ? 'N' : 'K').repeat(2 * w)];
    for (const [k, x] of [[2, 11], [3, 6], [3, 13], [5, 4]]) if (k === i) row[x!] = 'Y';
    course(b, -(i + 1) * 3, [row.join('')], C, { x: -w, z: 0, on });
  });
  b.step('Sun and moon');
  const out = (x: number, up: number): Surface => ({ position: [on.position[0] + (x * c + up * s) * 1, on.position[1] + (x * s - up * c), on.position[2]], rotation: [c, 0, s, s, 0, -c, 0, 1, 0] });
  const sun = out(0, 100);
  b.put('4032a', 14, -1, -1, { on: sun, level: 0 });
  b.put('3031', 14, -2, -2, { on: sun, level: 1 });
  b.put('14769', 14, -1, -1, { on: sun, level: 2 });
  const moon = out(0, -100);
  b.put('44375b', 15, -1, -1, { on: moon, level: 0 });
}

export default {
  title: 'The Day Shift',
  description: 'In the smallest theater in town the sun rises on time, because somebody in the cellar turns the sky.',
  sets: SKETCH_SETS,
  design(b: Builder) {
    b.step('Base');
    course(b, 0, Array.from({ length: 12 }, () => 'g'.repeat(26)), C, { kinds: PLATES });
    b.step('Frame');
    for (let l = 1; l < 22; l += 3) course(b, l, ['PP' + '.'.repeat(22) + 'PP', 'PP' + '.'.repeat(22) + 'PP'], C);
    b.step('The cellar');
    for (let l = 1; l < 22; l += 3) course(b, l, ['TT' + 'TTTTTTTTTTTTTTTTTT' + 'TT'], C, { x: 2, z: 7 });
    for (let l = 1; l < 22; l += 3) for (const x of [0, 25]) course(b, l, Array.from({ length: 9 }, () => 'D'), { D: [0, 4, 84] }, { x, z: 2 });
    b.step('The stage');
    for (const x of [2, 8, 14, 20]) for (const z of [0, 4]) b.put('3032', 70, x === 20 ? 18 : x, z, { level: 22 + (x === 20 ? 1 : 0) });
    b.step('Curtains');
    for (let l = 25; l < 46; l += 3) {
      course(b, l, ['OO' + '.'.repeat(22) + 'OO', 'OO' + 'R'.repeat(l > 36 ? 6 : l > 30 ? 5 : 4) + '.'.repeat(l > 36 ? 10 : l > 30 ? 12 : 14) + 'R'.repeat(l > 36 ? 6 : l > 30 ? 5 : 4) + 'OO'], C);
    }
    for (let l = 40; l < 46; l += 3) course(b, l, ['RR' + (l > 40 ? 'R'.repeat(18) : 'R' + '.'.repeat(16) + 'R') + 'RR'], C, { x: 2, z: 0 });
    for (const x of [5, 9, 13, 17]) b.put('3659', 4, x, 0, { level: 40 });
    course(b, 46, ['O'.repeat(26), 'O'.repeat(26)], C);
    course(b, 49, ['.'.repeat(5) + 'O'.repeat(16)], C);
    course(b, 52, ['.'.repeat(9) + 'O'.repeat(8)], C);
    sky(b);
    b.step('On stage: a hill and a house');
    b.put('88930', 2, 7, 5, { level: 25 });
    b.put('3039', 2, 11, 5, { level: 25, turn: 3 });
    for (const x of [15, 17]) b.put('3003', 15, x, 4, { level: 25 });
    b.put('3037', 4, 15, 4, { level: 28 });
    b.put('2435', 2, 5, 3, { level: 25 });
    b.step('In the cellar: the wheel, and who turns it');
    b.place('73200b-f1', 0, { position: [190, -8 - 48, 90], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] });
    b.place('76382', 0, { position: [190, -8 - 80, 90], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] });
    b.place('3626cp79', 14, { position: [190, -8 - 104, 90], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] });
    b.place('44375b', 15, { position: [320, -110, 120], rotation: [1, 0, 0, 0, 0, -1, 0, 1, 0] });
    b.place('50862', 179, { position: [320, -110, 100], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] });
  },
} satisfies Design;
