import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { dataFolder } from '../../src/data/folder.ts';

/** Every `step`th part id, spread over the whole library. */
export function sampleParts(step: number): string[] {
  return readdirSync(join(dataFolder(), 'ldraw', 'parts'))
    .filter((f) => f.endsWith('.dat'))
    .sort()
    .filter((_, i) => i % step === 0)
    .map((f) => f.slice(0, -4));
}
