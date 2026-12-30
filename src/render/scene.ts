/** The three.js objects of a build. The app and the headless command both use this. */
import * as THREE from 'three';
import type { Color } from '../ldraw/colors.ts';
import { EDGE_OF, MAIN_COLOR, MAIN_EDGE } from '../ldraw/geometry.ts';
import type { PlacedPart } from '../format/build.ts';
import type { Vec3 } from '../transform.ts';
import { boxOf, tellApart, type Box, type Move, type NewItem } from './marks.ts';
import { arrow, depthOnly, edgeLines, letsThrough, plastic, shadowOnly, transparent, type MarkUniforms } from './materials.ts';
import { pieceCorners, shapeId, type PartShape, type PartShapes, type RenderModel } from './model.ts';

/** Real bricks are a hair smaller than their grid. The gap, on each side in LDU, shows where parts meet. */
const GAP = 0.12;

/**
 * The studio draws a build in several passes. Each object is on the three.js layer of its pass:
 * solid parts, backdrop and floor first (0), then what belongs to transparent parts, then arrows.
 */
export const LAYERS = { solid: 0, optics: 1, gloss: 2, depth: 3, edges: 4, arrows: 5 } as const;

/** What casts the shadow of one kind of transparent part. */
export interface TransparentShadow {
  readonly mesh: THREE.Object3D;
  /** Share of red, green and blue light that passes. */
  readonly passes: readonly [number, number, number];
}

/**
 * The shapes and materials that scenes share. Preparing them takes time and making a scene from them
 * does not, so an app keeps one store and makes a new scene for each step.
 */
export class PartStore {
  readonly parts: PartShapes;
  /** Edge lines of the solid parts, and of the transparent ones. */
  readonly lines = { solid: edgeLines(), transparent: edgeLines() };
  readonly caster = shadowOnly();
  readonly marker = depthOnly();
  readonly #colors: ReadonlyMap<number, Color>;
  readonly #solid = new Map<number, THREE.Material>();
  readonly #transparent = new Map<number, ReturnType<typeof transparent>>();
  readonly #faces = new Map<string, { color: number; geometry: THREE.BufferGeometry }[]>();
  readonly #edgeShapes = new Map<string, THREE.BufferGeometry>();
  readonly #edges = new Map<string, THREE.BufferGeometry>();

  constructor({ parts, colors }: Pick<RenderModel, 'parts' | 'colors'>) {
    this.parts = parts;
    this.#colors = new Map(colors.map((c) => [c.code, c]));
  }

  color(code: number): Color {
    const known = this.#colors.get(code);
    if (known) return known;
    // 0x2RRGGBB is a color written out in the part itself.
    if (code >= 0x2000000 && code < 0x3000000) {
      const value = `#${(code & 0xffffff).toString(16).padStart(6, '0')}`;
      return { code, name: value, value, edge: '#333333', opacity: 1, luminance: 0, finish: 'solid' };
    }
    throw new Error(`No color ${code} in the LDraw color table`);
  }

  solid(color: Color): THREE.Material {
    let m = this.#solid.get(color.code);
    if (!m) this.#solid.set(color.code, (m = plastic(color)));
    return m;
  }

  transparent(color: Color): ReturnType<typeof transparent> {
    let m = this.#transparent.get(color.code);
    if (!m) this.#transparent.set(color.code, (m = transparent(color)));
    return m;
  }

  faces(part: string): readonly { color: number; geometry: THREE.BufferGeometry }[] {
    let faces = this.#faces.get(part);
    if (!faces) {
      faces = this.parts[part]!.meshes.map(({ color, positions, normals, index }) => ({
        color,
        geometry: new THREE.BufferGeometry()
          .setAttribute('position', new THREE.BufferAttribute(positions, 3))
          .setAttribute('normal', new THREE.BufferAttribute(normals, 3))
          .setIndex(new THREE.BufferAttribute(index, 1)),
      }));
      this.#faces.set(part, faces);
    }
    return faces;
  }

