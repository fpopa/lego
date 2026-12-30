/** The home with the builds, the page of each, and the list of the dismissed ones, from data to HTML. No disk, no catalog. */
import type { About } from './about.ts';
import { picturesOf } from './about.ts';
import { amount, capital, counted, figures, html, listed, type Html } from './html.ts';
import { WIDE } from './layout.ts';
import { findForm, GUIDE, NAME, page } from './shell.ts';

export interface ColorShare {
  /** Such as "#B40000". */
  readonly value: string;
  readonly name: string;
  readonly count: number;
}

export interface Missing {
  readonly part: string;
  readonly color: number;
  readonly name: string;
  readonly colorName: string;
  readonly needed: number;
  readonly there: number;
  /** Names of colors in which the sets have enough of the same part to spare. */
  readonly instead: readonly string[];
}

export interface BuildOnPage {
  readonly name: string;
  readonly title: string;
  readonly about: About;
  readonly pieces: number;
  /** In the order of the rainbow. */
  readonly colors: readonly ColorShare[];
  readonly missing: readonly Missing[];
  /** Where the missing pieces are. */
  readonly supply?: SupplyOnPage | undefined;
  readonly steps: number;
  /** Where the user stopped. */
  readonly step?: number;
}

export interface SupplyOnPage {
  /** On the list, but switched off. */
  readonly off: readonly Supplier[];
  /** What the user does not have: `another` when it is one more box of a set on the list. */
  readonly more: readonly (Supplier & { readonly another: boolean })[];
  /** So many pieces are in none of these. */
  readonly nowhere: number;
}

export interface Supplier {
  /** The catalog's number, such as "60411-1". */
  readonly id: string;
  /** As on the box, such as "60411". */
  readonly set: string;
  readonly name: string;
  readonly boxes: number;
}

/** What may be used. */
export interface Owned {
  readonly sets: number;
  /** So many more sets are on the list, but switched off. */
  readonly off: number;
  readonly pieces: number;
}

/** What a page needs of a build to name it. */
export interface Named {
  readonly name: string;
  readonly title: string;
}

export interface Away {
  /** How many builds are dismissed. */
  readonly count: number;
  /** The one that was dismissed just now, to undo it. */
  readonly last?: Named;
}

/** Every build that the sets in use suffice for is a page of its own color. The others wait below, in a list. */
export function buildsPage(builds: readonly BuildOnPage[], owned: Owned, away: Away = { count: 0 }): Html {
  if (builds.length === 0) return away.count > 0 ? allDismissedPage(away) : emptyPage(owned);
  const ready = builds.filter((b) => b.missing.length === 0);
  const waiting = builds.filter((b) => b.missing.length > 0).sort((a, b) => lacking(a.missing) - lacking(b.missing));
  return page({ title: NAME, place: 'Builds', ...(ready[0] && { color: ready[0].about.page }) }, html`${ready.length > 0 ? html`<div class="spreads">${ready.map((b, i) => spread(b, owned, i))}</div>` : noneReady(owned)}
${waiting.length > 0 && html`<section class="waiting-builds"><h2>${ready.length > 0 ? 'Not yet, with the sets in use' : 'What each build lacks'}</h2>
  <ul class="rows">${waiting.map(row)}</ul></section>`}
${away.count > 0 && html`<p class="away"><a href="/dismissed">${capital(counted(away.count, 'dismissed build'))}</a></p>`}
${undoNote(away)}`);
}

function noneReady({ sets, off }: Owned): Html {
  if (sets === 0 && off === 0) return invitation();
  return html`<section class="opening"><h1>${sets === 0 ? 'All your sets are switched off' : 'No build fits these sets yet'}</h1>
  <p class="lead">${sets === 0 ? 'Their pieces count nowhere until you switch a set on.' : html`Below is what each one lacks. For a build from exactly your pieces, an AI agent has to design one: ${GUIDE} says how.`}</p>
  <p class="acts"><a class="go" href="/sets">${sets === 0 ? 'Choose sets to use' : 'Change your sets'}</a></p></section>`;
}

