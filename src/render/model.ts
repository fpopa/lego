/** Everything a picture of a build needs, in a form that can be sent to a browser. */
import type { PlacedPart } from '../format/build.ts';
import type { Color } from '../ldraw/colors.ts';
import type { Library } from '../ldraw/library.ts';
import { applyTransform, type Vec3 } from '../transform.ts';
import { smoothMeshes, type ColorMesh } from './mesh.ts';

export interface PartShape {
  /** In the part's own frame, LDU. */
  readonly bounds: { readonly min: Vec3; readonly max: Vec3 };
  readonly meshes: readonly ColorMesh[];
  /** These four are as in PartGeometry. */
  readonly edges: Float32Array;
  readonly edgeColors: Int32Array;
  readonly conditionalEdges: Float32Array;
  readonly conditionalEdgeColors: Int32Array;
}

export type PartShapes = Readonly<Record<string, PartShape>>;

export interface RenderModel {
  readonly pieces: readonly PlacedPart[];
  /** By `shapeId`. */
  readonly parts: PartShapes;
  readonly colors: readonly Color[];
}

/** A piece's LDraw id, and with it the colors of the arms and hands when those are not the torso's. */
export function shapeId({ part, yours: { arms, hands } = { part: '' } }: Pick<PlacedPart, 'part' | 'yours'>): string {
  return arms === undefined && hands === undefined ? part : `${part}@${arms ?? ''}@${hands ?? ''}`;
}

/** `shapeOf` gives the shapes when they have been worked out before. */
export function renderModel(pieces: readonly PlacedPart[], library: Library, shapeOf = (part: string): PartShape => partShape(part, library)): RenderModel {
  const parts: Record<string, PartShape> = {};
  for (const id of pieces.map(shapeId)) parts[id] ??= shapeOf(id);
  return { pieces, parts, colors: [...library.colors.values()] };
}

export function partShape(part: string, library: Library): PartShape {
  const g = library.geometry(part, 'fine');
  return {
    bounds: g.bounds,
    meshes: smoothMeshes(g),
    edges: Float32Array.from(g.edges),
    edgeColors: g.edgeColors,
    conditionalEdges: Float32Array.from(g.conditionalEdges),
    conditionalEdgeColors: g.conditionalEdgeColors,
  };
}

/** The corners of a piece's bounding box in the scene's frame: y up, and the build's front toward +z. */
export function pieceCorners(piece: PlacedPart, parts: PartShapes): Vec3[] {
  const { min, max } = parts[shapeId(piece)]!.bounds;
  const out: Vec3[] = [];
  for (const x of [min[0], max[0]]) {
    for (const y of [min[1], max[1]]) {
      for (const z of [min[2], max[2]]) {
        const p = applyTransform(piece, [x, y, z]);
        out.push([p[0], -p[1], -p[2]]);
      }
    }
  }
  return out;
}

const ARRAYS = { Float32Array, Int32Array, Uint32Array };
type ArrayName = keyof typeof ARRAYS;

/**
 * Packs any data with number arrays in it: the length of a JSON text, the text with each array
 * replaced by where it is, then the arrays. JSON alone would be several times larger and slower.
 */
export function pack(data: unknown): Uint8Array {
  const arrays: ArrayBufferView[] = [];
  let at = 0;
  const text = JSON.stringify(data, (_, value: unknown) => {
    if (!ArrayBuffer.isView(value)) return value;
    const place = { array: value.constructor.name, at, length: value.byteLength / 4 };
    if (!(place.array in ARRAYS)) throw new Error(`Cannot pack a ${place.array}`);
    arrays.push(value);
    at += value.byteLength;
    return place;
  });
  const header = new TextEncoder().encode(text);
  const start = 4 + Math.ceil(header.length / 4) * 4;
  const out = new Uint8Array(start + at);
  new DataView(out.buffer).setUint32(0, header.length, true);
  out.set(header, 4);
  let offset = start;
  for (const a of arrays) {
    out.set(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), offset);
    offset += a.byteLength;
  }
  return out;
}

export function unpack(bytes: ArrayBuffer): unknown {
  const length = new DataView(bytes).getUint32(0, true);
  const start = 4 + Math.ceil(length / 4) * 4;
  return JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, length)), (_, value: unknown) => {
    if (typeof value !== 'object' || value === null || !('array' in value)) return value;
    const place = value as { array: ArrayName; at: number; length: number };
    return new ARRAYS[place.array](bytes, start + place.at, place.length);
  });
}
