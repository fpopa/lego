import { expect, it } from 'vitest';
import { growthOf, headersFor, rootOf } from '../../site/export.ts';
import { buildPage, creditsPage, howPage, indexPage, missingPage, setsPage, type Site, type SiteBuild } from '../../site/pages.ts';
import { madePage } from '../../site/made.ts';
import { NAME } from '../../src/home/shell.ts';
import { coverOf, without } from '../../site/choice.ts';
import { setPage, type SetPage } from '../../site/set-pages.ts';
import { HOST } from '../../site/posthog.ts';
import { asHeld, givesOf, needsOf, outlinesOf, taken } from '../../site/stock.ts';
import type { Build } from '../../src/format/build.ts';
import { flattenBuild } from '../../src/format/flatten.ts';
import { packSmall, unpackSmall } from '../../src/render/compact.ts';
import type { PartShape } from '../../src/render/model.ts';

const library = { canonical: (id: string) => (id === 'old' ? 'new' : id) };
const piece = (part: string, color: number) => ({ path: part, part, color, steps: [0], position: [0, 0, 0] as const, rotation: [1, 0, 0, 0, 1, 0, 0, 0, 1] as const });

it('takes from the pile what a build needs, also under a part\'s older name', () => {
  const pile = [
    { part: 'new', color: 4, count: 3 },
    { part: 'new', color: 1, count: 1 },
    { part: 'other', color: 4, count: 2 },
  ];
  expect(taken(pile, [piece('old', 4), piece('new', 4), piece('other', 4)], library)).toEqual([2, 0, 1]);
  expect(() => taken(pile, [piece('new', 1), piece('new', 1)], library)).toThrow('The pile lacks 1 of new 1');
});

it('takes a piece that a build names from where it lies, also when LDraw has its print', () => {
  const [worn, brick] = [{ ...piece('old', 4), yours: { part: 'pr1', look: 'stripes' } }, piece('other', 4)];
  const from = (match: 'exact' | 'print', plain?: string) => [{ part: 'pr1', name: '', match, ...(plain && { plain }), count: 1, unsure: 0, spare: 0 }];
  expect(asHeld([worn, brick], [{ part: 'new', color: 4, from: from('print') }], library)).toEqual([worn, brick]);
  expect(asHeld([worn, brick], [{ part: 'newp01', color: 4, from: from('exact', 'new') }], library)).toEqual([piece('newp01', 4), brick].map((p, i) => ({ ...p, path: ['old', 'other'][i] })));
  expect(asHeld([worn], [{ part: 'newp01', color: 4, from: from('print', 'new') }], library)).toEqual([{ ...worn, part: 'newp01' }]);
  // Another color is another piece.
  expect(asHeld([worn], [{ part: 'newp01', color: 1, from: from('exact', 'new') }], library)).toEqual([worn]);
});

it('covers as many pieces in the picture as are taken, and no others', () => {
  const pile = [{ part: 'a', color: 4, count: 3 }, { part: 'b', color: 4, count: 1 }];
  const places = [{ part: 'a', color: 4, path: 'M0.4 0L10.2 0.6Z' + 'M20 0L30 0Z' + 'M40 0L50 0Z' }, { part: 'b', color: 4, path: 'M60 0L70 0Z' }];
  const svg = coverOf(outlinesOf(pile, places, { width: 100, height: 50 }), (kind) => [2, 0][kind]!);
  expect(svg).toContain('viewBox="0 0 100 50"');
  expect(svg).toContain('d="M0 0L10 1ZM20 0L30 0Z"');
});

