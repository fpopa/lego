/** Reads a build file and checks it against the format and the part library. Node only. */
import { readFileSync } from 'node:fs';
import { checkPieces, parseBuild, type ParseResult } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';

export function readBuild(file: string, library: Library): ParseResult {
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(file, 'utf8'));
  } catch (error) {
    return { ok: false, problems: [{ path: '', message: (error as Error).message }] };
  }
  const parsed = parseBuild(json);
  if (!parsed.ok) return parsed;
  const problems = checkPieces(parsed.build, library);
  return problems.length === 0 ? parsed : { ok: false, problems };
}

export function describeProblems(file: string, result: ParseResult): string {
  if (result.ok) return `${file} is valid`;
  return [`${file} is not valid:`, ...result.problems.map((p) => `  ${p.path || '(file)'}: ${p.message}`)].join('\n');
}
