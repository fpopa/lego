/** Opens the home, or one build file: npm run app [-- examples/cottage.json] */
import { parseArgs } from 'node:util';
import { openCatalog } from '../catalog/open.ts';
import { describeProblems, readBuild } from '../data/build-file.ts';
import { openLibrary } from '../data/folder.ts';
import { startApp } from '../server/app.ts';
import { startHome } from '../server/home.ts';

const USAGE = `Usage: npm run app -- [build.json] [options]
Without a build file it opens the home, with the builds and your sets.
  --port <n>   (default: 5173, or the next free one)
  --builds <folder>   another shelf for the home than builds/, such as out/builds
  --open       opens it in your browser`;

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

function readArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        port: { type: 'string', default: '5173' },
        builds: { type: 'string' },
        open: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    });
  } catch (error) {
    return fail(`${(error as Error).message}\n\n${USAGE}`);
  }
}

const { values, positionals } = readArguments();
if (values.help) {
  console.log(USAGE);
  process.exit(0);
}
const file = positionals[0];
const port = Number(values.port);
if (positionals.length > 1 || (file !== undefined && values.builds !== undefined) || !Number.isInteger(port)) fail(USAGE);

const library = openLibrary();
const options = { library, port, open: values.open };
if (file === undefined) {
  const server = await startHome({ ...options, catalog: openCatalog(), ...(values.builds !== undefined && { shelf: values.builds }) });
  console.log(`The home is at ${server.resolvedUrls!.local[0]}  (Ctrl+C stops it)`);
} else {
  const result = readBuild(file, library);
  if (!result.ok) fail(describeProblems(file, result));
  const server = await startApp({ ...options, file });
  console.log(`"${result.build.title}" is at ${server.resolvedUrls!.local[0]}  (Ctrl+C stops it)`);
}
