/**
 * Says while a design runs what the checker would say of it afterwards, with the line of the design, the step, and
 * what would work instead. It has no rules of its own: overlaps are found by the checker's code, and what only the
 * finished build can tell is taken from the checker's report (`settle`). How to use it: docs/designing.md.
 */
import { expected, jointTolerance, JOINT_TOLERANCE, samePlace, TOLERANCE } from '../checker/collision.ts';
import { Memory } from '../checker/memory.ts';
import { inverse, placedBounds, type Overlap } from '../checker/overlap.ts';
import { show, type Finding, type RuleName, type RuleReport } from '../checker/report.ts';
import { Scene, type Pair, type Piece } from '../checker/scene.ts';
import type { PlacedPart } from '../format/build.ts';
import type { Library } from '../ldraw/library.ts';
import { compose, type Transform } from '../transform.ts';
import { BRICKS, PLATES, TILES, type Kind } from './kinds.ts';
import type { Stock } from './stock.ts';

/** How a part was put on studs, and where another would be, in the same cells. */
export interface PutAt {
  readonly x: number;
  readonly z: number;
  /** In plates above the surface's zero, also when it was left to come down by itself. */
  readonly level: number;
  readonly turn: number;
  readonly on: Transform;
  /** On the ground, where a piece may lie on the table. */
  readonly ground: boolean;
  /** The cell of a course's first letter. */
  readonly drawing?: { readonly x: number; readonly z: number } | undefined;
  at(part: string, x: number, z: number, level: number, turn: number): Transform;
}

/** How a part was joined, and where it would be if turned or moved along. */
export interface JoinedAt {
  readonly turn: number;
  readonly slide: number;
  at(turn: number, slide: number): Transform;
}

export interface Placing extends Transform {
  readonly id: string;
  readonly part: string;
  readonly color: number;
  readonly step: string;
  /** False for a real piece asked for by its own number, which the stock looks after. */
  readonly counted: boolean;
  readonly put?: PutAt | undefined;
  readonly joined?: JoinedAt | undefined;
}

/** Something that is wrong with a piece, in words. */
export interface Trouble {
  readonly rule: RuleName;
  /** Of the design: "designs/robot.ts:27, from 148". */
  readonly line: string;
  readonly step: string;
  /** Paths, as `flattenBuild` gives them. */
  readonly pieces: readonly string[];
  readonly message: string;
}

export interface Settled {
  /** In the order in which the pieces were placed. */
  readonly troubles: readonly Trouble[];
  /** What else the checker found, about pieces that were placed `loosely`. */
  readonly passedOver: number;
  /** The findings of the checker that are in `troubles` or `passedOver`. */
  readonly told: ReadonlySet<Finding>;
}

interface Record extends Placing {
  readonly order: number;
  readonly path: string;
  readonly loosely: boolean;
  /** Taken when it was placed: its stack has the line. */
  readonly from: Error;
  readonly frame: Frame;
  readonly piece: Piece;
}

/** What shares one set of places: the build, or a sub-assembly that goes on at an angle. */
interface Frame {
  readonly scene: Scene;
  readonly records: Record[];
}

interface Seen {
  readonly rule: RuleName;
  readonly record: Record;
  readonly pieces: readonly string[];
  readonly loosely: boolean;
  /** Worked out when somebody asks: looking for places takes time. */
  tell(): string;
}

/** How far around a piece other places are tried, in studs and in plates. */
const REACH = 4;
const SHIFTS = shifts();
const KINDS: readonly (readonly Kind[])[] = [BRICKS, PLATES, TILES];

export class Live {
  readonly memory: Memory;
  readonly #library: Library;
  readonly #stock: Stock;
  /** Left out of the names of files. */
  readonly #folder: string;
  readonly #records = new Map<string, Record>();
  readonly #frames: Frame[];
  readonly #keys: string[] = [];
  readonly #seen: Seen[] = [];
  readonly #used = new Map<string, Record[]>();
  #loosely = 0;

  constructor(library: Library, stock: Stock, { memory = new Memory(), folder = '' }: { memory?: Memory; folder?: string } = {}) {
    this.#library = library;
    this.#stock = stock;
    this.memory = memory;
    this.#folder = folder;
    this.#frames = [this.#frame()];
  }

  /** What is wrong with what was placed so far, for certain: no piece that follows can mend it. */
  get troubles(): readonly Trouble[] {
    return this.#seen.filter((s) => !s.loosely).map((s) => this.#trouble(s));
  }

