/**
 * Counts the pieces of the sets you own: npm run inventory -- 60411:2 60442 10875@2 [--out pieces.json]
 * Prints a report; --out writes the list itself, described in docs/inventory.md.
 */
import { writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { countPieces, type OwnedSet } from '../catalog/inventory.ts';
import { openCatalog } from '../catalog/open.ts';
import { describeInventory } from '../catalog/report.ts';
import { openLibrary } from '../data/folder.ts';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' } } });
if (positionals.length === 0) {
  console.error('Usage: npm run inventory -- <set>[@<version>][:<boxes>]... [--out <file.json>]');
  process.exit(2);
}

try {
  const library = openLibrary();
  const inventory = countPieces(positionals.map(parseSet), openCatalog(), library);
  if (values.out !== undefined) writeFileSync(values.out, `${JSON.stringify(inventory, null, 2)}\n`);
  process.stdout.write(describeInventory(inventory, library));
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}

function parseSet(text: string): OwnedSet {
  const match = /^([\w.-]+)(?:@(\d+))?(?::(\d+))?$/.exec(text);
  if (!match) throw new Error(`"${text}" is not <set>[@<version>][:<boxes>], such as 60411:2`);
  return {
    set: match[1]!,
    ...(match[2] !== undefined && { version: Number(match[2]) }),
    ...(match[3] !== undefined && { count: Number(match[3]) }),
  };
}
