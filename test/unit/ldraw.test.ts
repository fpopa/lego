import { describe, expect, it } from 'vitest';
import { EDGE_OF, MAIN_COLOR, MAIN_EDGE } from '../../src/ldraw/geometry.ts';
import { fakeLibrary } from './fake-library.ts';

// One triangle in the plane z = 0 whose front (counter-clockwise side) faces +z.
const TRIANGLE = '0 Triangle\r\n0 BFC CERTIFY CCW\r\n3 16 0 0 0 1 0 0 0 1 0\r\n2 24 0 0 0 1 0 0\r\n';
const part = (...lines: string[]) => ['0 Part', '0 BFC CERTIFY CCW', ...lines].join('\n');
const PLACE = '1 16 0 0 0 1 0 0 0 1 0 0 0 1 tri.dat';

/** The z the first triangle's front faces. */
function frontZ(t: Float64Array): number {
  const [x0, y0, , x1, y1, , x2, y2] = t as unknown as number[];
  return Math.sign((x1! - x0!) * (y2! - y0!) - (y1! - y0!) * (x2! - x0!));
}

describe('geometry', () => {
  it('turns faces outward through mirroring, inversion and clockwise files', () => {
    const front = (...lines: string[]) =>
      frontZ(fakeLibrary({ 'tri.dat': TRIANGLE, 'x.dat': part(...lines) }).geometry('x').triangles);
    expect(front(PLACE)).toBe(1);
    expect(front('0 BFC INVERTNEXT', PLACE)).toBe(-1);
    // Mirroring in x keeps the front at +z.
    expect(front('1 16 0 0 0 -1 0 0 0 1 0 0 0 1 tri.dat')).toBe(1);
    // Mirroring in z turns it to -z.
    expect(front('1 16 0 0 0 1 0 0 0 1 0 0 0 -1 tri.dat')).toBe(-1);
    expect(front('0 BFC CW', '3 16 0 0 0 1 0 0 0 1 0')).toBe(-1);
  });

  it('inverts only the next line', () => {
    const lib = fakeLibrary({ 'tri.dat': TRIANGLE, 'x.dat': part('0 BFC INVERTNEXT', PLACE, PLACE) });
    const { triangles } = lib.geometry('x');
    expect([frontZ(triangles), frontZ(triangles.slice(9))]).toEqual([-1, 1]);
  });

  it('passes colors down, and keeps the part color open', () => {
    const lib = fakeLibrary({
      'tri.dat': TRIANGLE,
      'x.dat': part(PLACE, PLACE.replace('1 16', '1 4'), '3 0x2FF0000 0 0 0 1 0 0 0 1 0'),
    });
    const g = lib.geometry('x');
    expect([...g.triangleColors]).toEqual([MAIN_COLOR, 4, 0x2ff0000]);
    expect([...g.edgeColors]).toEqual([MAIN_EDGE, EDGE_OF + 4]);
  });

  it('splits quads, places sub-files, measures bounds', () => {
    const lib = fakeLibrary({
      's/q.dat': part('4 16 0 0 0 1 0 0 1 1 0 0 1 0'),
      'x.dat': part('1 16 10 20 30 2 0 0 0 1 0 0 0 1 S\\Q.DAT'),
    });
    const g = lib.geometry('x');
    expect(g.triangleColors).toHaveLength(2);
    expect(g.bounds).toEqual({ min: [10, 20, 30], max: [12, 21, 30] });
    expect(g.windingKnown).toBe(true);
  });

  it('uses the plain faces of a textured part', () => {
    const lib = fakeLibrary({
      'x.dat': part('0 !TEXMAP START PLANAR 0 0 0 1 0 0 0 1 0 a.png', '0 !: 3 16 0 0 0 1 0 0 0 1 0', '0 !TEXMAP FALLBACK', '3 16 0 0 0 1 0 0 0 1 0', '0 !TEXMAP END'),
    });
    expect(lib.geometry('x').triangleColors).toHaveLength(1);
  });

  it('says which file is missing', () => {
    expect(() => fakeLibrary({ 'x.dat': part(PLACE) }).geometry('x')).toThrow('no file "tri.dat"');
  });

  it('follows renamed parts', () => {
    const lib = fakeLibrary({ 'old.dat': '0 ~Moved to new\n1 16 0 0 0 1 0 0 0 1 0 0 0 1 new.dat', 'new.dat': TRIANGLE });
    expect(lib.movedTo('old')).toBe('new');
    expect(lib.geometry('old').triangleColors).toHaveLength(1);
  });
});

describe('colors', () => {
  const { colors } = fakeLibrary({});

  it('reads value, edge, opacity, finish and the LEGO number', () => {
    expect(colors.get(4)).toEqual({
      code: 4,
      name: 'Red',
      value: '#b40000',
      edge: '#333333',
      opacity: 1,
      luminance: 0,
      finish: 'solid',
      legoId: 21,
    });
    expect(colors.get(256)?.finish).toBe('rubber');
  });

  it('reads an edge given as another color, and does not carry a LEGO number over', () => {
    expect(colors.get(36)).toMatchObject({ edge: '#b40000', opacity: 128 / 255 });
    expect(colors.get(36)).not.toHaveProperty('legoId');
  });

  it('does not take the color of the glitter for the color of the part', () => {
    expect(colors.get(114)).toMatchObject({ value: '#df6695', finish: 'glitter' });
  });
});
