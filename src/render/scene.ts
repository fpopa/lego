/** The three.js objects of a build. The app and the headless command both use this. */
import * as THREE from 'three';
import type { Color } from '../ldraw/colors.ts';
import { EDGE_OF, MAIN_COLOR, MAIN_EDGE } from '../ldraw/geometry.ts';
import type { Vec3 } from '../transform.ts';
import { depthOnly, edgeLines, letsThrough, plastic, shadowOnly, transparent } from './materials.ts';
import { smoothMeshes, type ColorMesh } from './mesh.ts';
import type { PartShape, RenderModel } from './model.ts';

/** Real bricks are a hair smaller than their grid. The gap, on each side in LDU, shows where parts meet. */
const GAP = 0.12;

/**
 * The studio draws a build in several passes. Each object is on the three.js layer of its pass:
 * solid parts, backdrop and floor first (0), then what belongs to transparent parts.
 */
export const LAYERS = { solid: 0, optics: 1, gloss: 2, depth: 3, edges: 4 } as const;

/** What casts the shadow of one kind of transparent part. */
export interface TransparentShadow {
  readonly mesh: THREE.Object3D;
  /** Share of red, green and blue light that passes. */
  readonly passes: readonly [number, number, number];
}

export interface BuildScene {
  /** In the scene's frame: y up, front toward +z, standing on y = 0. */
  readonly object: THREE.Group;
  /** Corners of every piece's bounding box, for framing. */
  readonly corners: readonly Vec3[];
  readonly radius: number;
  readonly center: THREE.Vector3;
  /** Empty when nothing is transparent. */
  readonly transparentShadows: readonly TransparentShadow[];
  /** Edge lines of the solid parts, and of the transparent ones. */
  readonly lines: { readonly solid: THREE.ShaderMaterial; readonly transparent: THREE.ShaderMaterial };
  dispose(): void;
}

