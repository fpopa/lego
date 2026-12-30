/** Writes the showcase page as static files: npm run site [-- --serve]. Described in docs/site.md. */
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { exportSite } from '../../site/export.ts';
import { serveSite } from '../../site/serve.ts';
import { FIRST, LATER } from '../../site/sets.ts';
import { ADDRESS, LEAD, PILE, REPO, SET_PAGES } from '../../site/settings.ts';
import { openCatalog } from '../catalog/open.ts';
import { openLibrary } from '../data/folder.ts';

const USAGE = `Usage: npm run site -- [options]
Writes site/dist/. Nothing is put online.
  --serve      shows it on this computer when it is written
  --port <n>   (default: 4180)`;

let values: { serve: boolean; port: string };
try {
  ({ values } = parseArgs({ options: { serve: { type: 'boolean', default: false }, port: { type: 'string', default: '4180' } } }));
} catch (error) {
  console.error(`${(error as Error).message}\n${USAGE}`);
  process.exit(2);
}

const out = resolve(import.meta.dirname, '../../site/dist');
const { files } = await exportSite({ out, library: openLibrary(), catalog: openCatalog(), sets: FIRST, later: LATER, setPages: SET_PAGES, pile: PILE, lead: LEAD, address: ADDRESS, repo: REPO, say: (line) => console.log(line) });
const total = [...files.values()].reduce((sum, bytes) => sum + bytes, 0);
console.log(`${files.size} files, ${(total / 1e6).toFixed(1)} MB, in ${out}`);
if (values.serve) {
  const { address } = await serveSite(out, Number(values.port));
  console.log(`${address}${new URL(ADDRESS).pathname}`);
}
