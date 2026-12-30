/**
 * What the checker can use of its last run on a build file, kept in `checks/` in the data folder,
 * which can be deleted at any time. Node only.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Memory, type Saved } from '../checker/memory.ts';
import { dataFolder } from './folder.ts';

const SOURCE = resolve(import.meta.dirname, '..');
/** All that decides what an answer is. A test checks that the checker imports nothing else. */
export const CHECK_CODE = ['checker', 'format', 'ldraw', 'transform.ts'];
/** Of each kind of answer. A build of 900 pieces was seen to need 90,000. */
const MOST = 200_000;
/** Files that nobody has used for this long are deleted. */
const KEPT = 14 * 24 * 60 * 60 * 1000;

export interface Kept {
  readonly memory: Memory;
  save(): void;
}

/** For the build at `path`. A new download or a change in the code starts over. */
export function openMemory(path: string, folder = dataFolder()): Kept {
  const all = join(folder, 'checks');
  mkdirSync(all, { recursive: true });
  for (const name of readdirSync(all)) {
    const other = join(all, name);
    if (Date.now() - (statSync(other, { throwIfNoEntry: false })?.mtimeMs ?? Infinity) > KEPT) rmSync(other, { force: true });
  }
  const file = join(all, `${createHash('sha256').update(resolve(path)).digest('hex').slice(0, 16)}.json`);
  const version = versionOf(folder);
  const memory = new Memory(read(file, version));
  return {
    memory,
    save() {
      // Under another name first, so that nobody reads half a file.
      const unfinished = `${file}.${process.pid}`;
      writeFileSync(unfinished, JSON.stringify({ version, saved: memory.save(MOST) }));
      renameSync(unfinished, file);
    },
  };
}

function read(file: string, version: string): Saved | undefined {
  if (!existsSync(file)) return undefined;
  try {
    const found = JSON.parse(readFileSync(file, 'utf8')) as { version: string; saved: Saved };
    return found.version === version ? found.saved : undefined;
  } catch {
    // Only a help: without it everything is worked out again.
    return undefined;
  }
}

function versionOf(folder: string): string {
  const hash = createHash('sha256').update(readFileSync(join(folder, 'manifest.json')));
  for (const name of CHECK_CODE) {
    const path = join(SOURCE, name);
    const files = name.endsWith('.ts') ? [path] : readdirSync(path).sort().map((f) => join(path, f));
    for (const file of files) hash.update(readFileSync(file));
  }
  return hash.digest('hex');
}