  /** While `make` runs, trouble is not told. The checker still finds it. */
  loosely(make: () => void): void {
    this.#loosely++;
    try {
      make();
    } finally {
      this.#loosely--;
    }
  }

  /** What follows is in a sub-assembly. `apart`: in a frame of its own. */
  open(key: string, apart: boolean): void {
    this.#keys.push(key);
    if (apart) this.#frames.push(this.#frame());
  }

  /** It is finished, and goes on at a place if it had a frame of its own. */
  close(at?: Transform): void {
    this.#keys.pop();
    if (!at) return;
    const inner = this.#frames.pop()!;
    const outer = this.#frames.at(-1)!;
    const first = outer.records.length;
    inner.scene.pieces.forEach((p, i) => {
      const { pairs } = outer.scene.add({ ...plain(p), ...compose(at, p) });
      outer.records.push(inner.records[i]!);
      this.#compare(outer, pairs.filter((pair) => pair.a.index < first));
    });
  }

  placed(p: Placing): void {
    // Told by `checkPieces`, for every part at once.
    if (!this.#library.hasPart(p.part)) return;
    const frame = this.#frames.at(-1)!;
    const path = [...this.#keys, p.id].join('/');
    const { piece, pairs } = frame.scene.add({ path, part: p.part, color: p.color, steps: [], position: p.position, rotation: p.rotation });
    const record: Record = { ...p, order: this.#records.size, path, loosely: this.#loosely > 0, from: trace(), frame, piece };
    this.#records.set(path, record);
    frame.records.push(record);
    this.#compare(frame, pairs);
    if (p.counted) this.#count(record);
  }

  /**
   * After the design has run, with what the checker says of the build. Its word is the last one: what it does not find
   * is dropped, and what only it can find, such as a piece that nothing ever joined, is added.
   */
  settle(reports: readonly RuleReport[]): Settled {
    const told = new Set<Finding>();
    const kept: Seen[] = this.#seen.filter((s) => !reports.some((r) => r.rule === s.rule && !r.findings.some((f) => sameMatter(s, f))));
    // The stock counts part ids as they are written, and the checker takes two names of a part for one.
    for (const s of this.#seen) if (s.rule === 'inventory' && !kept.includes(s) && this.#isShort(s.record)) kept.push(s);
    /** What hangs loose itself is nothing to join. */
    const adrift = new Set(reports.flatMap((r) => (r.rule === 'connection' ? r.findings.flatMap((f) => f.pieces) : [])));
    for (const { rule, findings } of reports) {
      if (rule !== 'collision' && rule !== 'connection' && rule !== 'inventory') continue;
      for (const f of findings) {
        const known = kept.some((s) => s.rule === rule && sameMatter(s, f));
        const records = f.pieces.map((path) => this.#records.get(path)).filter((r) => r !== undefined).sort((a, b) => a.order - b.order);
        if (records.length === 0) continue;
        told.add(f);
        if (known) continue;
        // Of two pieces the later one is in question; of a group that hangs loose, the first.
        const record = rule === 'collision' ? records.at(-1)! : records[0]!;
        kept.push({
          rule, record, pieces: f.pieces, loosely: records.some((r) => r.loosely),
          tell: () => f.message + (rule === 'connection' && f.verdict === 'fail' && records.length === 1 ? this.#joining(record, adrift) : ''),
        });
      }
    }
    kept.sort((a, b) => a.record.order - b.record.order);
    return { troubles: kept.filter((s) => !s.loosely).map((s) => this.#trouble(s)), passedOver: kept.filter((s) => s.loosely).length, told };
  }

  /** The line of the design that placed a piece. */
  lineOf(path: string): string | undefined {
    const record = this.#records.get(path);
    return record && this.#line(record.from);
  }

  /** The line of the design that an error came from, if it did. */
  lineOfError(error: Error): string | undefined {
    return designFrames(error, this.#folder).length > 0 ? this.#line(error) : undefined;
  }

  #frame(): Frame {
    return { scene: new Scene([], this.#library, this.memory), records: [] };
  }

  #trouble(s: Seen): Trouble {
    return { rule: s.rule, line: this.#line(s.record.from), step: s.record.step, pieces: s.pieces, message: s.tell() };
  }

  /** The checker's collision rule for the pairs of a new piece, but for what depends on pieces that are still to come. */
  #compare(frame: Frame, pairs: readonly Pair[]): void {
    for (const pair of pairs) {
      const { a, b, mates } = pair;
      let found = frame.scene.overlap(a, b, mates.length > 0 ? jointTolerance(mates[0]!.name) : TOLERANCE);
      // Two pieces that hold each other by their shapes may overlap more. Whether they do is known at the end.
      if (found && mates.length === 0) found = frame.scene.overlap(a, b, JOINT_TOLERANCE);
      if (!found || expected(pair, found)) continue;
      const overlap = found;
      const [first, record] = [frame.records[a.index]!, frame.records[b.index]!];
      this.#seen.push({
        rule: 'collision', record, pieces: [a.path, b.path], loosely: first.loosely || record.loosely,
        tell: () => this.#overlapping(pair, overlap, first, record),
      });
    }
  }

  #overlapping(pair: Pair, found: Overlap, first: Record, record: Record): string {
    const other = `${this.#name(first)}, from ${this.#line(first.from)}`;
    if (samePlace(pair.a, pair.b)) return `${this.#name(record)} is in the same place as ${other}. Leave one of them out.`;
    const where = record.frame === first.frame && record.put ? `, at ${cells(record.put, placedBounds(found.min, found.max, pair.a))}` : '';
    if (found.doubtful) return `${this.#name(record)} may overlap ${other}${where}: the drawing of one of them has faces missing there.`;
    // Only what was there when it was placed: what came later stands on it.
    const there = record.frame.scene.pieces.slice(0, record.piece.index);
    const instead = record.frame === first.frame ? this.#instead(record, there) + this.#smaller(record, there) : '';
    return `${this.#name(record)} overlaps ${other}, by ${show(found.thickness)} LDU${where}.${instead}`;
  }

  /** Places close by where a piece runs into nothing, and is joined unless it lay on the table. */
  #instead(record: Record, others: readonly Piece[]): string {
    const { put, joined, frame } = record;
    if (put) {
      const good = this.#places(record, others, (joins, level) => joins !== undefined || (put.ground && put.level === 0 && level === 0));
      return good.length > 0 ? ` It fits at ${good.join(', or at ')}.` : ` It fits nowhere within ${REACH} studs.`;
    }
    const good: string[] = [];
    const fits = (at: Transform): { free: boolean; joins?: Piece } => frame.scene.wouldFit({ ...plain(record.piece), ...at }, TOLERANCE, others);
    if (joined) {
      const ways = [
        ...[90, -90, 180, 45, -45, 22.5, -22.5].map((by) => ({ words: `turn: ${show(joined.turn + by)}`, at: () => joined.at(joined.turn + by, joined.slide) })),
        ...[4, -4, 8, -8, 12, -12, 20, -20].map((by) => ({ words: `slide: ${show(joined.slide + by)}`, at: () => joined.at(joined.turn, joined.slide + by) })),
      ];
      for (const { words, at } of ways) {
        const { free, joins } = fits(at());
        if (free && joins) good.push(words);
        if (good.length === 2) break;
      }
      return good.length > 0 ? ` It fits with ${good.join(', or with ')}.` : '';
    }
    return '';
  }

  /** Places close by where a loose piece would be joined to the rest. */
  #joining(record: Record, adrift: ReadonlySet<string>): string {
    if (!record.put) return '';
    const others = record.frame.scene.pieces.filter((p) => p.index !== record.piece.index);
    const good = this.#places(record, others, (joins) => joins !== undefined && !adrift.has(joins.path));
    return good.length > 0 ? ` It would be joined at ${good.join(', or at ')}.` : '';
  }

  /** The two closest, as a design writes them. */
  #places({ put, part, piece, frame }: Record, others: readonly Piece[], good: (joins: Piece | undefined, level: number) => boolean): string[] {
    const out: string[] = [];
    if (!put) return out;
    for (const [dx, dz, up] of SHIFTS) {
      const [x, z, level] = [put.x + dx, put.z + dz, put.level + up];
      if (put.ground && level < 0) continue;
      const { free, joins } = frame.scene.wouldFit({ ...plain(piece), ...put.at(part, x, z, level, put.turn) }, TOLERANCE, others);
      if (!free || !good(joins, up)) continue;
      out.push(cell(x, z, level));
      if (out.length === 2) break;
    }
    return out;
  }

  /** The largest smaller part of the same kind that fits within the same cells. */
  #smaller(record: Record, others: readonly Piece[]): string {
    const { put, part, color, frame } = record;
    const family = KINDS.find((f) => f.some((k) => k.part === part));
    if (!put || !family) return '';
    const own = family.find((k) => k.part === part)!;
    const [w, d] = put.turn % 2 === 0 ? [own.long, own.deep] : [own.deep, own.long];
    const smaller = family.filter((k) => k.long * k.deep < own.long * own.deep).sort((a, b) => b.long * b.deep - a.long * a.deep);
    for (const kind of smaller) {
      const left = this.#left(kind.part, color);
      if (left < 1) continue;
      for (const turn of kind.long === kind.deep ? [0] : [0, 1]) {
        const [kw, kd] = turn === 0 ? [kind.long, kind.deep] : [kind.deep, kind.long];
        for (let x = 0; x <= w - kw; x++) for (let z = 0; z <= d - kd; z++) {
          const at = put.at(kind.part, put.x + x, put.z + z, put.level, turn);
          const { free, joins } = frame.scene.wouldFit({ ...plain(record.piece), part: kind.part, ...at }, TOLERANCE, others);
          if (free && (joins || (put.ground && put.level === 0))) {
            return ` Or a ${kind.part} at ${cell(put.x + x, put.z + z, put.level)}${turn === 0 ? '' : ', turn: 1'} (${left} left).`;
          }
        }
      }
    }
    return '';
  }

  #count(record: Record): void {
    const key = `${record.part} ${record.color}`;
    let users = this.#used.get(key);
    if (!users) this.#used.set(key, (users = []));
    users.push(record);
    if (users.length !== Math.max(this.#stock.had(record.part, record.color), 0) + 1) return;
    const all = users;
    this.#seen.push({
      rule: 'inventory', record, loosely: record.loosely,
      get pieces() { return all.map((r) => r.path); },
      tell: () => this.#short(record, all),
    });
  }

  #isShort({ part, color }: Record): boolean {
    return (this.#used.get(`${part} ${color}`)?.length ?? 0) > this.#stock.had(part, color);
  }

  /** In the boxes and not placed. */
  #left(part: string, color: number): number {
    return this.#stock.had(part, color) - (this.#used.get(`${part} ${color}`)?.length ?? 0);
  }

