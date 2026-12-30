/** The page with every piece you own, from data to HTML. No disk, no catalog. */
import type { Kind } from '../catalog/kinds.ts';
import { amount, capital, counted, figures, html, type Html } from './html.ts';
import { page } from './shell.ts';
import type { Place } from './table.ts';

const KIND_NAMES: Readonly<Record<Kind, string>> = {
  bricks: 'Bricks',
  plates: 'Plates',
  tiles: 'Tiles',
  slopes: 'Slopes',
  round: 'Round pieces',
  wheels: 'Wheels',
  windows: 'Windows and doors',
  technic: 'Technic',
  minifigure: 'Minifigures',
  special: 'Special pieces',
  other: 'Other things',
};

export interface PieceTile {
  readonly part: string;
  readonly color: number;
  readonly name: string;
  readonly colorName: string;
  readonly count: number;
}

export interface ColorTile {
  readonly code: number;
  readonly name: string;
  /** Such as "#B40000". */
  readonly value: string;
  readonly clear: boolean;
  readonly count: number;
}

export interface TableOnPage {
  /** Which of the two pictures. */
  readonly name: 'wide' | 'tall';
  readonly width: number;
  readonly height: number;
  readonly places: readonly Place[];
}

export interface PiecesPage {
  /** Of all sets in use. */
  readonly pieces: number;
  /** So many sets on the list are switched off, and are not in here. */
  readonly off: number;
  readonly colors: readonly ColorTile[];
  readonly kinds: readonly { readonly kind: Kind; readonly count: number }[];
  readonly tables: readonly TableOnPage[];
  /** Everything that is in no picture of the table: too large, or without a shape we know. */
  readonly large: readonly PieceTile[];
  readonly undrawn: readonly { readonly name: string; readonly colorName: string; readonly count: number }[];
  /** What was asked for. Without it, everything. */
  readonly found?: Found;
}

export interface Found {
  readonly color?: ColorTile;
  readonly kind?: Kind;
  readonly words?: string;
  /** One part in one color. */
  readonly piece?: PieceTile & {
    readonly from: readonly { readonly name: string; readonly set: string; readonly count: number }[];
    /** So many of them have another print or mold than the picture. */
    readonly similar: number;
    readonly others: readonly PieceTile[];
  };
  readonly count: number;
  readonly tiles: readonly PieceTile[];
  readonly undrawn: PiecesPage['undrawn'];
  /** Within the color or the words. */
  readonly kinds: PiecesPage['kinds'];
}

export function piecesPage(p: PiecesPage): Html {
  const { found } = p;
  if (p.pieces === 0) {
    return page({ title: 'Pieces', place: 'Pieces' }, html`<section class="opening"><h1>${p.off > 0 ? 'No pieces in use' : 'No pieces yet'}</h1><p class="lead">${p.off > 0 ? 'All your sets are switched off.' : 'They come with your sets.'}</p><p class="acts"><a class="go" href="/sets">${p.off > 0 ? 'Choose sets to use' : 'Add your sets'}</a></p></section>`);
  }
  return page(
    { title: found ? titleOf(found) : 'Pieces', place: 'Pieces' },
    html`<section class="pieces">
  <header>
    <div>
      ${found && html`<a class="back" href="/pieces">All pieces</a>`}
      <h1 id="about" tabindex="-1">${found ? titleOf(found) : html`${amount(p.pieces, 'piece')}, <span class="whole">in ${amount(p.colors.length, 'color')}</span>`}</h1>
      <p class="lead" role="status">${found ? leadOf(found) : html`Tap a color or a piece to see what you have of it.${p.off > 0 && html` Not counted: <a href="/sets">${counted(p.off, 'set')} switched off</a>.`}`}</p>
    </div>
    <form class="find" action="/pieces" method="get" role="search">
      <label for="words">Look for</label>
      <div><input id="words" name="q" type="search" autocomplete="off" placeholder="Such as red 2x4" value="${found?.words}"><button class="go">Find</button></div>
    </form>
  </header>
  ${p.tables.map((t) => table(t, found))}
  ${found ? results(found) : overview(p)}
</section>`,
  );
}

function titleOf({ color, kind, words, piece }: Found): string {
  if (piece) return piece.name;
  if (words !== undefined) return `“${words}”`;
  if (color && kind) return `${color.name}: ${KIND_NAMES[kind].toLowerCase()}`;
  return color?.name ?? KIND_NAMES[kind!];
}

function leadOf({ piece, count, tiles, undrawn }: Found): Html {
  if (count === 0) return html`There is nothing like that among your pieces.`;
  if (!piece) return html`${amount(count, 'piece')} of ${amount(tiles.length + undrawn.length, 'kind')}.`;
  const from = piece.from.map((f, i) => html`${i > 0 && (i === piece.from.length - 1 ? ' and ' : ', ')}${piece.from.length > 1 && `${figures(f.count)} in `}<a href="/sets#set-${f.set}">${f.name}</a>`);
  return html`${figures(piece.count)} in <a href="/pieces?color=${piece.color}">${piece.colorName}</a>, from your sets: ${from}.${piece.similar > 0 && ` ${piece.similar === piece.count ? 'It looks' : `${capital(counted(piece.similar, 'of them looks', 'of them look'))}`} a little different: another print or mold.`}`;
}

