import { pieceCorners } from '../render/model.ts';
import { PartStore } from '../render/scene.ts';
import { FOV, STUDIO_BACKDROP, type Area, type Backdrop } from '../render/studio.ts';
import type { View } from '../render/views.ts';
import type { Vec3 } from '../transform.ts';
import { flattenBuild } from '../format/build.ts';
import { bookletPages, piecesOn, type Item, type Page } from './booklet.ts';
import { chooseView, orbitAround, PAGE_VIEWS, pagesToFit, sightScore, type Orbit } from './camera.ts';
import { loadData, type AppData } from './data.ts';
import { colorName, lengthOf, sizeOf } from './labels.ts';
import { Stage } from './stage.ts';
import { Thumbs } from './thumbs.ts';

/** The same as --box in style.css. */
const PARTS_BOX = '#e3ecf4';
/** Behind a sub-assembly, so that it is clear that this is not the build itself. */
const ASIDE: Backdrop = { middle: '#f3efe3', rim: '#ddd5c2' };
const FINISHED_VIEW: View = { azimuth: 35, elevation: 24 };

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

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

  let page = 0;
  let mode: 'steps' | '3d' = 'steps';

  // --- where the camera goes ---
  const views = new Map<number, View>();
  const shots = new Map<number, Shot>();
  /** By the number of a scene: its pages, and for each the corners of what is built by then. */
  const scenes = new Map<number, { pages: number[]; corners: Vec3[][] }>();
  const sceneOf = (p: Page): { pages: number[]; corners: Vec3[][] } => {
    let scene = scenes.get(p.scene);
    if (!scene) {
      const own = pages.flatMap((q, i) => (q.scene === p.scene ? [i] : []));
      const { pieces } = piecesOn(build, pages[own.at(-1)!]!);
      const corners = pieces.map((piece) => pieceCorners(piece, data.parts));
      // The pieces come in building order, so each page has the first so many of them.
      scene = { pages: own, corners: own.map((_, step) => corners.slice(0, pieces.findLastIndex((x) => x.steps[0] === step) + 1).flat()) };
      scenes.set(p.scene, scene);
    }
    return scene;
  };
  const viewOf = (index: number): View => {
    let view = views.get(index);
    if (!view) {
      const p = pages[index]!;
      const { pages: own } = sceneOf(p);
      const before = p.step === 0 ? PAGE_VIEWS[0]! : viewOf(own[p.step - 1]!);
      const { pieces, isNew } = piecesOn(build, p);
      view = p.step === 0 ? before : chooseView(before, (v) => sightScore(stage.visibleShares(pieces, isNew, v)));
      views.set(index, view);
    }
    return view;
  };
  const shotOf = (index: number): Shot => {
    let shot = shots.get(index);
    if (!shot) {
      const p = pages[index]!;
      const { pages: own, corners } = sceneOf(p);
      const view = viewOf(index);
      const before = p.step === 0 ? undefined : shotOf(own[p.step - 1]!);
      shot = before && before.view === view && before.until >= p.step ? before : { view, until: pagesToFit(corners, p.step, view, FOV, stage.aspect) };
      shots.set(index, shot);
    }
    return shot;
  };
  const orbitOf = (index: number): Orbit => {
    const { view, until } = shotOf(index);
    return orbitAround(sceneOf(pages[index]!).corners[until]!, view, FOV, stage.aspect);
  };

  // --- the page ---
  const area = (): Area => {
    const [width, height] = [innerWidth, innerHeight];
    const top = $('title').parentElement!.getBoundingClientRect().bottom + 8;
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
    li.title = color === undefined ? kind : `${kind}, ${color}`;
    const image = document.createElement('img');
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
      const { min, max } = data.parts[item.part]!.bounds;
      const length = lengthOf(kind, Math.max(...max.map((m, i) => m - min[i]!)));
      const size = sizeOf(kind);
      if (length !== undefined) add(line, 'span', 'length', length).title = `As long as ${length} studs`;
      else if (size !== undefined) add(line, 'span', 'size', size);
    }
    add(li, 'div', 'color', color ?? kind);
    thumbs.of(item).then(
      ({ url, width, height }) => {
        image.src = url;
        // Larger parts look larger, but not by as much as they are.
        const longer = Math.max(width, height);
        const size = Math.min(136, Math.max(44, 9.5 * Math.sqrt(longer)));
        image.style.setProperty('--width', `${Math.round((size * width) / longer)}px`);
        image.style.setProperty('--height', `${Math.round((size * height) / longer)}px`);
      },
      (error: unknown) => console.error(error),
    );
    return li;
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
    $<HTMLInputElement>('progress').value = String(page + 1);
    $('progress').style.setProperty('--done', `${pages.length === 1 ? 100 : (100 * page) / (pages.length - 1)}%`);
    $('progress-text').textContent = `${page + 1} of ${pages.length}`;
    $<HTMLButtonElement>('back').disabled = page === 0;
    $('next-label').textContent = page === pages.length - 1 ? '3D view' : 'Next';
    for (const item of pages[page + 1]?.items ?? []) void thumbs.of(item).catch(() => {});
  };

  let shown: { mode: string; scene: number } | undefined;
  const update = (): void => {
    document.body.dataset['mode'] = mode;
    $('mode-steps').setAttribute('aria-pressed', String(mode === 'steps'));
    $('mode-3d').setAttribute('aria-pressed', String(mode === '3d'));
    if (mode === 'steps') fillPage();
    stage.resize(innerWidth, innerHeight, area());
    history.replaceState(null, '', mode === '3d' ? '#3d' : `#${page + 1}`);
    if (mode === '3d') {
      stage.backdrop = STUDIO_BACKDROP;
      stage.show(whole, undefined, orbitAround(wholeCorners, FINISHED_VIEW, FOV, stage.aspect), shown !== undefined && shown.scene === 0);
      shown = { mode, scene: 0 };
      return;
    }
    const p = pages[page]!;
    const { pieces, isNew } = piecesOn(build, p);
    stage.backdrop = p.assembly ? ASIDE : STUDIO_BACKDROP;
    // On the same thing the camera moves over; something else simply appears.
    // Where everything is new, marking it says nothing.
    stage.show(pieces, pieces.every(isNew) ? undefined : isNew, orbitOf(page), shown?.scene === p.scene);
    shown = { mode, scene: p.scene };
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
        ? { ArrowLeft: () => go(page - 1), ArrowRight: () => next(), Home: () => go(0), End: () => go(pages.length - 1) }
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
    // Another shape of screen needs other distances, but shows the same sides.
    shots.clear();
    if (shown) update();
  }).observe(document.body);

  readAddress();
  document.body.dataset['mode'] = mode;
  size = `${innerWidth} ${innerHeight}`;
  $('message').textContent = '';
  update();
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