function invitation(): Html {
  return html`<section class="opening"><h1>What could your bricks become?</h1>
  <p class="lead">Tell this book which sets you have. It shows which builds need nothing but their pieces.</p>
  ${findForm()}</section>`;
}

/** A build that cannot be built now: there to be seen, and quieter than those that can. */
function row(b: BuildOnPage): Html {
  const at = `/builds/${b.name}`;
  return html`<li id="${b.name}" style="--page: ${b.about.page}"><a href="${at}" tabindex="-1" aria-hidden="true">${picture(b, 'cover.jpg', '', true)}</a>
    <div><h3><a href="${at}">${b.title}</a></h3>
    <p><a class="short" href="${at}#missing">${short(b.missing)}</a> of ${figures(b.pieces)}. ${b.supply && where(b.supply, lacking(b.missing), SHOWN_SUPPLIERS)}</p>
    <div class="acts"><a class="plain" href="${at}/steps#3d">Look around</a>${dismiss(b)}</div></div></li>`;
}

/** So many sets are named on the first page. The page of a build names all. */
const SHOWN_SUPPLIERS = 2;

/** Which sets would give the missing pieces: first those that only have to be switched on. */
function where({ off, more, nowhere }: SupplyOnPage, missing: number, most = Infinity): Html {
  const name = (s: Supplier): Html => html`${s.name} (${s.set}${s.boxes > 1 && `, ${counted(s.boxes, 'box', 'boxes')}`})`;
  const names = (sets: readonly Supplier[], show: (s: Supplier) => Html): Html =>
    listed(sets.length > most + 1 ? [...sets.slice(0, most).map(show), `${counted(sets.length - most, 'more set')}`] : sets.map(show));
  const [fresh, again] = [more.filter((s) => !s.another), more.filter((s) => s.another)];
  const it = (n: number, one: string, many: string): string => (n === 1 ? one : many);
  const places = [
    off.length > 0 && html`${names(off, (s) => html`<a href="/sets#set-${s.id}">${s.name}</a>`)}, which ${it(off.length, 'is', 'are')} switched off`,
    fresh.length > 0 && html`${names(fresh, name)}, which you do not have`,
    again.length > 0 && html`${names(again, (s) => html`${it(s.boxes, 'another box', `${counted(s.boxes, 'more box', 'more boxes')}`)} of ${s.name}`)}`,
  ].filter((p) => p !== false);
  if (places.length === 0) return html`We do not know which set has ${it(missing, 'it', 'them')}.`;
  return html`${nowhere > 0 ? `All but ${figures(nowhere)}` : it(missing, 'It', 'They')} ${it(missing - nowhere, 'is', 'are')} in ${places.map((p, i) => [i > 0 && '; and in ', p])}.`;
}

function allDismissedPage(away: Away): Html {
  return page(
    { title: NAME, place: 'Builds' },
    html`<section class="opening"><h1>No build left to show</h1>
  <p class="lead">You dismissed ${away.count === 1 ? 'the only one' : `all ${counted(away.count, 'build')}`}. Nothing is deleted.</p>
  <p class="acts"><a class="go" href="/dismissed">See what you dismissed</a></p></section>
${undoNote(away)}`,
  );
}

function undoNote({ last }: Away): Html {
  return html`<div role="status">${last && html`<div class="undo">${last.title} is dismissed. ${dismissForm(last, false, html`<button class="plain" id="undo">Undo</button>`)}</div>`}</div>`;
}

/** The last one dismissed first. */
export function dismissedPage(builds: readonly (Named & { readonly about: About })[]): Html {
  return page(
    { title: 'Dismissed builds', place: 'Builds' },
    html`<section class="dismissed"><h1>Dismissed builds</h1>
  <p class="lead">${builds.length === 0 ? 'There are none.' : 'They stay off the first page until you bring them back.'}</p>
  <ul class="rows">${builds.map(
    (b) => html`<li style="--page: ${b.about.page}"><a href="/builds/${b.name}" tabindex="-1" aria-hidden="true">${picture(b, 'cover.jpg', '', true)}</a>
    <div><h2><a href="/builds/${b.name}">${b.title}</a></h2>${bringBack(b)}</div></li>`,
  )}</ul>
</section>`,
  );
}