it('packs shapes small, and gives them back as they were but for a hair', () => {
  const s = Math.SQRT1_2;
  const shape: PartShape = {
    bounds: { min: [-20, 0, -10], max: [20, 24, 10] },
    meshes: [
      { color: 16, positions: Float32Array.of(-20, 0, 10, 20.013, 24, -10, 640.5, -700.25, 3), normals: Float32Array.of(0, -1, 0, s, 0, -s, -s, s, 0), index: Uint32Array.of(0, 1, 2, 2, 1, 0) },
      { color: 0x2ff8800, positions: Float32Array.of(1, 2, 3), normals: Float32Array.of(0, 0, -1), index: Uint32Array.of(0, 0, 0) },
    ],
    edges: Float32Array.of(0, 0, 0, 1.5, -2.5, 3.5),
    edgeColors: Int32Array.of(-1),
    conditionalEdges: Float32Array.of(0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11),
    conditionalEdgeColors: Int32Array.of(24),
  };
  const { parts, name } = unpackSmall(packSmall({ parts: { brick: shape }, name: 'kept' }).slice().buffer) as { parts: Record<string, PartShape>; name: string };
  const back = parts['brick']!;
  expect(name).toBe('kept');
  expect(back.bounds).toEqual(shape.bounds);
  expect(back.edgeColors).toEqual(shape.edgeColors);
  expect(back.conditionalEdgeColors).toEqual(shape.conditionalEdgeColors);
  const near = (a: Float32Array, b: Float32Array, by: number): void => {
    expect(a.length).toBe(b.length);
    a.forEach((v, i) => expect(Math.abs(v - b[i]!)).toBeLessThan(by));
  };
  near(back.edges, shape.edges, 0.011);
  near(back.conditionalEdges, shape.conditionalEdges, 0.011);
  shape.meshes.forEach((mesh, i) => {
    expect(back.meshes[i]!.color).toBe(mesh.color);
    expect(back.meshes[i]!.index).toEqual(mesh.index);
    near(back.meshes[i]!.positions, mesh.positions, 0.011);
    near(back.meshes[i]!.normals, mesh.normals, 0.015);
  });
});

it('says so when the shapes are cut off', () => {
  const whole = packSmall({ parts: { brick: { bounds: { min: [0, 0, 0], max: [1, 1, 1] }, meshes: [], edges: new Float32Array(600).map((_, i) => i * 7), edgeColors: new Int32Array(100), conditionalEdges: new Float32Array(), conditionalEdgeColors: new Int32Array() } } });
  expect(() => unpackSmall(whole.slice(0, whole.length - 400).buffer)).toThrow();
});

it('takes the folder of the site from its address', () => {
  expect(rootOf('https://example.com/')).toBe('/');
  expect(rootOf('https://example.com/bricks/')).toBe('/bricks/');
  for (const wrong of ['https://example.com/bricks', 'http://example.com/', 'https://example.com/?a']) expect(() => rootOf(wrong)).toThrow('The address has to be like');
});

it('lets browsers load nothing from elsewhere, and send only to the counter of visits', () => {
  const headers = headersFor('/bricks/');
  expect(headers).toContain(`connect-src 'self' ${HOST};`);
  expect(headers).toMatch(/^\/bricks\/\*\n {2}Content-Security-Policy: default-src 'none';/);
  expect(headers.replace(HOST, '')).not.toMatch(/https?:/);
});

it('shows how a build grows, up to the last step', () => {
  const add = (id: string) => ({ id, part: '3001', color: 4, position: [0, 0, 0] as [number, number, number] });
  const build: Build = {
    format: 'brick-build',
    version: 1,
    title: 'Tower',
    description: '',
    steps: [...Array.from({ length: 11 }, (_, i) => ({ add: [add(`p${i}`)] })), { add: [{ id: 'top', assembly: 'top', position: [0, 0, 0] }] }],
    assemblies: { top: { title: 'Top', steps: [{ add: [add('a')] }] } },
  };
  // Page 12 is that of the assembly, which is not part of the build yet.
  expect(growthOf({ build, pieces: flattenBuild(build) })).toEqual([2, 4, 6, 8, 10].map((n) => ({ page: n, pieces: n })).concat({ page: 13, pieces: 12 }));
});

