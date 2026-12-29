/**
 * Downloads the LDraw parts library and the LDCad shadow library into the data folder.
 *   npm run data              does nothing when both are there
 *   npm run data -- --force   downloads again (LDraw publishes an update every few months)
 * Needs `unzip` and `tar`. Their terms: ATTRIBUTION.md.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream } from 'node:stream/web';
import { dataFolder } from './folder.ts';

/** LDraw has one address, always the latest release; the manifest records which one we got. */
const LDRAW = 'https://library.ldraw.org/library/updates/complete.zip';
/** Pinned, so that everyone gets the same connections. Move it on purpose, and run the tests. */
const SHADOW_COMMIT = '9b1131fb1991f8c0bfc072325e4e12f6271aba35';
const SHADOW = `https://codeload.github.com/RolandMelkert/LDCadShadowLibrary/tar.gz/${SHADOW_COMMIT}`;

const folder = dataFolder();
const manifestPath = join(folder, 'manifest.json');

if (existsSync(manifestPath) && !process.argv.includes('--force')) {
  const have = JSON.parse(readFileSync(manifestPath, 'utf8')) as { shadow: { commit: string } };
  if (have.shadow.commit === SHADOW_COMMIT) {
    console.log(`Part data is already in ${folder}. Use --force to download it again.`);
    process.exit(0);
  }
}

// Unpack beside the final place and swap at the end, so an interrupted run leaves nothing half done.
const work = join(folder, 'incoming');
rmSync(work, { recursive: true, force: true });
mkdirSync(join(work, 'shadow'), { recursive: true });

const ldrawZip = join(work, 'ldraw.zip');
const shadowTar = join(work, 'shadow.tar.gz');
await download(LDRAW, ldrawZip);
await download(SHADOW, shadowTar);

console.log('Unpacking...');
execFileSync('unzip', ['-q', ldrawZip, 'ldraw/parts/*', 'ldraw/p/*', 'ldraw/LDConfig.ldr', 'ldraw/CA*.txt', '-d', work]);
execFileSync('tar', ['-xzf', shadowTar, '-C', join(work, 'shadow'), '--strip-components=1']);

const config = readFileSync(join(work, 'ldraw', 'LDConfig.ldr'), 'utf8');
const manifest = {
  fetched: new Date().toISOString(),
  ldraw: {
    url: LDRAW,
    sha256: await sha256(ldrawZip),
    colorTable: /!LDRAW_ORG Configuration (UPDATE \S+)/.exec(config)?.[1],
  },
  shadow: { url: SHADOW, commit: SHADOW_COMMIT },
};

rmSync(manifestPath, { force: true });
for (const name of ['ldraw', 'shadow']) {
  rmSync(join(folder, name), { recursive: true, force: true });
  renameSync(join(work, name), join(folder, name));
}
rmSync(work, { recursive: true, force: true });
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`Part data is ready in ${folder}`);

async function download(url: string, to: string): Promise<void> {
  console.log(`Downloading ${url}`);
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`${url} answered ${response.status}`);
  await pipeline(Readable.fromWeb(response.body as ReadableStream), createWriteStream(to));
}

async function sha256(path: string): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(path), hash);
  return hash.digest('hex');
}