  #short({ part, color }: Record, users: readonly Record[]): string {
    const had = this.#stock.had(part, color);
    const lines = this.#stock.lines().map((l) => ({ ...l, left: this.#left(l.part, l.color) })).filter((l) => l.left > 0);
    const others = lines.filter((l) => l.part === part && l.color !== color).sort((a, b) => b.left - a.left);
    const family = KINDS.find((f) => f.some((k) => k.part === part));
    const own = family?.find((k) => k.part === part);
    const pieces = !own ? [] : family!.filter((k) => k.part !== part && k.deep <= own.deep && k.long <= own.long).map((k) => k.part);
    const alike = lines.filter((l) => l.color === color && l.part !== part && (pieces.includes(l.part) || this.#size(l.part) === this.#size(part)));
    const kinds = alike.sort((a, b) => pieces.indexOf(a.part) - pieces.indexOf(b.part)).slice(0, 4);
    const instead = [
      ...(kinds.length > 0 ? [`left in ${this.#color(color)}: ${kinds.map((l) => `${l.left} of ${l.part}`).join(', ')}`] : []),
      ...(others.length > 0 ? [`left of ${part}: ${others.slice(0, 4).map((l) => `${l.left} in ${this.#color(l.color)}`).join(', ')}`] : []),
    ].join('; ');
    const wanted = `the boxes have ${had === 0 ? 'no' : `only ${had} of`} ${part} (${this.#library.info(part).name.replace(/\s+/g, ' ')}) in ${this.#color(color)}, and the design uses ${users.length}`;
    return `${wanted[0]!.toUpperCase()}${wanted.slice(1)}. ${instead === '' ? 'Nothing like it is left.' : `${instead[0]!.toUpperCase()}${instead.slice(1)}.`}`;
  }

  /** The kind of part and its size in studs, such as "Brick 2 x 4". */
  #size(part: string): string {
    const name = this.#library.info(part).name.replace(/\s+/g, ' ');
    const size = /\d+(?:\.\d+)? x \d+(?:\.\d+)?(?: x \d+(?:\.\d+)?)?/.exec(name);
    return size ? `${name.split(' ')[0]} ${size[0]}` : name;
  }

  /** Names both by code and by word: a design writes the code. */
  #color(code: number): string {
    return `color ${code} (${this.#library.colors.get(code)?.name ?? 'unknown'})`;
  }

  #name({ path, part, color, put }: Record): string {
    return `"${path}" (${part} in ${color}${put ? ` at ${cell(put.x, put.z, put.level)}` : ''})`;
  }

  #line(from: Error): string {
    const lines = designFrames(from, this.#folder);
    const [first, ...callers] = lines;
    if (!first) return 'an unknown line';
    // The helper's line says what, and the lines that called it say which.
    const more = callers.slice(0, 3).map((c) => (c.file === first.file ? String(c.line) : `${c.file}:${c.line}`));
    return `${first.file}:${first.line}${more.length > 0 ? `, from ${more.join(', from ')}` : ''}`;
  }
}

/** Whether something seen while placing is what a finding of the checker is about. */
function sameMatter(s: Seen, f: Finding): boolean {
  if (s.rule === 'collision') return s.pieces.every((p) => f.pieces.includes(p));
  return f.pieces.includes(s.record.path);
}

const plain = ({ path, part, color, steps, position, rotation }: PlacedPart): PlacedPart => ({ path, part, color, steps, position, rotation });

const cell = (x: number, z: number, level: number): string => `x ${show(x)}, z ${show(z)}, level ${show(level)}`;

/** Which cells of a surface a box of the build covers. */
function cells({ on, drawing }: PutAt, box: { min: Transform['position']; max: Transform['position'] }): string {
  const { min, max } = placedBounds(box.min, box.max, inverse(on));
  const range = (k: 0 | 2, less: number): string => {
    // Overlaps end a little inside of the cell they fill, and curves reach a little out of theirs.
    const from = Math.floor((min[k] + 1) / 20) - less;
    const to = Math.max(from, Math.ceil((max[k] - 1) / 20) - 1 - less);
    return from === to ? String(from) : `${from} to ${to}`;
  };
  if (!drawing) return `x ${range(0, 0)}, z ${range(2, 0)}`;
  return `row ${range(2, drawing.z - 1)}, letter ${range(0, drawing.x - 1)} of the drawing`;
}

/** The closest first: a plate up or down is less than a stud. */
function shifts(): readonly (readonly [x: number, z: number, level: number])[] {
  const all: [number, number, number][] = [];
  for (let x = -REACH; x <= REACH; x++) for (let z = -REACH; z <= REACH; z++) for (let level = -3; level <= 3; level++) {
    if (x !== 0 || z !== 0 || level !== 0) all.push([x, z, level]);
  }
  const far = ([x, z, level]: readonly [number, number, number]): number => Math.hypot(x, z) + Math.abs(level) * 0.4;
  return all.sort((a, b) => far(a) - far(b));
}

/** An error with a stack deep enough for helpers in helpers. It is written out only when somebody reads it. */
function trace(): Error {
  const engine = Error as { stackTraceLimit?: number };
  const usual = engine.stackTraceLimit;
  engine.stackTraceLimit = 40;
  const error = new Error();
  if (usual !== undefined) engine.stackTraceLimit = usual;
  return error;
}

const HERE = place(import.meta.url).replace(/design\/live\.ts.*$/, '');

/** Lines of a stack that are in the design and not in this project's own code, from the innermost out. */
function designFrames(error: Error, folder: string): { file: string; line: number }[] {
  const out: { file: string; line: number }[] = [];
  for (const row of (error.stack ?? '').split('\n')) {
    const found = /(?:\(|at (?:async )?)((?:file:\/\/|\/|[A-Za-z]:)[^()]*?):(\d+):\d+\)?$/.exec(row.trim());
    if (!found) continue;
    const file = place(found[1]!);
    // Past the design: what started it.
    if (file === `${HERE}design/design.ts` || file.includes('/node_modules/')) break;
    if (file.startsWith(HERE)) continue;
    const short = folder !== '' && file.startsWith(`${folder}/`) ? file.slice(folder.length + 1) : file;
    out.push({ file: short, line: Number(found[2]) });
  }
  return out;
}

function place(url: string): string {
  return decodeURIComponent(url.replace(/^file:\/\//, '').replace(/\?.*$/, ''));
}
