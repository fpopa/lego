/** How well pieces can be seen from a side, measured by drawing them small. */
import * as THREE from 'three';
import { dot } from '../transform.ts';
import { cornersOf } from './marks.ts';
import { marking } from './materials.ts';
import { LAYERS, type BuildScene } from './scene.ts';
import { axes, type View } from './views.ts';

const SIZE = 192;

const target = new THREE.WebGLRenderTarget(SIZE, SIZE);
/** Colors each new item with its number, counted from 1. */
const numbered = marking('float item = max( mark.b, 0.0 ); color = vec4( mod( item, 256.0 ), floor( item / 256.0 ), 0.0, 255.0 ) / 255.0;');

/**
 * For each new item, the share of it that the rest leaves in view, between 0 and 1. Transparent
 * pieces hide what is behind them: it can be seen, but not well enough to put it there. An item
 * that lies wholly behind other new ones counts as 0.
 */
export function visibleShares(renderer: THREE.WebGLRenderer, build: BuildScene, view: View): number[] {
  const { marked, object, newItems } = build;
  if (newItems.length === 0) return [];
  const ownCorners = newItems.flatMap((item) => item.boxes.flatMap(cornersOf));
  const { right, up, back } = axes(view);
  const span = (axis: typeof right, of: BuildScene['corners']): [number, number] => {
    const along = of.map((c) => dot(c, axis));
    return [along.reduce((a, b) => Math.min(a, b)), along.reduce((a, b) => Math.max(a, b))];
  };
  // A parallel view of just the new pieces, and all depths, so that nothing in front is left out.
  const [x, y, z] = [span(right, ownCorners), span(up, ownCorners), span(back, build.corners)];
  const camera = new THREE.OrthographicCamera(x[0], x[1], y[1], y[0], -z[1] - 1, -z[0] + 1);
  camera.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(new THREE.Vector3(...right), new THREE.Vector3(...up), new THREE.Vector3(...back)),
  );

  const scene = new THREE.Scene();
  scene.overrideMaterial = numbered;
  const parent = object.parent;
  scene.add(object);
  const others = object.children.filter((o) => o !== marked);
  const count = (withOthers: boolean): number[] => {
    renderer.setRenderTarget(target);
    renderer.setClearColor(0, 0);
    renderer.clear();
    if (withOthers) {
      marked.visible = false;
      camera.layers.set(LAYERS.solid);
      // Of the transparent ones, this layer has what casts their shadows. Here it hides things too.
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
    const counts = new Array<number>(newItems.length).fill(0);
    for (let i = 0; i < pixels.length; i += 4) {
      const item = pixels[i]! + pixels[i + 1]! * 256;
      if (item > 0) counts[item - 1]!++;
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
