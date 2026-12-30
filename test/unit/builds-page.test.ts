import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { contrast, INK } from '../../src/home/about.ts';
import { buildPage, buildsPage, dismissedPage, type BuildDetails, type SupplyOnPage } from '../../src/home/builds-page.ts';
import { Dismissed } from '../../src/home/dismissed.ts';
import { TABLE } from '../../src/home/layout.ts';
import { Places } from '../../src/home/places.ts';

const owned = { sets: 2, off: 0, pieces: 500 };
const whale: BuildDetails = {
  name: 'white-whale',
  title: 'The <Whale>',
  about: { story: 'It came home.', page: '#7cc0c4', side: { angle: 35, height: 20 }, pictures: [{ side: { angle: 0, height: 0 }, caption: 'From the front' }], afterwards: 'Sail.' },
  pieces: 120,
  colors: [{ value: '#F4F4F4', name: 'White', count: 120 }],
  missing: [],
  steps: 9,
  boxes: [{ set: '100', name: 'Lantern', boxes: 2 }],
  checked: '2026-12-30',
};
const short: BuildDetails = {
  ...whale,
  name: 'short',
  boxes: [],
  supply: { off: [{ id: '200-1', set: '200', name: 'Bridge', boxes: 1 }], more: [], nowhere: 1 },
  missing: [
    { part: '3001', color: 4, name: 'Brick 2 x 4', colorName: 'Red', needed: 3, there: 2, instead: ['Blue'] },
    { part: '3003', color: 4, name: 'Brick 2 x 2', colorName: 'Red', needed: 1, there: 0, instead: [] },
  ],
};
const text = (page: { text: string }): string => page.text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

it('is an invitation as long as there is no build', () => {
  expect(text(buildsPage([], { sets: 0, off: 0, pieces: 0 }))).toMatch(/What could your bricks become\?.* Add a set/);
  const waiting = buildsPage([], owned);
  expect(text(waiting)).toMatch(/500 pieces, and a first page still blank No build is ready yet\..* See your two sets/);
  expect(waiting.text).not.toContain('/builds/');
});

it('puts the builds that the sets suffice for first, and offers only those to build', () => {
  const page = buildsPage([short, whale], owned);
  expect(page.text.indexOf('/builds/white-whale')).toBeLessThan(page.text.indexOf('/builds/short'));
  expect(page.text).toContain('The &lt;Whale&gt;');
  expect(page.text).toContain('href="/builds/white-whale/steps#1">Build it');
  expect(page.text).toContain('href="/builds/short#missing">2 pieces short');
  expect(page.text).not.toContain('/builds/short/steps#1');
  expect(text(page)).toContain('You have all 120 pieces.');
  expect(text(page)).toContain('120 of your 500 pieces');
  // The other one is in the list below, not a page of its own.
  expect(page.text.match(/class="spread"/g)).toHaveLength(1);
  expect(text(page)).toMatch(/Not yet, with the sets in use .*2 pieces short of 120\. All but 1 is in Bridge ?, which is switched off\./);
});

it('names the sets that would give the missing pieces', () => {
  const [bridge, tower, boat, train] = ['Bridge', 'Tower', 'Boat', 'Train'].map((name, i) => ({ id: `${i + 1}00-1`, set: `${i + 1}00`, name, boxes: 1, another: false }));
  const says = (supply: SupplyOnPage): string => text(buildsPage([{ ...short, supply }], owned)).replace(/ ([,;.])/g, '$1');
  const page = buildsPage([{ ...short, supply: { off: [bridge!, tower!], more: [], nowhere: 0 } }], owned);
  expect(page.text).toContain('<a href="/sets#set-100-1">Bridge</a>');
  expect(says({ off: [bridge!, tower!], more: [], nowhere: 0 })).toContain('They are in Bridge and Tower, which are switched off.');
  expect(says({ off: [bridge!], more: [tower!, { ...boat!, another: true }], nowhere: 0 })).toContain('They are in Bridge, which is switched off; and in Tower (200), which you do not have; and in another box of Boat.');
  // Many are only counted, but all are named on the page of the build.
  const many = { off: [], more: [bridge!, tower!, boat!, train!], nowhere: 0 };
  expect(says(many)).toContain('They are in Bridge (100), Tower (200) and two more sets, which you do not have.');
  expect(text(buildPage({ ...short, supply: many }, owned))).toContain('Boat (300) and Train (400)');
  expect(says({ off: [], more: [], nowhere: 2 })).toContain('None of the sets we know for this build has them.');
});

