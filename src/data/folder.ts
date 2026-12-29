/** The folder with the downloaded libraries, and the library read from it. Node only. */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Library } from '../ldraw/library.ts';

/** `data/` in the repo, or BRICK_DATA_DIR so that several worktrees can share one download. */
export function dataFolder(): string {
  return resolve(process.env['BRICK_DATA_DIR'] ?? join(import.meta.dirname, '../../data'));
}

export function openLibrary(folder = dataFolder()): Library {
  if (!existsSync(join(folder, 'manifest.json'))) {
    throw new Error(`No part data in ${folder}. Run "npm run data" first (or set BRICK_DATA_DIR).`);
  }
  const lookup = (root: string) => (name: string) => {
    for (const sub of ['parts', 'p']) {
      try {
        return readFileSync(join(folder, root, sub, name), 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
    return undefined;
  };
  return new Library({
    official: lookup('ldraw'),
    shadow: lookup('shadow'),
    colors: () => readFileSync(join(folder, 'ldraw', 'LDConfig.ldr'), 'utf8'),
  });
}
