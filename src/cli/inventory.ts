/**
 * Counts the pieces of the sets you own: npm run inventory -- 60411:2 60442 10875@2 [--list] [--out pieces.json]
 * Prints a report, or with --list every piece by shape and color; --out writes the data, described in docs/inventory.md.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { countPieces, type OwnedSet } from '../catalog/inventory.ts';
import { openCatalog } from '../catalog/open.ts';
import { describeInventory, listPieces } from '../catalog/report.ts';
import { openLibrary } from '../data/folder.ts';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, list: { type: 'boolean', default: false } } });
if (positionals.length === 0) {
  console.error('Usage: npm run inventory -- <set>[@<version>][:<boxes>]... [--list] [--out <file.json>]\n  --list   every piece by shape and color, in place of the report');
  process.exit(2);
}

try {
  const library = openLibrary();
  const inventory = countPieces(positionals.map(parseSet), openCatalog(), library);
  if (values.out !== undefined) {
    mkdirSync(dirname(values.out), { recursive: true });
    writeFileSync(values.out, `${JSON.stringify(inventory, null, 2)}\n`);
  }
  process.stdout.write(values.list ? listPieces(inventory, library) : describeInventory(inventory, library));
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
