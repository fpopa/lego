/** What the page gets about a build: the file itself, and only the shapes and colors in it. */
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

export async function loadData(): Promise<AppData> {
  const response = await fetch(DATA_PATH);
  if (!response.ok) throw new Error(await response.text());
  return unpack(await response.arrayBuffer()) as AppData;
}
