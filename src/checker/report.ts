/** What the checker answers. Every rule gives the same shape, so a reader needs to know only this. */

/** `unknown`: the data cannot tell. It is never a pass in disguise: the findings say what is missing. */
export type Verdict = 'pass' | 'fail' | 'unknown';

export const RULES = ['collision', 'connection', 'stability', 'order', 'inventory'] as const;
export type RuleName = (typeof RULES)[number];

export interface Finding {
  readonly verdict: 'fail' | 'unknown';
  /** Paths, as `flattenBuild` gives them. */
  readonly pieces: readonly string[];
  /** One sentence or two, complete without the rest: what is wrong, where, and what would mend it. */
  readonly message: string;
}

/** Something that breaks a rule on paper but is known to be right in reality. It does not count against the build. */
export interface Accepted {
  readonly pieces: readonly string[];
  readonly message: string;
}

export interface RuleReport {
  readonly rule: RuleName;
  readonly verdict: Verdict;
  /** What was looked at, in one line. */
  readonly summary: string;
  readonly findings: readonly Finding[];
  readonly accepted: readonly Accepted[];
}

export function report(rule: RuleName, summary: string, findings: readonly Finding[], accepted: readonly Accepted[] = []): RuleReport {
  return { rule, verdict: worst(findings.map((f) => f.verdict)), summary, findings, accepted };
}

export function worst(verdicts: readonly Verdict[]): Verdict {
  return verdicts.includes('fail') ? 'fail' : verdicts.includes('unknown') ? 'unknown' : 'pass';
}

/** Numbers and points as messages show them: at most two decimals, no "-0". */
export function show(v: number | readonly number[]): string {
  if (typeof v === 'number') return String(Math.round(v * 100) / 100 + 0);
  return `(${v.map(show).join(', ')})`;
}

/** "a", "a and b", "a, b and 3 more". */
export function list(names: readonly string[], most = 6): string {
  const quoted = names.slice(0, most).map((n) => `"${n}"`);
  const rest = names.length - quoted.length;
  if (rest > 0) return `${quoted.join(', ')} and ${rest} more`;
  if (quoted.length < 2) return quoted.join('');
  return `${quoted.slice(0, -1).join(', ')} and ${quoted.at(-1)}`;
}
