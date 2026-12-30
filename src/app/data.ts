/** What the page gets about a build: the file itself, and only the shapes and colors in it. */
import type { WayIn } from '../checker/order.ts';
import type { Build } from '../format/build.ts';
import { unpackSmall } from '../render/compact.ts';
import { unpack, type RenderModel } from '../render/model.ts';

export interface AppData extends Pick<RenderModel, 'parts' | 'colors'> {
  readonly build: Build;
  /** By LDraw id: what the part is called. */
  readonly names: Readonly<Record<string, string>>;
  /** Who made the shapes, for the credits. */
  readonly authors: readonly string[];
}

/** Beside the page: the home serves one for each build. */
export const DATA_PATH = 'build.bin';
/** How each piece goes on, as JSON. Apart from the rest because it takes longer, and the page can start without. */
export const WAYS_PATH = 'ways.json';

/** Where the page is: `npm run app` with one file has no name for it. */
export type Where = 'home' | 'site';

export async function loadData(): Promise<AppData> {
  // On the site the file is small and zipped: see site/export.ts.
  const site = document.body.dataset['where'] === ('site' satisfies Where);
  const response = await fetch(DATA_PATH);
  if (!response.ok) throw new Error(site ? `The parts could not be loaded (${response.status}). Reload the page to try again.` : await response.text());
  if (!site) return unpack(await response.arrayBuffer()) as AppData;
  return unpackSmall(await new Response(response.body!.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()) as AppData;
}

export async function loadWays(): Promise<WayIn[]> {
  const response = await fetch(WAYS_PATH);
  if (!response.ok) throw new Error(await response.text());
  return (await response.json()) as WayIn[];
}

/** Tells the home how far the user is, so that it can go on there. The page works without, so a failure is only logged. */
export function savePlace(step: number, of: number): void {
  fetch('place', { method: 'POST', body: new URLSearchParams({ step: String(step), of: String(of) }), keepalive: true }).catch((error: unknown) => console.warn(error));
}
