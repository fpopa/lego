import { describe, expect, it } from 'vitest';
import { join, moveToJoin } from '../../src/checker/mate.ts';
import { findOverlap, Shape } from '../../src/checker/overlap.ts';
import { Solid } from '../../src/checker/solid.ts';
import type { ClipConnection, CylinderConnection, Section } from '../../src/ldraw/connections.ts';
import { IDENTITY, ORIGIN, type Mat3, type Vec3 } from '../../src/transform.ts';

type Box = readonly [min: Vec3, max: Vec3];

/** The 12 triangles of a box, facing outward; `open` leaves out the face at the largest y, as LDraw's studs do. */
function box([min, max]: Box, open = false): number[] {
  const p = (i: number): Vec3 => [i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]];
  const faces = [[0, 4, 6, 2], [1, 3, 7, 5], [0, 1, 5, 4], [0, 2, 3, 1], [4, 5, 7, 6], ...(open ? [] : [[2, 6, 7, 3]])];
  return faces.flatMap((f) => [[f[0]!, f[1]!, f[2]!], [f[0]!, f[2]!, f[3]!]].flat().flatMap((i) => [...p(i)]));
}

function solid(...triangles: number[][]): Solid {
  const all = Float64Array.from(triangles.flat());
  const axis = (k: number): number[] => [...all].filter((_, i) => i % 3 === k);
  const bound = (pick: (...v: number[]) => number): Vec3 => [pick(...axis(0)), pick(...axis(1)), pick(...axis(2))];
  return new Solid({ triangles: all, bounds: { min: bound(Math.min), max: bound(Math.max) } });
}

const at = (x: number, y: number, z: number, rotation: Mat3 = IDENTITY) => ({ position: [x, y, z] as Vec3, rotation });
const round = (v: readonly number[]) => v.map((n) => Math.round(n * 1000) / 1000 + 0);

describe('Solid', () => {
  const cube = solid(box([[0, 0, 0], [10, 10, 10]]));

  it('finds the stretch of a line that is inside', () => {
    expect(round(cube.inside([4, -20, 3], [0, 1, 0]))).toEqual([20, 30]);
    expect(round(cube.inside([4, 30, 3], [0, -1, 0]))).toEqual([20, 30]);
    expect(cube.inside([14, -20, 3], [0, 1, 0])).toEqual([]);
  });

  it('is not misled by a stud that has no bottom, whichever way the line runs', () => {
    const withStud = solid(box([[0, 0, 0], [10, 10, 10]]), box([[3, -4, 3], [7, 0, 7]], true));
    expect(round(withStud.inside([5, -20, 4], [0, 1, 0]))).toEqual([16, 30]);
    expect(round(withStud.inside([5, 20, 4], [0, -1, 0]))).toEqual([10, 24]);
  });

  it('leaves the hollow between two walls outside', () => {
    const walls = solid(box([[0, 0, 0], [2, 10, 10]]), box([[8, 0, 0], [10, 10, 10]]));
    expect(round(walls.inside([-5, 5, 4], [1, 0, 0]))).toEqual([5, 7, 13, 15]);
  });

  it('measures the distance to the nearest face, up to a limit', () => {
    expect(cube.distance([5, 3, 5], 50)).toBeCloseTo(3);
    expect(cube.distance([13, 14, 5], 50)).toBeCloseTo(5);
    expect(cube.distance([40, 5, 5], 6)).toBe(6);
  });
});

describe('findOverlap', () => {
  const cube = () => new Shape(solid(box([[0, 0, 0], [10, 10, 10]])));

  it('lets faces touch, and finds nothing between separate shapes', () => {
    expect(findOverlap(cube(), cube(), at(10, 0, 0), 0.1)).toBeUndefined();
    expect(findOverlap(cube(), cube(), at(30, 0, 0), 0.1)).toBeUndefined();
  });

  it('measures how thick the shared space is', () => {
    const found = findOverlap(cube(), cube(), at(7, 0, 0), 0.5);
    expect(found?.thickness).toBeCloseTo(3, 1);
    expect(found?.at[0]).toBeCloseTo(8.5, 1);
  });

  it('ignores an overlap thinner than the tolerance', () => {
    expect(findOverlap(cube(), cube(), at(9.6, 0, 0), 0.5)).toBeUndefined();
    expect(findOverlap(cube(), cube(), at(9, 0, 0), 0.5)).toBeDefined();
  });

  it('finds a shape that is completely inside another, and one in the very same place', () => {
    const small = new Shape(solid(box([[4, 4, 4], [7, 7, 7]])));
    expect(findOverlap(cube(), small, ORIGIN, 0.5)?.thickness).toBeCloseTo(3, 0);
    expect(findOverlap(cube(), cube(), ORIGIN, 0.5)).toBeDefined();
  });

  it('works for a shape turned by 45 degrees', () => {
    const c = Math.SQRT1_2;
    const turned: Mat3 = [c, 0, c, 0, 1, 0, -c, 0, c];
    // The turned cube's corner points at the first cube's face, 1 LDU away, then 2 LDU deep.
    expect(findOverlap(cube(), cube(), at(11, 0, 5, turned), 0.5)).toBeUndefined();
    expect(findOverlap(cube(), cube(), at(8, 0, 5, turned), 0.5)).toBeDefined();
  });

  it('says so when a shape has a face missing where the two meet', () => {
    const cup = new Shape(solid(box([[0, 0, 0], [10, 10, 10]], true)));
    const inside = new Shape(solid(box([[3, 3, 3], [7, 7, 7]])));
    expect(findOverlap(cup, inside, ORIGIN, 0.5)?.doubtful).toBe(true);
  });
});

