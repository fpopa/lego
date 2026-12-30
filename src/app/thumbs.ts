/** Small pictures of parts and sub-assemblies, for the parts box. Made one at a time, and kept. */
import type { Build } from '../format/build.ts';
import { flattenBuild, type PlacedPart } from '../format/flatten.ts';
import { pieceCorners, shapeId } from '../render/model.ts';
import { buildScene, type PartStore } from '../render/scene.ts';
import { Studio } from '../render/studio.ts';
import { axes } from '../render/views.ts';
import { dot, IDENTITY, ORIGIN } from '../transform.ts';
import type { Item } from './booklet.ts';
import { quickPictures } from './samples.ts';

/** Pixels, along the longer side. */
const SIZE = 300;
const QUICK_PICTURES = quickPictures(48);
const VIEW = { azimuth: 35, elevation: 28 };


export class Thumbs {
  readonly #build: Build;
  readonly #store: PartStore;
  readonly #canvas = document.createElement('canvas');
  #studio: Studio | undefined;
  readonly #background: string;
  readonly #made = new Map<string, Promise<string>>();
  #queue: Promise<unknown> = Promise.resolve();

  /** The background has to be a color darker than paper, or it comes out changed. */
  constructor(build: Build, store: PartStore, background: string) {
    this.#build = build;
    this.#store = store;
    this.#background = background;
  }

  /** What an item measures as seen in its picture, in LDU. */
  size(item: Item): { width: number; height: number } {
    const corners = this.#pieces(item).flatMap((piece) => pieceCorners(piece, this.#store.parts));
    const { right, up } = axes(VIEW);
    const [width, height] = [right, up].map((axis) => {
      const along = corners.map((c) => dot(c, axis));
      return Math.max(...along) - Math.min(...along);
    }) as [number, number];
    return { width, height };
  }

  #pieces(item: Item): PlacedPart[] {
    return 'part' in item
      ? [{ path: item.part, part: item.part, color: item.color, ...(item.yours && { yours: item.yours }), steps: [0], position: ORIGIN.position, rotation: IDENTITY }]
      : flattenBuild(this.#build, this.#build.assemblies![item.assembly]!.steps);
  }

  /** The address of the picture. */
  of(item: Item): Promise<string> {
    const key = 'part' in item ? `${shapeId(item)} ${item.color}` : `assembly ${item.assembly}`;
    let thumb = this.#made.get(key);
    if (!thumb) {
      // Between two, the page gets a frame for itself.
      thumb = this.#queue.then(() => new Promise(requestAnimationFrame)).then(() => this.#make(item));
      this.#queue = thumb.catch(() => {});
      this.#made.set(key, thumb);
    }
    return thumb;
  }

  async #make(item: Item): Promise<string> {
    if (!this.#studio) {
      this.#studio = new Studio(this.#canvas, { floor: false, shadowMap: 512 });
      this.#studio.backdrop = { middle: this.#background, rim: this.#background };
    }
    const scene = buildScene(this.#pieces(item), this.#store);
    const { width, height } = this.size(item);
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
    return URL.createObjectURL(blob);
  }
}
