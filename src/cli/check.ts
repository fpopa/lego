/**
 * Decides whether a build can really be built:
 *   npm run check-build -- examples/gate.json [--rules collision,connection] [--inventory pieces.json] [--json]
 * Exit code: 0 every rule passes, 1 something fails, 2 the question is wrong (not a valid build file, an
 * unknown option), 3 nothing fails but something is unknown.
 */
import { readFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { checkBuild, type CheckOptions } from '../checker/check.ts';
import { parseStock } from '../checker/inventory.ts';
import { RULES, type RuleName } from '../checker/report.ts';
import { openLibrary } from '../data/folder.ts';
import { openMemory } from '../data/memory.ts';
import { checkPieces, parseBuild } from '../format/build.ts';

const started = performance.now();
const { path, json, options } = readArguments();
const library = openLibrary();
const parsed = parseBuild(readJson(path));
const problems = parsed.ok ? checkPieces(parsed.build, library) : parsed.problems;
if (!parsed.ok || problems.length > 0) {
  if (json) console.log(JSON.stringify({ verdict: 'invalid', problems }, null, 2));
  else {
    console.log(`${path}: not a valid build file`);
    for (const p of problems) console.log(`  ${p.path || '(file)'}: ${p.message}`);
  }
  process.exit(2);
}

const kept = openMemory(path);
const { verdict, rules } = await checkBuild(parsed.build, library, { ...options, memory: kept.memory });
kept.save();
if (json) console.log(JSON.stringify({ verdict, rules }, null, 2));
else {
  console.log(`${path}: ${verdict.toUpperCase()} (${((performance.now() - started) / 1000).toFixed(1)} s)`);
  for (const rule of rules) {
    console.log(`\n${rule.rule}: ${rule.verdict}. ${rule.summary}`);
    for (const f of rule.findings) console.log(`  ${f.verdict}: ${f.message}`);
    for (const f of rule.accepted) console.log(`  accepted: ${f.message}`);
  }
}
process.exitCode = { pass: 0, fail: 1, unknown: 3 }[verdict];

function readArguments(): { path: string; json: boolean; options: CheckOptions } {
  try {
    const { values, positionals } = parseArgs({
      allowPositionals: true,
      options: { json: { type: 'boolean' }, rules: { type: 'string' }, inventory: { type: 'string' } },
    });
    const [path] = positionals;
    if (path === undefined || positionals.length > 1) throw new Error('Name one build file.');
    const inventory = values.inventory === undefined ? undefined : parseStock(readJson(values.inventory));
    const rules = values.rules?.split(',').map((name): RuleName => {
      const rule = RULES.find((r) => r === name);
      if (!rule) throw new Error(`There is no rule "${name}".`);
      return rule;
    });
    if (rules?.includes('inventory') && !inventory) throw new Error('The inventory rule needs --inventory <pieces.json>.');
    return { path, json: values.json ?? false, options: { ...(rules && { rules }), ...(inventory && { inventory }) } };
  } catch (error) {
    console.error((error as Error).message);
    console.error(`Usage: npm run check-build -- <build.json> [--rules ${RULES.join(',')}] [--inventory <pieces.json>] [--json]`);
    process.exit(2);
  }
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    console.error(`${file}: ${(error as Error).message}`);
    process.exit(2);
  }
}
