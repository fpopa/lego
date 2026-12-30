import type { WayIn } from '../checker/order.ts';
import { boxOf, type Box, type Move, type NewItem } from '../render/marks.ts';
import { pieceCorners, shapeId } from '../render/model.ts';
import { PartStore } from '../render/scene.ts';
import { FOV, STUDIO_BACKDROP, type Area, type Backdrop } from '../render/studio.ts';
import { axes, type View } from '../render/views.ts';
import type { Vec3 } from '../transform.ts';
import { flattenBuild, type PlacedPart } from '../format/build.ts';
import { bookletPages, piecesOn, type Item, type Page } from './booklet.ts';
import { chooseView, orbitAround, PAGE_VIEWS, pagesToFit, sightScore, type Orbit } from './camera.ts';
import { loadData, loadWays, savePlace, type AppData } from './data.ts';
import { colorName, lengthOf, sizeOf } from './labels.ts';
import { arrowLengthFor, comesFromBehind, cornersOfMoves, movesOn } from './moves.ts';
import { Stage, type Showing } from './stage.ts';
import { Thumbs } from './thumbs.ts';

/** The same as --box in style.css. */
const PARTS_BOX = '#e2e7ea';
/** Behind a sub-assembly, so that it is clear that this is not the build itself. */
const ASIDE: Backdrop = { middle: '#f3efe3', rim: '#ddd5c2' };
const FINISHED_VIEW: View = { azimuth: 35, elevation: 24 };

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

/** Whether the home shows this build, and not `npm run app` a single file. */
const IN_HOME = location.pathname.startsWith('/builds/');
/** Until the real picture is there: a missing one would be laid out as text, and move the rest when it comes. */
const EMPTY = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"/>';
/** Of the width of the window. */
const WIDEST_BOX = 0.5;
/** An item is drawn through what hides it when less than this share of it can be seen. */
const HIDDEN = 0.25;

/** The new things on a page, and how they are shown. */
interface News {
  readonly pieces: readonly PlacedPart[];
  readonly items: readonly NewItem[];
  readonly itemOf: (piece: PlacedPart) => string | undefined;
  readonly moves: readonly Move[];
}

/** Where a page is shown from, and what cannot be seen well from there. */
interface Side {
  readonly view: View;
  readonly hidden: ReadonlySet<string>;
  /** From where most of what is hidden can be seen, and how much of it that is. */
  readonly other?: Side & { readonly shows: number };
}

/** Where the camera is on a page, and up to which page it leaves room. */
interface Shot {
  readonly view: View;
  readonly until: number;
}

