/** Which pieces of a page need showing how they go in, and what is shown. No drawing here. */
import type { WayIn } from '../checker/order.ts';
import { around, boxOf, gap, type Box, type Move, type NewItem } from '../render/marks.ts';
import { add, dot, scale, type Vec3 } from '../transform.ts';

/** Between an arrow and what it pushes, LDU. */
const SPACE = 5;
/** What stands off is this many arrow lengths away. */
const STAND_OFF = 0.8;

/**
 * The moves of a page. Most pieces are pressed down onto studs, which needs no showing; sub-assemblies
 * are always shown. The arrow is for that last stretch, also when a piece first has to come in from
 * another side. `ways` are those of the page's step, by the name of the item. An item without a way,
 * or for which none was found, is left out rather than guessed at. `standing` is what was there before.
 */
export function movesOn(
  items: readonly NewItem[],
  ways: ReadonlyMap<string, WayIn>,
  isAssembly: (name: string) => boolean,
  arrowLength: number,
  standing: readonly Box[] = [],
): Move[] {
  const groups: { items: NewItem[]; way: Vec3; before?: Vec3; distance: number }[] = [];
  for (const item of items) {
    const found = ways.get(item.name);
    if (!found?.way) continue;
    const { way, before, distance } = found;
    if (!isAssembly(item.name) && way[1] > 0.99) continue;
    const own = { items: [item], way, distance, ...(before && { before }) };
    // Neighbours that go the same way go as one, with one arrow.
    const joined = groups.filter((g) => same(g.way, way) && same(g.before, before) && g.items.some((other) => gap(around(other.boxes), around(item.boxes)) <= 1));
    for (const g of joined) {
      groups.splice(groups.indexOf(g), 1);
      own.items.push(...g.items);
      own.distance = Math.max(own.distance, g.distance);
    }
    groups.push(own);
  }
  const carried = carriedBy(groups, items, standing);
  return groups.map((g, i) => {
    const way = toScene(g.way);
    const standOff = STAND_OFF * arrowLength;
    const turn = scale(way, -g.distance);
    const tip = add(startOf(g.items.flatMap((item) => item.boxes), way), scale(way, -SPACE));
    return {
      items: [...g.items, ...carried[i]!].map((item) => item.name),
      from: g.before ? [add(turn, scale(toScene(g.before), -standOff)), turn] : [scale(way, -standOff)],
      arrow: { tip, way, length: arrowLength },
    };
  });
}

/**
 * What goes along with each group: new items that only it holds. A flag would otherwise hang in the
 * air while its pole moves in.
 */
function carriedBy(groups: readonly { items: readonly NewItem[] }[], items: readonly NewItem[], standing: readonly Box[]): NewItem[][] {
  const carried: NewItem[][] = groups.map(() => []);
  if (groups.length === 0) return carried;
  const touch = (a: readonly Box[], b: readonly Box[]): boolean => a.some((x) => b.some((y) => gap(x, y) <= 1));
  const moving = new Set(groups.flatMap((g) => g.items));
  // What stands, or is held by something that stands, stays; the rest goes with the group that holds it.
  let left = items.filter((item) => !moving.has(item));
  const spread = (from: (item: NewItem) => boolean, take: (item: NewItem) => void): void => {
    for (let found = left.filter(from); found.length > 0; found = left.filter(from)) {
      left = left.filter((item) => !found.includes(item));
      found.forEach(take);
    }
  };
  const still: Box[] = [...standing];
  spread((item) => touch(item.boxes, still), (item) => still.push(...item.boxes));
  groups.forEach((g, i) => {
    const held = g.items.flatMap((item) => item.boxes);
    spread((item) => touch(item.boxes, held), (item) => {
      held.push(...item.boxes);
      carried[i]!.push(item);
    });
  });
  return carried;
}

/**
 * Where to push things that go one way: behind the pieces that arrive first, which are the ones that
 * join something. The middle of a flag on a pole would be beside the pole.
 */
function startOf(boxes: readonly Box[], way: Vec3): Vec3 {
  const middle = ({ min, max }: Box): Vec3 => scale(add(min, max), 0.5);
  const half = ({ min, max }: Box): number => [0, 1, 2].reduce((sum, k) => sum + (Math.abs(way[k]!) * (max[k]! - min[k]!)) / 2, 0);
  const front = (box: Box): number => dot(middle(box), way) + half(box);
  const first = Math.max(...boxes.map(front));
  const spot = middle(around(boxes.filter((box) => front(box) > first - 2)));
  const at = (along: number): Vec3 => add(spot, scale(way, along - dot(spot, way)));
  // As far back as pieces reach there.
  const touches = (box: Box): boolean => {
    const p = at(dot(middle(box), way));
    return [0, 1, 2].every((k) => p[k]! >= box.min[k]! - 1 && p[k]! <= box.max[k]! + 1);
  };
  return at(Math.min(...boxes.filter(touches).map((box) => dot(middle(box), way) - half(box)), first));
}

/** The arrows of a page are as large as suits what is built, in LDU: a small thing is drawn larger. */
export function arrowLengthFor(corners: readonly Vec3[]): number {
  const { min, max } = boxOf(corners);
  return Math.min(90, Math.max(26, 0.08 * Math.hypot(...[0, 1, 2].map((k) => max[k]! - min[k]!))));
}

/** The far end of the arrow and the pieces standing off have to fit in the picture too. */
export function cornersOfMoves(moves: readonly Move[]): Vec3[] {
  return moves.flatMap(({ arrow, from }) => {
    const end = add(arrow.tip, scale(arrow.way, -arrow.length));
    return [end, add(end, from[0]!)];
  });
}

/** Whether a move would come from behind what is built, seen with the camera at `back`. */
export function comesFromBehind({ arrow }: Move, back: Vec3): boolean {
  return dot(arrow.way, back) > 0.25;
}

/** Where things are on their way in, from 0, standing off, to 1, in place. */
export function shiftAt(from: readonly Vec3[], share: number): Vec3 {
  const stops: readonly Vec3[] = [...from, [0, 0, 0]];
  const lengths = from.map((v, i) => Math.hypot(...add(v, scale(stops[i + 1]!, -1))));
  let left = share * lengths.reduce((a, b) => a + b, 0);
  for (const [i, length] of lengths.entries()) {
    if (left <= length && length > 0) return add(scale(stops[i]!, 1 - left / length), scale(stops[i + 1]!, left / length));
    left -= length;
  }
  return [0, 0, 0];
}

function same(a: Vec3 | undefined, b: Vec3 | undefined): boolean {
  return a === b || (a !== undefined && b !== undefined && dot(a, b) > 0.999);
}

/** The scene has y up, and the build's front toward +z. */
function toScene(v: Vec3): Vec3 {
  return [v[0], -v[1], -v[2]];
}
