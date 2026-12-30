/** Puts a finished build on the shelf: checks it, takes its pictures and writes its folder. Node only. */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkBuild, type CheckReport } from '../checker/check.ts';
import type { Stock } from '../checker/inventory.ts';
import { openShapes } from '../data/shapes.ts';
import { checkPieces, flattenBuild, parseBuild, type PlacedPart } from '../format/build.ts';
import { takePictures } from '../headless/chrome.ts';
import type { Library } from '../ldraw/library.ts';
import { renderModel } from '../render/model.ts';
import { defaultAbout, pictureKey, picturesOf, readAbout, without } from './about.ts';
import { ABOUT_FILE, BUILD_FILE, hashOf, NAME_PATTERN, REPORT_FILE, type StoredReport } from './shelf.ts';

/** Pixels: twice what a laptop shows. */
const SIZE = { width: 2000, height: 1500 };

export interface Adding {
  /** The build file. */
  readonly file: string;
  /** Of the folder in `shelf`. */
  readonly name: string;
  readonly shelf: string;
  readonly library: Library;
  /** The pieces there are. */
  readonly inventory: readonly Stock[];
  /** Finds the boxes that suffice for it, to be kept in its report. */
  readonly boxesFor?: (pieces: readonly PlacedPart[]) => readonly { readonly set: string; readonly boxes: number }[];
  /** Pictures also when a rule does not pass. The report says so, and the home does not show it. */
  readonly anyway?: boolean;
  /** Where to look for about.json when the folder has none. */
  readonly aboutFrom?: string;
  readonly size?: { readonly width: number; readonly height: number };
  readonly samples?: number;
}

/** `written` is empty when a rule did not pass. Throws when the build or its about.json is not valid. */
export async function addBuild({ file, name, shelf, library, inventory, boxesFor, anyway = false, aboutFrom, size = SIZE, samples = 256 }: Adding): Promise<{ report: CheckReport; written: string[] }> {
  if (!NAME_PATTERN.test(name)) throw new Error(`"${name}" is not a name for a build: use lower-case words with "-" between them`);
  const bytes = readFileSync(file);
  const parsed = parseBuild(JSON.parse(bytes.toString('utf8')));
  const problems = parsed.ok ? checkPieces(parsed.build, library) : parsed.problems;
  if (!parsed.ok || problems.length > 0) throw new Error([`${file} is not a valid build file:`, ...problems.map((p) => `  ${p.path || '(file)'}: ${p.message}`)].join('\n'));
  const { build } = parsed;

  // Before the rules, which take longer.
  const folder = join(shelf, name);
  const source = [folder, aboutFrom].flatMap((f) => (f === undefined ? [] : [join(f, ABOUT_FILE)])).find((f) => existsSync(f));
  const text = source === undefined ? `${JSON.stringify(defaultAbout(build), null, 2)}\n` : readFileSync(source, 'utf8');
  const read = readAbout(JSON.parse(text), build);
  if (!read.ok) throw new Error(`${source ?? ABOUT_FILE}: ${read.why}`);
  const { about } = read;

  const report = await checkBuild(build, library, { inventory });
  if (report.verdict !== 'pass' && !anyway) return { report, written: [] };

  const shapeOf = openShapes(library);
  const pictures: { file: string; jpeg: Buffer }[] = [];
  for (const { file: picture, view, leaveOut } of picturesOf(about)) {
    const model = renderModel(flattenBuild(without(build, leaveOut)), library, shapeOf);
    const [jpeg] = await takePictures(model, { shots: [{ view }], ...size, samples, page: about.page, jpeg: 0.9 });
    pictures.push({ file: picture, jpeg: jpeg! });
  }

  // Everything is ready before the first file is written. The report comes last: it says which build
  // file and pictures it is about, so half a folder is not shown.
  const sets = boxesFor?.(flattenBuild(build)) ?? [];
  const stored: StoredReport = {
    build: hashOf(bytes),
    pictures: pictureKey(about),
    checked: new Date().toISOString().slice(0, 10),
    rules: report.rules.map(({ rule, verdict, summary }) => ({ rule, verdict, summary })),
    ...(sets.length > 0 && { sets: sets.map(({ set, boxes }) => ({ set, boxes })) }),
  };
  mkdirSync(folder, { recursive: true });
  const written: string[] = [];
  const write = (to: string, content: string | Uint8Array): void => {
    writeFileSync(join(folder, to), content);
    written.push(join(folder, to));
  };
  rmSync(join(folder, REPORT_FILE), { force: true });
  for (const old of readdirSync(folder)) if (/^picture-\d+\.jpg$/.test(old)) rmSync(join(folder, old));
  write(BUILD_FILE, bytes);
  if (source !== join(folder, ABOUT_FILE)) write(ABOUT_FILE, text);
  for (const { file: picture, jpeg } of pictures) write(picture, jpeg);
  write(REPORT_FILE, `${JSON.stringify(stored, null, 2)}\n`);
  return { report, written };
}
