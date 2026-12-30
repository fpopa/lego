/** A picture of what a measure found: the build pale, the places marked and numbered as in the list. */
import type { Library } from '../ldraw/library.ts';
import type { Measure, Side } from './measures.ts';
import { HEIGHT, NOTHING, WIDTH } from './view.ts';

type Rgb = readonly [number, number, number];

const PAPER: Rgb = [248, 248, 248];
const MARK: Rgb = [230, 0, 120];
const INK: Rgb = [20, 20, 20];
const COLUMNS = 3;
/** Points on the picture for one of a digit. */
const DOT = 4;
/** Three across and five down, row by row. */
const DIGITS = ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111', '111100111101111', '111001010010010', '111101111101111', '111101111001111'];

export interface Picture {
  /** Red, green and blue of each point, row by row from the top. */
  readonly rgb: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/** Only the sides on which something is marked, or undefined when there is none. */
export function drawMarks(sides: readonly Side[], { spots }: Pick<Measure, 'spots'>, library: Library, shown = spots.length): Picture | undefined {
  const drawn = spots.slice(0, shown);
  const used = sides.filter((s) => drawn.some((spot) => spot.marks.has(s.name)));
  if (used.length === 0) return undefined;
  const columns = Math.min(COLUMNS, used.length);
  const [width, height] = [columns * WIDTH, Math.ceil(used.length / columns) * HEIGHT];
  const rgb = new Uint8Array(width * height * 3).fill(PAPER[0]);
  used.forEach((side, n) => {
    const [left, top] = [(n % columns) * WIDTH, Math.floor(n / columns) * HEIGHT];
    const set = (x: number, y: number, color: Rgb): void => {
      if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT) rgb.set(color, ((top + y) * width + left + x) * 3);
    };
    for (let i = 0; i < side.piece.length; i++) if (side.piece[i] !== NOTHING) set(i % WIDTH, Math.floor(i / WIDTH), pale(side, i, library));
    const labels: [string, number, number][] = [];
    drawn.forEach((spot, k) => {
      const points = spot.marks.get(side.name);
      if (!points) return;
      for (const i of points) set(i % WIDTH, Math.floor(i / WIDTH), MARK);
      const middle = points[Math.floor(points.length / 2)]!;
      labels.push([String(k + 1), middle % WIDTH, Math.floor(middle / WIDTH)]);
    });
    for (const [text, x, y] of labels) write(text, x, y, set);
  });
  return { rgb, width, height };
}

function pale(side: Side, i: number, library: Library): Rgb {
  const value = library.colors.get(side.colors[i]!)?.value ?? '#888888';
  const normal = side.normals[i]!;
  const light = 0.8 + 0.2 * Math.abs(normal[1]) - 0.1 * Math.abs(normal[0]);
  return [1, 3, 5].map((k) => Math.round(150 + 0.4 * light * parseInt(value.slice(k, k + 2), 16))) as unknown as Rgb;
}

/** Digits on a white ground, up and to the right of the place, so that they do not cover it. */
function write(text: string, x: number, y: number, set: (x: number, y: number, color: Rgb) => void): void {
  const [wide, high] = [(text.length * 4 + 1) * DOT, 7 * DOT];
  const [left, top] = [Math.min(x + 6, WIDTH - wide), Math.max(y - 6 - high, 0)];
  for (let v = 0; v < high; v++) {
    for (let u = 0; u < wide; u++) {
      const [column, row] = [Math.floor(u / DOT) - 1, Math.floor(v / DOT) - 1];
      const digit = DIGITS[Number(text[Math.floor(column / 4)])];
      const on = column >= 0 && column % 4 < 3 && row >= 0 && row < 5 && digit?.[row * 3 + (column % 4)] === '1';
      set(left + u, top + v, on ? INK : [255, 255, 255]);
    }
  }
}