/** Not for inside a <p>, which HTML ends before a form. */
function dismissForm({ name }: Named, dismissed: boolean, button: Html): Html {
  return html`<form action="/dismissed" method="post"><input type="hidden" name="build" value="${name}"><input type="hidden" name="dismissed" value="${dismissed ? 'yes' : 'no'}">${button}</form>`;
}

function dismiss(b: Named): Html {
  return dismissForm(b, true, html`<button class="plain" id="dismiss-${b.name}" aria-label="Dismiss ${b.title}">Dismiss</button>`);
}

function bringBack(b: Named): Html {
  return dismissForm(b, false, html`<button class="plain" aria-label="Bring back ${b.title}">Bring back</button>`);
}

function emptyPage(owned: Owned): Html {
  const { sets, pieces } = owned;
  if (sets === 0) {
    return page(
      { title: NAME, place: 'Builds' },
      noneReady(owned),
    );
  }
  return page(
    { title: NAME, place: 'Builds' },
    html`<section class="opening"><h1>${figures(pieces)} pieces, <span class="whole">and a first page</span> still blank</h1>
  <p class="lead">No build is ready yet. Each one is designed for the pieces you have, and gets its page here once it is proven: every piece fits, holds, can be put on by hand, and is in your sets. An AI agent does the designing: ${GUIDE} says how.</p>
  <p class="acts"><a class="go" href="/sets">See your ${counted(sets, 'set')}</a></p></section>
<div class="picture wide"><img src="/pictures/colors.png" width="${WIDE.width}" height="${WIDE.height}" alt="The colored pieces from your sets, laid out as a rainbow"></div>`,
  );
}

function spread(b: BuildOnPage, owned: Owned, i: number): Html {
  const at = `/builds/${b.name}`;
  return html`<article class="spread" id="${b.name}" style="--page: ${b.about.page}">
  <div class="words">
    ${i === 0 ? html`<h1><a href="${at}">${b.title}</a></h1>` : html`<h2><a href="${at}">${b.title}</a></h2>`}
    <p class="lead">${b.about.story}</p>
    ${acts(b)}
  </div>
  ${cover(b, i > 0)}
  ${share(b, owned)}
</article>`;
}

export interface BuildDetails extends BuildOnPage {
  /** The boxes that have everything it needs. Empty when pieces are missing. */
  readonly boxes: readonly { readonly name: string; readonly set: string; readonly boxes: number }[];
  readonly dismissed?: boolean;
  /** The day it was checked, such as "2026-12-30". */
  readonly checked: string;
}

export function buildPage(b: BuildDetails, owned: Owned): Html {
  const { about, missing, colors, boxes } = b;
  const [, ...others] = picturesOf(about);
  return page(
    { title: b.title, place: 'Builds', color: about.page },
    html`<article class="spread alone">
  <div class="words">
    <h1>${b.title}</h1>
    <p class="lead">${about.story}</p>
    ${acts(b, b.dismissed)}
  </div>
  ${cover(b)}
  ${share(b, owned)}
</article>
${missing.length > 0 && missingPart(b)}
${others.length > 0 && html`<section class="views">${others.map(({ file }, i) => html`<figure>${picture(b, file, about.pictures[i]!.caption, true)}<figcaption>${about.pictures[i]!.caption}</figcaption></figure>`)}</section>`}
<section class="facts">
  <div><h2>What it is made of</h2>
    ${colorList(colors)}
  </div>
  <div>
    ${boxes.length > 0 && html`<h2>Boxes to open</h2><ul class="plainly">${boxes.map((s) => html`<li>${s.name} <span>${s.set}${s.boxes > 1 && `, ${counted(s.boxes, 'box', 'boxes')}`}</span></li>`)}</ul>`}
    ${about.techniques && html`<h2>How it holds together</h2><ul class="plainly">${about.techniques.map((t) => html`<li>${t}</li>`)}</ul>`}
    ${about.afterwards !== undefined && html`<h2>When it is built</h2><p>${about.afterwards}</p>`}
    <p class="checked">Checked on ${day(b.checked)}: every piece fits, holds and can be put on by hand, and the build stands by itself.</p>
  </div>
</section>`,
  );
}

