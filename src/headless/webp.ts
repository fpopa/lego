/** Makes pictures small enough for a phone, with the Chrome that is installed. Node only. */
import { launchChrome } from './chrome.ts';

export interface ToShrink {
  /** A PNG or JPEG file. */
  readonly picture: Buffer;
  /** In pixels. None is made wider than it is. */
  readonly widths: readonly number[];
  /** Up to 1. */
  readonly quality: number;
}

/** WebP files, for every picture one of each width. */
export async function toWebp(pictures: readonly ToShrink[]): Promise<Buffer[][]> {
  const browser = await launchChrome();
  try {
    const page = await browser.newPage();
    const all: Buffer[][] = [];
    for (const { picture, widths, quality } of pictures) {
      const small = await page.evaluate(
        async (base64, wanted, q) => {
          const image = await createImageBitmap(new Blob([Uint8Array.fromBase64(base64)]));
          return Promise.all(
            wanted.map(async (width) => {
              const to = Math.min(width, image.width);
              const canvas = new OffscreenCanvas(to, Math.round((image.height * to) / image.width));
              const draw = canvas.getContext('2d')!;
              draw.imageSmoothingQuality = 'high';
              draw.drawImage(image, 0, 0, canvas.width, canvas.height);
              return new Uint8Array(await (await canvas.convertToBlob({ type: 'image/webp', quality: q })).arrayBuffer()).toBase64();
            }),
          );
        },
        picture.toString('base64'),
        widths,
        quality,
      );
      all.push(small.map((s) => Buffer.from(s, 'base64')));
    }
    return all;
  } finally {
    await browser.close();
  }
}