describe('join', () => {
  const section = (radius: number, length: number, more: Partial<Section> = {}): Section => ({
    shape: 'round',
    radius,
    length,
    flexible: false,
    ...more,
  });
  const base = { position: [0, 0, 0] as Vec3, axis: [0, -1, 0] as Vec3, rotation: IDENTITY, source: 'test' };
  const cylinder = (gender: 'male' | 'female', sections: Section[], more: Partial<CylinderConnection> = {}): CylinderConnection => ({
    ...base,
    kind: 'cylinder',
    gender,
    sections,
    closed: { start: gender === 'male', end: gender === 'female' },
    slides: false,
    ...more,
  });
  const stud = cylinder('male', [section(6, 4)]);
  const hole = cylinder('female', [section(6, 4)]);
  const bar = cylinder('male', [section(4, 80)], { slides: true });
  const clip: ClipConnection = { ...base, kind: 'clip', radius: 4, length: 8, slides: true };

  it('joins a stud and a hole in the same place, and says how', () => {
    expect(join(stud, hole)).toMatchObject({ name: 'stud in hole', length: 4, radius: 6 });
    expect(join(hole, stud)?.name).toBe('stud in hole');
  });

  it('wants the stud pushed home and centered', () => {
    expect(join(stud, { ...hole, position: [0, -1, 0] })).toBeUndefined();
    expect(join(stud, { ...hole, position: [1, 0, 0] })).toBeUndefined();
    expect(join(stud, { ...hole, position: [0.3, 0, 0] })).toBeDefined();
  });

  it('does not join two studs, other sizes, or different groups', () => {
    expect(join(stud, stud)).toBeUndefined();
    expect(join(stud, cylinder('female', [section(4, 4)]))).toBeUndefined();
    expect(join(cylinder('male', [section(4, 4)]), hole)).toBeUndefined();
    expect(join(stud, { ...hole, group: 'other' })).toBeUndefined();
  });

  it('lets a bar sit anywhere along its hole or clip, but not beside it', () => {
    expect(join({ ...bar, position: [0, 33, 0] }, cylinder('female', [section(4, 4)]))?.name).toBe('bar in hole');
    expect(join({ ...bar, position: [0, 33, 0] }, clip)).toMatchObject({ name: 'clip on bar', length: 8 });
    expect(join({ ...bar, position: [0, 90, 0] }, clip)).toBeUndefined();
    expect(join({ ...bar, position: [2, 33, 0] }, clip)).toBeUndefined();
  });

  it('takes an axle in a cross hole only at quarter turns, and in a round hole at any angle', () => {
    const axle = cylinder('male', [section(6, 40, { shape: 'axle' })], { slides: true });
    const cross = cylinder('female', [section(6, 20, { shape: 'axle' })], { slides: true });
    const turned = (degrees: number): Mat3 => {
      const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
      return [c, 0, s, 0, 1, 0, -s, 0, c];
    };
    expect(join(axle, { ...cross, rotation: turned(90) })?.name).toBe('axle in hole');
    expect(join(axle, { ...cross, rotation: turned(45) })).toBeUndefined();
    expect(join(axle, { ...cylinder('female', [section(6, 20)]), rotation: turned(45) })).toBeDefined();
  });

  it('rests a stud on its shoulder when it is the end of a thicker peg', () => {
    const plate = cylinder('male', [section(10, 3), section(6, 4)], { slides: true, closed: { start: false, end: false } });
    expect(join(plate, { ...hole, position: [0, -3, 0] })?.name).toBe('stud in hole');
    expect(join(plate, { ...hole, position: [0, -5, 0] })).toBeUndefined();
  });

  it('names the shortest move that makes two shapes join', () => {
    expect(round(moveToJoin({ ...hole, position: [2, -1, 0] }, stud)!)).toEqual([-2, 1, 0]);
    expect(moveToJoin({ ...hole, position: [50, 0, 0] }, stud)).toBeUndefined();
  });
});
