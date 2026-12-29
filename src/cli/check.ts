/**
 * Decides whether a build can really be built: npm run check-build -- examples/gate.json [--json]
 * Exit code: 0 every rule passes, 1 something fails, 2 not a valid build file, 3 nothing fails but something is unknown.
 */
import { readFileSync } from 'node:fs';
import { checkBuild } from '../checker/check.ts';
import { openLibrary } from '../data/folder.ts';
import { checkPieces, parseBuild } from '../format/build.ts';

const args = process.argv.slice(2);
const json = args.includes('--json');
const paths = args.filter((a) => a !== '--json');
if (paths.length !== 1) {
  console.error('Usage: npm run check-build -- <build.json> [--json]');
  process.exit(2);
}

const started = performance.now();
const library = openLibrary();
const parsed = parseBuild(JSON.parse(readFileSync(paths[0]!, 'utf8')));
const problems = parsed.ok ? checkPieces(parsed.build, library) : parsed.problems;
if (!parsed.ok || problems.length > 0) {
  if (json) console.log(JSON.stringify({ verdict: 'invalid', problems }, null, 2));
  else {
    console.log(`${paths[0]}: not a valid build file`);
    for (const p of problems) console.log(`  ${p.path || '(file)'}: ${p.message}`);
  }
  process.exit(2);
}

const { verdict, rules } = checkBuild(parsed.build, library);
if (json) console.log(JSON.stringify({ verdict, rules }, null, 2));
else {
  console.log(`${paths[0]}: ${verdict.toUpperCase()} (${((performance.now() - started) / 1000).toFixed(1)} s)`);
  for (const rule of rules) {
    console.log(`\n${rule.rule}: ${rule.verdict}. ${rule.summary}`);
    for (const f of rule.findings) console.log(`  ${f.verdict}: ${f.message}`);
  }
}
process.exitCode = { pass: 0, fail: 1, unknown: 3 }[verdict];