const tower: SiteBuild = {
  name: 'tower',
  title: 'Tower <of> bricks',
  about: { story: 'It "stands".', page: '#e9b9a0', side: { angle: 0, height: 0 }, pictures: [{ side: { angle: 0, height: 0 }, caption: 'From the front' }] },
  pieces: 12,
  colors: [{ value: '#ff0000', name: 'Red', count: 12 }],
  steps: 13,
  first: true,
  boxes: [{ name: 'Box', set: '1', boxes: 2 }],
  checked: '2026-12-30',
  growth: [{ page: 13, pieces: 12 }],
};
const site: Site = {
  root: '/bricks/',
  address: 'https://example.com/bricks/',
  repo: 'https://example.com/code',
  style: 'assets/site.css',
  visits: 'assets/visits.js',
  sets: [{ set: '1-1', name: 'Box', year: 2020, listed: 40, boxes: 2, pieces: 40, versions: false, later: false }, { set: '2-1', name: 'Later <box>', year: 2021, listed: 5, boxes: 1, pieces: 5, versions: true, later: true }],
  script: 'assets/choose.js',
  pieces: 80,
  colors: 3,
  pile: true,
  builds: [tower],
  faults: [{ rule: 'collision', says: '"a" & "b" overlap.' }],
  authors: ['A. Author'],
};
const box: SetPage = {
  set: site.sets[0]!,
  kinds: [
    { id: '3001-4', part: '3001', color: 4, name: 'Brick  2 x  4', colorName: 'Red', count: 6, similar: 2, elsewhere: [{ set: '2-1', name: 'Later <box>', count: 1 }], uses: [{ build: 'tower', title: 'Tower <of> bricks', count: 12 }], path: 'M0 0L1 1Z' },
    { id: '3005-1', part: '3005', color: 1, name: 'Brick  1 x  1', colorName: 'Blue', count: 1, similar: 0, elsewhere: [], uses: [], path: 'M2 2L3 3Z' },
  ],
  undrawn: [{ name: 'Sticker', colorName: 'No Color', count: 1 }],
  builds: [{ name: 'tower', title: 'Tower <of> bricks', page: '#e9b9a0', count: 4 }],
};
/** What the site leaves to the docs. */
const SCORES = /3\.94|\bout of 5\b|\bof 5\b|judges? gave|not judged|judged again|been judged|\bscores?\b|\baim\b/i;
const pages = { index: indexPage(site).text, sets: setsPage(site).text, how: howPage(site).text, credits: creditsPage(site).text, made: madePage(site).text, set: setPage(site, box).text, build: buildPage(site, tower).text, missing: missingPage(site).text };

it.each(Object.entries(pages))('has on the page "%s" what the licenses and the trademark ask for', (_, text) => {
  expect(text).toContain('https://www.ldraw.org');
  expect(text).toContain('https://creativecommons.org/licenses/by/4.0/');
  expect(text).toContain('href="/bricks/credits/"');
  expect(text).toContain('href="/bricks/credits.txt"');
  expect(text).toContain('does not sponsor, authorize or endorse');
  const [, title] = /<title>(.*?)<\/title>/.exec(text)!;
  expect(title).not.toMatch(/lego/i);
});