it('says so when no build can be built, and points to the guide', () => {
  expect(text(buildsPage([short], owned))).toMatch(/No build fits these sets yet .*an AI agent has to design one: docs\/make-your-own\.md says how\..*What each build lacks/);
  expect(text(buildsPage([short], { sets: 0, off: 2, pieces: 0 }))).toContain('All your sets are switched off');
  expect(text(buildsPage([short], { sets: 0, off: 0, pieces: 0 }))).toContain('What could your bricks become?');
});

it('goes on where the user stopped, unless that is the start or the end', () => {
  expect(buildsPage([{ ...whale, step: 4 }], owned).text).toMatch(/steps#4">Go on at step 4.*steps#1">From the start/);
  for (const step of [1, 9]) expect(buildsPage([{ ...whale, step }], owned).text).toContain('steps#1">Build it');
});

it('says on the page of a build which pieces are missing, or which boxes to open', () => {
  expect(text(buildPage(whale, owned))).toMatch(/From the front.*What it is made of White 120.*Boxes to open Lantern 100, two boxes.*When it is built Sail\. Checked on 30 December 2026/);
  const page = text(buildPage(short, owned));
  expect(page).toMatch(/Two pieces short All but 1 is in Bridge ?, which is switched off\. Everything else is in the sets in use\. Missing are: 1× Brick 2 x 4 Red\. It takes 3, and you have 2\. To spare in Blue\. 1× Brick 2 x 2 Red\. It takes 1, and you have none\./);
  expect(page).not.toContain('Boxes to open');
});

it('says how many builds are dismissed, and undoes the last', () => {
  expect(buildsPage([whale], owned).text).not.toContain('href="/dismissed"');
  const page = buildsPage([whale], owned, { count: 2, last: short });
  expect(text(page)).toMatch(/Two dismissed builds .*The &lt;Whale&gt; is dismissed\. Undo/);
  const none = text(buildsPage([], owned, { count: 1 }));
  expect(none).toMatch(/No build left to show You dismissed the only one\. Nothing is deleted\. See what you dismissed/);
  expect(text(dismissedPage([whale]))).toMatch(/The &lt;Whale&gt; Bring back/);
  expect(text(buildPage({ ...whale, dismissed: true }, owned))).toContain('Look around Bring back');
});

it('keeps the dismissed builds, the last one first, and never overwrites a list it cannot read', () => {
  const folder = mkdtempSync(join(tmpdir(), 'dismissed-'));
  try {
    const file = join(folder, 'deeper', 'dismissed.json');
    const dismissed = new Dismissed(file);
    expect(dismissed.all()).toEqual([]);
    for (const name of ['whale', 'canal', 'whale']) dismissed.put(name, true);
    expect(new Dismissed(file).all()).toEqual(['whale', 'canal']);
    dismissed.put('whale', false);
    expect(dismissed.all()).toEqual(['canal']);
    writeFileSync(file, '{');
    expect(() => dismissed.put('whale', true)).toThrow(/dismissed\.json is not a list of dismissed builds, and is left as it is/);
    expect(readFileSync(file, 'utf8')).toBe('{');
  } finally {
    rmSync(folder, { recursive: true });
  }
});

it('has the same colors in the code as in the style, and can be read', () => {
  const css = readFileSync(join(import.meta.dirname, '../../src/app/home.css'), 'utf8');
  const value = (name: string): string => new RegExp(`--${name}: (#[0-9a-f]{6});`).exec(css)![1]!;
  expect([value('ink'), value('table')]).toEqual([INK, TABLE]);
  expect(contrast('#000000', '#ffffff')).toBeCloseTo(21);
  expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
  expect(contrast(value('quiet'), TABLE)).toBeGreaterThan(4.5);
});

it('remembers the step in each build, until the build has other steps', () => {
  const folder = mkdtempSync(join(tmpdir(), 'places-'));
  try {
    const file = join(folder, 'deeper', 'places.json');
    const places = new Places(file);
    expect(places.of('whale', 9)).toBeUndefined();
    places.put('whale', { step: 4, of: 9 });
    places.put('canal', { step: 1, of: 2 });
    expect([places.of('whale', 9), new Places(file).of('canal', 2), places.of('whale', 10)]).toEqual([4, 1, undefined]);
    expect(() => places.put('whale', { step: 10, of: 9 })).toThrow();
    writeFileSync(file, '{');
    expect(places.of('whale', 9)).toBeUndefined();
  } finally {
    rmSync(folder, { recursive: true });
  }
});
