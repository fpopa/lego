/** Renders a build file to a picture: npm run render -- examples/cottage.json --sheet */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname } from 'node:path';
import { parseArgs } from 'node:util';
import { takePictures } from '../headless/chrome.ts';
import { openLibrary } from '../data/folder.ts';
import { checkPieces, flattenBuild, parseBuild } from '../format/build.ts';
import { renderModel } from '../render/model.ts';
import type { Shot } from '../render/page.ts';
import { SHEET_VIEWS, VIEWS, type ViewName } from '../render/views.ts';

const USAGE = `Usage: npm run render -- <build.json> [options]
  --view <name>     ${Object.keys(VIEWS).join(', ')} (default: hero)
  --angle=<a>,<e>   any side: degrees around from the front, and up; such as --angle=-30,15
  --sheet           one picture with ${SHEET_VIEWS.length} sides
  --size <w>x<h>    pixels (default: 1600x1200; per side 800x600 on a sheet)
  --samples <n>     more is smoother and slower (default: 192)
  --out <file.png>  (default: out/<build>-<view>.png)`;

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

function readArguments() {
  try {
    return parseArgs({
      allowPositionals: true,
      options: {
        view: { type: 'string', default: 'hero' },
        angle: { type: 'string' },
        sheet: { type: 'boolean', default: false },
        size: { type: 'string' },
        samples: { type: 'string', default: '192' },
        out: { type: 'string' },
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
if (file === undefined || positionals.length > 1) fail(USAGE);

let shots: Shot[];
let name: string;
if (values.sheet) {
  shots = SHEET_VIEWS.map((v) => ({ view: VIEWS[v], label: v.replace('hero-back', 'from behind').replace('hero', 'main view') }));
  name = 'sheet';
} else if (values.angle !== undefined) {
  const [azimuth, elevation, ...rest] = values.angle.split(',').map(Number);
  if (azimuth === undefined || elevation === undefined || rest.length > 0 || Number.isNaN(azimuth + elevation)) fail(USAGE);
  shots = [{ view: { azimuth, elevation } }];
  name = `${azimuth}-${elevation}`;
} else {
  if (!(values.view in VIEWS)) fail(USAGE);
  shots = [{ view: VIEWS[values.view as ViewName] }];
  name = values.view;
}
const size = /^(\d+)x(\d+)$/.exec(values.size ?? (values.sheet ? '800x600' : '1600x1200'));
const samples = Number(values.samples);
if (!size || !Number.isInteger(samples) || samples < 1) fail(USAGE);

const library = openLibrary();
const parsed = parseBuild(JSON.parse(readFileSync(file, 'utf8')));
const problems = parsed.ok ? checkPieces(parsed.build, library) : parsed.problems;
if (!parsed.ok || problems.length > 0) fail([`${file} is not valid:`, ...problems.map((p) => `  ${p.path}: ${p.message}`)].join('\n'));

const pieces = flattenBuild(parsed.build);
const started = Date.now();
const [picture] = await takePictures(renderModel(pieces, library), {
  shots,
  width: Number(size[1]),
  height: Number(size[2]),
  samples,
  ...(values.sheet && { columns: 3 }),
});
const out = values.out ?? `out/${basename(file, '.json')}-${name}.png`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, picture!);
console.log(`${out}: ${pieces.length} pieces, ${((Date.now() - started) / 1000).toFixed(1)} s`);
