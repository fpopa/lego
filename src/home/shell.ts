/** What every page of the home has around it. */
import { html, type Content, type Html } from './html.ts';

/** The one place for the name. */
export const NAME = 'Same Bricks';

const PLACES = [
  ['Builds', '/'],
  ['Pieces', '/pieces'],
  ['Sets', '/sets'],
] as const;

export interface Shell {
  readonly title: string;
  /** Which of the places in the navigation this is, or is part of. */
  readonly place?: (typeof PLACES)[number][0];
  /** The color of the page, when it is a build's own. */
  readonly color?: string;
}

export function page({ title, place, color }: Shell, main: Content): Html {
  return html`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title === NAME ? NAME : `${title} · ${NAME}`}</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="/home.css">
<script type="module" src="/home.ts"></script>
</head>
<body ${color !== undefined && html`style="--page: ${color}"`}>
<nav><a class="name" href="/">${NAME}</a>${PLACES.map(([name, href]) => html`<a href="${href}" ${name === place && html`aria-current="page"`}>${name}</a>`)}</nav>
<main>${main}</main>
<footer>
<p>Part shapes: <a href="https://www.ldraw.org">LDraw Parts Library</a>, converted, <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>. Sets and their pieces: <a href="https://rebrickable.com">Rebrickable</a>, through <a href="https://github.com/ojuuji/rb.db">rb.db</a>.</p>
<p>LEGO® is a trademark of the LEGO Group, which does not sponsor, authorize or endorse this.</p>
</footer>
</body>
</html>`;
}

export function messagePage(title: string, message: string): Html {
  return page({ title }, html`<section class="message"><h1>${title}</h1><p class="lead">${message}</p><p><a class="go" href="/">To the builds</a></p></section>`);
}

/** The code. */
export const REPO = 'https://github.com/fpopa/lego';

/** How a new build comes about. The app cannot make one, and says so. */
export const GUIDE = html`<a href="${REPO}/blob/main/docs/make-your-own.md">docs/make-your-own.md</a>`;

/** The way to add a set. `typed` is what was looked for last. */
export function findForm(typed?: string): Html {
  return html`<form class="find" action="/sets" method="get" role="search">
      <label for="find">Add a set</label>
      <div><input id="find" name="find" inputmode="numeric" autocomplete="off" placeholder="Number on the box" value="${typed}"><button class="go">Find</button></div>
    </form>`;
}
