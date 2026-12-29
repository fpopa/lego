/** Everything a picture of a build needs, in a form that can be sent to a browser as JSON. */
import type { PlacedPart } from '../format/build.ts';
import type { Color } from '../ldraw/colors.ts';
import type { PartGeometry } from '../ldraw/geometry.ts';
import type { Library } from '../ldraw/library.ts';
import type { Vec3 } from '../transform.ts';

export interface PartShape extends Pick<PartGeometry, 'edges' | 'edgeColors' | 'conditionalEdges' | 'conditionalEdgeColors' | 'triangles' | 'triangleColors'> {
  readonly bounds: { readonly min: Vec3; readonly max: Vec3 };
}

export interface RenderModel {
  readonly pieces: readonly PlacedPart[];
  /** By LDraw id. */
  readonly parts: Readonly<Record<string, PartShape>>;
  readonly colors: readonly Color[];
}

export function renderModel(pieces: readonly PlacedPart[], library: Library): RenderModel {
  const parts: Record<string, PartShape> = {};
  for (const { part } of pieces) {
    if (part in parts) continue;
    const { windingKnown: _, ...shape } = library.geometry(part, 'fine');
    parts[part] = shape;
  }
  return { pieces, parts, colors: [...library.colors.values()] };
}

const ARRAYS = { triangles: Float32Array, edges: Float32Array, conditionalEdges: Float32Array, triangleColors: Int32Array, edgeColors: Int32Array, conditionalEdgeColors: Int32Array } as const;

/** Arrays of numbers become base64, which is far smaller and faster than JSON lists. Node only. */
export function encodeModel(model: RenderModel): string {
  return JSON.stringify(model, (key, value: unknown) => {
    if (!(key in ARRAYS)) return value;
    const array = ARRAYS[key as keyof typeof ARRAYS].from(value as ArrayLike<number>);
    return Buffer.from(array.buffer, array.byteOffset, array.byteLength).toString('base64');
  });
}

export function decodeModel(text: string): RenderModel {
  return JSON.parse(text, (key, value: unknown) =>
    key in ARRAYS ? new ARRAYS[key as keyof typeof ARRAYS](Uint8Array.fromBase64(value as string).buffer) : value,
  ) as RenderModel;
}
