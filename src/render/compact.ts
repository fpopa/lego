/**
 * Part shapes in a tenth of the bytes, for sending them over a network. Places are rounded to 0.02 LDU, 0.008 mm, and
 * directions to about half a degree: neither can be seen. Runs in a browser too.
 */
import type { ColorMesh } from './mesh.ts';
import { pack, unpack, type PartShape, type PartShapes } from './model.ts';

/** Places in an LDU. The same grid as in mesh.ts, so that what met there still meets. */
const GRID = 50;
/** Steps for each of the two numbers that a direction is told by. */
const TURNS = 127;

/** What cannot be told from the numbers: for each mesh its color, and how many numbers it has. */
interface Outline {
  readonly bounds: PartShape['bounds'];
  readonly meshes: readonly { readonly color: number; readonly corners: number; readonly triangles: number }[];
  readonly edges: number;
  readonly conditionalEdges: number;
}

/** Any data with part shapes in it, as `pack` gives it but smaller, and best sent compressed. */
export function packSmall<T extends { readonly parts: PartShapes }>({ parts, ...rest }: T): Uint8Array {
  const out = new Writer();
  const outlines: Record<string, Outline> = {};
  for (const [id, shape] of Object.entries(parts)) {
    for (const { positions, normals, index } of shape.meshes) {
      out.row(positions, 3, GRID);
      const turns = new Float32Array((normals.length / 3) * 2);
      for (let i = 0; i < normals.length / 3; i++) turns.set(flat(normals[3 * i]!, normals[3 * i + 1]!, normals[3 * i + 2]!), 2 * i);
      out.row(turns, 2, TURNS);
      out.row(index, 1, 1);
    }
    out.row(shape.edges, 3, GRID);
    out.row(shape.edgeColors, 1, 1);
    out.row(shape.conditionalEdges, 3, GRID);
    out.row(shape.conditionalEdgeColors, 1, 1);
    outlines[id] = {
      bounds: shape.bounds,
      meshes: shape.meshes.map(({ color, positions, index }) => ({ color, corners: positions.length / 3, triangles: index.length / 3 })),
      edges: shape.edges.length / 6,
      conditionalEdges: shape.conditionalEdges.length / 12,
    };
  }
  return pack({ ...rest, outlines, numbers: out.words() });
}

export function unpackSmall(bytes: ArrayBuffer): unknown {
  const { outlines, numbers, ...rest } = unpack(bytes) as { outlines: Record<string, Outline>; numbers: Uint32Array };
  const from = new Reader(numbers);
  const parts: Record<string, PartShape> = {};
  for (const [id, outline] of Object.entries(outlines)) {
    const meshes = outline.meshes.map(({ color, corners, triangles }): ColorMesh => {
      const positions = from.row(new Float32Array(3 * corners), 3, GRID);
      const turns = from.row(new Float32Array(2 * corners), 2, TURNS);
      const normals = new Float32Array(3 * corners);
      for (let i = 0; i < corners; i++) {
        const [u, v] = [turns[2 * i]!, turns[2 * i + 1]!];
        const z = 1 - Math.abs(u) - Math.abs(v);
        const x = z >= 0 ? u : (1 - Math.abs(v)) * (u < 0 ? -1 : 1);
        const y = z >= 0 ? v : (1 - Math.abs(u)) * (v < 0 ? -1 : 1);
        const size = Math.sqrt(x * x + y * y + z * z);
        normals[3 * i] = x / size;
        normals[3 * i + 1] = y / size;
        normals[3 * i + 2] = z / size;
      }
      return { color, positions, normals, index: from.row(new Uint32Array(3 * triangles), 1, 1) };
    });
    parts[id] = {
      bounds: outline.bounds,
      meshes,
      edges: from.row(new Float32Array(6 * outline.edges), 3, GRID),
      edgeColors: from.row(new Int32Array(outline.edges), 1, 1),
      conditionalEdges: from.row(new Float32Array(12 * outline.conditionalEdges), 3, GRID),
      conditionalEdgeColors: from.row(new Int32Array(outline.conditionalEdges), 1, 1),
    };
  }
  return { ...rest, parts };
}

/** A direction as two numbers from -1 to 1: where it meets an octahedron, whose lower half is folded out. */
function flat(x: number, y: number, z: number): [number, number] {
  const size = Math.abs(x) + Math.abs(y) + Math.abs(z) || 1;
  const [u, v] = [x / size, y / size];
  return z >= 0 ? [u, v] : [(1 - Math.abs(v)) * (u < 0 ? -1 : 1), (1 - Math.abs(u)) * (v < 0 ? -1 : 1)];
}

/**
 * Whole numbers, each as its difference from the one a `stride` before it, one coordinate after the other: neighbours are
 * near each other, so most take one byte.
 */
class Writer {
  #bytes = new Uint8Array(1 << 16);
  #at = 0;

  row(values: ArrayLike<number>, stride: number, scale: number): void {
    for (let first = 0; first < stride; first++) {
      let last = 0;
      for (let i = first; i < values.length; i += stride) {
        const value = Math.round(values[i]! * scale);
        this.#put(value - last);
        last = value;
      }
    }
  }

  /** Seven bits to a byte, the sign in the lowest. Differences have up to 30 bits. */
  #put(difference: number): void {
    if (Math.abs(difference) >= 2 ** 30) throw new Error(`${difference} is too large a step to pack`);
    if (this.#at + 8 > this.#bytes.length) {
      const larger = new Uint8Array(2 * this.#bytes.length);
      larger.set(this.#bytes);
      this.#bytes = larger;
    }
    let rest = difference < 0 ? -2 * difference - 1 : 2 * difference;
    while (rest > 127) {
      this.#bytes[this.#at++] = 128 + (rest % 128);
      rest = Math.floor(rest / 128);
    }
    this.#bytes[this.#at++] = rest;
  }

  /** In the arrays that `pack` takes. */
  words(): Uint32Array {
    return new Uint32Array(this.#bytes.slice(0, Math.ceil(this.#at / 4) * 4).buffer);
  }
}

class Reader {
  readonly #bytes: Uint8Array;
  #at = 0;

  constructor(words: Uint32Array) {
    this.#bytes = new Uint8Array(words.buffer, words.byteOffset, words.byteLength);
  }

  /** One plain loop, without calls: there are millions of these numbers, and a phone has to wait for them. */
  row<T extends Float32Array | Int32Array | Uint32Array>(into: T, stride: number, scale: number): T {
    const bytes = this.#bytes;
    let at = this.#at;
    for (let first = 0; first < stride; first++) {
      let last = 0;
      for (let i = first; i < into.length; i += stride) {
        let [byte, shift] = [bytes[at++]!, 7];
        let value = byte & 127;
        while (byte > 127) {
          byte = bytes[at++]!;
          value |= (byte & 127) << shift;
          shift += 7;
        }
        last += (value >>> 1) ^ -(value & 1);
        into[i] = last / scale;
      }
    }
    if (at > bytes.length) throw new Error('The shapes of the parts end too early');
    this.#at = at;
    return into;
  }
}
