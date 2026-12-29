/** Runs a design and reports on it. Writes the build file next to it. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { countPieces } from '../catalog/inventory.ts';
import { openCatalog } from '../catalog/open.ts';
import { checkBuild } from '../checker/check.ts';
import { openLibrary } from '../data/folder.ts';
import { runDesign, type Design } from '../design/design.ts';
import { Stock } from '../design/stock.ts';
import { flattenBuild } from '../format/build.ts';

const SHOWN = 14;

const path = process.argv[2];
if (path === undefined) {
  console.error('Usage: npm run design -- designs/<name>.ts');
  process.exit(2);
}
const { default: design } = (await import(pathToFileURL(resolve(path)).href)) as { default: Design };
const library = openLibrary();
const stock = new Stock(countPieces(design.sets, openCatalog(), library).lines);
const build = runDesign(design, library, stock);
const out = path.replace(/\.ts$/, '.json');
writeFileSync(out, `${JSON.stringify(build)}\n`);

const pieces = new Map(flattenBuild(build).map((p) => [p.path, p]));
console.log(`${out}: ${pieces.size} pieces, ${new Set([...pieces.values()].map((p) => p.part)).size} kinds`);
console.log(stock.colors().map((c) => `${library.colors.get(c.color)?.name ?? c.color} ${c.used} of ${c.had}`).join(', '));
const missing = stock.missing();
for (const m of missing) {
  console.log(`not in stock: ${m.part} ${library.info(m.part).name}, color ${m.color}: uses ${m.used}, has ${m.had}`);
}
let failed = missing.length > 0;
for (const rule of checkBuild(build, library).rules) {
  failed ||= rule.verdict !== 'pass';
  console.log(`${rule.rule}: ${rule.verdict}. ${rule.summary}`);
  for (const f of rule.findings.slice(0, SHOWN)) {
    const where = f.pieces.slice(0, 3).map((id) => {
      const p = pieces.get(id);
      return p ? `${id} is ${p.part} in ${p.color} at ${p.position.join(', ')}` : id;
    });
    console.log(`  ${f.verdict}: ${f.message} [${where.join('; ')}]`);
  }
  if (rule.findings.length > SHOWN) console.log(`  and ${rule.findings.length - SHOWN} more`);
}
process.exitCode = failed ? 1 : 0;
