import { expect, it } from 'vitest';
import { growthOf, headersFor, rootOf } from '../../site/export.ts';
import { buildPage, indexPage, missingPage, type Site, type SiteBuild } from '../../site/pages.ts';
import { coverOf, taken } from '../../site/stock.ts';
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

it('covers as many pieces in the picture as are taken, and no others', () => {
  const pile = [{ part: 'a', color: 4, count: 3 }, { part: 'b', color: 4, count: 1 }];
  const places = [{ part: 'a', color: 4, path: 'M0.4 0L10.2 0.6Z' + 'M20 0L30 0Z' + 'M40 0L50 0Z' }, { part: 'b', color: 4, path: 'M60 0L70 0Z' }];
  const svg = coverOf(pile, [2, 0], places, { width: 100, height: 50 });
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

it('lets browsers load nothing from elsewhere', () => {
  const headers = headersFor('/bricks/');
  expect(headers).toMatch(/^\/bricks\/\*\n {2}Content-Security-Policy: default-src 'none';/);
  expect(headers).not.toMatch(/https?:/);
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
  boxes: [{ name: 'Box', set: '1', boxes: 2 }],
  checked: '2026-12-30',
  growth: [{ page: 13, pieces: 12 }],
};
const site: Site = {
  root: '/bricks/',
  address: 'https://example.com/bricks/',
  repo: 'https://example.com/code',
  style: 'assets/site.css',
  sets: [{ set: '1-1', name: 'Box', year: 2020, listed: 40, boxes: 2, pieces: 40 }],
  pieces: 80,
  colors: 3,
  builds: [tower],
  faults: [{ rule: 'collision', says: '"a" & "b" overlap.' }],
  whale: { pieces: 571 },
  authors: ['A. Author'],
};
const pages = { index: indexPage(site).text, build: buildPage(site, tower).text, missing: missingPage(site).text };

it.each(Object.entries(pages))('has on the page "%s" what the licenses and the trademark ask for', (_, text) => {
  expect(text).toContain('https://www.ldraw.org');
  expect(text).toContain('https://creativecommons.org/licenses/by/4.0/');
  expect(text).toContain('A. Author');
  expect(text).toContain('does not sponsor, authorize or endorse');
  const [, title] = /<title>(.*?)<\/title>/.exec(text)!;
  expect(title).not.toMatch(/lego/i);
});

it('says on the first page what is not proven, and who it is not by', () => {
  expect(pages.index).toContain('Nobody has built these with real bricks yet');
  expect(pages.index.indexOf('not affiliated with the LEGO Group')).toBeLessThan(pages.index.indexOf('id="sets"'));
});

it('starts links with the folder, and escapes what comes from data', () => {
  for (const text of Object.values(pages)) {
    for (const [, link] of text.matchAll(/(?:href|src)="(\/[^"]*)"/g)) expect(link).toMatch(/^\/bricks\//);
  }
  expect(pages.build).toContain('Tower &lt;of&gt; bricks');
  expect(pages.build).toContain('<link rel="canonical" href="https://example.com/bricks/builds/tower/">');
  expect(pages.index).toContain('&quot;a&quot; &amp; &quot;b&quot; overlap.');
  expect(pages.index).not.toMatch(/<script/);
});

it('counts the builds that there are, and says how each was judged', () => {
  const others = (scores: (number | undefined)[]): string =>
    indexPage({ ...site, builds: scores.map((judged, i) => ({ ...tower, name: `b${i}`, title: `B${i}`, about: { ...tower.about, ...(judged !== undefined && { judged }) } })) }).text;
  const five = others([3.5, 3.94, undefined, undefined, 3]);
  expect(five).toContain('See the five builds');
  expect(five).toContain('fall short of the aim too, if by less: judges gave “B1” 3.94, “B0” 3.50, and “B4” 3.00. Two others have not been judged.');
  expect(others([4.1, 3.9])).toContain('Of those shown on this page: judges gave “B0” 4.10 and “B1” 3.90.');
  expect(others([undefined])).not.toContain('judges gave');
  expect(five).not.toMatch(/\bthree builds\b/i);
});
