/**
 * Downloads the catalog of sets, rb.db, into the data folder and checks it.
 *   npm run data:sets              does nothing when it is there
 *   npm run data:sets -- --force   downloads the latest again (it is rebuilt daily)
 * Whose data it is: ATTRIBUTION.md.
 */
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, renameSync, rmSync } from 'node:fs';
import { dirname } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import { createGunzip } from 'node:zlib';
import { catalogDate, catalogFact, catalogPath, openCatalog, SCHEMA_VERSION } from './open.ts';

const RELEASE = 'https://github.com/ojuuji/rb.db/releases/download/latest';

const path = catalogPath();
if (existsSync(path) && !process.argv.includes('--force')) {
  console.log(`The set catalog of ${dateOf(path)} is already at ${path}. Use --force to download the latest.`);
  process.exit(0);
}

// Checked beside the final place and moved at the end, so what is at `path` is always a whole, checked file.
const incoming = `${path}.incoming`;
mkdirSync(dirname(path), { recursive: true });
try {
  console.log(`Downloading ${RELEASE}/rb.db.gz`);
  const expected = (await (await get('rb.db.sha256')).text()).trim().split(/\s+/)[0];
  const packed = Readable.fromWeb((await get('rb.db.gz')).body as ReadableStream);
  await pipeline(packed, createGunzip(), createWriteStream(incoming));

  const hash = createHash('sha256');
  await pipeline(createReadStream(incoming), hash);
  const actual = hash.digest('hex');
  if (actual !== expected) {
    throw new Error(`rb.db has checksum ${actual}, its release says ${expected}. If a release came out just now, try again.`);
  }

  const db = openCatalog(incoming);
  const schema = catalogFact(db, 'schema_version');
  db.close();
  if (schema !== SCHEMA_VERSION) {
    throw new Error(
      `rb.db now has schema ${schema}, and this code knows ${SCHEMA_VERSION}. ` +
        'Read the changelog at https://rbdb.ojuuji.com, adapt src/catalog, and raise SCHEMA_VERSION.',
    );
  }
  renameSync(incoming, path);
} finally {
  rmSync(incoming, { force: true });
}
console.log(`The set catalog of ${dateOf(path)} is ready at ${path}`);

async function get(name: string): Promise<Response> {
  const response = await fetch(`${RELEASE}/${name}`);
  if (!response.ok || !response.body) throw new Error(`${RELEASE}/${name} answered ${response.status}`);
  return response;
}

function dateOf(file: string): string {
  const db = openCatalog(file);
  try {
    return catalogDate(db);
  } finally {
    db.close();
  }
}
