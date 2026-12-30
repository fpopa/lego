/** A page for every set: all of its pieces, where else they are, and which builds can use them. */
import type { Unmapped } from '../src/catalog/inventory.ts';
import type { Stock } from '../src/home/stock.ts';
import { amount, counted, figures, html, type Html } from '../src/home/html.ts';
import { PICTURE, TABLE, type Laid } from '../src/home/layout.ts';
import { BOX, drawable } from '../src/home/pictures.ts';
import { NAME } from '../src/home/shell.ts';
import { placesOn } from '../src/home/table.ts';
import type { Library } from '../src/ldraw/library.ts';
import type { PartShape } from '../src/render/model.ts';
import { image, numberOf, page, PHONE, switchFor, type Site, type SiteBuild, type SiteSet } from './pages.ts';
import { WIDTHS } from './pictures.ts';
import { givesOf, needsOf } from './stock.ts';

/** All pieces in a set that look the same. */
export interface Kind {
  /** For links: the part and its color. */
  readonly id: string;
  readonly part: string;
  readonly color: number;
  readonly name: string;
  readonly colorName: string;
  /** In one box. */
  readonly count: number;
  /** So many of them have another print or mold than the picture. */
  readonly similar: number;
  /** Other sets that have it too. */
  readonly elsewhere: readonly { readonly set: string; readonly name: string; readonly count: number }[];
  /** Builds that need it, and how many. */
  readonly uses: readonly { readonly build: string; readonly title: string; readonly count: number }[];
  /** Its outline in the picture of the set. */
  readonly path: string;
}

export interface SetPage {
  readonly set: SiteSet;
  /** By color, as they lie in the picture. */
  readonly kinds: readonly Kind[];
  readonly undrawn: readonly Pick<Unmapped, 'name' | 'colorName' | 'count'>[];
  /** How many pieces of one box each build could take, the most first. */
  readonly builds: readonly { readonly name: string; readonly title: string; readonly page: string; readonly count: number }[];
}

export function setPages(sets: readonly SiteSet[], builds: readonly (Pick<SiteBuild, 'name' | 'title' | 'about'> & { readonly parts: Parameters<typeof needsOf>[0] })[], stock: Stock, library: Library, shapeOf: (part: string) => PartShape): SetPage[] {
  const lineKey = ({ part, color }: Pick<Laid, 'part' | 'color'>): string => `${part} ${color}`;
  const amounts = new Map(sets.map(({ set }) => [set, new Map(drawable(stock.box(set)).map((l) => [lineKey(l), l.count]))]));
  const needs = builds.map((b) => ({ ...b, needs: needsOf(b.parts, library) }));
  return sets.map((of) => {
    const box = stock.box(of.set);
    const lines = new Map(box.lines.map((l) => [lineKey(l), l]));
    const totals = new Map(builds.map((b) => [b.name, 0]));
    const kinds = placesOn(drawable(box), BOX, library, shapeOf).map((place): Kind => {
      const line = lines.get(lineKey(place))!;
      const gives = givesOf([line], library);
      const uses = needs.flatMap(({ name, title, needs: need }) => {
        const both = [...gives].map(([key, there]) => ({ there, needed: need.get(key) ?? 0 }));
        const count = both.reduce((n, b) => n + b.needed, 0);
        totals.set(name, totals.get(name)! + both.reduce((n, b) => n + Math.min(b.there, b.needed), 0));
        return count > 0 ? [{ build: name, title, count }] : [];
      });
      const elsewhere = sets.flatMap(({ set, name }) => {
        const count = set === of.set ? undefined : amounts.get(set)!.get(lineKey(place));
        return count === undefined ? [] : [{ set, name, count }];
      });
      const { part, color, name, colorName, count, similar } = line;
      return { id: `${part}-${color}`, part, color, name, colorName: colorName.replaceAll('_', ' '), count: count + similar, similar, elsewhere, uses, path: place.path };
    });
    return {
      set: of,
      kinds,
      undrawn: box.unmapped.filter((u) => u.count > 0),
      builds: builds.map(({ name, title, about }) => ({ name, title, page: about.page, count: totals.get(name)! })).sort((a, b) => b.count - a.count),
    };
  });
}

