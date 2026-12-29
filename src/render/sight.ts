/** How well pieces can be seen from a side, measured by drawing them small. */
import * as THREE from 'three';
import { dot } from '../transform.ts';
import { LAYERS, type BuildScene } from './scene.ts';
import { axes, type View } from './views.ts';

const SIZE = 192;

const target = new THREE.WebGLRenderTarget(SIZE, SIZE);
/** Colors each instance with its number, counted from 1. */
const numbered = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL3,
  uniforms: { first: { value: 0 } },
  vertexShader: /* glsl */ `
    uniform float first;
    flat out float piece;
    void main() {
      piece = first < 0.0 ? 0.0 : first + float( gl_InstanceID ) + 1.0;
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4( position, 1.0 );
    }`,
  fragmentShader: /* glsl */ `
    flat in float piece;
    out vec4 color;
    void main() { color = vec4( mod( piece, 256.0 ), floor( piece / 256.0 ), 0.0, 255.0 ) / 255.0; }`,
  side: THREE.DoubleSide,
});

/**
 * For each marked piece, the share of it that the unmarked ones leave in view, between 0 and 1.
 * Transparent pieces hide nothing. A piece that lies wholly behind other marked ones counts as 0.
 */
export function visibleShares(renderer: THREE.WebGLRenderer, build: BuildScene, view: View): number[] {
  const { marked, object, markedCorners, markedPieces } = build;
  if (markedPieces === 0) return [];
  const { right, up, back } = axes(view);
  const span = (axis: typeof right, of: BuildScene['corners']): [number, number] => {
    const along = of.map((c) => dot(c, axis));
    return [along.reduce((a, b) => Math.min(a, b)), along.reduce((a, b) => Math.max(a, b))];
  };
  // A parallel view of just the marked pieces, and all depths, so that nothing in front is left out.
  const [x, y, z] = [span(right, markedCorners), span(up, markedCorners), span(back, build.corners)];
  const camera = new THREE.OrthographicCamera(x[0], x[1], y[1], y[0], -z[1] - 1, -z[0] + 1);
  camera.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(new THREE.Vector3(...right), new THREE.Vector3(...up), new THREE.Vector3(...back)),
  );

  const scene = new THREE.Scene();
  scene.overrideMaterial = numbered;
  const parent = object.parent;
  scene.add(object);
  object.traverse((o) => {
    o.onBeforeRender = (_renderer, _scene, _camera, _geometry, material) => {
      if (material !== numbered) return;
      numbered.uniforms['first']!.value = (o.userData['firstPiece'] as number | undefined) ?? -1;
      numbered.uniformsNeedUpdate = true;
    };
  });
  const others = object.children.filter((o) => o !== marked);
  const count = (withOthers: boolean): number[] => {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    if (withOthers) {
      marked.visible = false;
      camera.layers.set(LAYERS.solid);
      // Of the transparent ones, the solid layer has only what casts their shadows.
      const hidden = new Set<THREE.Object3D>(build.transparentShadows.map((s) => s.mesh));
      for (const o of others) o.visible = !hidden.has(o);
      renderer.render(scene, camera);
      marked.visible = true;
    }
    for (const o of others) o.visible = false;
    camera.layers.set(LAYERS.solid);
    camera.layers.enable(LAYERS.depth);
    renderer.render(scene, camera);
    for (const o of others) o.visible = true;
    const pixels = new Uint8Array(SIZE * SIZE * 4);
    renderer.readRenderTargetPixels(target, 0, 0, SIZE, SIZE, pixels);
    const counts = new Array<number>(markedPieces).fill(0);
    for (let i = 0; i < pixels.length; i += 4) {
      const piece = pixels[i]! + pixels[i + 1]! * 256;
      if (piece > 0) counts[piece - 1]!++;
    }
    return counts;
  };
  const autoUpdate = renderer.shadowMap.enabled;
  renderer.shadowMap.enabled = false;
  const [seen, whole] = [count(true), count(false)];
  renderer.shadowMap.enabled = autoUpdate;
  renderer.setRenderTarget(null);
  scene.remove(object);
  parent?.add(object);
  return whole.map((all, i) => (all === 0 ? 0 : seen[i]! / all));
}
