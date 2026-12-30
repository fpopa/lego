import type { Design } from '../../src/design/design.ts';
import { facing, isStud, nth, isBar, isClip, type Builder, type Surface } from '../../src/design/builder.ts';
import type { Vec3 } from '../../src/transform.ts';
const [BLACK, GREEN, RED, PINK, WHITE, LIME, DG, BLUE, YEL, DBG] = [0, 2, 4, 5, 15, 27, 288, 1, 14, 72];
const F = facing(isStud, [0, 0, -1]);
// Lies along x; head to the left (x small), front of the picture is z = 0.
export default {
  title: 'Sketch: The Gold Tooth',
  description: 'A burglar tiptoes into the mouth of a sleeping crocodile, for the one tooth of gold.',
  sets: [{ set: '10698-1', count: 1 }, { set: '60455-1', count: 1 }],
  design(b: Builder) {
    b.step('all');
    // lower jaw
    b.put('3035', LIME, 0, 0, { level: 1 }); 
    for (const x of [0, 2, 4, 6]) for (const z of [0, 3]) { b.put('59900', x === 2 && z === 0 ? 297 : WHITE, x, z, { level: 2 }); }
    b.put('3034', RED, 0, 1, { level: 2 });
    // body
    b.put('3035', LIME, 8, 0, { level: 1 }); b.put('3035', LIME, 14, 0, { level: 1 });
    for (const x of [8, 12, 16]) for (const z of [0, 2]) b.put('3001', LIME, x, z, { level: 2 });
    for (const x of [8, 12, 16]) for (const z of [0, 2]) b.put('3001', GREEN, x + (x === 16 ? 0 : 0), z, { level: 5 });
    for (const x of [8, 10, 12, 14, 16, 18]) { b.put('3039', GREEN, x, 0, { level: 8 }); b.put('3039', GREEN, x, 2, { level: 8, turn: 2 }); }
    for (const x of [9, 12, 15, 18]) b.put('54200', DG, x, 1, { level: 11 });
    // tail
    b.put('3001', LIME, 20, 1, { level: 2 }); b.put('3001', GREEN, 20, 1, { level: 5 }); b.put('3037', GREEN, 24, 1, { level: 2, turn: 1 }); b.put('3298', GREEN, 24, 1, { level: 5, turn: 1 });
    b.put('3039', GREEN, 20, 1, { level: 8, turn: 1 });
    // legs
    for (const x of [9, 17]) for (const z of [-2, 4]) { b.put('3003', GREEN, x, z, { level: 2 }); b.put('3021', GREEN, x - 1, z, { level: 1 }); b.put('3039', GREEN, x, z, { level: 5, turn: z < 0 ? 0 : 2 }); }
    { const feet = b.put('73200b-f1', 1, 4, 1, { level: 3, turn: 1 }); const at = (y: number) => ({ position: [feet.position[0], feet.position[1] - y, feet.position[2]] as Vec3, rotation: feet.rotation });
      b.place('76382', WHITE, at(32)); b.place('3626cp72', YEL, at(56)); }
    // upper jaw, open
    const a = (50 * Math.PI) / 180, c = Math.cos(a), q = Math.sin(a);
    const J: Surface = { position: [8 * 20, -8 * 8, 0] as Vec3, rotation: [c, -q, 0, q, c, 0, 0, 0, 1] };
    b.put('3035', RED, -8, 0, { on: J, level: 0 });
    for (const x of [-8, -4]) for (const z of [0, 2]) b.put('3001', GREEN, x, z, { on: J, level: 1 });
    for (const z of [0, 2]) { b.put('3003', DG, -3, z, { on: J, level: 4 }); const e = b.put('87087', GREEN, -4, z === 0 ? 0 : 3, { on: J, level: 4, turn: z === 0 ? 0 : 2 }); b.put(z === 0 ? '98138p0c' : '98138p07', WHITE, 0, 0, { on: b.surface(e, F) }); }
    b.put('3040b', GREEN, -8, 0, { on: J, level: 4, turn: 3 }); b.put('3040b', GREEN, -8, 3, { on: J, level: 4, turn: 3 });
    for (const x of [-8, -6, -4]) for (const z of [0, 3]) b.put('54200', WHITE, x, z, { on: { position: J.position, rotation: [c, q, 0, q, -c, 0, 0, 0, -1] } as Surface, level: 0 });
  },
} satisfies Design;
