/**
 * Part shapes made ready for drawing, kept on disk: working one out takes about 10 ms, reading it
 * back a fraction of one. They are in `shapes/` in the data folder, which can be deleted at any time.
 * Node only.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Library } from '../ldraw/library.ts';
import { pack, partShape, unpack, type PartShape } from '../render/model.ts';
import { dataFolder } from './folder.ts';

const SOURCE = resolve(import.meta.dirname, '..');
/** The code that decides what a prepared shape is. A test checks that nothing it imports is left out. */
export const SHAPE_CODE = [
  'ldraw/colors.ts',
  'ldraw/connections.ts',
  'ldraw/file.ts',
  'ldraw/geometry.ts',
  'ldraw/library.ts',
  'ldraw/own-connections.ts',
  'render/mesh.ts',
  'render/model.ts',
  'transform.ts',
];
/** Shapes of another version are deleted when nobody has used them for this long. Worktrees share the folder. */
const KEPT = 14 * 24 * 60 * 60 * 1000;

/** Gives part shapes, from disk where they are there. A new download or a change in the code starts over. */
export function openShapes(library: Library, folder = dataFolder()): (part: string) => PartShape {
  const all = join(folder, 'shapes');
  const own = join(all, version(folder));
  mkdirSync(own, { recursive: true });
  utimesSync(own, new Date(), new Date());
  for (const name of readdirSync(all)) {
    const other = join(all, name);
    if (Date.now() - (statSync(other, { throwIfNoEntry: false })?.mtimeMs ?? Infinity) > KEPT) rmSync(other, { recursive: true, force: true });
  }
  return (part) => {
    const file = join(own, `${part}.bin`);
    if (existsSync(file)) return unpack(Uint8Array.from(readFileSync(file)).buffer) as PartShape;
    const shape = partShape(part, library);
    // Under another name first, so that nobody reads half a file.
    const unfinished = `${file}.${process.pid}`;
    writeFileSync(unfinished, pack(shape));
    renameSync(unfinished, file);
    return shape;
  };
}

/** Of the downloaded library and the code: another one means other shapes. */
function version(folder: string): string {
  const hash = createHash('sha256').update(readFileSync(join(folder, 'manifest.json')));
  for (const file of SHAPE_CODE) hash.update(readFileSync(join(SOURCE, file)));
  return hash.digest('hex').slice(0, 16);
}
