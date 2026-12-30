/**
 * Counts the pieces of the sets you own: npm run inventory -- 60411:2 60442 10875@2 [--list] [--out pieces.json]
 * With --mine in place of the numbers it counts the sets in the app, without those that are switched off.
 * Prints a report, or with --list every piece by shape and color; --out writes the data, described in docs/inventory.md.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { SetContents } from '../catalog/contents.ts';
import { countPieces, type OwnedSet } from '../catalog/inventory.ts';
import { openCatalog } from '../catalog/open.ts';
import { describeInventory, listPieces } from '../catalog/report.ts';
import { openLibrary } from '../data/folder.ts';
import { isInUse, MySets, mySetsPath } from '../home/my-sets.ts';

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' }, list: { type: 'boolean', default: false }, mine: { type: 'boolean', default: false } } });
// One or the other: a number beside the list would be a second box, or a slip.
if (values.mine === positionals.length > 0) {
  console.error('Usage: npm run inventory -- <set>[@<version>][:<boxes>]... [--list] [--out <file.json>]\n       npm run inventory -- --mine [--list] [--out <file.json>]\n  --mine   the sets in the app, without those that are switched off\n  --list   every piece by shape and color, in place of the report');
  process.exit(2);
}

try {
  const library = openLibrary();
  const catalog = openCatalog();
  const inventory = countPieces(values.mine ? mySets(new SetContents(catalog)) : positionals.map(parseSet), catalog, library);
  if (values.out !== undefined) {
    mkdirSync(dirname(values.out), { recursive: true });
    writeFileSync(values.out, `${JSON.stringify(inventory, null, 2)}\n`);
  }
  process.stdout.write(values.list ? listPieces(inventory, library) : describeInventory(inventory, library));
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}

/** Says beside the report which sets these are, as this command and a design take them. */
function mySets(contents: SetContents): OwnedSet[] {
  const all = new MySets().all();
  const [known, lost] = [all.filter(({ set }) => contents.find(set)?.set === set), all.filter(({ set }) => contents.find(set)?.set !== set)];
  const [used, off] = [known.filter(isInUse), known.filter((s) => !isInUse(s))];
  if (used.length === 0) throw new Error(all.length === 0 ? `There are no sets in ${mySetsPath()}: add yours with npm run app` : `No set in ${mySetsPath()} can be used: ${off.length} switched off, ${lost.length} not in the catalog`);
  const listed = (sets: typeof all): string => sets.map(({ set, boxes }) => (boxes > 1 ? `${set}:${boxes}` : set)).join(' ');
  console.error(`Sets in use: ${listed(used)}`);
  if (off.length > 0) console.error(`Switched off, not counted: ${listed(off)}`);
  if (lost.length > 0) console.error(`Not in the catalog, not counted: ${listed(lost)}`);
  return used.map(({ set, boxes }) => ({ set, count: boxes }));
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
