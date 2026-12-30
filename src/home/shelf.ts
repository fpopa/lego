/** The finished builds: one folder each. Which of them may be shown is decided here. Node only. */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { RULES } from '../checker/report.ts';

export const BUILD_FILE = 'build.json';
export const REPORT_FILE = 'report.json';

const report = z.object({
  /** SHA-256 of the build file, byte for byte. */
  build: z.string(),
  /** The day it was checked. */
  checked: z.iso.date(),
  rules: z.array(z.object({ rule: z.string(), verdict: z.string(), summary: z.string() })),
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

export interface Shelf {
  /** Folder names of the builds that may be shown. */
  readonly shown: readonly string[];
  readonly kept: readonly { readonly name: string; readonly why: string }[];
}

export function readShelf(folder: string): Shelf {
  const shown: string[] = [];
  const kept: { name: string; why: string }[] = [];
  const names = existsSync(folder) ? readdirSync(folder, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name) : [];
  for (const name of names.sort()) {
    const why = objectionTo(join(folder, name));
    if (why === undefined) shown.push(name);
    else kept.push({ name, why });
  }
  return { shown, kept };
}

function objectionTo(folder: string): string | undefined {
  for (const file of [BUILD_FILE, REPORT_FILE]) {
    if (!existsSync(join(folder, file))) return `it has no ${file}`;
  }
  let stored: unknown;
  try {
    stored = JSON.parse(readFileSync(join(folder, REPORT_FILE), 'utf8'));
  } catch (error) {
    return `its report cannot be read: ${(error as Error).message}`;
  }
  return objection(readFileSync(join(folder, BUILD_FILE)), stored);
}
