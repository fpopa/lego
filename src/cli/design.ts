/** Runs a design and reports on it. Writes the build file next to it. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { countPieces } from '../catalog/inventory.ts';
import { openCatalog } from '../catalog/open.ts';
import { checkBuild } from '../checker/check.ts';
import { RULES, type RuleName } from '../checker/report.ts';
import { openLibrary } from '../data/folder.ts';
import { openMemory } from '../data/memory.ts';
import { runDesign, type Design } from '../design/design.ts';
import { Live, type Trouble } from '../design/live.ts';
import { Stock } from '../design/stock.ts';
import { flattenBuild, type Build, type PlacedPart } from '../format/build.ts';
import { encodePng } from '../headless/png.ts';
import { looseParts } from '../look/loose.ts';
import { lookAt } from '../look/measures.ts';
import { drawMarks } from '../look/picture.ts';
import { Model } from '../look/view.ts';

const SHOWN = 14;
/** Of one line of a design: a course that is a plate too low would fill the list. */
const SHOWN_OF_LINE = 3;
/** Places of each measure that `--look` lists and marks. */
const LOOKED_AT = 8;
/** Rules whose findings `Live` tells, with what would work instead. */
const LIVE: readonly RuleName[] = ['collision', 'connection', 'inventory'];

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { rules: { type: 'string' }, sketch: { type: 'boolean', default: false }, look: { type: 'boolean', default: false } },
});
const path = positionals[0];
const rules = values.rules?.split(',') as RuleName[] | undefined;
if (path === undefined || rules?.some((r) => !RULES.includes(r))) {
  console.error(`Usage: npm run design -- designs/<name>.ts [--rules ${RULES.join(',')}] [--sketch] [--look]
  --sketch   does not look at the pieces while they are placed, for a rough model that is only for looks
  --look     also lists narrow gaps, plain walls and bare studs, with pictures in out/ that mark them,
             and what lies loose beside the rest for several steps; it never fails a build`);
  process.exit(2);
}
const { default: design } = (await import(pathToFileURL(resolve(path)).href)) as { default: Design };
const library = openLibrary();
const { lines } = countPieces(design.sets, openCatalog(), library);
const stock = new Stock(lines);
const out = path.replace(/\.ts$/, '.json');
const kept = openMemory(out);
const live = values.sketch ? undefined : new Live(library, stock, { memory: kept.memory, folder: process.cwd() });
const build = run();
writeFileSync(out, `${JSON.stringify(build)}\n`);

const pieces = new Map(flattenBuild(build).map((p) => [p.path, p]));
console.log(`${out}: ${pieces.size} pieces, ${new Set([...pieces.values()].map((p) => p.part)).size} kinds`);
console.log(stock.colors().map((c) => `${library.colors.get(c.color)?.name ?? c.color} ${c.used} of ${c.had}`).join(', '));
const report = await checkBuild(build, library, { inventory: lines, memory: kept.memory, ...(rules && { rules }) });
kept.save();
const settled = live?.settle(report.rules);
if (settled) tell(settled.troubles);
const missing = stock.missing();
for (const m of missing) {
  if (settled?.troubles.some((t) => t.rule === 'inventory' && t.pieces.some((id) => pieces.get(id)?.part === m.part && pieces.get(id)?.color === m.color))) continue;
  console.log(`not in stock: ${m.part} ${library.info(m.part).name}, color ${m.color}: uses ${m.used}, has ${m.had}`);
}
let failed = missing.length > 0;
for (const rule of report.rules) {
  failed ||= rule.verdict !== 'pass';
  console.log(`${rule.rule}: ${rule.verdict}. ${rule.summary}`);
  const findings = rule.findings.filter((f) => !settled?.told.has(f));
  if (LIVE.includes(rule.rule) && findings.length < rule.findings.length) console.log(`  told above, or placed loosely: ${rule.findings.length - findings.length}`);
  for (const f of findings.slice(0, SHOWN)) {
    const where = f.pieces.slice(0, 3).map((id) => {
      const p = pieces.get(id);
      const line = live?.lineOf(id);
      return p ? `${id} is ${p.part} in ${p.color} at ${p.position.join(', ')}${line === undefined ? '' : `, ${line}`}` : id;
    });
    console.log(`  ${f.verdict}: ${f.message} [${where.join('; ')}]`);
  }
  if (findings.length > SHOWN) console.log(`  and ${findings.length - SHOWN} more`);
  if (rule.rule === 'inventory') for (const a of rule.accepted) console.log(`  accepted: ${a.message}`);
}
if (settled && settled.passedOver > 0) console.log(`placed loosely, and not sound: ${settled.passedOver}. The rules above count them all the same`);
if (values.look) {
  tellLooks();
  tellLoose();
}
process.exitCode = failed ? 1 : 0;

