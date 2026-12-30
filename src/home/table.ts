/** The picture of every piece, and where in it each kind of piece lies, so that a tap can find it. No disk. */
import type { Library } from '../ldraw/library.ts';
import { pieceCorners, type PartShape } from '../render/model.ts';
import { FOV } from '../render/lens.ts';
import { frame, type CameraPose, type View } from '../render/views.ts';
import { dot, type Vec3 } from '../transform.ts';
import { layOut, type Laid, type TableOptions } from './layout.ts';

/** How a picture is taken: in CSS pixels, with two pixels to each. */
export interface Look {
  readonly width: number;
  readonly height: number;
  readonly view: View;
  readonly page: string;
  /** For a table with many pieces. */
  readonly table?: Omit<TableOptions, 'boundsOf' | 'valueOf'>;
}

/** Longer than this, LDU, and a piece would leave no room for the others. */
const LARGEST = 400;

export function fitsOnTable(shape: PartShape): boolean {
  const { min, max } = shape.bounds;
  return Math.max(max[0] - min[0], max[2] - min[2]) <= LARGEST;
}

export interface Place {
  readonly part: string;
  readonly color: number;
  /** For an SVG as large as the picture, in CSS pixels. */
  readonly path: string;
}

export function placesOn(items: readonly Laid[], look: Look, library: Library, shapeOf: (part: string) => PartShape): Place[] {
  const { width, height, view } = look;
  const pieces = layOut(items, { boundsOf: (part) => shapeOf(part).bounds, valueOf: (color) => library.colors.get(color)!.value, ...look.table! });
  const parts = Object.fromEntries(items.map(({ part }) => [part, shapeOf(part)]));
  const corners = pieces.map((p) => pieceCorners(p, parts));
  const pose = frame(corners.flat(), view, FOV, width / height);
  const paths = new Map<string, { part: string; color: number; path: string }>();
  pieces.forEach(({ part, color }, i) => {
    const key = `${part} ${color}`;
    let place = paths.get(key);
    if (!place) paths.set(key, (place = { part, color, path: '' }));
    const outline = hull(corners[i]!.map((c) => project(c, pose, width, height)));
    place.path += `M${outline.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`;
  });
  return [...paths.values()];
}

/** Where a point of the scene is in a picture. */
function project(point: Vec3, { position, right, up, back }: CameraPose, width: number, height: number): [number, number] {
  const to = [0, 1, 2].map((i) => point[i]! - position[i]!) as unknown as Vec3;
  const scale = height / 2 / Math.tan((FOV * Math.PI) / 360) / -dot(to, back);
  return [width / 2 + dot(to, right) * scale, height / 2 - dot(to, up) * scale];
}

/** The outline around points, by Andrew's monotone chain. */
function hull(points: readonly [number, number][]): [number, number][] {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (from: readonly [number, number][]): [number, number][] => {
    const chain: [number, number][] = [];
    for (const p of from) {
      while (chain.length > 1) {
        const [a, b] = [chain.at(-2)!, chain.at(-1)!];
        if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 0) break;
        chain.pop();
      }
      chain.push(p);
    }
    return chain.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.toReversed())];
}