  edges(part: string, color: number): THREE.BufferGeometry {
    const key = `${part} ${color}`;
    let g = this.#edges.get(key);
    if (!g) {
      let shape = this.#edgeShapes.get(part);
      if (!shape) this.#edgeShapes.set(part, (shape = edgeShape(this.parts[part]!)));
      // Another geometry with the same buffers, but for the colors.
      g = new THREE.BufferGeometry().setIndex(shape.index);
      for (const [name, attribute] of Object.entries(shape.attributes)) g.setAttribute(name, attribute);
      g.setAttribute('lineColor', edgeColors(this.parts[part]!, color, (c) => this.color(c)));
      this.#edges.set(key, g);
    }
    return g;
  }
}

export interface BuildScene {
  /** In the scene's frame: y up, front toward +z. */
  readonly object: THREE.Group;
  /** The part of `object` with the new pieces. */
  readonly marked: THREE.Group;
  /** In the order in which the building order puts them on. */
  readonly newItems: readonly NewItem[];
  /** The groups in `marked` that move, for each what it moves like. */
  readonly movers: readonly { readonly group: THREE.Group; readonly move: Move }[];
  /** Items that are drawn through what hides them. Their arrows are faint. */
  showThrough(names: ReadonlySet<string>): void;
  /** Corners of every piece's bounding box, for framing. */
  readonly corners: readonly Vec3[];
  /** Height of the lowest point: where the floor is. */
  readonly floor: number;
  readonly radius: number;
  readonly center: THREE.Vector3;
  /** Empty when nothing is transparent. */
  readonly transparentShadows: readonly TransparentShadow[];
  readonly lines: PartStore['lines'];
  /** Frees what belongs to this scene. The store stays usable. */
  dispose(): void;
}

/** What a scene shows as new. */
export interface Marking {
  /** The name of what a piece goes on with, itself or a sub-assembly. Undefined: it was there before. */
  readonly itemOf: (piece: PlacedPart) => string | undefined;
  readonly moves?: readonly Move[];
}

