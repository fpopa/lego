/** Runs inside headless Chrome: takes a model, gives back pictures. */
import { unpack, type RenderModel } from './model.ts';
import { buildScene, PartStore } from './scene.ts';
import { Studio } from './studio.ts';
import type { View } from './views.ts';

export interface Shot {
  readonly view: View;
  /** Written under the picture on a contact sheet. */
  readonly label?: string;
}

export interface PictureRequest {
  readonly shots: readonly Shot[];
  readonly width: number;
  readonly height: number;
  /** Quick pictures averaged into each one. */
  readonly samples: number;
  /** Pictures per row: all shots go on one sheet. Without it, each shot is a picture of its own. */
  readonly columns?: number;
  /** The color of the page the picture is for: it has no visible edge there. Without it, a photo studio. */
  readonly page?: string;
  /** For JPEG pictures, with this quality up to 1. Without it, PNG. */
  readonly jpeg?: number;
}

declare global {
  /** `model` is a packed RenderModel in base64. */
  var takePictures: (model: string, request: PictureRequest) => string[];
}

globalThis.takePictures = (text, { shots, width, height, samples, columns, page, jpeg }) => {
  const canvas = document.createElement('canvas');
  const studio = new Studio(canvas);
  studio.resize(width, height);
  if (page !== undefined) studio.page = page;
  const model = unpack(Uint8Array.fromBase64(text).buffer) as RenderModel;
  studio.show(buildScene(model.pieces, new PartStore(model)));
  const take = ({ view }: Shot): HTMLCanvasElement => {
    studio.look(view);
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
