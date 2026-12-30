/** Runs a design and reports on it. Writes the build file next to it. */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { countPieces } from '../catalog/inventory.ts';
import { openCatalog } from '../catalog/open.ts';
import { checkBuild } from '../checker/check.ts';
import { RULES, type RuleName } from '../checker/report.ts';
import { openLibrary } from '../data/folder.ts';
import { openMemory } from '../data/memory.ts';
import { runDesign, type Design } from '../design/design.ts';
import { Stock } from '../design/stock.ts';
import { flattenBuild } from '../format/build.ts';

const SHOWN = 14;

const { values, positionals } = parseArgs({ allowPositionals: true, options: { rules: { type: 'string' } } });
const path = positionals[0];
const rules = values.rules?.split(',') as RuleName[] | undefined;
if (path === undefined || rules?.some((r) => !RULES.includes(r))) {
  console.error(`Usage: npm run design -- designs/<name>.ts [--rules ${RULES.join(',')}]`);
  process.exit(2);
}
const { default: design } = (await import(pathToFileURL(resolve(path)).href)) as { default: Design };
const library = openLibrary();
const { lines } = countPieces(design.sets, openCatalog(), library);
const stock = new Stock(lines);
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
const kept = openMemory(out);
const report = await checkBuild(build, library, { inventory: lines, memory: kept.memory, ...(rules && { rules }) });
kept.save();
for (const rule of report.rules) {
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
  if (rule.rule === 'inventory') for (const a of rule.accepted) console.log(`  accepted: ${a.message}`);
}
process.exitCode = failed ? 1 : 0;
