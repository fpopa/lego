/** The pages, from data to HTML. No disk, no catalog. Everything on them works without script. */
import type { SetInfo } from '../src/catalog/contents.ts';
import type { RuleName } from '../src/checker/report.ts';
import type { About } from '../src/home/about.ts';
import { picturesOf } from '../src/home/about.ts';
import type { ColorShare } from '../src/home/builds-page.ts';
import { amount, capital, counted, figures, html, listed, type Content, type Html } from '../src/home/html.ts';
import { PICTURE } from '../src/home/layout.ts';
import { TABLES } from '../src/home/pictures.ts';
import { NAME } from '../src/home/shell.ts';
import { SIZES, WIDTHS } from './pictures.ts';

export interface SiteBuild {
  readonly name: string;
  readonly title: string;
  readonly about: About;
  readonly pieces: number;
  /** In the order of the rainbow. */
  readonly colors: readonly ColorShare[];
  readonly steps: number;
  /** All of it is in the sets that were there first. */
  readonly first: boolean;
  /** The boxes to open. */
  readonly boxes: readonly { readonly name: string; readonly set: string; readonly boxes: number }[];
  readonly checked: string;
  /** Pages of the booklet, each with a picture of the build as it is then. */
  readonly growth: readonly { readonly page: number; readonly pieces: number }[];
}

export interface SiteSet extends SetInfo {
  readonly boxes: number;
  /** In one box. */
  readonly pieces: number;
  /** It came in versions with different pieces. `pieces` are those in all of them. */
  readonly versions: boolean;
  /** Added when the first builds were done. */
  readonly later: boolean;
}

/** A small build that breaks a rule. */
export interface Fault {
  readonly rule: RuleName;
  /** The first sentence of what the checker says about it, word for word. */
  readonly says: string;
}

export interface Site {
  /** The start of every link: "/", or the folder that the site is in, such as "/bricks/". */
  readonly root: string;
  /** All of it, with "/" at its end. */
  readonly address: string;
  readonly repo: string;
  /** The files of the style, with a name that changes with what is in them. */
  readonly style: string;
  /** The script of the switches. Without it there are no pages of the sets either. */
  readonly script?: string;
  readonly sets: readonly SiteSet[];
  readonly pieces: number;
  readonly colors: number;
  /** The one that opens the page comes first. */
  readonly builds: readonly SiteBuild[];
  readonly faults: readonly Fault[];
  /** The build that was set aside. */
  readonly whale: { readonly pieces: number };
  /** Who made the shapes of the parts that are in the builds. */
  readonly authors: readonly string[];
}

/** A brick from above, in the ink of the page. */
const ICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x="2" y="2" width="28" height="28" rx="4" fill="#16222c"/><g fill="#e9b9a0"><circle cx="10.5" cy="10.5" r="4.5"/><circle cx="21.5" cy="10.5" r="4.5"/><circle cx="10.5" cy="21.5" r="4.5"/><circle cx="21.5" cy="21.5" r="4.5"/></g></svg>')}`;

/** Who is behind the page. */
export const OWNER = { name: 'Filip Popa', site: 'https://filippopa.com' } as const;

interface Page {
  readonly title: string;
  readonly description: string;
  /** Below `root`. */
  readonly path?: string;
  readonly color: string;
  /** Has the switches of the sets. */
  readonly script?: boolean;
}

