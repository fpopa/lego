/** Flattens a part's tree of LDraw files into one list of triangles and edges. */
import { applyTransform, compose, determinant, ORIGIN, type Transform, type Vec3 } from '../transform.ts';
import type { LDrawFile } from './file.ts';

/** In `triangleColors`: the color the build gives the part. */
export const MAIN_COLOR = 16;
/** In edge colors: the edge color that belongs to the part's own color. */
export const MAIN_EDGE = 24;
/** Added to a color code in edge colors: "the edge color that belongs to this color". */
export const EDGE_OF = 0x1000_0000;

/** All coordinates in LDU, in the part's own frame (y points down). */
export interface PartGeometry {
  /** 9 numbers per triangle, counter-clockwise seen from outside. */
  readonly triangles: Float64Array;
  /** One per triangle: MAIN_COLOR, an LDraw code, or a direct color 0x2RRGGBB. */
  readonly triangleColors: Int32Array;
  /** Edges that are always drawn: 6 numbers each. */
  readonly edges: Float64Array;
  /** One per edge: MAIN_EDGE, EDGE_OF + a code, or a plain color code. */
  readonly edgeColors: Int32Array;
  /**
   * Edges of curved faces, drawn only as an outline: 12 numbers each, the two ends and two control
   * points. Draw when both control points are on the same side of the line on screen.
   */
  readonly conditionalEdges: Float64Array;
  readonly conditionalEdgeColors: Int32Array;
  /** Of the faces. */
  readonly bounds: { readonly min: Vec3; readonly max: Vec3 };
  /** False when some file does not declare the front of its faces, so triangles may face inward. */
  readonly windingKnown: boolean;
}

export function buildGeometry(root: string, load: (name: string) => LDrawFile): PartGeometry {
  const triangles: number[] = [];
  const triangleColors: number[] = [];
  const edges: number[] = [];
  const edgeColors: number[] = [];
  const conditional: number[] = [];
  const conditionalColors: number[] = [];
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  let windingKnown = true;

  const visit = (name: string, at: Transform, color: number, flipped: boolean, trail: readonly string[]): void => {
    if (trail.includes(name)) throw new Error(`LDraw file includes itself: ${[...trail, name].join(' > ')}`);
    const file = load(name);
    const inner = [...trail, name];
    const edgeColor = color === MAIN_COLOR ? MAIN_EDGE : EDGE_OF + color;

    for (const line of file.lines) {
      if (line.kind === 'ref') {
        const mirrored = determinant(line.rotation) < 0;
        const next = line.color === MAIN_COLOR ? color : line.color;
        visit(line.file, compose(at, line), next, flipped !== (line.invert !== mirrored), inner);
        continue;
      }
      const p = line.points.map((v) => applyTransform(at, v));
      if (line.kind === 2 || line.kind === 5) {
        const c = line.color === MAIN_EDGE ? edgeColor : line.color === MAIN_COLOR ? color : line.color;
        (line.kind === 2 ? edges : conditional).push(...p.flat());
        (line.kind === 2 ? edgeColors : conditionalColors).push(c);
        continue;
      }
      if (!file.certified) windingKnown = false;
      if (flipped) p.reverse();
      for (const v of p) {
        for (const i of [0, 1, 2] as const) {
          min[i] = Math.min(min[i], v[i]);
          max[i] = Math.max(max[i], v[i]);
        }
      }
      const c = line.color === MAIN_COLOR ? color : line.color;
      for (let i = 2; i < p.length; i++) {
        triangles.push(...p[0]!, ...p[i - 1]!, ...p[i]!);
        triangleColors.push(c);
      }
    }
  };
  visit(root, ORIGIN, MAIN_COLOR, false, []);

  return {
    triangles: Float64Array.from(triangles),
    triangleColors: Int32Array.from(triangleColors),
    edges: Float64Array.from(edges),
    edgeColors: Int32Array.from(edgeColors),
    conditionalEdges: Float64Array.from(conditional),
    conditionalEdgeColors: Int32Array.from(conditionalColors),
    bounds: triangles.length > 0 ? { min, max } : { min: [0, 0, 0], max: [0, 0, 0] },
    windingKnown,
  };
}
