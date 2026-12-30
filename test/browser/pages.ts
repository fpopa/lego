/** Pages and pictures for the tests in Chrome. */
import { copyFileSync, mkdirSync } from 'node:fs';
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
  const own = join(folder, 'drawn');
  mkdirSync(own);
  copyFileSync(join(dataFolder(), 'manifest.json'), join(own, 'manifest.json'));
  return new Pictures(library, own);
}
