/** Takes pictures of a build with the Chrome that is installed. Node only. */
import { join } from 'node:path';
import { build } from 'esbuild';
import puppeteer, { type Browser } from 'puppeteer-core';
import { pack, type RenderModel } from '../render/model.ts';
import type { PictureRequest } from '../render/page.ts';

/** PNG files, or JPEG ones, one per shot, or a single contact sheet when the request has `columns`. */
export async function takePictures(model: RenderModel, request: PictureRequest): Promise<Buffer[]> {
  const bundle = await build({
    entryPoints: [join(import.meta.dirname, '../render/page.ts')],
    bundle: true,
    format: 'iife',
    target: 'esnext',
    write: false,
  });
  const browser = await launchChrome();
  try {
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addScriptTag({ content: bundle.outputFiles[0]!.text });
    const pictures = await page.evaluate((m, r) => globalThis.takePictures(m, r), Buffer.from(pack(model)).toString('base64'), request);
    // A shader that does not compile only logs, and leaves its parts out of the picture.
    if (errors.length > 0) throw new Error(`Chrome reported:\n${errors.join('\n')}`);
    return pictures.map((url) => Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  } finally {
    await browser.close();
  }
}

/** The Chrome that is installed, or the one CHROME_PATH names. */
export function launchChrome(): Promise<Browser> {
  const path = process.env['CHROME_PATH'];
  return puppeteer.launch({
    ...(path === undefined ? { channel: 'chrome' as const } : { executablePath: path }),
    // A Mac draws with its graphics chip. Elsewhere, such as on GitHub, Chrome does it in software.
    args: process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
    protocolTimeout: 600_000,
  });
}
