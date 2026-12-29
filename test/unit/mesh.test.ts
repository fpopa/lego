import { describe, expect, it } from 'vitest';
import { smoothMeshes } from '../../src/render/mesh.ts';

/** Two unit squares sharing the edge x = 0, the second bent down by `degrees`. */
function fold(degrees: number, edge: 'none' | 'hard' | 'curved') {
  const [c, s] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  const quad = (x: number, z: number) => [0, 0, 0, x, 0, z, x, 1, z, 0, 0, 0, x, 1, z, 0, 1, 0];
  const flip = quad(-1, 0);
  const left = [...flip.slice(0, 3), ...flip.slice(6, 9), ...flip.slice(3, 6), ...flip.slice(9, 12), ...flip.slice(15, 18), ...flip.slice(12, 15)];
  const line = [0, 0, 0, 0, 1, 0];
  return smoothMeshes({
    triangles: Float64Array.from([...left, ...quad(c, -s)]),
    triangleColors: Int32Array.from([16, 16, 16, 4]),
    edges: Float64Array.from(edge === 'hard' ? line : []),
    conditionalEdges: Float64Array.from(edge === 'curved' ? [...line, -1, 0, 0, c, 0, -s] : []),
  });
}

/** How far the normal at the fold leans from the flat side's, in degrees. */
const lean = (m: ReturnType<typeof fold>) => {
  const { normals, index } = m[0]!;
  return (Math.acos(Math.min(1, normals[index[0]! * 3 + 2]!)) * 180) / Math.PI;
};

describe('smoothMeshes', () => {
  it('shades a gentle bend as one curve', () => expect(lean(fold(22.5, 'none'))).toBeCloseTo(11.25));
  it('keeps a bend sharp where LDraw draws an edge', () => expect(lean(fold(22.5, 'hard'))).toBeCloseTo(0));
  it('keeps a strong bend sharp', () => expect(lean(fold(45, 'none'))).toBeCloseTo(0));
  it('smooths a strong bend that LDraw calls curved', () => expect(lean(fold(45, 'curved'))).toBeCloseTo(22.5));
  it('shares the vertices of a flat face', () => {
    // Four corners each, for two flat squares with a sharp fold; the second square has two colors.
    expect(fold(45, 'none').map((m) => m.positions.length / 3)).toEqual([7, 3]);
  });
  it('splits by color, and keeps shading across the split', () => {
    const meshes = fold(22.5, 'none');
    expect(meshes.map((m) => [m.color, m.index.length])).toEqual([[16, 9], [4, 3]]);
  });
});