export function buildScene(pieces: readonly PlacedPart[], store: PartStore, { itemOf, moves = [] }: Marking = { itemOf: () => undefined }): BuildScene {
  const object = new THREE.Group();
  const marked = new THREE.Group();
  object.add(marked);
  const movers = moves.map((move) => {
    const group = new THREE.Group();
    const mesh = arrowMesh(move);
    group.add(mesh);
    marked.add(group);
    return { group, move, arrow: mesh };
  });
  const moverOf = new Map(movers.flatMap(({ group, move }) => move.items.map((name) => [name, group] as const)));
  const newItems = new Map<string, NewItem & { readonly boxes: Box[] }>();
  const transparentShadows: TransparentShadow[] = [];
  const corners = pieces.flatMap((p) => pieceCorners(p, store.parts));

  // LDraw has y down; half a turn around x puts it up and keeps left and right.
  const flip = new THREE.Matrix4().makeRotationX(Math.PI);
  const groups = new Map<string, { part: string; color: number; to: THREE.Group; matrices: THREE.Matrix4[]; items: string[] }>();
  for (const piece of pieces) {
    const { color, position: p, rotation: r } = piece;
    const part = shapeId(piece);
    const { min, max } = store.parts[part]!.bounds;
    const matrix = new THREE.Matrix4()
      .set(r[0], r[1], r[2], p[0], r[3], r[4], r[5], p[1], r[6], r[7], r[8], p[2], 0, 0, 0, 1)
      .premultiply(flip)
      .multiply(shrink(min, max));
    const name = itemOf(piece);
    let to = object;
    if (name !== undefined) {
      to = moverOf.get(name) ?? marked;
      if (!newItems.has(name)) newItems.set(name, { name, boxes: [] });
      newItems.get(name)!.boxes.push(boxOf(pieceCorners(piece, store.parts)));
    }
    const key = `${part} ${color} ${to.id}`;
    if (!groups.has(key)) groups.set(key, { part, color, to, matrices: [], items: [] });
    const group = groups.get(key)!;
    group.matrices.push(matrix);
    if (name !== undefined) group.items.push(name);
  }

  const items = [...newItems.values()];
  const table = new MarkTable(items);
  for (const { part, color, to, matrices, items: names } of groups.values()) {
    const before = to.children.length;
    for (const face of store.faces(part)) {
      const own = store.color(face.color === MAIN_COLOR ? color : face.color);
      const { geometry } = face;
      if (own.opacity >= 1) {
        const m = instances(geometry, store.solid(own), matrices);
        m.castShadow = m.receiveShadow = true;
        to.add(m);
        continue;
      }
      const { optics, gloss } = store.transparent(own);
      const front = instances(geometry, gloss, matrices, LAYERS.gloss);
      front.receiveShadow = true;
      const shadow = instances(geometry, store.caster, matrices);
      transparentShadows.push({ mesh: shadow, passes: letsThrough(own) });
      to.add(instances(geometry, optics, matrices, LAYERS.optics), front, instances(geometry, store.marker, matrices, LAYERS.depth), shadow);
    }
    const seeThrough = store.color(color).opacity < 1;
    const edges = instances(store.edges(part, color), seeThrough ? store.lines.transparent : store.lines.solid, matrices, seeThrough ? LAYERS.edges : LAYERS.solid);
    edges.renderOrder = 4;
    to.add(edges);
    const first = to === object ? -1 : table.add(names);
    for (const mesh of to.children.slice(before)) table.useFor(mesh, first);
  }

  const box = new THREE.Box3().setFromPoints(corners.map((c) => new THREE.Vector3(...c)));
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  return {
    object,
    marked,
    newItems: items,
    movers,
    showThrough(names) {
      table.showThrough(names);
      // Drawn in full, the arrow would seem to point at what is in front.
      for (const { move, arrow: { material } } of movers) material.uniforms['faint']!.value = move.items.every((name) => names.has(name));
    },
    corners,
    floor: box.min.y,
    radius: sphere.radius,
    center: sphere.center,
    transparentShadows,
    lines: store.lines,
    dispose() {
      table.dispose();
      object.traverse((o) => {
        if (o instanceof THREE.InstancedMesh) o.dispose();
        else if (o instanceof THREE.Mesh && o.layers.isEnabled(LAYERS.arrows)) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
    },
  };
}

function arrowMesh({ arrow: { tip, way, length } }: Move): ReturnType<typeof arrow> {
  const mesh = arrow(new THREE.Vector3(...tip), new THREE.Vector3(...way), length);
  mesh.layers.set(LAYERS.arrows);
  return mesh;
}

/**
 * What the `marking` materials read, a row for each new piece: the kind of its mark, whether it is
 * drawn through what hides it, and the number of its item, from 1.
 */
class MarkTable {
  readonly #items: ReadonlyMap<string, { kind: number; number: number }>;
  readonly #names: string[] = [];
  #through: ReadonlySet<string> = new Set();
  #texture: THREE.DataTexture | undefined;

  constructor(items: readonly NewItem[]) {
    const kinds = tellApart(items);
    this.#items = new Map(items.map(({ name }, i) => [name, { kind: kinds[i]!, number: i + 1 }]));
  }

  /** Adds a row for each, and gives the number of the first. */
  add(names: readonly string[]): number {
    return this.#names.push(...names) - names.length;
  }

  showThrough(names: ReadonlySet<string>): void {
    this.#through = names;
    this.dispose();
  }

  useFor(mesh: THREE.Object3D, first: number): void {
    mesh.onBeforeRender = (_renderer, _scene, _camera, _geometry, material) => {
      if (!(material instanceof THREE.ShaderMaterial) || !('marks' in material.uniforms)) return;
      const uniforms = material.uniforms as unknown as MarkUniforms;
      uniforms.marks.value = this.#texture ??= this.#make();
      uniforms.first.value = first;
      material.uniformsNeedUpdate = true;
    };
  }

  dispose(): void {
    this.#texture?.dispose();
    this.#texture = undefined;
  }

  #make(): THREE.DataTexture {
    const rows = this.#names.flatMap((name) => {
      const { kind, number } = this.#items.get(name)!;
      return [kind, this.#through.has(name) ? 1 : 0, number, 0];
    });
    const texture = new THREE.DataTexture(Float32Array.from(rows.length > 0 ? rows : [0, 0, 0, 0]), Math.max(1, rows.length / 4), 1, THREE.RGBAFormat, THREE.FloatType);
    texture.needsUpdate = true;
    return texture;
  }
}

