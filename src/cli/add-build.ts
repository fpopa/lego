/** Puts a finished build into the home: npm run add-build -- designs/whale.json --name white-whale [--preview] */
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { openCatalog } from '../catalog/open.ts';
import { openLibrary } from '../data/folder.ts';
import { addBuild } from '../home/add-build.ts';
import { isInUse, MySets, mySetsPath } from '../home/my-sets.ts';
import { SHELF } from '../home/shelf.ts';
import { Stock } from '../home/stock.ts';

const PREVIEW = 'out/builds';
const USAGE = `Usage: npm run add-build -- <build.json> --name <name> [--preview]
Checks all five rules, with the sets that are in use in the app as the inventory. Only when each one passes it takes the
pictures and writes builds/<name>/. Its about.json is yours to edit; run this again after a change of
the page's color or the sides, and it takes the pictures anew.
  --preview   writes to ${PREVIEW}/ instead, also when a rule does not pass.
              Look at it with: npm run app -- --builds ${PREVIEW}
              What its about.json says is taken over when the build is added for good.`;

const { file, name, preview } = readArguments();
try {
  const [library, sets] = [openLibrary(), new MySets().all()];
  if (sets.length === 0) throw new Error(`There are no sets in ${mySetsPath()}: add yours with npm run app`);
  if (!sets.some(isInUse)) throw new Error(`All sets in ${mySetsPath()} are switched off: switch some on with npm run app`);
  const stock = new Stock(library, openCatalog());
  const started = performance.now();
  const { report, written } = await addBuild({
    file,
    name,
    library,
    inventory: stock.all(sets).lines,
    boxesFor: (pieces) => stock.boxesFor(pieces, sets),
    ...(preview ? { shelf: PREVIEW, anyway: true, aboutFrom: join(SHELF, name) } : { shelf: SHELF, aboutFrom: join(PREVIEW, name) }),
  });
  for (const { rule, verdict, summary, findings, accepted } of report.rules) {
    console.log(`${rule}: ${verdict}. ${summary}`);
    for (const f of findings) console.log(`  ${f.verdict}: ${f.message}`);
    if (rule === 'inventory') for (const a of accepted) console.log(`  accepted: ${a.message}`);
  }
  console.log(`\n${written.length === 0 ? 'Nothing written: every rule has to pass.' : `Written: ${written.join(', ')}`} (${((performance.now() - started) / 1000).toFixed(1)} s)`);
  if (report.verdict !== 'pass') process.exitCode = 1;
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 2;
}

function readArguments(): { file: string; name: string; preview: boolean } {
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { name: { type: 'string' }, preview: { type: 'boolean', default: false } } });
    if (positionals.length !== 1 || values.name === undefined) throw new Error('Name one build file, and give it a name.');
    return { file: positionals[0]!, name: values.name, preview: values.preview };
  } catch (error) {
    console.error(`${(error as Error).message}\n\n${USAGE}`);
    process.exit(2);
  }
}
