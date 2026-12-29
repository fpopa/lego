/** Turns a part's triangles into smooth-shaded meshes, one per color. No three.js here. */
import type { PartGeometry } from '../ldraw/geometry.ts';

export interface ColorMesh {
  /** MAIN_COLOR, or the color the part itself fixes, as for a print. */
  readonly color: number;
  /** 3 numbers per vertex. */
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  /** 3 vertices per triangle. */
  readonly index: Uint32Array;
}

/** Faces that meet at less than this are one curved surface, unless LDraw draws an edge there. */
const CREASE = Math.cos((35 * Math.PI) / 180);
/** Where LDraw itself says the surface is curved, by a conditional edge, coarser facets are smoothed too. */
const CREASE_CURVED = Math.cos((65 * Math.PI) / 180);

type Mesh = Pick<PartGeometry, 'triangles' | 'triangleColors' | 'edges' | 'conditionalEdges'>;

export function smoothMeshes(part: Mesh): ColorMesh[] {
  const { triangles: t, triangleColors } = part;
  const count = triangleColors.length;

  const ids = new Map<number | string, number>();
  const pointId = (a: ArrayLike<number>, i: number): number => {
    const [x, y, z] = [Math.round(a[i]! * 50), Math.round(a[i + 1]! * 50), Math.round(a[i + 2]! * 50)];
    // One number is much faster than text, and holds three coordinates of up to 1300 LDU.
    const fits = Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) < 65536;
    const key = fits ? ((x + 65536) * 131072 + y + 65536) * 131072 + z + 65536 : `${x},${y},${z}`;
    let id = ids.get(key);
    if (id === undefined) ids.set(key, (id = ids.size));
    return id;
  };
  const edgeKey = (a: number, b: number): number => (a < b ? a * 0x4000000 + b : b * 0x4000000 + a);
  const edgeSet = (lines: ArrayLike<number>, stride: number): Set<number> => {
    const set = new Set<number>();
    for (let i = 0; i < lines.length; i += stride) set.add(edgeKey(pointId(lines, i), pointId(lines, i + 3)));
    return set;
  };
  const hard = edgeSet(part.edges, 6);
  const curved = edgeSet(part.conditionalEdges, 12);

  const faceNormals = new Float64Array(count * 3);
  const cornerIds = new Int32Array(count * 3);
  for (let f = 0; f < count; f++) {
    const o = f * 9;
    const [ux, uy, uz] = [t[o + 3]! - t[o]!, t[o + 4]! - t[o + 1]!, t[o + 5]! - t[o + 2]!];
    const [vx, vy, vz] = [t[o + 6]! - t[o]!, t[o + 7]! - t[o + 1]!, t[o + 8]! - t[o + 2]!];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const size = Math.hypot(...n) || 1;
    for (let k = 0; k < 3; k++) {
      faceNormals[f * 3 + k] = n[k]! / size;
      cornerIds[f * 3 + k] = pointId(t, o + k * 3);
    }
  }

  // Corners whose faces continue into each other share one normal.
  const parent = Int32Array.from({ length: count * 3 }, (_, i) => i);
  const root = (i: number): number => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!;
    return i;
  };
  const open = new Map<number, number[]>();
  for (let f = 0; f < count; f++) {
    for (let k = 0; k < 3; k++) {
      const [a, b] = [f * 3 + k, f * 3 + ((k + 1) % 3)];
      const key = edgeKey(cornerIds[a]!, cornerIds[b]!);
      if (hard.has(key)) continue;
      const limit = curved.has(key) ? CREASE_CURVED : CREASE;
      const others = open.get(key);
      if (!others) {
        open.set(key, [a, b]);
        continue;
      }
      for (let i = 0; i < others.length; i += 2) {
        const [c, d] = [others[i]!, others[i + 1]!];
        const g = Math.floor(c / 3) * 3;
        const cos = faceNormals[f * 3]! * faceNormals[g]! + faceNormals[f * 3 + 1]! * faceNormals[g + 1]! + faceNormals[f * 3 + 2]! * faceNormals[g + 2]!;
        if (cos < limit) continue;
        const [sameAsA, sameAsB] = cornerIds[c] === cornerIds[a] ? [c, d] : [d, c];
        parent[root(a)] = root(sameAsA);
        parent[root(b)] = root(sameAsB);
      }
      others.push(a, b);
    }
  }

  const sums = new Float64Array(count * 9);
  for (let f = 0; f < count; f++) {
    for (let k = 0; k < 3; k++) {
      const r = root(f * 3 + k) * 3;
      const angle = cornerAngle(t, f * 9, k);
      for (let i = 0; i < 3; i++) sums[r + i]! += faceNormals[f * 3 + i]! * angle;
    }
  }

  const byColor = new Map<number, number[]>();
  for (let f = 0; f < count; f++) {
    const list = byColor.get(triangleColors[f]!);
    if (list) list.push(f);
    else byColor.set(triangleColors[f]!, [f]);
  }
  return [...byColor].map(([color, faces]) => {
    // Corners that share a normal are at the same point, so they are one vertex.
    const vertices = new Map<number, number>();
    const index = new Uint32Array(faces.length * 3);
    const corners: number[] = [];
    faces.forEach((f, at) => {
      for (let k = 0; k < 3; k++) {
        const r = root(f * 3 + k);
        let v = vertices.get(r);
        if (v === undefined) {
          vertices.set(r, (v = corners.length));
          corners.push(f * 3 + k);
        }
        index[at * 3 + k] = v;
      }
    });
    const positions = new Float32Array(corners.length * 3);
    const normals = new Float32Array(corners.length * 3);
    corners.forEach((c, v) => {
      const r = root(c) * 3;
      const size = Math.hypot(sums[r]!, sums[r + 1]!, sums[r + 2]!) || 1;
      for (let i = 0; i < 3; i++) {
        positions[v * 3 + i] = t[c * 3 + i]!;
        normals[v * 3 + i] = sums[r + i]! / size;
      }
    });
    return { color, positions, normals, index };
  });
}

function cornerAngle(t: ArrayLike<number>, o: number, corner: number): number {
  const at = (k: number, i: number): number => t[o + ((corner + k) % 3) * 3 + i]!;
  const u = [0, 1, 2].map((i) => at(1, i) - at(0, i));
  const v = [0, 1, 2].map((i) => at(2, i) - at(0, i));
  const size = Math.hypot(...u) * Math.hypot(...v);
  if (size === 0) return 0;
  return Math.acos(Math.min(1, Math.max(-1, (u[0]! * v[0]! + u[1]! * v[1]! + u[2]! * v[2]!) / size)));
}
