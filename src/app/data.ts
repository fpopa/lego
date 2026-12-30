/** What the page gets about a build: the file itself, and only the shapes and colors in it. */
import type { WayIn } from '../checker/order.ts';
import type { Build } from '../format/build.ts';
import { unpack, type RenderModel } from '../render/model.ts';

export interface AppData extends Pick<RenderModel, 'parts' | 'colors'> {
  readonly build: Build;
  /** By LDraw id: what the part is called. */
  readonly names: Readonly<Record<string, string>>;
  /** Who made the shapes, for the credits. */
  readonly authors: readonly string[];
}

export const DATA_PATH = '/build.bin';
/** How each piece goes on, as JSON. Apart from the rest because it takes longer, and the page can start without. */
export const WAYS_PATH = '/ways.json';

export async function loadData(): Promise<AppData> {
  const response = await fetch(DATA_PATH);
  if (!response.ok) throw new Error(await response.text());
  return unpack(await response.arrayBuffer()) as AppData;
}

export async function loadWays(): Promise<WayIn[]> {
  const response = await fetch(WAYS_PATH);
  if (!response.ok) throw new Error(await response.text());
  return (await response.json()) as WayIn[];
}