function instances(geometry: THREE.BufferGeometry, material: THREE.Material, matrices: readonly THREE.Matrix4[], layer: number = LAYERS.solid): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(geometry, material, matrices.length);
  matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
  mesh.frustumCulled = false;
  mesh.layers.set(layer);
  return mesh;
}

/** Makes a part smaller by GAP on every side, around its own middle. */
function shrink(min: Vec3, max: Vec3): THREE.Matrix4 {
  const factor = [0, 1, 2].map((i) => {
    const size = max[i]! - min[i]!;
    return size > 4 * GAP ? (size - 2 * GAP) / size : 1;
  });
  const middle = [0, 1, 2].map((i) => (min[i]! + max[i]!) / 2);
  return new THREE.Matrix4()
    .makeScale(factor[0]!, factor[1]!, factor[2]!)
    .setPosition(...(middle.map((m, i) => m * (1 - factor[i]!)) as [number, number, number]));
}

/** A quad for each edge, which the line material turns to the camera. The same in every color. */
function edgeShape(shape: PartShape): THREE.BufferGeometry {
  const always = shape.edgeColors.length;
  const total = always + shape.conditionalEdgeColors.length;
  const [start, end, controlA, controlB] = [0, 1, 2, 3].map(() => new Float32Array(total * 12)) as [Float32Array, Float32Array, Float32Array, Float32Array];
  const corner = new Float32Array(total * 8);
  const index = new Uint32Array(total * 6);
  // Plain loops: there are many edges, and this is most of the work of opening a build.
  for (let e = 0; e < total; e++) {
    const conditional = e >= always;
    const from = conditional ? shape.conditionalEdges : shape.edges;
    const o = conditional ? (e - always) * 12 : e * 6;
    for (let k = 0; k < 4; k++) {
      const v = e * 4 + k;
      for (let i = 0; i < 3; i++) {
        start[v * 3 + i] = from[o + i]!;
        end[v * 3 + i] = from[o + 3 + i]!;
        if (!conditional) continue;
        controlA[v * 3 + i] = from[o + 6 + i]!;
        controlB[v * 3 + i] = from[o + 9 + i]!;
      }
      corner[v * 2] = k >> 1;
      corner[v * 2 + 1] = k & 1 ? 1 : -1;
    }
    for (let i = 0; i < 6; i++) index[e * 6 + i] = e * 4 + QUAD[i]!;
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(start, 3))
    .setAttribute('end', new THREE.BufferAttribute(end, 3))
    .setAttribute('controlA', new THREE.BufferAttribute(controlA, 3))
    .setAttribute('controlB', new THREE.BufferAttribute(controlB, 3))
    .setAttribute('corner', new THREE.BufferAttribute(corner, 2))
    .setIndex(new THREE.BufferAttribute(index, 1));
}

const QUAD = [0, 1, 2, 2, 1, 3] as const;

function edgeColors(shape: PartShape, partColor: number, colorOf: (code: number) => Color): THREE.BufferAttribute {
  const codes = [shape.edgeColors, shape.conditionalEdgeColors];
  const out = new Float32Array((codes[0]!.length + codes[1]!.length) * 16);
  const rgba = new Map<number, number[]>();
  let at = 0;
  for (const list of codes) {
    for (const code of list) {
      let c = rgba.get(code);
      if (!c) rgba.set(code, (c = edgeRgba(code, partColor, colorOf)));
      for (let i = 0; i < 16; i++) out[at++] = c[i % 4]!;
    }
  }
  return new THREE.BufferAttribute(out, 4);
}

/** LDraw's edge colors, but see-through: at full strength the picture looks like a drawing. */
function edgeRgba(code: number, partColor: number, colorOf: (code: number) => Color): number[] {
  const base = code === MAIN_EDGE ? partColor : code >= EDGE_OF ? code - EDGE_OF : undefined;
  if (base === undefined) return [...new THREE.Color(colorOf(code === MAIN_COLOR ? partColor : code).value).toArray(), 1];
  const color = colorOf(base);
  // LDraw's edges for light transparent colors are brighter than the part and look drawn on it.
  if (color.opacity < 1) return [...new THREE.Color(color.value).multiplyScalar(0.3).toArray(), 0.4];
  return [...new THREE.Color(color.edge).toArray(), 0.55];
}