export function setPage(site: Site, { set, kinds, undrawn, builds }: SetPage): Html {
  const { root, sets } = site;
  const at = sets.indexOf(set);
  const [before, after] = [sets.at(at - 1)!, sets[(at + 1) % sets.length]!];
  const drawn = kinds.reduce((n, k) => n + k.count, 0);
  const some = builds.filter((b) => b.count > 0);
  return page(
    site,
    {
      title: `${set.name} (${numberOf(set.set)}), piece by piece · ${NAME}`,
      description: `All ${amount(set.pieces, 'piece')} of ${set.name}, laid out by color, and which new builds can use them.`,
      path: `sets/${numberOf(set.set)}/`,
      color: TABLE,
      script: true,
    },
    html`<article class="a-set">
  <header>
    <a class="back" href="${root}#sets">All sets</a>
    <h1>${set.name}</h1>
    <p class="lead">${numberOf(set.set)}, from ${set.year}. ${amount(set.pieces, 'piece')} of ${amount(kinds.length + undrawn.length, 'kind')}${set.boxes > 1 && `, and there are ${counted(set.boxes, 'box', 'boxes')} of it`}.</p>
    ${switchFor(set, 'Use the pieces of this set')}
    <p class="off-says" role="status" data-off="The builds and the big table on the first page now do without it."></p>
    ${
      some.length > 0
        ? html`<fieldset class="picks"><legend>Light up what a build can use</legend>
      <label><input type="radio" name="takes" value="all" checked><span>Everything</span></label>
      ${some.map((b) => html`<label style="--own: ${b.page}"><input type="radio" name="takes" value="${b.name}"><span>${b.title} <small>${figures(b.count)}</small></span></label>`)}
    </fieldset>`
        : html`<p class="needs">None of the builds here can use a piece of it.</p>`
    }
  </header>
  <div class="laid">${image(site, `set-${set.set}`, WIDTHS.set, [PICTURE.width, PICTURE.height], `All pieces of ${set.name}, laid out by color`, `${PHONE} 100vw, 58vw`, { late: false })}
    <svg viewBox="0 0 ${PICTURE.width} ${PICTURE.height}" aria-hidden="true">${kinds.map((k) => html`<a class="${lit(k)}" href="#${k.id}" tabindex="-1"><path d="${k.path}"/></a>`)}</svg></div>
  <section class="all-pieces" aria-label="Its pieces, by color">
    <p>Tap a piece to see what it is, and where else it is.</p>
    <div class="kinds-of">${kinds.map((k) => tile(site, k))}</div>
    ${undrawn.length > 0 && html`<p class="undrawn">${drawn > 0 && 'And '}${amount(undrawn.reduce((n, u) => n + u.count, 0), 'piece')} that we have no picture of: ${undrawn.map((u, i) => `${i > 0 ? '; ' : ''}${figures(u.count)}× ${u.name}, ${u.colorName}`)}.</p>`}
    ${set.versions && html`<p class="undrawn">This set was sold in versions with different pieces. Here are only those that every version has.</p>`}
  </section>
</article>
<style>${some.map(({ name }) => html`
.a-set:has([value=${name}]:checked) .kinds-of details:not(.for-${name}) { opacity: 0.16; }
.a-set:has([value=${name}]:checked) .laid a:not(.for-${name}) path { fill: var(--veil); }`)}
</style>
<nav class="neighbours" aria-label="Other sets"><a href="${root}sets/${numberOf(before.set)}/" rel="prev"><small>Before it</small>${before.name}</a><a href="${root}sets/${numberOf(after.set)}/" rel="next"><small>Next</small>${after.name}</a></nav>`,
  );
}

function lit({ uses }: Kind): string {
  return uses.map(({ build }) => `for-${build}`).join(' ');
}

function tile({ root }: Site, k: Kind): Html {
  const list = (items: readonly Html[]): Html => html`${items.map((item, i) => [i > 0 && (i === items.length - 1 ? ' and ' : ', '), item])}`;
  return html`<details name="piece" id="${k.id}" class="${lit(k)}"><summary><img src="${root}pictures/pieces/${k.part}-${k.color}.webp" width="200" height="160" alt="" loading="lazy" decoding="async"><b>${figures(k.count)}<span aria-hidden="true">×</span></b><span class="unseen"> ${k.name}, ${k.colorName}</span></summary>
<h2>${k.name}</h2><p>${k.colorName}. ${k.count === 1 ? 'One' : figures(k.count)} in this set${k.similar > 0 && `${k.similar === k.count ? '' : `, ${figures(k.similar)} of them`} with another print or mold than the picture`}.</p>
<p>${k.elsewhere.length === 0 ? 'In no other set here.' : html`Also in ${list(k.elsewhere.map((e) => html`<a href="${root}sets/${numberOf(e.set)}/#${k.id}">${e.name}</a> (${figures(e.count)})`))}.`}</p>
${k.uses.length > 0 && html`<p>Needed for ${list(k.uses.map((u) => html`<a href="${root}builds/${u.build}/">${u.title}</a> (${figures(u.count)})`))}.</p>`}</details>`;
}
