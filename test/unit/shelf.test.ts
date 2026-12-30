import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { RULES } from '../../src/checker/report.ts';
import { pictureKey, type About } from '../../src/home/about.ts';
import { hashOf, objection, readShelf } from '../../src/home/shelf.ts';
import { fakeLibrary } from './fake-library.ts';

const build = Buffer.from('{"title": "Whale"}\n');
const rules = RULES.map((rule) => ({ rule: rule as string, verdict: 'pass', summary: '' }));
const good = { build: hashOf(build), pictures: '', checked: '2026-12-30', rules };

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
  const file = JSON.stringify({
    format: 'brick-build',
    version: 1,
    title: 'Whale',
    description: '',
    steps: [{ add: [{ id: 'a', assembly: 'tail', position: [0, 0, 0] }] }],
    assemblies: { tail: { title: 'Tail', steps: [{ add: [{ id: 'b', part: 'brick', color: 4, position: [0, 0, 0] }] }] } },
  });
  const about: About = { story: 'It swims.', page: '#7cc0c4', side: { angle: 35, height: 20 }, pictures: [{ side: { angle: 0, height: 0 }, caption: 'Inside', leaveOut: ['tail'] }] };
  const passed = { ...good, build: hashOf(Buffer.from(file)), pictures: pictureKey(about) };
  const files = { 'build.json': file, 'about.json': JSON.stringify(about), 'report.json': JSON.stringify(passed), 'cover.jpg': '', 'picture-1.jpg': '' };
  const put = (name: string, changed: Record<string, string | undefined> = {}): void => {
    mkdirSync(join(folder, name));
    for (const [f, content] of Object.entries({ ...files, ...changed })) if (content !== undefined) writeFileSync(join(folder, name, f), content);
  };
  const say = (change: Partial<About>): Record<string, string> => ({ 'about.json': JSON.stringify({ ...about, ...change }) });
  put('older', { 'report.json': JSON.stringify({ ...passed, checked: '2026-12-01' }) });
  put('whale', say({ story: 'Other words need no other pictures.' }));
  put('b1', { 'report.json': undefined });
  put('b2', { 'build.json': undefined });
  put('b3', { 'report.json': '{' });
  put('b4', { 'build.json': `${file} ` });
  put('b5', say({ page: '#7cc0c5' }));
  put('b6', { 'picture-1.jpg': undefined });
  put('b7', say({ page: '#203040' }));
  put('b8', say({ pictures: [{ side: { angle: 0, height: 0 }, caption: 'Inside', leaveOut: ['fin'] }] }));
  put('B9');
  writeFileSync(join(folder, 'README.md'), '');

  const { shown, kept } = readShelf(folder, fakeLibrary({ 'brick.dat': '0 Brick\n0 !LDRAW_ORG Part' }));
  expect(shown.map((b) => [b.name, b.pieces.map((p) => p.path)])).toEqual([['whale', ['a/b']], ['older', ['a/b']]]);
  const why = Object.fromEntries(kept.map((k) => [k.name, k.why]));
  expect(Object.keys(why)).toEqual(['B9', 'b1', 'b2', 'b3', 'b4', 'b5', 'b6', 'b7', 'b8']);
  expect(why['b1']).toBe('it has no report.json');
  expect(why['b2']).toBe('it has no build.json');
  expect(why['b3']).toMatch(/^its report.json cannot be read/);
  expect(why['b4']).toBe('its report is about another version of the build file');
  expect(why['b5']).toMatch(/^its pictures are from before/);
  expect(why['b6']).toBe('it has no picture-1.jpg');
  expect(why['b7']).toMatch(/#203040 is too dark/);
  expect(why['b8']).toMatch(/no sub-assembly "fin"/);
  // The part is gone from the library.
  expect(readShelf(folder, fakeLibrary({})).shown).toEqual([]);
  expect(readShelf(join(folder, 'none'), fakeLibrary({}))).toEqual({ shown: [], kept: [] });
});
