/** The page with your sets, from data to HTML. No disk, no catalog. */
import type { SetInfo } from '../catalog/contents.ts';
import { amount, capital, counted, figures, html, listed, type Html } from './html.ts';
import { PICTURE } from './layout.ts';
import { isInUse, MOST_BOXES, type LookUp } from './my-sets.ts';
import { findForm, GUIDE, page } from './shell.ts';

export interface ShownSet extends SetInfo {
  readonly boxes: number;
  /** Whether its pieces count. */
  readonly use?: boolean | undefined;
  /** Of one box. `undrawn` pieces are not in its picture. */
  readonly pieces: number;
  readonly undrawn: number;
}

export interface SetsPage {
  /** The last one added first. */
  readonly sets: readonly ShownSet[];
  /** On the list, but not in the catalog. */
  readonly unknown: readonly { readonly set: string; readonly boxes: number }[];
  /** What was typed, and the answer. */
  readonly search?: { readonly typed: string; readonly answer: LookUp & { readonly shown?: ShownSet } };
  /** What just came off the list, to bring it back. */
  readonly removed?: Removed;
  /** What the last change to the list did. */
  readonly changed?: Changed;
}

export interface Removed {
  readonly set: string;
  readonly name: string;
  readonly boxes: number;
  readonly use?: boolean | undefined;
}

export interface Changed {
  /** Of the set. */
  readonly name: string;
  /** So many more pieces count now, or fewer when negative. 0 when the set is switched off anyway. */
  readonly pieces: number;
  /** Builds that can be built since, and those that no longer can. */
  readonly can: readonly BuildLink[];
  readonly cannot: readonly BuildLink[];
}

interface BuildLink {
  readonly name: string;
  readonly title: string;
}

export function setsPage({ sets, unknown, search, removed, changed }: SetsPage): Html {
  const total = (some: readonly ShownSet[]): number => sum(some.map((s) => s.boxes * s.pieces));
  const [used, off] = [sets.filter(isInUse), sets.filter((s) => !isInUse(s))];
  const boxes = sum(sets.map((s) => s.boxes));
  const none = sets.length === 0 && unknown.length === 0;
  const title = none ? 'Which sets do you have?' : html`${capital(counted(sets.length, 'set'))}, <span class="whole">out of ${boxes === 1 ? 'its box' : 'their boxes'}</span>`;
  return page(
    { title: 'Sets', place: 'Sets' },
    html`<section class="sets">
  <header>
    <div>
      <h1>${title}</h1>
      <p class="lead">${none ? 'Type the number on a box. What you have decides what you can build.' : `${off.length === 0 ? `${amount(total(sets), 'piece')} in all.` : `${amount(total(used), 'piece')} in use, and ${figures(total(off))} in ${counted(off.length, 'set')} switched off.`} Each picture is one box, laid out by color.`}</p>
    </div>
    ${findForm(search?.typed)}
  </header>
  <div role="status">${search && answer(search.answer, sets)}</div>
  <ul class="grid">${sets.map((s, i) => tile(s, i))}</ul>
  ${unknown.map(({ set, boxes: n }) => html`<div class="note">${set} is on your list, but the catalog no longer has it, so its pieces are not counted. ${put(set, 0, html`<button class="plain">Take ${set} off the list</button>`, { had: n })}</div>`)}
  <div role="status">${(removed || changed) && changeNote(removed, changed)}</div>
</section>`,
  );
}

function answer(found: LookUp & { readonly shown?: ShownSet }, sets: readonly ShownSet[]): Html {
  if (!found.found || !found.shown) return html`<p class="note">${found.found ? '' : found.message}</p>`;
  const { shown, others } = found;
  const mine = sets.find((s) => s.set === shown.set);
  const owned = mine?.boxes ?? 0;
  return html`<article class="found">
  ${picture(shown)}
  <div>
    <h2>${shown.name}</h2>
    <p>${number(shown)} · ${shown.year} · ${amount(shown.pieces, 'piece')}</p>
    ${owned > 0 && html`<p>You already have ${counted(owned, 'box', 'boxes')} of it${!isInUse(mine!) && ', switched off'}.</p>`}
    ${owned < MOST_BOXES && put(shown.set, owned + 1, html`<button class="go" id="add">${owned > 0 ? 'Add another box' : 'Add to my sets'}</button>`)}
    ${others.length > 0 && html`<p class="others">Sold under the same number: ${others.slice(0, 30).map((o, i) => html`${i > 0 && ', '}<a href="/sets?find=${o.set}">${o.name} (${o.set})</a>`)}</p>`}
  </div>
</article>`;
}

