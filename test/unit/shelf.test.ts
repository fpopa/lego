import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { RULES } from '../../src/checker/report.ts';
import { hashOf, objection, readShelf } from '../../src/home/shelf.ts';

const build = Buffer.from('{"title": "Whale"}\n');
const rules = RULES.map((rule) => ({ rule: rule as string, verdict: 'pass', summary: '' }));
const good = { build: hashOf(build), checked: '2026-12-30', rules };

let folder: string;
beforeEach(() => void (folder = mkdtempSync(join(tmpdir(), 'shelf-'))));
afterEach(() => rmSync(folder, { recursive: true }));

it('lets a build through whose report passes all five rules for exactly this file', () => {
  expect(objection(build, good)).toBeUndefined();
});

it('refuses a build that changed by a single space', () => {
  expect(objection(Buffer.from('{"title":  "Whale"}\n'), good)).toMatch(/another version/);
});

it.each(RULES)('refuses anything but "pass" for %s, and its absence', (name) => {
  const others = rules.filter((r) => r.rule !== name);
  for (const verdict of ['fail', 'unknown', 'PASS', '']) {
    expect(objection(build, { ...good, rules: [...others, { rule: name, verdict, summary: '' }] })).toBe(`its report says "${verdict}" for ${name}`);
    // Also when the rule passes in another line.
    expect(objection(build, { ...good, rules: [...rules, { rule: name, verdict, summary: '' }] })).toMatch(/its report says/);
  }
  expect(objection(build, { ...good, rules: others })).toBe(`its report says nothing about ${name}`);
});

it.each([undefined, null, {}, { verdict: 'pass' }, { ...good, rules: 'pass' }])('refuses what is not a report: %j', (stored) => {
  expect(objection(build, stored)).toMatch(/cannot be read/);
});

it('reads the folders, and says of each build it keeps back why', () => {
  const put = (name: string, files: Record<string, string | Buffer>): void => {
    mkdirSync(join(folder, name));
    for (const [file, content] of Object.entries(files)) writeFileSync(join(folder, name, file), content);
  };
  put('whale', { 'build.json': build, 'report.json': JSON.stringify(good) });
  put('no-report', { 'build.json': build });
  put('no-build', { 'report.json': JSON.stringify(good) });
  put('broken', { 'build.json': build, 'report.json': '{' });
  writeFileSync(join(folder, 'README.md'), '');
  const { shown, kept } = readShelf(folder);
  expect(shown).toEqual(['whale']);
  expect(kept.map((k) => `${k.name}: ${k.why.slice(0, 26)}`)).toEqual(['broken: its report cannot be read:', 'no-build: it has no build.json', 'no-report: it has no report.json']);
  expect(readShelf(join(folder, 'none'))).toEqual({ shown: [], kept: [] });
});