export function buildScene(model: RenderModel): BuildScene {
  const colors = new Map(model.colors.map((c) => [c.code, c]));
  const colorOf = (code: number): Color => {
    const known = colors.get(code);
    if (known) return known;
    // 0x2RRGGBB is a color written out in the part itself.
    if (code >= 0x2000000 && code < 0x3000000) {
      const value = `#${(code & 0xffffff).toString(16).padStart(6, '0')}`;
      return { code, name: value, value, edge: '#333333', opacity: 1, luminance: 0, finish: 'solid' };
    }
    throw new Error(`No color ${code} in the LDraw color table`);
  };

  const solid = new Map<number, THREE.Material>();
  const clear = new Map<number, ReturnType<typeof transparent>>();
  const lines = { solid: edgeLines(), transparent: edgeLines() };
  const [caster, marker] = [shadowOnly(), depthOnly()];
  const object = new THREE.Group();
  const transparentShadows: TransparentShadow[] = [];
  const corners: Vec3[] = [];

  // LDraw has y down; half a turn around x puts it up and keeps left and right.
  const flip = new THREE.Matrix4().makeRotationX(Math.PI);
  const groups = new Map<string, { part: string; color: number; matrices: THREE.Matrix4[] }>();
  for (const { part, color, position: p, rotation: r } of model.pieces) {
    const { min, max } = model.parts[part]!.bounds;
    const matrix = new THREE.Matrix4()
      .set(r[0], r[1], r[2], p[0], r[3], r[4], r[5], p[1], r[6], r[7], r[8], p[2], 0, 0, 0, 1)
      .premultiply(flip);
    for (const x of [min[0], max[0]]) {
      for (const y of [min[1], max[1]]) {
        for (const z of [min[2], max[2]]) corners.push(new THREE.Vector3(x, y, z).applyMatrix4(matrix).toArray());
      }
    }
    const key = `${part} ${color}`;
    if (!groups.has(key)) groups.set(key, { part, color, matrices: [] });
    groups.get(key)!.matrices.push(matrix.multiply(shrink(min, max)));
  }

  const shapes = new Map<string, { meshes: ColorMesh[]; geometries: THREE.BufferGeometry[] }>();
  for (const { part, color, matrices } of groups.values()) {
    const shape = model.parts[part]!;
    let prepared = shapes.get(part);
    if (!prepared) {
      const meshes = smoothMeshes(shape as Parameters<typeof smoothMeshes>[0]);
      prepared = {
        meshes,
        geometries: meshes.map((m) =>
          new THREE.BufferGeometry()
            .setAttribute('position', new THREE.BufferAttribute(m.positions, 3))
            .setAttribute('normal', new THREE.BufferAttribute(m.normals, 3)),
        ),
      };
      shapes.set(part, prepared);
    }

    prepared.meshes.forEach((mesh, i) => {
      const own = colorOf(mesh.color === MAIN_COLOR ? color : mesh.color);
      const geometry = prepared.geometries[i]!;
      if (own.opacity >= 1) {
        if (!solid.has(own.code)) solid.set(own.code, plastic(own));
        const m = instances(geometry, solid.get(own.code)!, matrices);
        m.castShadow = m.receiveShadow = true;
        object.add(m);
        return;
      }
      if (!clear.has(own.code)) clear.set(own.code, transparent(own));
      const { optics, gloss } = clear.get(own.code)!;
      const front = instances(geometry, gloss, matrices, LAYERS.gloss);
      front.receiveShadow = true;
      const shadow = instances(geometry, caster, matrices);
      transparentShadows.push({ mesh: shadow, passes: letsThrough(own) });
      object.add(instances(geometry, optics, matrices, LAYERS.optics), front, instances(geometry, marker, matrices, LAYERS.depth), shadow);
    });

    const seeThrough = colorOf(color).opacity < 1;
    const edges = seeThrough
      ? instances(edgeGeometry(shape, color, colorOf), lines.transparent, matrices, LAYERS.edges)
      : instances(edgeGeometry(shape, color, colorOf), lines.solid, matrices);
    edges.renderOrder = 4;
    object.add(edges);
  }

  const box = new THREE.Box3().setFromPoints(corners.map((c) => new THREE.Vector3(...c)));
  object.position.y = -box.min.y;
  const lifted = corners.map((c): Vec3 => [c[0], c[1] - box.min.y, c[2]]);
  const sphere = box.translate(object.position).getBoundingSphere(new THREE.Sphere());

  return {
    object,
    corners: lifted,
    radius: sphere.radius,
    center: sphere.center,
    transparentShadows,
    lines,
    dispose() {
      object.traverse((o) => {
        if (!(o instanceof THREE.InstancedMesh)) return;
        o.geometry.dispose();
        o.dispose();
      });
      for (const m of [...solid.values(), ...[...clear.values()].flatMap((c) => [c.optics, c.gloss]), lines.solid, lines.transparent, caster, marker]) {
        m.dispose();
      }
    },
  };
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

function edgeGeometry(shape: PartShape, partColor: number, colorOf: (code: number) => Color): THREE.BufferGeometry {
  const always = shape.edgeColors.length;
  const total = always + shape.conditionalEdgeColors.length;
  const start = new Float32Array(total * 12);
  const end = new Float32Array(total * 12);
  const controlA = new Float32Array(total * 12);
  const controlB = new Float32Array(total * 12);
  const corner = new Float32Array(total * 8);
  const lineColor = new Float32Array(total * 16);
  const index = new Uint32Array(total * 6);
  const rgba = new Map<number, number[]>();
  const colorFor = (code: number): number[] => {
    let c = rgba.get(code);
    if (!c) rgba.set(code, (c = edgeRgba(code, partColor, colorOf)));
    return c;
  };

  for (let e = 0; e < total; e++) {
    const conditional = e >= always;
    const from = conditional ? shape.conditionalEdges : shape.edges;
    const o = conditional ? (e - always) * 12 : e * 6;
    const color = colorFor(conditional ? shape.conditionalEdgeColors[e - always]! : shape.edgeColors[e]!);
    for (let k = 0; k < 4; k++) {
      const v = e * 4 + k;
      start.set(from.subarray(o, o + 3), v * 3);
      end.set(from.subarray(o + 3, o + 6), v * 3);
      if (conditional) {
        controlA.set(from.subarray(o + 6, o + 9), v * 3);
        controlB.set(from.subarray(o + 9, o + 12), v * 3);
      }
      corner.set([k >> 1, k & 1 ? 1 : -1], v * 2);
      lineColor.set(color, v * 4);
    }
    index.set([0, 1, 2, 2, 1, 3].map((k) => e * 4 + k), e * 6);
  }
  return new THREE.BufferGeometry()
    .setAttribute('position', new THREE.BufferAttribute(start, 3))
    .setAttribute('end', new THREE.BufferAttribute(end, 3))
    .setAttribute('controlA', new THREE.BufferAttribute(controlA, 3))
    .setAttribute('controlB', new THREE.BufferAttribute(controlB, 3))
    .setAttribute('corner', new THREE.BufferAttribute(corner, 2))
    .setAttribute('lineColor', new THREE.BufferAttribute(lineColor, 4))
    .setIndex(new THREE.BufferAttribute(index, 1));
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
