/** Pages and pictures for the tests in Chrome. */
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser, Page } from 'puppeteer-core';
import { dataFolder } from '../../src/data/folder.ts';
import { openPage as openPrivatePage } from '../../src/headless/chrome.ts';
import { Pictures } from '../../src/home/pictures.ts';
import type { Library } from '../../src/ldraw/library.ts';
import { MOST } from './samples.ts';

/** `asUsed`: with every quick picture, as a user has it. */
export async function openPage(browser: Browser, { asUsed = false } = {}): Promise<Page> {
  const page = await openPrivatePage(browser);
  if (!asUsed && MOST < Infinity) await page.evaluateOnNewDocument((most) => void (globalThis.mostQuickPictures = most), MOST);
  return page;
}

/** After each test. A page that is left open goes on drawing until its picture is finished, and holds up the next ones. */
export async function closePages(browser: Browser): Promise<void> {
  for (const context of browser.browserContexts()) if (context !== browser.defaultBrowserContext()) await context.close();
}

/** Kept in a folder of their own, so that the app never shows one made with less. */
export function picturesIn(folder: string, library: Library): Pictures {
  return new Pictures(library, ownFolder(folder));
}

/**
 * For a test of the page with every piece, not of its pictures. In software they are blank: making hundreds takes every core,
 * a browser asks for six at a time, and what the test waits for would come after them.
 */
export function picturesBeside(folder: string, library: Library): Pictures {
  if (MOST === Infinity) return picturesIn(folder, library);
  const own = ownFolder(folder);
  const file = join(own, 'blank.png');
  writeFileSync(file, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg==', 'base64'));
  return new (class extends Pictures {
    override of = async (): Promise<string> => file;
    override ofPiece = async (): Promise<string> => file;
  })(library, own);
}

/** Pictures go by the download they were made from. */
function ownFolder(folder: string): string {
  const own = join(folder, 'drawn');
  mkdirSync(own, { recursive: true });
  copyFileSync(join(dataFolder(), 'manifest.json'), join(own, 'manifest.json'));
  return own;
}
