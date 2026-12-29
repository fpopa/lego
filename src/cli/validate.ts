/** Checks build files against the format and the part library: npm run validate -- examples/arch.json */
import { readFileSync } from 'node:fs';
import { openLibrary } from '../data/folder.ts';
import { checkPieces, flattenBuild, parseBuild, type Problem } from '../format/build.ts';

const paths = process.argv.slice(2);
if (paths.length === 0) {
  console.error('Usage: npm run validate -- <build.json>...');
  process.exit(2);
}

const library = openLibrary();
for (const path of paths) {
  const result = parseBuild(JSON.parse(readFileSync(path, 'utf8')));
  const problems: readonly Problem[] = result.ok ? checkPieces(result.build, library) : result.problems;
  if (result.ok && problems.length === 0) {
    console.log(`${path}: valid, ${flattenBuild(result.build).length} pieces in ${result.build.steps.length} steps`);
    continue;
  }
  process.exitCode = 1;
  console.log(`${path}: ${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}`);
  for (const p of problems) console.log(`  ${p.path || '(file)'}: ${p.message}`);
}
