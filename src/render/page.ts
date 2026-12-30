/** Runs inside headless Chrome: takes a model, gives back pictures. */
import { unpack, type RenderModel } from './model.ts';
import { buildScene, PartStore } from './scene.ts';
import { FOV } from './lens.ts';
import { Studio, type Area } from './studio.ts';
import { frame, MARGIN, type View } from './views.ts';

export interface Shot {
  readonly view: View;
  /** Written under the picture on a contact sheet. */
  readonly label?: string;
  /** Only this one of the model's pieces, by its number. */
  readonly only?: number;
  /** How much of the picture it may fill, up to 1. Without it, nearly all. */
  readonly fill?: number;
  /** Only so many of the model's first pieces, from where all of them fill the picture: how a build grows. */
  readonly first?: number;
}

export interface PictureRequest {
  readonly shots: readonly Shot[];
  readonly width: number;
  readonly height: number;
  /** Quick pictures averaged into each one. */
  readonly samples: number;
  /** Pictures per row: all shots go on one sheet. Without it, each shot is a picture of its own. */
  readonly columns?: number;
  /** So many of the model's first pieces are framed. The others are in the picture as far as they reach into it. */
  readonly framed?: number;
  /** The part of the picture that they fill. Without it, all of it. */
  readonly area?: Area;
  /** The color of the page the picture is for: it has no visible edge there. Without it, a photo studio. */
  readonly page?: string;
  /** For JPEG pictures, with this quality up to 1. Without it, PNG. */
  readonly jpeg?: number;
  /** How strong the edge lines of solid parts are, up to 1. They are as wide on a tiny piece, and would hide its color. */
  readonly lines?: number;
}

declare global {
  /** Takes one part of a packed RenderModel, in base64: where it starts, and how long the whole is, in bytes. */
  var receive: (part: string, start: number, length: number) => void;
  /** Of the model received. */
  var takePictures: (request: PictureRequest) => string[];
}

let packed = new Uint8Array();

globalThis.receive = (part, start, length) => {
  if (start === 0) packed = new Uint8Array(length);
  packed.set(Uint8Array.fromBase64(part), start);
};

globalThis.takePictures = ({ shots, width, height, samples, columns, framed, area = { x: 0, y: 0, width, height }, page, jpeg, lines = 1 }) => {
  const canvas = document.createElement('canvas');
  const studio = new Studio(canvas);
  studio.resize(width, height, area);
  if (page !== undefined) studio.page = page;
  const model = unpack(packed.buffer) as RenderModel;
  const store = new PartStore(model);
  store.lines.solid.uniforms['strength']!.value = lines;
  let scene = buildScene(model.pieces, store);
  // Every piece has eight corners.
  const corners = scene.corners.slice(0, framed && 8 * framed);
  let shown: string | undefined;
  studio.show(scene);
  const take = ({ view, only, fill = 1, first }: Shot): HTMLCanvasElement => {
    const wanted = only === undefined && first === undefined ? undefined : `${only} ${first}`;
    if (wanted !== shown) {
      const old = scene;
      scene = buildScene(only === undefined ? model.pieces.slice(0, first) : [model.pieces[only]!], store);
      studio.show(scene);
      old.dispose();
      shown = wanted;
    }
    studio.look(view, frame(only === undefined ? corners : scene.corners, view, FOV, area.width / area.height, MARGIN / fill));
    const total = studio.samplesFor(samples);
    for (let i = 0; i < total; i++) studio.sample();
    studio.present();
    return canvas;
  };
  const file = (picture: HTMLCanvasElement): string => (jpeg === undefined ? picture.toDataURL('image/png') : picture.toDataURL('image/jpeg', jpeg));
  if (columns === undefined) return shots.map((shot) => file(take(shot)));

  const strip = Math.round(height * 0.075);
  const gap = Math.round(width * 0.012);
  const rows = Math.ceil(shots.length / columns);
  const sheet = document.createElement('canvas');
  sheet.width = columns * width + (columns + 1) * gap;
  sheet.height = rows * (height + strip) + (rows + 1) * gap;
  const draw = sheet.getContext('2d')!;
  draw.fillStyle = '#ffffff';
  draw.fillRect(0, 0, sheet.width, sheet.height);
  draw.fillStyle = '#4a5058';
  draw.font = `500 ${Math.round(strip * 0.5)}px system-ui, sans-serif`;
  draw.textBaseline = 'middle';
  shots.forEach((shot, i) => {
    const x = gap + (i % columns) * (width + gap);
    const y = gap + Math.floor(i / columns) * (height + strip + gap);
    draw.drawImage(take(shot), x, y);
    draw.fillText(shot.label ?? '', x + Math.round(strip * 0.2), y + height + strip / 2);
  });
  return [file(sheet)];
};
