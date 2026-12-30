/** The finished builds: one folder each. Which of them may be shown is decided here. Node only. */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { z } from 'zod';
import { RULES } from '../checker/report.ts';
import { checkPieces, flattenBuild, parseBuild, type Build, type PieceCatalog, type PlacedPart } from '../format/build.ts';
import { pictureKey, picturesOf, readAbout, type About } from './about.ts';

/** In the repo. */
export const SHELF = resolve(import.meta.dirname, '../../builds');
export const BUILD_FILE = 'build.json';
export const ABOUT_FILE = 'about.json';
export const REPORT_FILE = 'report.json';
/** Of a build's folder, which is also its address. */
export const NAME_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const report = z.object({
  /** SHA-256 of the build file, byte for byte. */
  build: z.string(),
  /** What the pictures were taken from: `pictureKey`. */
  pictures: z.string(),
  /** The day it was checked. */
  checked: z.iso.date(),
  rules: z.array(z.object({ rule: z.string(), verdict: z.string(), summary: z.string() })),
  /** Boxes that have every piece of it, for those who have other sets. Reports from before this was kept have none. */
  sets: z.array(z.object({ set: z.string(), boxes: z.int().min(1) })).optional(),
});
export type StoredReport = z.infer<typeof report>;

export function hashOf(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/**
 * Why a build may not be shown, or undefined when it may: the report has to be about exactly this
 * file and say "pass" to each of the five rules. Whatever else it says, or leaves out, is a no.
 */
export function objection(build: Uint8Array, stored: unknown): string | undefined {
  const parsed = report.safeParse(stored);
  if (!parsed.success) return `its report cannot be read: ${z.prettifyError(parsed.error)}`;
  if (parsed.data.build !== hashOf(build)) return 'its report is about another version of the build file';
  for (const rule of RULES) {
    const verdicts = parsed.data.rules.filter((r) => r.rule === rule).map((r) => r.verdict);
    if (verdicts.length === 0) return `its report says nothing about ${rule}`;
    const bad = verdicts.find((v) => v !== 'pass');
    if (bad !== undefined) return `its report says "${bad}" for ${rule}`;
  }
  return undefined;
}

export interface ShownBuild {
  /** Of its folder. */
  readonly name: string;
  readonly build: Build;
  readonly pieces: readonly PlacedPart[];
  readonly about: About;
  readonly report: StoredReport;
}

export interface Shelf {
  /** Those that may be shown, the last one checked first. */
  readonly shown: readonly ShownBuild[];
  readonly kept: readonly { readonly name: string; readonly why: string }[];
}

export function readShelf(folder: string, catalog: PieceCatalog): Shelf {
  const shown: ShownBuild[] = [];
  const kept: { name: string; why: string }[] = [];
  const names = existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : [];
  for (const name of names.sort()) {
    try {
      shown.push(readShown(folder, name, catalog));
    } catch (error) {
      kept.push({ name, why: (error as Error).message });
    }
  }
  shown.sort((a, b) => (a.report.checked < b.report.checked ? 1 : a.report.checked > b.report.checked ? -1 : 0));
  return { shown, kept };
}

/** Throws the reason when the build may not be shown. */
function readShown(shelf: string, name: string, catalog: PieceCatalog): ShownBuild {
  if (!NAME_PATTERN.test(name)) throw new Error('its folder is not named in lower-case words with "-" between them');
  const folder = join(shelf, name);
  for (const file of [BUILD_FILE, REPORT_FILE, ABOUT_FILE]) {
    if (!existsSync(join(folder, file))) throw new Error(`it has no ${file}`);
  }
  const json = (file: string): unknown => {
    try {
      return JSON.parse(readFileSync(join(folder, file), 'utf8'));
    } catch (error) {
      throw new Error(`its ${file} cannot be read: ${(error as Error).message}`, { cause: error });
    }
  };
  const stored = json(REPORT_FILE);
  const bytes = readFileSync(join(folder, BUILD_FILE));
  const why = objection(bytes, stored);
  if (why !== undefined) throw new Error(why);
  const parsed = parseBuild(json(BUILD_FILE));
  // A part can lose its id with a new download.
  const problems = parsed.ok ? checkPieces(parsed.build, catalog) : parsed.problems;
  if (!parsed.ok || problems.length > 0) throw new Error(`its build file is not valid: ${problems[0]!.path} ${problems[0]!.message}`);
  const { build } = parsed;
  const read = readAbout(json(ABOUT_FILE), build);
  if (!read.ok) throw new Error(`its ${ABOUT_FILE} is not right: ${read.why}`);
  const { about } = read;
  const kept = stored as StoredReport;
  if (kept.pictures !== pictureKey(about)) throw new Error(`its pictures are from before ${ABOUT_FILE} changed: add it again`);
  const missing = picturesOf(about).find(({ file }) => !existsSync(join(folder, file)));
  if (missing) throw new Error(`it has no ${missing.file}`);
  return { name, build, pieces: flattenBuild(build), about, report: kept };
}
