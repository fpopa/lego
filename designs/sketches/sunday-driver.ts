import type { Design } from '../../src/design/design.ts';
import { facing, isStud, nth, type Builder } from '../../src/design/builder.ts';
const [BLACK, RED, WHITE, MAG, ORANGE, LBG, DBG, YEL, BROWN] = [0, 4, 15, 26, 25, 71, 72, 14, 70];
const F = facing(isStud, [0, 0, -1]), B = facing(isStud, [0, 0, 1]);
export default {
  title: 'Sketch: Sunday Driver',
  description: 'A sofa on wheels, with a floor lamp for a headlight.',
  sets: [{ set: '60491-1', count: 1 }, { set: '10698-1', count: 1 }],
  design(b: Builder) {
    b.step('all');
    for (const x of [1, 9]) { b.put('4600', LBG, x, 1, { level: 0 }); for (const z of [-22, 82]) { b.place('6014b', YEL, { position: [x * 20 + 20, 2, z], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] }); b.place('87697', BLACK, { position: [x * 20 + 20, 2, z], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] }); } }
    b.put('3028', RED, 0, -1, { level: 1 });
    // sofa, faces left
    for (const z of [-1, 1, 3]) { b.put('3001', MAG, 5, z, { level: 2 }); b.put('3003', MAG, 9, z, { level: 2 }); b.put('3003', MAG, 9, z, { level: 5 }); b.put('3039', MAG, 9, z, { level: 8, turn: 3 }); }
    for (const z of [-1, 4]) { b.put('3010', MAG, 5, z, { level: 5 }); b.put('93273', MAG, 5, z, { level: 8 }); }
    // lamp
    b.put('3941', WHITE, 0, -1, { level: 2 }); for (const i of [0, 1, 2, 3]) b.put('3062b', LBG, 0, -1, { level: 5 + 3 * i }); b.put('3942c', YEL, 0, -1, { level: 17 });
    { const feet = b.put('73200b-f1', 272, 3, 1, { level: 2, turn: 1 }); const at = (y: number) => ({ position: [feet.position[0], feet.position[1] - y, feet.position[2]] as any, rotation: feet.rotation }); b.place('76382', 25, at(32)); b.place('3626cp73', 14, at(56)); }
    b.put('3829c01', LBG, 1, 1, { level: 2, turn: 1 });
  },
} satisfies Design;
