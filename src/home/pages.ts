/** The pages of the book, from data to HTML. No disk, no catalog. */
import type { SetInfo } from '../catalog/contents.ts';
import { amount, capital, counted, html, type Content, type Html } from './html.ts';
import { PICTURE } from './layout.ts';
import { MOST_BOXES, type LookUp } from './my-sets.ts';

/** The one place for the name. */
export const NAME = 'On hand';

export interface ShownSet extends SetInfo {
  readonly boxes: number;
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
  readonly removed?: { readonly set: string; readonly name: string; readonly boxes: number };
}

export function setsPage({ sets, unknown, search, removed }: SetsPage): Html {
  const total = sets.reduce((sum, s) => sum + s.boxes * s.pieces, 0);
  const boxes = sets.reduce((sum, s) => sum + s.boxes, 0);
  const none = sets.length === 0 && unknown.length === 0;
  const title = none ? 'Which sets do you have?' : html`${capital(counted(sets.length, 'set'))}, <span class="whole">out of ${boxes === 1 ? 'its box' : 'their boxes'}</span>`;
  return page(
    'Sets',
    html`<section class="sets">
  <header>
    <div>
      <h1>${title}</h1>
      <p class="lead">${none ? 'Type the number on a box. What you have decides what you can build.' : `${amount(total, 'piece')} in all. Each picture is one box, laid out by color.`}</p>
    </div>
    <form class="find" action="/sets" method="get" role="search">
      <label for="find">Add a set</label>
      <div><input id="find" name="find" inputmode="numeric" autocomplete="off" placeholder="Number on the box" value="${search?.typed}"><button class="go">Find</button></div>
    </form>
  </header>
  <div role="status">${search && answer(search.answer, sets)}</div>
  <ul class="grid">${sets.map((s, i) => tile(s, i))}</ul>
  ${unknown.map(({ set, boxes: n }) => html`<div class="note">${set} is on your list, but the catalog no longer has it, so its pieces are not counted. ${put(set, 0, html`<button class="plain">Take ${set} off the list</button>`, n)}</div>`)}
  <div role="status">${removed && removedNote(removed)}</div>
</section>`,
  );
}

function answer(found: LookUp & { readonly shown?: ShownSet }, sets: readonly ShownSet[]): Html {
  if (!found.found || !found.shown) return html`<p class="note">${found.found ? '' : found.message}</p>`;
  const { shown, others } = found;
  const owned = sets.find((s) => s.set === shown.set)?.boxes ?? 0;
  return html`<article class="found">
  ${picture(shown)}
  <div>
    <h2>${shown.name}</h2>
    <p>${number(shown)} · ${shown.year} · ${amount(shown.pieces, 'piece')}</p>
    ${owned > 0 && html`<p>You already have ${counted(owned, 'box', 'boxes')} of it.</p>`}
    ${owned < MOST_BOXES && put(shown.set, owned + 1, html`<button class="go" id="add">${owned > 0 ? 'Add another box' : 'Add to my sets'}</button>`)}
    ${others.length > 0 && html`<p class="others">Sold under the same number: ${others.slice(0, 30).map((o, i) => html`${i > 0 && ', '}<a href="/sets?find=${o.set}">${o.name} (${o.set})</a>`)}</p>`}
  </div>
</article>`;
}

function removedNote({ set, name, boxes }: { set: string; name: string; boxes: number }): Html {
  return html`<div class="undo">${name} is off your list. ${put(set, boxes, html`<button class="plain" id="undo">Put it back</button>`)}</div>`;
}

function tile(s: ShownSet, i: number): Html {
  const { set, name, year, boxes, pieces, undrawn } = s;
  return html`<li id="set-${set}">
  ${picture(s, i > 5)}
  <h2>${name}</h2>
  <p>${number(s)} · ${year} · <span class="whole">${amount(boxes * pieces, 'piece')}</span></p>
  ${undrawn > 0 && undrawn < pieces && html`<p>${amount(undrawn, 'piece')} not in the picture</p>`}
  <details><summary aria-label="${amount(boxes, 'box', 'boxes')} of ${name}, change">${amount(boxes, 'box', 'boxes')}</summary>
    <div class="boxes">
      ${put(set, boxes - 1, html`<button id="fewer-${set}" aria-label="One box fewer" ${boxes === 1 && html`disabled`}>−</button>`)}
      ${put(set, boxes + 1, html`<button id="more-${set}" aria-label="One box more" ${boxes >= MOST_BOXES && html`disabled`}>+</button>`)}
      ${put(set, 0, html`<button class="plain" id="remove-${set}">Remove</button>`, boxes)}
    </div>
  </details>
</li>`;
}

/** A form that sets the number of boxes. Not for inside a <p>, which HTML ends before a form. `had` is how many a removal takes away, so that it can be undone. */
function put(set: string, boxes: number, button: Html, had?: number): Html {
  return html`<form action="/sets" method="post"><input type="hidden" name="set" value="${set}"><input type="hidden" name="boxes" value="${boxes}">${had !== undefined && html`<input type="hidden" name="had" value="${had}">`}${button}</form>`;
}

function picture({ set, name, pieces, undrawn }: ShownSet, late = false): Html {
  if (undrawn === pieces) return html`<p class="picture none">No picture: we have no shapes for these pieces.</p>`;
  return html`<div class="picture"><img src="/pictures/sets/${set}.png" width="${PICTURE.width}" height="${PICTURE.height}" alt="All pieces of ${name}, laid out by color" ${late && html`loading="lazy"`}></div>`;
}

/** As on the box, unless the set is not the first with that number. */
function number({ set }: SetInfo): string {
  return set.replace(/-1$/, '');
}

export function messagePage(title: string, message: string): Html {
  return page(title, html`<section class="message"><h1>${title}</h1><p class="lead">${message}</p><p><a class="go" href="/sets">To your sets</a></p></section>`);
}

function page(title: string, main: Content): Html {
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · ${NAME}</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="/home.css">
<script type="module" src="/home.ts"></script>
</head>
<body>
<nav><a class="name" href="/">${NAME}</a><a href="/sets" ${title === 'Sets' && html`aria-current="page"`}>Sets</a></nav>
<main>${main}</main>
<footer>
<p>Part shapes: <a href="https://www.ldraw.org">LDraw Parts Library</a>, converted, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Sets and their pieces: <a href="https://rebrickable.com">Rebrickable</a>, through <a href="https://github.com/ojuuji/rb.db">rb.db</a>.</p>
<p>LEGO® is a trademark of the LEGO Group, which does not sponsor, authorize or endorse this.</p>
</footer>
</body>
</html>`;
}
