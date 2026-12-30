/** The switches of the sets, and what follows from them. All of it stays in this browser. */
import { coverOf, pairs, without, type Choice, type Left, type Outlines } from './choice.ts';

const KEY = 'sets-off';
const root = document.body.dataset['root']!;
const switches = [...document.querySelectorAll<HTMLButtonElement>('button[role=switch]')];
const board = document.querySelector<HTMLElement>('.board');

let off = read();
/** Loaded with the first set that is switched off. */
let choice: Promise<Choice> | undefined;
const outlines = new Map<string, Promise<Outlines>>();
const phone = matchMedia('(max-width: 760px)');

function read(): Set<string> {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return new Set(Array.isArray(kept) ? kept.filter((s) => typeof s === 'string') : []);
  } catch {
    // Storage is not allowed, or holds something else: all sets are in use.
    return new Set();
  }
}

function keep(): void {
  try {
    if (off.size === 0) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, JSON.stringify([...off]));
  } catch {
    // It then holds for this page only.
  }
}

async function load<T>(path: string): Promise<T> {
  const response = await fetch(root + path);
  if (!response.ok) throw new Error(`${path}: ${response.status}`);
  return (await response.json()) as T;
}

/** Counts the changes, so that a late answer does not replace a newer one. */
let shown = 0;

async function show(): Promise<void> {
  const mine = ++shown;
  for (const s of switches) {
    const on = !off.has(s.value);
    s.setAttribute('aria-checked', String(on));
    s.closest('li')?.classList.toggle('off', !on);
  }
  const says = document.querySelector<HTMLElement>('.off-says');
  if (says) says.textContent = off.has(switches[0]!.value) ? says.dataset['off']! : '';
  if (!board) return;
  if (off.size === 0 && !choice) return;
  choice ??= load<Choice>('sets/choice.json');
  choice.catch(() => (choice = undefined));
  const all = await choice;
  if (mine !== shown) return;
  const left = without(all, off);
  write(all, left);
  await drawTable(all, left, mine);
}

function write(all: Choice, left: Left): void {
  const everything = left.sets === all.sets.length;
  const figures = (n: number): string => n.toLocaleString('en-US');
  board!.classList.toggle('unseen', everything);
  const lacking = all.builds.filter((b) => left.missing.get(b.name)! > 0);
  const possible = all.builds.length - lacking.length;
  const line = (tag: string, text: string): HTMLElement => Object.assign(document.createElement(tag), { textContent: text });
  board!.querySelector('[role=status]')!.replaceChildren(
    line('strong', everything ? `All ${left.sets} sets are in use.` : `${left.sets} of ${all.sets.length} sets, ${figures(left.pieces)} pieces.`),
    ' ',
    line('span', lacking.length === 0 ? 'Every build here can be built.' : `${possible === 0 ? 'None' : possible} of the ${all.builds.length} builds can be built.`),
  );
  for (const { name } of all.builds) {
    const missing = left.missing.get(name)!;
    for (const lacks of document.querySelectorAll<HTMLElement>(`[data-lacks="${name}"]`)) {
      lacks.hidden = missing === 0;
      lacks.textContent = lacks.dataset['short'] === undefined ? `${figures(missing)} of its pieces are only in sets that you switched off.` : `${figures(missing)} short`;
    }
  }
  document.querySelector('[data-pieces]')!.textContent = figures(left.pieces);
  const whole = document.querySelector<HTMLElement>('[data-off].whole')!;
  whole.dataset['on'] ??= whole.textContent;
  whole.textContent = everything ? whole.dataset['on'] : whole.dataset['off']!;
}

/** What is lit: the pieces of the sets in use, or of them what the chosen build takes. */
async function drawTable(all: Choice, left: Left, mine: number): Promise<void> {
  const table = document.querySelector<HTMLElement>('.pile .table')!;
  const picked = document.querySelector<HTMLInputElement>('.pile input:checked')!.value;
  table.classList.toggle('some-off', off.size > 0);
  if (off.size === 0) {
    table.style.removeProperty('--wide');
    table.style.removeProperty('--tall');
    return;
  }
  const shape = phone.matches ? 'tall' : 'wide';
  let of = outlines.get(shape);
  if (!of) {
    outlines.set(shape, (of = load<Outlines>(`sets/table-${shape}.json`)));
    of.catch(() => outlines.delete(shape));
  }
  const drawn = await of;
  if (mine !== shown) return;
  const takes = new Map(pairs(all.builds.find((b) => b.name === picked)?.takes ?? []));
  const count = (kind: number): number => Math.min(left.table.get(kind) ?? 0, picked === 'all' ? Infinity : (takes.get(kind) ?? 0));
  table.style.setProperty(`--${shape}`, `url("data:image/svg+xml,${encodeURIComponent(coverOf(drawn, count))}")`);
}

function change(to: Set<string>): void {
  off = to;
  keep();
  show().catch(failed);
}

function failed(error: unknown): void {
  console.warn(error);
  if (!board) return;
  board.classList.remove('unseen');
  board.querySelector('[role=status]')!.textContent = 'The list of pieces could not be loaded. Check your connection, and switch again.';
}

for (const s of switches) {
  s.hidden = false;
  s.addEventListener('click', () => {
    const to = new Set(off);
    if (!to.delete(s.value)) to.add(s.value);
    change(to);
  });
}
for (const e of document.querySelectorAll<HTMLElement>('.with-switches')) e.hidden = false;
board?.querySelector('button')!.addEventListener('click', () => {
  change(new Set());
  switches[0]!.focus({ preventScroll: true });
});
document.querySelector('.pile fieldset')?.addEventListener('change', () => void show().catch(failed));
phone.addEventListener('change', () => void show().catch(failed));
// Changed on another page, to which this one was left open or kept for the way back.
addEventListener('storage', () => change(read()));
addEventListener('pageshow', (event) => event.persisted && change(read()));

/** A piece that a link leads to opens. */
function open(): void {
  const piece = document.getElementById(decodeURIComponent(location.hash.slice(1)));
  if (!(piece instanceof HTMLDetailsElement)) return;
  piece.open = true;
  piece.scrollIntoView({ block: 'center' });
  piece.querySelector('summary')!.focus({ preventScroll: true });
}
addEventListener('hashchange', open);
open();
show().catch(failed);