/** The picture of everything. What was asked for comes forward: the rest goes behind a veil. */
function table({ name, width, height, places }: TableOnPage, found?: Found): Html {
  const wanted = found && new Set([...(found.piece ? [found.piece] : found.tiles)].map((t) => `${t.part} ${t.color}`));
  const lit = wanted && places.filter((p) => wanted.has(`${p.part} ${p.color}`)).map((p) => p.path).join('');
  // On a phone a piece is smaller than a finger, so a tap finds its color.
  const links =
    name === 'wide'
      ? places.map((p) => html`<a href="/pieces?part=${p.part}&amp;color=${p.color}" tabindex="-1"><path d="${p.path}"/></a>`)
      : [...Map.groupBy(places, (p) => p.color)].map(([color, own]) => html`<a href="/pieces?color=${color}" tabindex="-1"><path d="${own.map((p) => p.path).join('')}"/></a>`);
  return html`<div class="picture table ${name}"><img src="/pictures/table-${name}.jpg" width="${width}" height="${height}" alt="All your pieces, laid out by color" loading="lazy">
    <svg viewBox="0 0 ${width} ${height}" aria-hidden="true">${
      lit !== undefined && lit !== '' && html`<mask id="lit-${name}"><path fill="#fff" d="M0 0H${width}V${height}H0Z"/><path d="${lit}"/></mask><path class="veil" mask="url(#lit-${name})" d="M0 0H${width}V${height}H0Z"/>`
    }${links}</svg></div>`;
}

function overview({ colors, kinds, large, undrawn }: PiecesPage): Html {
  return html`<h2>By color</h2>
  <ul class="chips">${colors.map(chip)}</ul>
  <h2>By kind</h2>
  ${kindLinks(kinds, '')}
  ${(large.length > 0 || undrawn.length > 0) && html`<h2>Not on the table</h2>
  ${large.length > 0 && html`<p>${capital(counted(sum(large), 'piece'))} too large for it:</p>${tiles(large)}`}
  ${undrawn.length > 0 && html`<p>${amount(sum(undrawn), 'piece')} that we have no picture of, and that no build uses:</p>${names(undrawn)}`}`}`;
}

function results({ piece, tiles: all, undrawn, kinds, color, words, kind }: Found): Html {
  if (piece) {
    return html`<div class="one">${pieceImage(piece)}</div>${piece.others.length > 0 && html`<h2>The same in other colors</h2>${tiles(piece.others, 'name')}`}`;
  }
  const within = color ? `color=${color.code}&` : words !== undefined ? `q=${encodeURIComponent(words)}&` : '';
  return html`${kind === undefined && kinds.length > 1 && kindLinks(kinds, within)}
  ${tiles(all, color && 'color')}
  ${undrawn.length > 0 && html`<p>${all.length > 0 ? 'And' : ''} ${amount(sum(undrawn), 'piece')} that we have no picture of:</p>${names(undrawn)}`}`;
}

function sum(all: readonly { readonly count: number }[]): number {
  return all.reduce((n, { count }) => n + count, 0);
}

function chip({ code, name, value, clear, count }: ColorTile): Html {
  return html`<li><a href="/pieces?color=${code}"><i ${clear && html`class="clear"`} style="--color: ${value}"></i>${name} <span>${figures(count)}</span></a></li>`;
}

function kindLinks(kinds: PiecesPage['kinds'], within: string): Html {
  return html`<ul class="kinds">${kinds.map(({ kind, count }) => html`<li><a href="/pieces?${within}kind=${kind}">${KIND_NAMES[kind]} <span>${figures(count)}</span></a></li>`)}</ul>`;
}

/** `without` what the page has said already. */
function tiles(all: readonly PieceTile[], without?: 'name' | 'color'): Html {
  return html`<ul class="tiles">${all.map((t) => html`<li><a href="/pieces?part=${t.part}&amp;color=${t.color}">${pieceImage(t)}<strong>${figures(t.count)}×</strong> ${without === 'name' ? t.colorName : t.name}${without === undefined && html`<span>${t.colorName}</span>`}</a></li>`)}</ul>`;
}

function pieceImage({ part, color }: PieceTile): Html {
  return html`<img src="/pictures/pieces/${part}/${color}.png" width="200" height="160" alt="" loading="lazy">`;
}

function names(all: PiecesPage['undrawn']): Html {
  return html`<ul class="names">${all.map((u) => html`<li>${figures(u.count)}× ${u.name}, ${u.colorName}</li>`)}</ul>`;
}