it.each(Object.entries(pages))('says on the page "%s" who is behind it, and how to reach them', (_, text) => {
  expect(text).toContain('<a href="#contact">Contact</a></nav>');
  const [, contact] = /<div class="contact" id="contact">([^]*?)<\/div>/.exec(text)!;
  expect([...contact!.matchAll(/href="([^"]*)"/g)].map((m) => m[1])).toEqual(['https://example.com/code/issues', 'https://filippopa.com']);
  expect(text).not.toMatch(/mailto:|<form/);
});

it('names everybody on the page of the credits, with every license and what was changed', () => {
  for (const said of ['A. Author', 'licenses/by/4.0/', 'licenses/by/2.0/', 'converted to triangles', 'complete.zip', 'James Jessiman', 'rebrickable.com', 'rb.db', 'Roland Melkert', '2505.05469', '2402.10711', 'Bastien Sozeau', 'Erik Kennedy', 'openfontlicense.org', 'threejs.org', '/bricks/licenses.txt']) expect(pages.credits).toContain(said);
});

it.each(Object.entries(pages))('says on the page "%s" neither that a build was built with real bricks nor that none was', (_, text) => {
  expect(text).not.toMatch(/real bricks|unproven|(?:was|were|been) built|we built|built (?:from|by)/i);
});

it.each(Object.entries(pages))('counts the visits of the page "%s"', (_, text) => {
  expect(text.split('<script type="module" src="/bricks/assets/visits.js"></script>').length).toBe(2);
});

it('says on the first page who it is not by', () => {
  expect(pages.index.indexOf('not affiliated with the LEGO Group')).toBeLessThan(pages.index.indexOf('id="sets"'));
});

it('starts links with the folder, and escapes what comes from data', () => {
  for (const text of Object.values(pages)) {
    for (const [, link] of text.matchAll(/(?:href|src)="(\/[^"]*)"/g)) expect(link).toMatch(/^\/bricks\//);
  }
  expect(pages.build).toContain('Tower &lt;of&gt; bricks');
  expect(pages.build).toContain('<link rel="canonical" href="https://example.com/bricks/builds/tower/">');
  expect(pages.how).toContain('&quot;a&quot; &amp; &quot;b&quot; overlap.');
});

it('keeps the first page short, and leads from it to all the rest', () => {
  const main = /<main[^]*<\/main>/.exec(pages.index)![0];
  for (const link of ['sets/', 'how/', 'builds/tower/', 'builds/tower/steps#1', 'builds/tower/steps#3d']) expect(main).toContain(`href="/bricks/${link}"`);
  expect(main).toContain('href="https://example.com/code/blob/main/docs/make-your-own.md"');
  // Links from before there were pages of their own.
  for (const id of ['builds', 'sets', 'how', 'yours', 'tower']) expect(main).toContain(`id="${id}"`);
  expect(main).not.toMatch(/overlap|<pre|name="takes"|judges gave/);
  expect(pages.index).not.toContain('A. Author');
  expect(pages.sets).toContain('name="takes" value="tower"');
});

it('says what a build is in one sentence: its own, or the first of its story', () => {
  const card = (about: object): string => /<li id="tower"[^]*?<\/li>/.exec(indexPage({ ...site, builds: [{ ...tower, about: { ...tower.about, ...about } }] }).text)![0];
  expect(card({ story: 'It stands. It is tall.' })).toContain('<p>It stands.</p>');
  expect(card({ story: 'It stands. It is tall.', short: 'A tower.' })).toContain('<p>A tower.</p>');
});

it('counts the builds that there are, and starts with the one that is to lead', () => {
  const builds = ['a', 'b', 'c', 'd'].map((name) => ({ ...tower, name, title: name.toUpperCase() }));
  const order = (lead?: string): string[] => [...indexPage({ ...site, builds, ...(lead !== undefined && { lead }) }).text.matchAll(/<li id="(\w)"/g)].map((m) => m[1]!);
  expect(indexPage({ ...site, builds }).text).toContain('See the four builds');
  // The first one opens the page, so it comes last below.
  expect(order()).toEqual(['b', 'c', 'd', 'a']);
  expect(order('c')).toEqual(['c', 'b', 'd', 'a']);
});

it('says that builds are judged, and no score, no aim and no change after it', () => {
  const judged = { ...tower, about: { ...tower.about, judged: 3.94, changedSinceJudged: true } };
  for (const { text } of [indexPage({ ...site, builds: [judged] }), howPage({ ...site, builds: [judged] }), buildPage(site, judged)]) expect(text).not.toMatch(SCORES);
  expect(pages.how).toContain('Another agent, which did not design it, compares it with official sets and says what is weak.');
});

it('counts what is left without some sets', () => {
  const choice = {
    sets: [
      { set: '1-1', pieces: 10, gives: [0, 4, 1, 2], table: [0, 4, 2, 6] },
      { set: '2-1', pieces: 5, gives: [0, 1], table: [0, 5] },
    ],
    builds: [
      { name: 'small', title: 'Small', needs: [0, 4], takes: [0, 4] },
      { name: 'large', title: 'Large', needs: [0, 5, 1, 2], takes: [0, 5, 2, 2] },
    ],
  };
  const all = without(choice, new Set());
  expect([all.sets, all.pieces, [...all.missing.values()], all.table.get(0)]).toEqual([2, 15, [0, 0], 9]);
  expect([...without(choice, new Set(['2-1'])).missing]).toEqual([['small', 0], ['large', 1]]);
  expect([...without(choice, new Set(['1-1'])).missing.values()]).toEqual([3, 6]);
});

it('counts exact pieces apart from the real ones that a build names', () => {
  const lines = [{ part: 'new', color: 4, count: 2, from: [{ part: 'new', name: '', match: 'exact' as const, count: 2, unsure: 0, spare: 0 }, { part: 'printed', name: '', match: 'print' as const, count: 1, unsure: 0, spare: 0 }] }];
  expect([...givesOf(lines, library)]).toEqual([['new 4', 2], ['new 4 printed', 1]]);
  expect([...needsOf([piece('old', 4), piece('new', 4), { ...piece('new', 4), yours: { part: 'printed', look: 'stripes' } }], library)]).toEqual([['new 4', 2], ['new 4 printed', 1]]);
});

it('tells of a piece in a set how many there are, where else, and for what', () => {
  const [, tile] = /(<details name="piece" id="3001-4"[^]*?)<\/details>/.exec(pages.set)!;
  const text = tile!.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ');
  expect(text).toContain('Red. 6 in this set, 2 of them with another print or mold than the picture.');
  expect(text).toContain('Also in Later &lt;box&gt; (1).');
  expect(text).toContain('Needed for Tower &lt;of&gt; bricks (12).');
  expect(pages.set).toContain('href="/bricks/sets/2/#3001-4"');
  expect(pages.set).toContain('<link rel="canonical" href="https://example.com/bricks/sets/1/">');
  expect(pages.set).not.toContain('versions with different pieces');
  expect(setPage(site, { ...box, set: site.sets[1]! }).text).toContain('versions with different pieces');
  expect(pages.set).toContain('1 piece that we have no picture of: 1× Sticker, No Color.');
});

it('leaves out lists of pieces, and what leads to them, when it is told to', () => {
  const { script: _, ...bare } = site;
  const text = indexPage(bare).text + setsPage(bare).text;
  expect(text).toContain('<h1>Two sets</h1>');
  expect(text).not.toMatch(/<script(?![^>]*visits)|\/sets\/\d|role="switch"/);
});

it('names the sets without a picture of any', () => {
  const list = /<section class="set-list">[^]*?<\/section>/.exec(pages.sets)![0];
  expect(list).not.toContain('<img');
  expect(list.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')).toMatch(/Box 1, 2020 2 × 40 pieces .*Later &lt;box&gt; 2, 2021 5 pieces/);
});

it('does without the pile of all pieces when it is told to', () => {
  const { script: _, ...bare } = { ...site, pile: false };
  for (const { text } of [indexPage(bare), setsPage(bare)]) expect(text).not.toMatch(/pictures\/(?:pile|takes)|name="takes"|behind it/i);
});

it('tells how it was made, with the day as two bars that need no script', () => {
  expect(pages.made).toContain(`<title>How I built ${NAME}</title>`);
  expect(pages.made).toContain('href="https://shotcaller.dev"');
  expect(pages.made).not.toMatch(/<script(?![^>]*visits)|<video|Draft/);
  const bars = [...pages.made.matchAll(/<div class="bar [\w-]+" role="img" aria-label="([^"]*)">([^]*?)<\/div>/g)].map(([, says, drawn]) => ({ says, spans: [...drawn!.matchAll(/left: ([\d.]+)%; width: ([\d.]+)%/g)].map((m) => [Number(m[1]), Number(m[2])] as const) }));
  expect(bars.map((b) => b.spans.length)).toEqual([5, 12]);
  expect(bars[0]!.says).toBe('Agents at work: 00:18 to 08:22, 15:19 to 19:03, 20:01 to 20:26, 22:56 to 23:18, 23:51 to 00:49');
  // From the go to the finished website, and 13.5 of those 24.5 hours in between.
  expect(bars[0]!.spans[0]![0]).toBe(0);
  const [start, length] = bars[0]!.spans.at(-1)!;
  expect(start + length).toBeCloseTo(100, 1);
  expect((bars[0]!.spans.reduce((n, [, width]) => n + width, 0) / 100) * 24.5).toBeCloseTo(13.5, 1);
});

it('leads to how it was made with one line in the footer, and not from the navigation', () => {
  expect(pages.index.match(/shotcaller/gi)).toHaveLength(1);
  expect(/<footer>[^]*<\/footer>/.exec(pages.index)![0]).toContain('<p><a href="/bricks/made/">Made with Shotcaller</a></p>');
  for (const text of Object.values(pages)) expect(/<nav[^]*?<\/nav>/.exec(text)![0]).not.toContain('made/');
});
