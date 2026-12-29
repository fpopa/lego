/** Opens a build in the browser: npm run app -- examples/cottage.json */
import { parseArgs } from 'node:util';
import { describeProblems, readBuild } from '../data/build-file.ts';
import { openLibrary } from '../data/folder.ts';
import { startApp } from '../server/app.ts';

const USAGE = `Usage: npm run app -- <build.json> [options]
  --port <n>   (default: 5173, or the next free one)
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
if (file === undefined || positionals.length > 1 || !Number.isInteger(port)) fail(USAGE);

const library = openLibrary();
const result = readBuild(file, library);
if (!result.ok) fail(describeProblems(file, result));
const server = await startApp({ file, library, port, open: values.open });
console.log(`"${result.build.title}" is at ${server.resolvedUrls!.local[0]}  (Ctrl+C stops it)`);