export function page(site: Site, { title, description, path, color, script = false }: Page, main: Content): Html {
  const { root, address, style, repo, authors } = site;
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="${color}">
${path !== undefined && html`<link rel="canonical" href="${address}${path}">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:type" content="website">
<meta property="og:url" content="${address}${path}">
<meta property="og:image" content="${address}pictures/share.jpg">
<meta name="twitter:card" content="summary_large_image">`}
<link rel="icon" href="${ICON}">
<link rel="stylesheet" href="${root}${style}">
${script && site.script !== undefined && html`<script type="module" src="${root}${site.script}"></script>
`}</head>
<body data-root="${root}" style="--page: ${color}">
<a class="skip" href="#main">To the content</a>
<nav aria-label="Main"><a class="name" href="${root}">${NAME}</a><a href="${root}#builds">Builds</a><a href="${root}#sets">Sets</a><a href="${root}#how">How it works</a><a href="${root}#yours">Use it</a><a href="#contact">Contact</a></nav>
<main id="main">${main}</main>
<footer>
  <div class="contact" id="contact">
    <h2>Get in touch</h2>
    <p><a href="${repo}/issues">Leave a message on GitHub</a>: that you like a build, a question, an idea, or a mistake you found. GitHub calls it an issue. Everybody can read it, and you need an account there.</p>
    <p>The person behind ${NAME} is <a href="${OWNER.site}">${OWNER.name}</a>.</p>
  </div>
  <div>
    <h2>Credits</h2>
    <p>Part shapes and colors: the <a href="https://www.ldraw.org">LDraw Parts Library</a> (<a href="https://library.ldraw.org/library/updates/complete.zip">download</a>), licensed under <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, some also under <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>. Changed here: converted to triangles and edge lines, with curves smoothed, and rounded to 0.02 LDraw units.</p>
    <details><summary>Who drew the parts in these builds</summary><p>${authors.join(', ')}, and the authors of the files their parts are made of.</p></details>
    <p>Which pieces are in a set: <a href="https://rebrickable.com">Rebrickable</a>, through <a href="https://github.com/ojuuji/rb.db">rb.db</a>. How parts connect: the <a href="https://github.com/RolandMelkert/LDCadShadowLibrary">LDCad Shadow Library</a>, by Roland Melkert and contributors, used by the checker and not part of this site. How bricks hold: the method of <a href="https://arxiv.org/abs/2505.05469">BrickGPT</a> and <a href="https://arxiv.org/abs/2402.10711">StableLego</a>.</p>
    <p>Typefaces: Young Serif, by Bastien Sozeau, and Figtree, by Erik Kennedy, under the <a href="https://openfontlicense.org">SIL Open Font License</a>. All of it in one file: <a href="${root}credits.txt">credits.txt</a>.</p>
  </div>
  <div>
    <h2>Not by the LEGO Group</h2>
    <p>LEGO® is a trademark of the LEGO Group, which does not sponsor, authorize or endorse this site. The builds are our own designs, not official sets. “LDraw” is a trademark owned and licensed by the Estate of James Jessiman.</p>
    <p>This site sets no cookies, counts nobody and loads nothing from anywhere else.</p>
    <p><a href="${repo}">The code</a></p>
  </div>
</footer>
</body>
</html>`;
}

/** What a picture is on the page. `sizes` as in HTML. */
export function image(site: Site, name: string, widths: readonly number[], [width, height]: readonly [number, number], alt: string, sizes: string, { late = true, kind }: { late?: boolean; kind?: string } = {}): Html {
  return html`<img ${kind !== undefined && html`class="${kind}"`} src="${file(site, name, widths[0]!)}" srcset="${srcset(site, name, widths)}" sizes="${sizes}" width="${width}" height="${height}" alt="${alt}" ${late ? html`loading="lazy" decoding="async"` : html`fetchpriority="high"`}>`;
}

function file({ root }: Site, name: string, width: number): string {
  return `${root}pictures/${name}-${width}.webp`;
}

function srcset(site: Site, name: string, widths: readonly number[]): string {
  return widths.map((w) => `${file(site, name, w)} ${w}w`).join(', ');
}

export const PHONE = '(max-width: 760px)';

export function indexPage(site: Site): Html {
  const { builds, sets, pieces, script } = site;
  const [first] = builds as [SiteBuild];
  return page(
    site,
    {
      title: `${NAME}: new builds from the bricks you already have`,
      description: `AI agents design something new from exactly the pieces in your LEGO sets, a program checks that it can be built, and you get instructions for every step.`,
      path: '',
      color: first.about.page,
      script: true,
    },
    html`<section class="opening-scene">
  <picture>
    <source media="${PHONE}" srcset="${srcset(site, 'opening-tall', WIDTHS.openingTall)}" sizes="100vw" width="${SIZES.openingTall[0]}" height="${SIZES.openingTall[1]}">
    ${image(site, 'opening', WIDTHS.opening, SIZES.opening, `${first.title}, built from ${figures(first.pieces)} pieces. Behind it, in rows by color, lie all the pieces it left over.`, 'max(100vw, 150vh)', { late: false })}
  </picture>
  <div class="words">
    <h1>New builds from the bricks you already have</h1>
    <p class="lead">${NAME} counts the pieces in your LEGO sets. AI agents design something new from exactly those, a program checks that it can be built, and you get instructions for every step.</p>
    <div class="acts"><a class="go" href="#builds">See the ${counted(builds.length, 'build')}</a><a class="outline" href="#yours">Use your own sets</a></div>
    <p class="apart">A personal project, not affiliated with the LEGO Group.</p>
  </div>
  <p class="tag"><a href="${site.root}builds/${first.name}/">${first.title}</a>: ${figures(first.pieces)} of ${amount(pieces, 'piece')}. The rest is behind it.</p>
</section>

<div class="choose">
<section class="boxes-open" id="sets">
  <header><h2>${capital(counted(sets.length, 'set'))}, out of their boxes</h2>
  <p class="lead">Each picture shows what is in a box, laid out by color.${script !== undefined && ' Tap one to see every piece in it.'}</p>
  ${script !== undefined && html`<p class="lead with-switches" hidden>Rather not take a set apart? Switch it off, and see what can still be built.</p>`}
  ${firstLine(site)}</header>
  <ul>${sets.map((s) => boxOpen(site, s))}</ul>
</section>

${pile(site)}
${script !== undefined && html`<div class="board unseen"><p role="status"></p><button type="button" class="plain">Use all</button></div>`}
</div>

<section class="shelf" id="builds" aria-label="The builds">${builds.map((b, i) => spread(site, b, i === 0 || (i % 2 === 1 && i === builds.length - 1)))}</section>

${how(site)}

<section class="unproven" id="unproven">
  <h2>Nobody has built these with real bricks yet</h2>
  <div>
    <p class="lead">All of it was worked out on a computer. The checks are strict, but they are not hands.</p>
    <ul>
      <li>The checker looks at a build that stands still. It says nothing about a knock, carrying it around, or parts that are meant to move.</li>
      <li>It does not know whether your fingers fit.</li>
      <li>Weight and grip are estimates, from two research papers and the drawn shape of each part.</li>
      <li>So a build may hold a mistake that only shows on a real table.</li>
    </ul>
  </div>
</section>

${yours(site)}`,
  );
}

/** The number on the box. */
export function numberOf(set: string): string {
  return set.replace(/-1$/, '');
}

function boxOpen(site: Site, s: SiteSet): Html {
  const inside = html`${image(site, `set-${s.set}`, WIDTHS.set, [PICTURE.width, PICTURE.height], '', `${PHONE} 30vw, 14vw`)}<h3>${s.name}</h3>`;
  return html`<li>${site.script === undefined ? inside : html`<a href="${site.root}sets/${numberOf(s.set)}/">${inside}</a>`}<p>${numberOf(s.set)}, ${s.year}<br>${s.boxes > 1 ? `${s.boxes} × ` : ''}${amount(s.pieces, 'piece')}</p>${site.script !== undefined && switchFor(s, 'Use')}</li>`;
}

/** Shown by the script, without which it could do nothing. */
export function switchFor({ set, name }: SiteSet, text: string): Html {
  return html`<button type="button" class="switch" role="switch" aria-checked="true" value="${set}" hidden>${text}<span class="unseen"> ${name}</span></button>`;
}

/** Which builds go without the sets that were added later. */
function firstLine({ builds, sets }: Site): Html | false {
  const later = sets.filter((s) => s.later).length;
  const first = builds.filter((b) => b.first);
  if (later === 0 || first.length === 0) return false;
  const names = listed(first.map((b) => `“${b.title}”`));
  return html`<p class="needs">${names} ${first.length === 1 ? 'is' : 'are'} made from the first ${counted(sets.length - later, 'set')} alone. The last ${counted(later, 'set')} came later.</p>`;
}

/** Every piece on one table. A choice, and only what that build takes stays in color. */
function pile(site: Site): Html {
  const { builds, pieces, colors } = site;
  const table = (alt: string): Html => html`<picture>
      <source media="${PHONE}" srcset="${srcset(site, 'pile-tall', WIDTHS.pileTall)}" sizes="100vw" width="${TABLES.tall.width}" height="${TABLES.tall.height}">
      ${image(site, 'pile', WIDTHS.pile, [TABLES.wide.width, TABLES.wide.height], alt, '100vw')}
    </picture>`;
  return html`<section class="pile" id="pieces">
  <header><h2><span data-pieces>${figures(pieces)}</span> pieces <span class="whole" data-off="of ${figures(pieces)}">in ${amount(colors, 'color')}</span></h2>
  <p class="lead">All of them on one table. Pick a build to see which ones it takes.</p></header>
  <fieldset><legend class="unseen">Show the pieces of</legend>
    <label><input type="radio" name="takes" value="all" checked><span>Everything</span></label>
    ${builds.map((b) => html`<label style="--own: ${b.about.page}"><input type="radio" name="takes" value="${b.name}"><span>${b.title} <small>${figures(b.pieces)}</small>${site.script !== undefined && html`<small class="short" data-lacks="${b.name}" data-short hidden></small>`}</span></label>`)}
  </fieldset>
  <div class="table">
    ${table('All pieces of the sets on one table, in rows by color')}
    <div class="taken" aria-hidden="true">${table('')}</div>
  </div>
</section>
<style>${builds.map(
    ({ name }) => html`
.pile:has([value=${name}]:checked) { --wide: url(${site.root}pictures/takes-${name}-wide.svg); --tall: url(${site.root}pictures/takes-${name}-tall.svg); }`,
  )}
</style>`;
}

/** Wide ones have a row to themselves, as home.css decides by their place. */
function spread(site: Site, b: SiteBuild, wide: boolean): Html {
  const at = `${site.root}builds/${b.name}/`;
  return html`<article class="spread" id="${b.name}" style="--page: ${b.about.page}">
  <div class="words">
    <h2><a href="${at}">${b.title}</a></h2>
    <p class="lead">${b.about.story}</p>
    ${acts(site, b)}
    <p class="more"><a href="${at}">More pictures, and how it is made</a></p>
  </div>
  ${photo(site, b, 'cover', b.title, wide ? `${PHONE} 100vw, 68vw` : `${PHONE} 100vw, 50vw`)}
  ${share(site, b)}
</article>`;
}

function acts(site: Site, { name, steps }: SiteBuild): Html {
  const to = `${site.root}builds/${name}/steps`;
  return html`<div class="acts"><a class="go" href="${to}#1">Build it in ${steps} steps</a><a class="outline" href="${to}#3d">Look around in 3D</a></div>`;
}

function share(site: Site, { name, pieces, colors }: SiteBuild): Html {
  return html`<div class="share">
    <div class="strip" aria-hidden="true">${colors.map(({ value, count }) => html`<i style="background: ${value}; flex-grow: ${count}"></i>`)}</div>
    <p>${figures(pieces)} of the ${amount(site.pieces, 'piece')}</p>
    ${site.script !== undefined && html`<p class="short" data-lacks="${name}" hidden></p>`}
  </div>`;
}

function photo(site: Site, b: SiteBuild, name: string, alt: string, sizes: string, late = true): Html {
  return image(site, `${b.name}-${name}`, WIDTHS.photo, SIZES.photo, alt, sizes, { late, kind: 'build' });
}

const QUESTIONS: Readonly<Record<RuleName, { title: string; asks: string; shows: string }>> = {
  inventory: { title: 'The pieces are there', asks: 'Every piece, in its color, is in one of the boxes.', shows: 'A white brick with two golden ones on it' },
  collision: { title: 'Nothing overlaps', asks: 'No two pieces take up the same space.', shows: 'A red brick sunk halfway into a white one' },
  connection: { title: 'All of it is joined', asks: 'Touching is not enough: a stud, a pin or a clip has to hold.', shows: 'A white wall and a red wall side by side, with a seam between them' },
  stability: { title: 'It stands', asks: 'By itself, when it is finished and after every single step.', shows: 'Bricks that step out into the air, the last two red' },
  order: { title: 'It can be put together', asks: 'Every piece still gets to its place when its turn comes.', shows: 'A red brick below a beam, between two others' },
};

function how(site: Site): Html {
  const { faults, whale, builds } = site;
  const grown = builds.find((b) => b.growth.length > 0);
  return html`<section class="how" id="how">
  <h2>How it works</h2>
  <ol class="stages">
    <li><h3>Count</h3><p>The numbers on the boxes become one list of parts and colors, from an open catalog of sets.</p></li>
    <li><h3>Design</h3><p>AI agents get the list, think up what it could become, and write the design as code, piece by piece.</p></li>
    <li><h3>Check</h3><p>A program, not an AI, tests five rules. A build that fails one of them, or that it cannot decide on, is not shown.</p></li>
    <li><h3>Judge</h3><p>An agent that did not design it compares it with official sets, and says what is weak. Then it is reworked, or set aside.</p></li>
    <li><h3>Show</h3><p>The same file becomes the booklet: which pieces to take, where they go, and from which side to look.</p></li>
  </ol>
  <h3 class="rules-title">The five rules, each broken on purpose</h3>
  <p class="rules-lead">These five small builds are wrong. Under each is what the checker said about it, word for word.</p>
  <ul class="faults">${faults.map(({ rule, says }) => {
    const { title, asks, shows } = QUESTIONS[rule];
    return html`<li>${image(site, `fault-${rule}`, WIDTHS.small, SIZES.small, shows, `${PHONE} 35vw, 20vw`)}<h4>${title}</h4><p>${asks}</p><blockquote>${says}</blockquote></li>`;
  })}</ul>
  <figure class="whale">${image(site, 'whale', WIDTHS.small, SIZES.small, 'A white whale with a lighthouse on its back', `${PHONE} 100vw, 40vw`)}
  <figcaption><h3>Passing is not enough</h3><p>This whale carries a lighthouse on its back, and its ${amount(whale.pieces, 'piece')} pass all five rules. But a judge gave it 3.1 out of 5, and the aim is ${AIM.toFixed(1)}. It was set aside, and the canal street was built instead.</p>
  ${judgedLine(builds)}</figcaption></figure>
  ${grown && html`<div class="booklet"><h3>From the first step to the last</h3>${growth(site, grown)}</div>`}
</section>`;
}

/** The average that a build should get from its judges. */
const AIM = 4;

/** So that nobody takes the builds shown for better than they were judged. */
function judgedLine(builds: readonly SiteBuild[]): Html | false {
  const judged = builds.flatMap(({ title, about }) => (about.judged === undefined ? [] : [{ title, score: about.judged, changed: about.changedSinceJudged === true }])).sort((a, b) => b.score - a.score);
  if (judged.length === 0) return false;
  const scores = listed(judged.map(({ title, score }) => `“${title}” ${score.toFixed(2)}`));
  const start = judged.every(({ score }) => score < AIM) ? `${builds.length > judged.length ? 'Those on this page that were judged' : 'Those shown on this page'} fall short of the aim too, if by less` : 'Of those shown on this page';
  const changed = judged.filter((j) => j.changed).map(({ title }) => `“${title}”`);
  const rest = builds.length - judged.length;
  return html`<p>${start}: judges gave ${scores}.${changed.length > 0 && html` ${listed(changed)} ${changed.length === 1 ? 'was' : 'were'} changed after that, and not judged again.`}${rest > 0 && ` ${capital(counted(rest, 'other has', 'others have'))} not been judged.`} Whether they stay is for their owner to say.</p>`;
}

/** The build at some of its steps, each a way into the booklet. */
function growth(site: Site, b: SiteBuild): Html {
  return html`<ol class="growth" style="--page: ${b.about.page}">${b.growth.map(({ page: at, pieces }, i) => html`<li><a href="${site.root}builds/${b.name}/steps#${at}">${image(site, `${b.name}-growth-${i + 1}`, WIDTHS.small, SIZES.small, `${b.title} after step ${at}`, `${PHONE} 50vw, 17vw`)}<strong>Step ${at}</strong> <span>${amount(pieces, 'piece')}</span></a></li>`)}</ol>`;
}

function yours({ repo, builds }: Site): Html {
  return html`<section class="yours" id="yours">
  <header><h2>Use it with your own sets</h2>
  <p class="lead">It runs on your own computer, free, without an account. You see all your pieces, and which of the ${counted(builds.length, 'build')} above you could make from them. For new designs you also need a coding agent.</p></header>
  <div class="ways">
    <div>
      <h3>See what you can build</h3>
      <pre tabindex="0" aria-label="Commands to set it up"><code>git clone ${repo}
cd lego
npm install
npm run data
npm run data:sets
npm run app -- --open</code></pre>
      <p>Then type the number on a box, and the next one. For each build it says whether your pieces are enough, and if not, which ones are missing and which set has them. A set that is to stay whole can be switched off. Your list of sets stays on your computer.</p>
      <p class="needs">You need Node 24 or newer, Google Chrome, and about 1 GB for the parts and the catalog.</p>
    </div>
    <div>
      <h3>Get something designed for them</h3>
      <p>Start a coding agent in that folder, such as Claude Code, and give it the brief that comes with the code: your sets, a subject, a size. You look at its pictures and say what is wrong. No code to write.</p>
      <p>The agent may cost money. A build of 129 pieces took ten minutes, those of 553 to 840 pieces about four hours each.</p>
      <p class="acts"><a class="go" href="${repo}/blob/main/docs/make-your-own.md">Read the guide</a><a href="${repo}/blob/main/docs/briefs/designer.md">The brief</a></p>
    </div>
  </div>
</section>`;
}

export function buildPage(site: Site, b: SiteBuild): Html {
  const { about, colors, boxes } = b;
  const [, ...others] = picturesOf(about);
  return page(
    site,
    { title: `${b.title} · ${NAME}`, description: about.story, path: `builds/${b.name}/`, color: about.page },
    html`<article class="spread alone">
  <div class="words">
    <h1>${b.title}</h1>
    <p class="lead">${about.story}</p>
    ${acts(site, b)}
  </div>
  ${photo(site, b, 'cover', b.title, `${PHONE} 100vw, 68vw`, false)}
  ${share(site, b)}
</article>
<section class="grows"><h2>From step to step</h2>${growth(site, b)}</section>
${others.length > 0 && html`<section class="views">${others.map((_, i) => html`<figure>${photo(site, b, `picture-${i + 1}`, about.pictures[i]!.caption, `${PHONE} 100vw, 62vw`)}<figcaption>${about.pictures[i]!.caption}</figcaption></figure>`)}</section>`}
<section class="facts">
  <div><h2>What it is made of</h2>
    <ul>${[...colors].sort((x, y) => y.count - x.count).map(({ value, name, count }) => html`<li><i style="background: ${value}"></i>${name} <span>${figures(count)}</span></li>`)}</ul>
  </div>
  <div>
    <h2>Boxes to open</h2><ul>${boxes.map((s) => html`<li>${s.name} <span>${s.set}${s.boxes > 1 && `, ${counted(s.boxes, 'box', 'boxes')}`}</span></li>`)}</ul>
    ${about.techniques && html`<h2>How it holds together</h2><ul>${about.techniques.map((t) => html`<li>${t}</li>`)}</ul>`}
    ${about.afterwards !== undefined && html`<h2>When it is built</h2><p>${about.afterwards}</p>`}
    <p class="checked">Checked by the program on ${day(b.checked)}, against all five rules. <a href="${site.root}#unproven">Not yet built with real bricks.</a></p>
  </div>
</section>
<p class="back"><a href="${site.root}#builds">All builds</a></p>`,
  );
}

export function missingPage(site: Site): Html {
  return page(site, { title: `Not here · ${NAME}`, description: 'There is nothing at this address.', color: '#eff1f2' }, html`<section class="message"><h1>There is nothing here</h1><p class="lead">Perhaps the page has moved. The builds are all on the first page.</p><p><a class="go" href="${site.root}">To the first page</a></p></section>`);
}

function day(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
