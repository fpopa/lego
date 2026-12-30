import type { Design } from '../../src/design/design.ts';
import { facing, isStud, nth, type Builder, type Surface } from '../../src/design/builder.ts';
import type { Vec3 } from '../../src/transform.ts';
const [BLUE, GREEN, BLACK, RED, WHITE, TAN, BROWN, LBG, DBG, NOUGAT, DTAN, DBROWN, DGREEN, DORANGE] = [1, 2, 0, 4, 15, 19, 70, 71, 72, 84, 28, 308, 288, 484];
const s = Math.SQRT1_2;
const front = (x: number, y: number, z: number): Surface => ({ position: [x, y, z] as Vec3, rotation: [1, 0, 0, 0, 0, -1, 0, 1, 0] });
const isHole = (c: any) => c.kind === 'cylinder' && c.gender === 'female';
export default {
  title: 'Sketch: The Stand-in',
  description: 'A cuckoo clock whose cuckoo has gone travelling. A frog does the hours.',
  sets: [{ set: '31010-1', count: 1 }, { set: '40904-1', count: 1 }],
  design(b: Builder) {
    b.step('base');
    b.put('3036', DTAN, 0, -2, { level: 0 });
    for (const x of [0, 6]) for (let i = 0; i < 4; i++) b.put('3003', BROWN, x, 2, { level: 1 + 3 * i });
    const F = 13; // floor of the case
    b.put('3031', BROWN, 0, 0, { level: F }); b.put('3031', BROWN, 4, 0, { level: F });
    for (let r = 0; r < 7; r++) {
      const L = F + 1 + 3 * r; const o = r % 2;
      for (let x = 0; x < 8; x += 2) b.put('3004', WHITE, x, 0, { level: L });
      for (let x = 0; x < 8; x += 2) b.put('3004', r % 3 === 1 ? BROWN : BROWN, x, 3, { level: L });
      for (const x of [0, 7]) b.put('3004', BROWN, x, 1, { level: L, turn: 1 });
    }
    const T = F + 22;
    b.put('3031', BROWN, 0, 0, { level: T }); b.put('3031', BROWN, 4, 0, { level: T });
    // dial
    const D = front(80, -(F + 1) * 8 - 84, 0);
    b.put('22888', WHITE, -4, 0, { level: 0, on: D, turn: 2 }); b.put('22888', WHITE, -4, -4, { level: 0, on: D });
    b.put('18674', WHITE, -1, -1, { level: 1, on: D });
    const C: Surface = { ...front(80 - 10, D.position[1] + 10, 0) };
    // hands
    const h = (a: number): Surface => { const c = Math.cos(a), q = Math.sin(a); return { position: [80, D.position[1], 0], rotation: [c, 0, q, q, 0, -c, 0, 1, 0] as any }; };
    const place = (part: string, color: number, a: number, level: number, along: number) => { const S = h(a); const p = { ...S, position: [S.position[0] - 10 * S.rotation[0] - 10 * S.rotation[2], S.position[1] - 10 * S.rotation[3] - 10 * S.rotation[5], 0] as Vec3 }; b.put(part, color, 0, along, { on: p, level, turn: 1 }); };
    place('3710', NOUGAT, 0.9, 2, 0); place('3023b', BROWN, -0.9, 3, 0);
    for (let i = 0; i < 12; i++) { }
    for (const [x, z] of [[-1, 3], [0, 3], [3, -1], [3, 0], [-1, -4], [0, -4], [-4, -1], [-4, 0], [2, 2], [-3, 2], [2, -3], [-3, -3]] as const) b.put('3070b', Math.abs(x + 0.5) === 2.5 ? DBG : BROWN, x, z, { on: D, level: 1 });
    // attic
    const A = T + 1;
    for (let x = 1; x < 7; x += 2) b.put('3004', BROWN, x, 3, { level: A });
    b.put('3010', BROWN, 2, 3, { level: A + 3 }); b.put('3004', BROWN, 3, 3, { level: A + 6 });
    const st = b.put('3795', DBROWN, 3, -1, { level: A, turn: 1 });
    b.put('33320', GREEN, 3.5, -1, { level: A + 1, turn: 0 });
    const apex: Vec3 = [80, -(A + 13) * 8, 0];
    const R: Surface = { position: apex, rotation: [s, -s, 0, s, s, 0, 0, 0, 1] };
    const Lf: Surface = { position: apex, rotation: [s, s, 0, -s, s, 0, 0, 0, 1] };
    b.put('3031', RED, 0, -1, { on: R, level: 0 }); b.put('3020', RED, 4, -1, { on: R, level: 0, turn: 1 }); b.put('3795', RED, 0, 3, { on: R, level: 0 });
    b.put('3031', RED, -4, -1, { on: Lf, level: 0 }); b.put('3020', RED, -6, -1, { on: Lf, level: 0, turn: 1 }); b.put('3795', RED, -6, 3, { on: Lf, level: 0 });
    // leaves
    for (const x of [0, 2, 4, 6]) b.put('4032a', GREEN, x === 6 ? 6 : x, 0, { on: front(0, -T * 8 + 12, 0), level: 0 });
    // pendulum
    b.place('30374', LBG, { position: [80, -F * 8, 30], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] });
    b.put('4150p02', 14, 3, 0, { on: front(0, -10, 26), level: 0 });
    for (const x of [40, 120]) { b.place('30374', LBG, { position: [x, -F * 8, -6], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] }); for (const i of [0, 1]) b.place('59900', RED, { position: [x, -40 + 24 * i, -6], rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] }); }
  },
} satisfies Design;