/** A design that stops half way has no build yet, but the line where it stopped, and what was wrong before. */
function run(): Build {
  try {
    return runDesign(design, library, stock, live);
  } catch (error) {
    if (!live || !(error instanceof Error)) throw error;
    tell(live.troubles);
    const line = live.lineOfError(error);
    console.error(line === undefined ? error : `${line}: ${error.message}`);
    // What is wrong in the design's own code is found by the whole stack.
    if (line !== undefined && !(error.stack ?? '').split('\n').find((l) => l.trim().startsWith('at '))?.includes('/src/design/')) console.error(error.stack);
    console.error(`${path} stopped there, and ${out} was not written.`);
    process.exit(1);
  }
}

function tell(troubles: readonly Trouble[]): void {
  if (troubles.length === 0) return;
  console.log(`${troubles.length} ${troubles.length === 1 ? 'thing' : 'things'} to mend, in the order of placing:`);
  const ofLine = new Map<string, number>();
  let shown = 0;
  for (const t of troubles) {
    // What the boxes lack comes up once for each kind of piece, so it cannot fill the list.
    const n = (ofLine.get(t.line) ?? 0) + (t.rule === 'inventory' ? 0 : 1);
    ofLine.set(t.line, n);
    if (t.rule !== 'inventory' && (n > SHOWN_OF_LINE || shown >= SHOWN)) continue;
    shown++;
    console.log(`  ${t.line}, step "${t.step}": ${t.message}`);
  }
  if (shown < troubles.length) console.log(`  and ${troubles.length - shown} more${[...ofLine].filter(([, n]) => n > SHOWN_OF_LINE).slice(0, 5).map(([line, n]) => `; ${n} in all from ${line}`).join('')}`);
}

/** For the eye to judge: none of it is wrong by itself. */
function tellLooks(): void {
  const model = new Model([...pieces.values()], library);
  const { sides, measures } = lookAt(model);
  console.log('To look at. These are not faults by themselves:');
  for (const measure of measures) {
    const picture = drawMarks(sides, measure, library, LOOKED_AT);
    const file = `out/${basename(out, '.json')}-${measure.name}.png`;
    if (picture) {
      mkdirSync('out', { recursive: true });
      writeFileSync(file, encodePng(picture.rgb, picture.width, picture.height));
    }
    console.log(`${measure.title}: ${measure.spots.length === 0 ? 'none' : `${measure.spots.length} ${measure.spots.length === 1 ? 'place' : 'places'}, marked in ${file}`}`);
    measure.spots.slice(0, LOOKED_AT).forEach((spot, i) => {
      console.log(`  ${i + 1}. ${Math.round(spot.size)} ${measure.unit}, ${spot.note}; seen from ${[...spot.marks.keys()].join(', ')}: ${named(spot.pieces.map((n) => model.pieces[n]!))}`);
    });
  }
}

/** Also for the eye: a floor laid out in parts is fine, half a model that waits for the other half is not. */
function tellLoose(): void {
  const loose = looseParts(build, library, kept.memory);
  console.log(`Loose beside the rest: ${loose.length === 0 ? 'none' : `${loose.length} ${loose.length === 1 ? 'place' : 'places'}. They can slide apart on the table until something joins them`}`);
  loose.slice(0, LOOKED_AT).forEach(({ assembly, from, to, pieces: parts, others, joinedBy }, i) => {
    const where = `${assembly === undefined ? 'steps' : `assembly "${assembly}", steps`} ${from + 1} to ${to + 1}`;
    const what = parts.length === 1 ? '1 piece lies' : `${parts.length} pieces lie`;
    const advice = joinedBy
      ? `Joined in step ${to + 2} by ${named([joinedBy])}: place that sooner, or these later`
      : 'Nothing in this assembly joins them';
    console.log(`  ${i + 1}. ${where}: ${what} loose beside the other ${others}: ${named(parts)}. ${advice}`);
  });
  if (loose.length > LOOKED_AT) console.log(`  and ${loose.length - LOOKED_AT} more`);
}

/** The first three, each with the line that places it and the one that called it: more would drown the list. */
function named(parts: readonly PlacedPart[]): string {
  const names = parts.slice(0, 3).map((p) => {
    const line = live?.lineOf(p.path)?.split(', ').slice(0, 2).join(', ');
    return `${p.path} (${p.part} in ${p.color}${line === undefined ? '' : `, ${line}`})`;
  });
  return `${names.join(', ')}${parts.length > names.length ? ` and ${parts.length - names.length} more` : ''}`;
}