function sum(all: readonly number[]): number {
  return all.reduce((a, b) => a + b, 0);
}

function changeNote(removed: Removed | undefined, changed: Changed | undefined): Html {
  return html`<div class="undo">
    <p>${removed && `${removed.name} is off your list.`} ${changed && effectOf(changed, removed !== undefined)}</p>
    ${removed && put(removed.set, removed.boxes, html`<button class="plain" id="undo">Put it back</button>`, { use: isInUse(removed) })}
    <a class="plain" href="/sets" data-close>Close</a>
  </div>`;
}

/** Whether the change let builds appear or go. When it did not, it says how a new one comes about: not by itself. */
function effectOf({ name, pieces, can, cannot }: Changed, removed: boolean): Html | false {
  const titles = (builds: readonly BuildLink[]): Html => listed(builds.map((b) => html`<a href="/builds/${b.name}">${b.title}</a>`));
  if (can.length > 0) return html`You can now build ${titles(can)}.`;
  if (cannot.length > 0) return html`You can no longer build ${titles(cannot)}.`;
  if (pieces > 0) return html`No new builds yet. You have ${amount(pieces, 'more piece')} to use, and an AI agent can design a build from them: ${GUIDE} says how.`;
  if (pieces < 0) return html`${amount(-pieces, 'piece')} fewer to use. What you can build stays the same.`;
  return !removed && html`${name} is switched off, so its pieces do not count.`;
}

function tile(s: ShownSet, i: number): Html {
  const { set, name, year, boxes, pieces, undrawn } = s;
  const use = isInUse(s);
  return html`<li id="set-${set}" ${!use && html`class="off"`}>
  ${picture(s, i > 5)}
  <h2>${name}</h2>
  <p>${number(s)} · ${year} · <span class="whole">${amount(boxes * pieces, 'piece')}</span></p>
  ${undrawn > 0 && undrawn < pieces && html`<p>${amount(undrawn, 'piece')} not in the picture</p>`}
  <form action="/sets" method="post"><input type="hidden" name="set" value="${set}"><input type="hidden" name="use" value="${use ? 'no' : 'yes'}"><button class="switch" id="use-${set}" role="switch" aria-checked="${use ? 'true' : 'false'}" aria-label="Use the pieces of ${name}">Use its pieces</button></form>
  <details><summary aria-label="${amount(boxes, 'box', 'boxes')} of ${name}, change">${amount(boxes, 'box', 'boxes')}</summary>
    <div class="boxes">
      ${put(set, boxes - 1, html`<button id="fewer-${set}" aria-label="One box fewer" ${boxes === 1 && html`disabled`}>−</button>`)}
      ${put(set, boxes + 1, html`<button id="more-${set}" aria-label="One box more" ${boxes >= MOST_BOXES && html`disabled`}>+</button>`)}
      ${put(set, 0, html`<button class="plain" id="remove-${set}">Remove</button>`, { had: boxes })}
    </div>
  </details>
</li>`;
}

/** A form that sets the number of boxes. Not for inside a <p>, which HTML ends before a form. `had` is how many a removal takes away, so that it can be undone, and `use` brings the switch back as it was. */
function put(set: string, boxes: number, button: Html, { had, use }: { had?: number; use?: boolean } = {}): Html {
  return html`<form action="/sets" method="post"><input type="hidden" name="set" value="${set}"><input type="hidden" name="boxes" value="${boxes}">${had !== undefined && html`<input type="hidden" name="had" value="${had}">`}${use === false && html`<input type="hidden" name="use" value="no">`}${button}</form>`;
}

function picture({ set, name, pieces, undrawn }: ShownSet, late = false): Html {
  if (undrawn === pieces) return html`<p class="picture none">No picture: we have no shapes for these pieces.</p>`;
  return html`<div class="picture"><img src="/pictures/sets/${set}.png" width="${PICTURE.width}" height="${PICTURE.height}" alt="All pieces of ${name}, laid out by color" ${late && html`loading="lazy"`}></div>`;
}

/** As on the box, unless the set is not the first with that number. */
function number({ set }: SetInfo): string {
  return set.replace(/-1$/, '');
}