function start(data: AppData): Stage {
  const { build } = data;
  const store = new PartStore(data);
  const stage = new Stage($<HTMLCanvasElement>('view'), store);
  const thumbs = new Thumbs(build, store, PARTS_BOX);
  const pages = bookletPages(build);
  const colorNames = new Map(data.colors.map((c) => [c.code, colorName(c.name)]));
  const whole = flattenBuild(build);
  const wholeCorners = whole.flatMap((p) => pieceCorners(p, data.parts));

  /** From where the user stopped, when the 3D view comes first. */
  let page = Math.min(pages.length, Number(document.body.dataset['place'] ?? 1)) - 1;
  let mode: 'steps' | '3d' = 'steps';

  // --- where the camera goes ---
  const ways = new Map<string, Map<string, WayIn>>();
  const news = new Map<number, News>();
  const newsOf = (index: number): News => {
    let found = news.get(index);
    if (!found) {
      const p = pages[index]!;
      const { pieces, isNew } = piecesOn(build, p);
      const itemOf = (piece: PlacedPart): string | undefined => (isNew(piece) ? piece.path.split('/', 1)[0]! : undefined);
      const boxes = new Map<string, Box[]>();
      const standing: Box[] = [];
      for (const piece of pieces) {
        const name = itemOf(piece);
        const box = boxOf(pieceCorners(piece, data.parts));
        if (name === undefined) standing.push(box);
        else boxes.set(name, [...(boxes.get(name) ?? []), box]);
      }
      const items = [...boxes].map(([name, own]) => ({ name, boxes: own }));
      const placedWhole = new Set(pieces.filter((piece) => isNew(piece) && piece.path.includes('/')).map((piece) => itemOf(piece)!));
      const length = arrowLengthFor(pieces.flatMap((piece) => pieceCorners(piece, data.parts)));
      const moves = movesOn(items, ways.get(`${p.assembly?.id ?? ''} ${p.step}`) ?? new Map(), (name) => placedWhole.has(name), length, standing);
      news.set(index, (found = { pieces, items, itemOf, moves }));
    }
    return found;
  };
  const views = new Map<number, Side>();
  /** For screens of the shape `shotsFor`. */
  const shots = new Map<number, Shot>();
  let shotsFor = 0;
  /** By the number of a scene: its pages, and for each the corners of what is built by then. */
  const scenes = new Map<number, { pages: number[]; corners: Vec3[][] }>();
  const sceneOf = (p: Page): { pages: number[]; corners: Vec3[][] } => {
    let scene = scenes.get(p.scene);
    if (!scene) {
      const own = pages.flatMap((q, i) => (q.scene === p.scene ? [i] : []));
      const { pieces } = piecesOn(build, pages[own.at(-1)!]!);
      const corners = pieces.map((piece) => pieceCorners(piece, data.parts));
      // The pieces come in building order, so each page has the first so many of them.
      const arrows: Vec3[] = [];
      scene = {
        pages: own,
        corners: own.map((index, step) => {
          arrows.push(...cornersOfMoves(newsOf(index).moves));
          return [...corners.slice(0, pieces.findLastIndex((x) => x.steps[0] === step) + 1).flat(), ...arrows];
        }),
      };
      scenes.set(p.scene, scene);
    }
    return scene;
  };
  const viewOf = (index: number): Side => {
    let found = views.get(index);
    if (!found) {
      const p = pages[index]!;
      const { pages: own } = sceneOf(p);
      if (p.step === 0) found = { view: PAGE_VIEWS[0]!, hidden: new Set() };
      else {
        const { pieces, items, itemOf, moves } = newsOf(index);
        const sharesFrom = new Map<View, number[]>();
        const shares = (view: View): number[] => {
          if (!sharesFrom.has(view)) sharesFrom.set(view, stage.visibleShares(pieces, { itemOf }, view));
          return sharesFrom.get(view)!;
        };
        // What is pushed in from behind is hard to follow, however well it can be seen.
        const view = chooseView(viewOf(own[p.step - 1]!).view, (v) => {
          const { back } = axes(v);
          const behind = new Set(moves.filter((move) => comesFromBehind(move, back)).flatMap((move) => move.items));
          return sightScore(shares(v).map((share, i) => (behind.has(items[i]!.name) ? 0.3 * share : share)));
        });
        const hiddenFrom = (v: View): Set<string> => new Set(items.filter((_, i) => shares(v)[i]! < HIDDEN).map((item) => item.name));
        const hidden = hiddenFrom(view);
        found = { view, hidden };
        if (hidden.size > 0) {
          const others = PAGE_VIEWS.map((v) => ({ view: v, hidden: hiddenFrom(v) }));
          const shows = (side: Side): number => [...hidden].filter((name) => !side.hidden.has(name)).length;
          const other = others.reduce((best, side) => (shows(side) > shows(best) ? side : best));
          if (shows(other) > 0) found = { view, hidden, other: { ...other, shows: shows(other) } };
        }
      }
      views.set(index, found);
    }
    return found;
  };
  const shotOf = (index: number): Shot => {
    let shot = shots.get(index);
    if (!shot) {
      const p = pages[index]!;
      const { pages: own, corners } = sceneOf(p);
      const { view } = viewOf(index);
      const before = p.step === 0 ? undefined : shotOf(own[p.step - 1]!);
      shot = before && before.view === view && before.until >= p.step ? before : { view, until: pagesToFit(corners, p.step, view, FOV, stage.aspect) };
      shots.set(index, shot);
    }
    return shot;
  };
  const orbitOf = (index: number, side?: View): Orbit => {
    // Another shape of screen, or a wider parts box, needs other distances, but shows the same sides.
    if (shotsFor !== stage.aspect) shots.clear();
    shotsFor = stage.aspect;
    const { view, until } = shotOf(index);
    return orbitAround(sceneOf(pages[index]!).corners[until]!, side ?? view, FOV, stage.aspect);
  };

  // --- the page ---
  const area = (): Area => {
    const [width, height] = [innerWidth, innerHeight];
    const top = document.querySelector('header')!.getBoundingClientRect().bottom + 8;
    if (mode === '3d') return { x: 0, y: top, width, height: height - top - 40 };
    const bottom = document.querySelector('nav')!.getBoundingClientRect().top - 8;
    const box = $('page').getBoundingClientRect();
    // Beside the parts, or below them on a phone. The room under them is kept the same on all
    // pages, or the build would jump when the number of parts changes.
    if (box.width < width * 0.6) return { x: box.right + 16, y: top, width: width - box.right - 32, height: bottom - top };
    const under = box.top + 214;
    return { x: 0, y: under, width, height: bottom - under };
  };

  const itemElement = (item: Item): HTMLLIElement => {
    const kind = 'part' in item ? data.names[item.part]! : build.assemblies![item.assembly]!.title;
    const color = 'part' in item ? colorNames.get(item.color)! : undefined;
    const li = document.createElement('li');
    // The picture lacks the print, so without this one would look for a plain piece.
    const look = 'part' in item && item.yours?.look !== undefined ? `Yours has ${item.yours.look}` : undefined;
    li.title = [kind, color, look].filter((t) => t !== undefined).join(', ');
    const image = document.createElement('img');
    image.src = EMPTY;
    image.classList.add('waiting');
    image.alt = li.title;
    const add = (to: HTMLElement, tag: string, className: string, text: string): HTMLElement => {
      const e = document.createElement(tag);
      e.className = className;
      e.textContent = text;
      to.append(e);
      return e;
    };
    li.append(image);
    const line = add(li, 'div', 'count', '');
    add(line, 'strong', '', `${item.count}×`);
    if ('part' in item) {
      const { min, max } = data.parts[shapeId(item)]!.bounds;
      const length = lengthOf(kind, Math.max(...max.map((m, i) => m - min[i]!)));
      const size = sizeOf(kind);
      if (length !== undefined) add(line, 'span', 'length', length).title = `As long as ${length} studs`;
      else if (size !== undefined) add(line, 'span', 'size', size);
    }
    add(li, 'div', 'color', color ?? kind);
    if (look !== undefined) add(li, 'div', 'look', look);
    // Larger parts look larger, but not by as much as they are.
    const { width, height } = thumbs.size(item);
    const longer = Math.max(width, height);
    const size = Math.min(136, Math.max(44, 9.5 * Math.sqrt(longer)));
    image.style.setProperty('--width', `${Math.round((size * width) / longer)}px`);
    image.style.setProperty('--height', `${Math.round((size * height) / longer)}px`);
    thumbs.of(item).then(
      (url) => {
        image.src = url;
        image.classList.remove('waiting');
      },
      (error: unknown) => console.error(error),
    );
    return li;
  };

  /** Makes the box wider, and then its pictures smaller, rather than let its parts scroll. The build keeps half the room. */
  const fitBox = (): void => {
    const [items, { style }] = [$('items'), $('page')];
    const overflows = (): boolean => items.scrollHeight > items.clientHeight + 1;
    style.removeProperty('--page-width');
    items.classList.remove('dense');
    const narrow = $('page').getBoundingClientRect().width;
    if (narrow > innerWidth * 0.6) return;
    for (let width = narrow; overflows() && width + 40 < innerWidth * WIDEST_BOX; ) {
      width += 40;
      style.setProperty('--page-width', `${width}px`);
    }
    items.classList.toggle('dense', overflows());
  };

  const fillPage = (): void => {
    const p = pages[page]!;
    const { assembly } = p;
    $('number').textContent = String(page + 1);
    $('part-of').textContent = assembly ? (p.steps > 1 ? `${assembly.title}, ${p.step + 1} of ${p.steps}` : 'Build this first') : '';
    $('step-title').textContent = p.title ?? (assembly && p.steps === 1 ? assembly.title : '');
    $('copies').textContent = assembly && assembly.copies > 1 ? `Make ${assembly.copies}` : '';
    $('copies').hidden = !assembly || assembly.copies === 1;
    $('note').textContent = p.note ?? '';
    $('note').hidden = p.note === undefined;
    $('box-label').textContent = assembly && assembly.copies > 1 ? `Parts for all ${assembly.copies}` : 'You need';
    $('items').replaceChildren(...p.items.map(itemElement));
    fitBox();
    $<HTMLInputElement>('progress').value = String(page + 1);
    $('progress').style.setProperty('--done', `${pages.length === 1 ? 100 : (100 * page) / (pages.length - 1)}%`);
    $('progress-text').textContent = `${page + 1} of ${pages.length}`;
    $<HTMLButtonElement>('back').disabled = page === 0;
    $('next-label').textContent = page === pages.length - 1 ? '3D view' : 'Next';
    for (const item of pages[page + 1]?.items ?? []) void thumbs.of(item).catch(() => {});
  };

  /** The page that the home knows of. */
  let saved: number | undefined;
  /** Whether the page is seen from its other side, as the reader asked. */
  let turned = false;
  let shown: { mode: string; scene: number; page?: number } | undefined;
  const update = (): void => {
    document.body.dataset['mode'] = mode;
    $('mode-steps').setAttribute('aria-pressed', String(mode === 'steps'));
    $('mode-3d').setAttribute('aria-pressed', String(mode === '3d'));
    if (mode === 'steps') fillPage();
    stage.resize(innerWidth, innerHeight, area());
    history.replaceState(null, '', mode === '3d' ? '#3d' : `#${page + 1}`);
    if (mode === '3d') {
      stage.backdrop = STUDIO_BACKDROP;
      stage.show(whole, undefined, orbitAround(wholeCorners, FINISHED_VIEW, FOV, stage.aspect), { travel: shown !== undefined && shown.scene === 0, play: false });
      shown = { mode, scene: 0 };
      return;
    }
    const p = pages[page]!;
    const { pieces, itemOf, moves } = newsOf(page);
    stage.backdrop = p.assembly ? ASIDE : STUDIO_BACKDROP;
    // Where everything is new, marking it says nothing.
    if (shown?.page !== page) turned = false;
    if (IN_HOME && saved !== page) savePlace((saved = page) + 1, pages.length);
    const { other, ...own } = viewOf(page);
    const side = turned && other ? other : own;
    const showing: Showing = { itemOf, moves, through: side.hidden, outlines: p.step > 0 };
    $('hidden').hidden = !other;
    if (other) $('hidden-text').textContent = turned ? 'Seen from the other side' : `${other.shows === 1 ? '1 new piece is' : `${other.shows} new pieces are`} hidden here`;
    $('look').textContent = turned ? 'Turn back' : 'Show';
    // On the same thing the camera moves over; something else simply appears.
    stage.show(pieces, showing, orbitOf(page, side.view), { travel: shown?.scene === p.scene, play: shown?.page !== page });
    $('replay').hidden = moves.length === 0;
    shown = { mode, scene: p.scene, page };
  };

  const go = (to: number): void => {
    const next = Math.min(pages.length - 1, Math.max(0, to));
    if (next === page && mode === 'steps') return;
    page = next;
    mode = 'steps';
    update();
  };
  const setMode = (to: typeof mode): void => {
    if (to === mode) return;
    mode = to;
    update();
  };
  const next = (): void => (page === pages.length - 1 ? setMode('3d') : go(page + 1));
  const readAddress = (): void => {
    const at = location.hash.slice(1);
    if (at === '3d') mode = '3d';
    else {
      mode = 'steps';
      page = Math.min(pages.length, Math.max(1, Math.round(Number(at)) || 1)) - 1;
    }
  };

  $('title').textContent = document.title = build.title;
  $('leave').hidden = !IN_HOME;
  $('authors').textContent = `${data.authors.join(', ')}.`;
  $<HTMLInputElement>('progress').max = String(pages.length);
  $('back').onclick = () => go(page - 1);
  $('next').onclick = next;
  $('progress').oninput = () => go(Number($<HTMLInputElement>('progress').value) - 1);
  $('mode-steps').onclick = () => setMode('steps');
  $('mode-3d').onclick = () => setMode('3d');
  $('closer').onclick = () => stage.zoom(0.75);
  $('farther').onclick = () => stage.zoom(1 / 0.75);
  $('reset').onclick = () => stage.reset();
  $('look').onclick = () => {
    turned = !turned;
    update();
  };
  $('replay').onclick = () => stage.playMoves();
  $('view').ondblclick = () => stage.reset();
  $('show-credits').onclick = () => $<HTMLDialogElement>('credits').showModal();

  addEventListener('keydown', (e) => {
    const credits = $<HTMLDialogElement>('credits');
    // The slider has its own use for the arrows, which comes to the same.
    if (credits.open || e.target === $('progress') || e.ctrlKey || e.metaKey || e.altKey) return;
    const turn: Record<string, [number, number]> = { ArrowLeft: [-15, 0], ArrowRight: [15, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] };
    const keys: Record<string, () => void> = {
      '+': () => stage.zoom(0.75),
      '=': () => stage.zoom(0.75),
      '-': () => stage.zoom(1 / 0.75),
      '0': () => stage.reset(),
      ...(mode === 'steps'
        ? { ArrowLeft: () => go(page - 1), ArrowRight: () => next(), Home: () => go(0), End: () => go(pages.length - 1), r: () => stage.playMoves() }
        : Object.fromEntries(Object.entries(turn).map(([key, by]) => [key, () => stage.turn(...by)]))),
    };
    const act = keys[e.key];
    if (!act) return;
    e.preventDefault();
    act();
  });
  addEventListener('hashchange', () => {
    readAddress();
    update();
  });
  let size = '';
  new ResizeObserver(() => {
    if (size === `${innerWidth} ${innerHeight}`) return;
    size = `${innerWidth} ${innerHeight}`;
    if (shown) update();
  }).observe(document.body);

  readAddress();
  document.body.dataset['mode'] = mode;
  size = `${innerWidth} ${innerHeight}`;
  $('message').textContent = '';
  update();
  loadWays().then(
    (all) => {
      for (const way of all) {
        const key = `${way.assembly ?? ''} ${way.step}`;
        if (!ways.has(key)) ways.set(key, new Map());
        ways.get(key)!.set(way.path.split('/').at(-1)!, way);
      }
      for (const cache of [news, scenes, views, shots]) cache.clear();
      document.body.dataset['ways'] = 'ready';
      if (mode === 'steps' && newsOf(page).moves.length > 0) {
        shown = { ...shown!, page: -1 };
        update();
      }
    },
    // The steps are of use without the arrows too.
    (error: unknown) => console.error(error),
  );
  return stage;
}

try {
  const stage = start(await loadData());
  // For the tests, and for looking into it by hand.
  Object.assign(globalThis, { stage });
} catch (error) {
  document.body.dataset['mode'] = 'loading';
  $('message').textContent = (error as Error).message;
  console.error(error);
}
