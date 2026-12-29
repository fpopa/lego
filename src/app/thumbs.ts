/** Small pictures of parts and sub-assemblies, for the parts box. Made one at a time, and kept. */
import { flattenBuild, type Build, type PlacedPart } from '../format/build.ts';
import { buildScene, type PartStore } from '../render/scene.ts';
import { Studio } from '../render/studio.ts';
import { axes } from '../render/views.ts';
import { dot, IDENTITY, ORIGIN } from '../transform.ts';
import type { Item } from './booklet.ts';

/** Pixels, along the longer side. */
const SIZE = 300;
const QUICK_PICTURES = 48;
const VIEW = { azimuth: 35, elevation: 28 };

export interface Thumb {
  readonly url: string;
  /** What it shows, as seen in the picture, in LDU. */
  readonly width: number;
  readonly height: number;
}

export class Thumbs {
  readonly #build: Build;
  readonly #store: PartStore;
  readonly #canvas = document.createElement('canvas');
  #studio: Studio | undefined;
  readonly #background: string;
  readonly #made = new Map<string, Promise<Thumb>>();
  #queue: Promise<unknown> = Promise.resolve();

  /** The background has to be a color darker than paper, or it comes out changed. */
  constructor(build: Build, store: PartStore, background: string) {
    this.#build = build;
    this.#store = store;
    this.#background = background;
  }

  of(item: Item): Promise<Thumb> {
    const key = 'part' in item ? `${item.part} ${item.color}` : `assembly ${item.assembly}`;
    let thumb = this.#made.get(key);
    if (!thumb) {
      // Between two, the page gets a frame for itself.
      thumb = this.#queue.then(() => new Promise(requestAnimationFrame)).then(() => this.#make(item));
      this.#queue = thumb.catch(() => {});
      this.#made.set(key, thumb);
    }
    return thumb;
  }

  async #make(item: Item): Promise<Thumb> {
    if (!this.#studio) {
      this.#studio = new Studio(this.#canvas, { floor: false, shadowMap: 512 });
      this.#studio.backdrop = { middle: this.#background, rim: this.#background };
    }
    const pieces: PlacedPart[] =
      'part' in item
        ? [{ path: item.part, part: item.part, color: item.color, steps: [0], position: ORIGIN.position, rotation: IDENTITY }]
        : flattenBuild(this.#build, this.#build.assemblies![item.assembly]!.steps);
    const scene = buildScene(pieces, this.#store);
    const { right, up } = axes(VIEW);
    const [width, height] = [right, up].map((axis) => {
      const along = scene.corners.map((c) => dot(c, axis));
      return Math.max(...along) - Math.min(...along);
    }) as [number, number];
    const scale = SIZE / Math.max(width, height);
    this.#studio.resize(Math.round(width * scale), Math.round(height * scale));
    this.#studio.show(scene);
    this.#studio.look(VIEW);
    const samples = this.#studio.samplesFor(QUICK_PICTURES);
    for (let i = 0; i < samples; i++) this.#studio.sample();
    this.#studio.present();
    const blob = await new Promise<Blob | null>((done) => this.#canvas.toBlob(done));
    scene.dispose();
    if (!blob) throw new Error('The browser could not make a picture');
    return { url: URL.createObjectURL(blob), width, height };
  }
}