/** So many colors are shown at once, when there are several more. */
const MAIN_COLORS = 8;

function colorList(colors: readonly ColorShare[]): Html {
  const item = ({ value, name, count }: ColorShare): Html => html`<li><i style="background: ${value}"></i>${name} <span>${figures(count)}</span></li>`;
  const sorted = [...colors].sort((a, b) => b.count - a.count);
  if (colors.length <= MAIN_COLORS + 2) return html`<ul class="colors">${sorted.map(item)}</ul>`;
  const [main, rest] = [sorted.slice(0, MAIN_COLORS), sorted.slice(MAIN_COLORS)];
  return html`<ul class="colors">${main.map(item)}</ul>
    <details><summary>${rest.length} more colors, ${amount(rest.reduce((n, c) => n + c.count, 0), 'piece')}</summary><ul class="colors">${rest.map(item)}</ul></details>`;
}

function acts(b: BuildOnPage, dismissed = false): Html {
  const { name, missing, steps, step, pieces } = b;
  const away = dismissed ? bringBack(b) : dismiss(b);
  const to = `/builds/${name}`;
  const look = html`<a class="outline" href="${to}/steps#3d">Look around</a>`;
  if (missing.length > 0) return html`<div class="acts"><a class="pale" href="${to}#missing">${short(missing)}</a>${look}${away}</div>`;
  // Whoever is on the first step has not started, and whoever is on the last is done.
  const under = step !== undefined && step > 1 && step < steps;
  return html`<p class="ready">You have ${pieces === 1 ? 'its one piece' : `all ${figures(pieces)} pieces`}.</p>
    <div class="acts"><a class="go" href="${to}/steps#${under ? step : 1}">${under ? `Go on at step ${step}` : 'Build it'}</a>${look}${under && html`<a class="plain" href="${to}/steps#1">From the start</a>`}${away}</div>`;
}

function short(missing: readonly Missing[]): string {
  return `${amount(lacking(missing), 'piece')} short`;
}

function lacking(missing: readonly Missing[]): number {
  return missing.reduce((sum, m) => sum + m.needed - m.there, 0);
}

function missingPart({ name, missing, supply }: BuildOnPage): Html {
  const count = lacking(missing);
  return html`<section class="missing" id="missing">
  <h2>${capital(counted(count, 'piece'))} short</h2>
  <p>${supply && where(supply, count)}</p>
  <p>Everything else is in the sets in use. Missing ${count === 1 ? 'is' : 'are'}:</p>
  <ul>${missing.map(
    (m) => html`<li><img src="/pictures/pieces/${m.part}/${m.color}.png?for=${name}" width="150" height="120" alt="" loading="lazy">
    <div><strong>${m.needed - m.there}× ${m.name}</strong>
    <p>${m.colorName}. It takes ${m.needed}, and you have ${m.there === 0 ? 'none' : m.there}.</p>
    ${m.instead.length > 0 && html`<p>To spare in ${m.instead.slice(0, 3).join(', ')}.</p>`}</div></li>`,
  )}</ul>
</section>`;
}

/** How much of it is of which color, and of all your pieces. */
function share({ pieces, colors, missing }: BuildOnPage, owned: Owned): Html {
  return html`<div class="share">
    <div class="strip" aria-hidden="true">${colors.map(({ value, count }) => html`<i style="background: ${value}; flex-grow: ${count}"></i>`)}</div>
    <p>${missing.length > 0 ? amount(pieces, 'piece') : `${figures(pieces)} of your ${amount(owned.pieces, 'piece')}`}</p>
  </div>`;
}

function cover(b: BuildOnPage, late = false): Html {
  return picture(b, 'cover.jpg', b.title, late);
}

function picture({ name }: Named, file: string, alt: string, late: boolean): Html {
  return html`<img class="build" src="/builds/${name}/${file}" width="${PHOTO.width}" height="${PHOTO.height}" alt="${alt}" ${late && html`loading="lazy"`}>`;
}

/** Of a build's pictures, for the page to keep the room. */
const PHOTO = { width: 1000, height: 750 };

function day(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
}
