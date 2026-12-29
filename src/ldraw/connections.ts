/**
 * Where and how a part connects, read from the LDCad shadow library.
 * How the rules below were chosen, and what they leave out: docs/connections.md.
 * The metas are described at https://www.melkert.net/LDCad/tech/meta
 */
import {
  add,
  applyTransform,
  column,
  determinant,
  dot,
  IDENTITY,
  length,
  multiply,
  scale,
  turn,
  type Mat3,
  type Transform,
  type Vec3,
} from '../transform.ts';
import { normalizeName, type LDrawFile } from './file.ts';
import type { OwnConnections } from './own-connections.ts';

export type Gender = 'male' | 'female';

interface ConnectionBase {
  /** Where the shape starts, in the part's frame, LDU. For `generic` it is the shape's middle. */
  readonly position: Vec3;
  /** Unit vector along which the shape runs from `position`. A stud's points out of the brick. */
  readonly axis: Vec3;
  /** Full orientation; `axis` is where it takes (0, -1, 0). Matters for shapes that are not round. */
  readonly rotation: Mat3;
  /** When set, it only connects to a shape of the same group. */
  readonly group?: string;
  /** The file it is declared for, such as "stud.dat". */
  readonly source: string;
}

export interface Section {
  readonly shape: 'round' | 'axle' | 'square';
  readonly radius: number;
  readonly length: number;
  /** A springy part, such as a pin's lip: it gives way while sliding in. */
  readonly flexible: boolean;
}

/** A peg (male) or a hole (female): studs, tubes, pins, axles, bars. */
export interface CylinderConnection extends ConnectionBase {
  readonly kind: 'cylinder';
  readonly gender: Gender;
  /** From `position` along `axis`. */
  readonly sections: readonly Section[];
  /** Closed ends: nothing passes through them. */
  readonly closed: { readonly start: boolean; readonly end: boolean };
  /** The other half can slide along it, instead of sitting in one place. */
  readonly slides: boolean;
}

/** Grips a round peg of the same radius from the side. */
export interface ClipConnection extends ConnectionBase {
  readonly kind: 'clip';
  readonly radius: number;
  readonly length: number;
  readonly slides: boolean;
}

/** Interlocking hinge fingers. They turn around `axis`. */
export interface FingersConnection extends ConnectionBase {
  readonly kind: 'fingers';
  /** Along `axis`, alternately finger (male) and gap (female). */
  readonly fingers: readonly { readonly gender: Gender; readonly width: number }[];
  readonly radius: number;
}

export type Bounding =
  | { readonly shape: 'point' }
  | { readonly shape: 'box'; readonly halfSize: Vec3 }
  | { readonly shape: 'cylinder'; readonly radius: number; readonly length: number }
  | { readonly shape: 'sphere'; readonly radius: number };

/** Anything else that has a counterpart: ball joints, window glass, train couplings. */
export interface GenericConnection extends ConnectionBase {
  readonly kind: 'generic';
  readonly gender: Gender;
  readonly bounding: Bounding;
  /** The bounding shapes must have the same size, as for ball joints. */
  readonly matchSize: boolean;
  /** Turns freely in every direction, as a ball joint does. */
  readonly free: boolean;
}

export type Connection = CylinderConnection | ClipConnection | FingersConnection | GenericConnection;

/** A connection as its file declares it, before the files that use it have placed it. */
interface Declared extends Transform {
  readonly id?: string;
  readonly group?: string;
  readonly source: string;
  readonly centered: boolean;
  readonly scaling: 'none' | 'yonly' | 'ronly' | 'yandr';
  readonly mirrorable: boolean;
  readonly body:
    | Pick<CylinderConnection, 'kind' | 'gender' | 'sections' | 'closed' | 'slides'>
    | Pick<ClipConnection, 'kind' | 'radius' | 'length' | 'slides'>
    | Pick<FingersConnection, 'kind' | 'fingers' | 'radius'>
    | Pick<GenericConnection, 'kind' | 'gender' | 'bounding' | 'matchSize' | 'free'>;
}

export interface ConnectionSource {
  /** An official file. */
  load(name: string): LDrawFile;
  /** The text of the shadow file of the same name, if there is one. */
  shadow(name: string): string | undefined;
  /** What we add to that file, or take away from it. */
  own?(name: string): OwnConnections | undefined;
}

/** Reads connections, remembering every file it has seen: most parts share the same few. */
export class ConnectionReader {
  readonly #source: ConnectionSource;
  readonly #seen = new Map<string, readonly Declared[]>();

  constructor(source: ConnectionSource) {
    this.#source = source;
  }

  read(name: string): Connection[] {
    return withoutRepeats(this.#collect(name, []).map(finish));
  }

  /** What the file inherits from the files it uses, then its shadow, which may clear some of that, then our own data. */
  #collect(name: string, trail: readonly string[]): readonly Declared[] {
    const known = this.#seen.get(name);
    if (known) return known;
    if (trail.includes(name)) throw new Error(`LDraw file includes itself: ${[...trail, name].join(' > ')}`);
    const inherited: Declared[] = [];
    for (const line of this.#source.load(name).lines) {
      if (line.kind !== 'ref') continue;
      for (const c of this.#collect(line.file, [...trail, name])) {
        const placed = place(c, line);
        if (placed) inherited.push(placed);
      }
    }
    const all = this.#applyOwn(name, this.#applyShadow(name, inherited, []));
    this.#seen.set(name, all);
    return all;
  }

  #applyShadow(name: string, inherited: readonly Declared[], trail: readonly string[]): readonly Declared[] {
    if (trail.includes(name)) throw new Error(`Shadow file includes itself: ${[...trail, name].join(' > ')}`);
    return this.#applyLines(this.#source.shadow(name) ?? '', name, inherited, trail);
  }

  #applyOwn(name: string, described: readonly Declared[]): readonly Declared[] {
    const own = this.#source.own?.(name);
    if (!own) return described;
    let out = described;
    for (const at of own.drop ?? []) {
      const rest = out.filter((c) => length(add(c.position, scale(at, -1))) > NEAR);
      // The shadow library may have been corrected since.
      if (rest.length === out.length) throw new Error(`Nothing to drop at ${at.join(' ')} in ${name}`);
      out = rest;
    }
    return this.#applyLines(own.add ?? '', name, out, []);
  }

  #applyLines(text: string, name: string, described: readonly Declared[], trail: readonly string[]): readonly Declared[] {
    let out = [...described];
    for (const { meta, props } of parseShadow(text)) {
      const id = props.get('id');
      if (meta === 'SNAP_CLEAR') {
        out = id === undefined ? [] : out.filter((c) => c.id !== id);
      } else if (meta === 'SNAP_INCL') {
        // Only the other shadow file's own lines, not what its part inherits.
        const ref = normalizeName(need(props, 'ref', name));
        const included = this.#applyShadow(ref, [], [...trail, name]);
        const by = list(props.get('scale') ?? '1 1 1') as unknown as Vec3;
        const base = readTransform(props);
        const rotation = multiply(base.rotation, [by[0], 0, 0, 0, by[1], 0, 0, 0, by[2]]);
        for (const at of grid(props, base)) {
          for (const c of included) {
            const placed = place(id === undefined ? c : { ...c, id }, { position: at.position, rotation });
            if (placed) out.push(placed);
          }
        }
      } else {
        const declared = declare(meta, props, name);
        const { position, rotation } = readTransform(props);
        for (const at of grid(props, { position, rotation: toRotation(rotation) })) out.push({ ...declared, ...at });
      }
    }
    return out;
  }
}

type Props = ReadonlyMap<string, string>;
const SNAP_METAS = ['SNAP_CLEAR', 'SNAP_INCL', 'SNAP_CYL', 'SNAP_CLP', 'SNAP_FGR', 'SNAP_GEN', 'SNAP_SPH'];

/** The snapping lines of a shadow file. MIRROR_INFO and HINTS help LDCad's editor and say nothing about connections. */
export function parseShadow(text: string): { meta: string; props: Props }[] {
  const out: { meta: string; props: Props }[] = [];
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*0\s+!LDCAD\s+(SNAP_\w+)(.*)$/.exec(line);
    if (!match) continue;
    const meta = match[1]!;
    if (!SNAP_METAS.includes(meta)) throw new Error(`Unknown shadow meta: ${line}`);
    const props = new Map<string, string>();
    for (const [, key, value] of match[2]!.matchAll(/\[\s*(\w+)\s*=([^\]]*)\]/g)) {
      props.set(key!.toLowerCase(), value!.trim());
    }
    out.push({ meta, props });
  }
  return out;
}

function declare(meta: string, props: Props, source: string): Omit<Declared, 'position' | 'rotation'> {
  const id = props.get('id');
  const group = props.get('group');
  return {
    ...(id !== undefined && { id }),
    ...(group !== undefined && { group }),
    source,
    // Fingers are centered unless told not to: only then do they lie within their parts.
    centered: meta === 'SNAP_FGR' ? props.get('center') !== 'false' : props.get('center') === 'true',
    scaling: (props.get('scale')?.toLowerCase() ?? 'none') as Declared['scaling'],
    // Round shapes, clips and fingers look the same in a mirror held along their axis, so they
    // survive mirroring unless told not to. Generic shapes only when round or told so.
    mirrorable: props.has('mirror')
      ? props.get('mirror') !== 'none'
      : meta !== 'SNAP_GEN' || (props.get('bounding') ?? '').startsWith('sph'),
    body: readBody(meta, props, source),
  };
}

function readBody(meta: string, props: Props, source: string): Declared['body'] {
  const gender: Gender = (props.get('gender') ?? 'M').toUpperCase() === 'F' ? 'female' : 'male';
  const slides = props.get('slide') === 'true';
  switch (meta) {
    case 'SNAP_CYL': {
      const caps = props.get('caps') ?? 'one';
      return {
        kind: 'cylinder',
        gender,
        sections: readSections(need(props, 'secs', source), source),
        closed: {
          start: caps === 'two' || caps === 'A' || (caps === 'one' && gender === 'male'),
          end: caps === 'two' || caps === 'B' || (caps === 'one' && gender === 'female'),
        },
        slides,
      };
    }
    case 'SNAP_CLP':
      return { kind: 'clip', radius: Number(props.get('radius') ?? 4), length: Number(props.get('length') ?? 8), slides };
    case 'SNAP_FGR': {
      const first: Gender = (props.get('genderofs') ?? 'M').toUpperCase() === 'F' ? 'female' : 'male';
      const second: Gender = first === 'male' ? 'female' : 'male';
      return {
        kind: 'fingers',
        fingers: list(need(props, 'seq', source)).map((width, i) => ({ gender: i % 2 === 0 ? first : second, width })),
        radius: Number(props.get('radius') ?? 0),
      };
    }
    default:
      return {
        kind: 'generic',
        gender,
        bounding:
          meta === 'SNAP_SPH'
            ? { shape: 'sphere', radius: Number(need(props, 'radius', source)) }
            : readBounding(props.get('bounding') ?? 'pnt', source),
        matchSize: props.get('match') === 'size',
        free: meta === 'SNAP_SPH' || props.get('placement') === 'free',
      };
  }
}

const SECTION_SHAPES: Record<string, Section['shape']> = { R: 'round', A: 'axle', S: 'square' };

function readSections(text: string, source: string): Section[] {
  const words = text.split(/\s+/);
  const blocks: { code: string; radius: number; length: number }[] = [];
  for (let i = 0; i + 2 < words.length; i += 3) {
    blocks.push({ code: words[i]!, radius: Number(words[i + 1]), length: Number(words[i + 2]) });
  }
  return blocks.map(({ code, radius, length }, i) => {
    // "_L" is a springy extension of the block before it, "L_" of the block after it.
    const owner = code === '_L' ? blocks[i - 1]?.code : code === 'L_' ? blocks[i + 1]?.code : code;
    const shape = SECTION_SHAPES[owner ?? ''];
    if (!shape || Number.isNaN(radius) || Number.isNaN(length)) throw new Error(`Bad secs "${text}" in ${source}`);
    return { shape, radius, length, flexible: owner !== code };
  });
}

function readBounding(text: string, source: string): Bounding {
  const [shape, ...words] = text.split(/\s+/);
  const [a = 0, b = 0, c = 0] = words.map(Number);
  switch (shape) {
    case 'pnt':
      return { shape: 'point' };
    case 'box':
      return { shape: 'box', halfSize: [a, b, c] };
    case 'cube':
      return { shape: 'box', halfSize: [a, a, a] };
    case 'cyl':
      return { shape: 'cylinder', radius: a, length: b };
    case 'sph':
      return { shape: 'sphere', radius: a };
    default:
      throw new Error(`Bad bounding "${text}" in ${source}`);
  }
}

function readTransform(props: Props): Transform {
  return {
    position: list(props.get('pos') ?? '0 0 0') as unknown as Vec3,
    rotation: props.has('ori') ? (list(props.get('ori')!) as unknown as Mat3) : IDENTITY,
  };
}

/**
 * The placements a "grid" stands for, in the shape's own frame. Two forms exist: counts along x and
 * z then the two steps, and, though LDCad's page does not mention it, counts along x, y and z then
 * three steps. A "C" before a count centers that direction on the position.
 */
function grid(props: Props, base: Transform): Transform[] {
  const text = props.get('grid');
  if (text === undefined) return [base];
  // Glue each "C" to its count, so that every word is a number: "C 2 1 20 0" is C2 1 20 0.
  const words = text.replace(/C\s+/g, 'C').split(/\s+/);
  const directions = words.length / 2;
  if (directions !== 2 && directions !== 3) throw new Error(`Bad grid in shadow line: "${text}"`);
  const counts = words.slice(0, directions).map((w) => ({ centered: w.startsWith('C'), n: Number(w.replace('C', '')) }));
  const steps = list(words.slice(directions).join(' '));

  const offsets = counts.map(({ n, centered }, axis) =>
    Array.from({ length: n }, (_, i) => (i - (centered ? (n - 1) / 2 : 0)) * steps[axis]!),
  );
  const [xs, ys, zs] = offsets.length === 3 ? offsets : [offsets[0], [0], offsets[1]];
  return xs!.flatMap((x) =>
    ys!.flatMap((y) =>
      zs!.map((z) => ({ position: add(base.position, turn(base.rotation, [x, y, z])), rotation: base.rotation })),
    ),
  );
}

/** A few shadow lines have a mirrored or roughly typed "ori". Keeps the axis and makes the rest fit it. */
function toRotation(m: Mat3): Mat3 {
  const unit = (v: Vec3): Vec3 => scale(v, 1 / length(v));
  const y = unit(column(m, 1));
  const z = unit(add(column(m, 2), scale(y, -dot(column(m, 2), y))));
  const x: Vec3 = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]];
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}

const SAME = 1e-3;
const NEAR = 0.1;

/**
 * Carries a connection into the file that uses its file. Undefined when the use distorts it: files
 * stretch a stud or a peg to draw some other shape, and that shape no longer connects.
 */
function place(c: Declared, by: Transform): Declared | undefined {
  const m = multiply(by.rotation, c.rotation);
  let [x, y, z] = [column(m, 0), column(m, 1), column(m, 2)];
  const [sx, sy, sz] = [length(x), length(y), length(z)];
  if (sx < SAME || sy < SAME || sz < SAME) return undefined;
  [x, y, z] = [scale(x, 1 / sx), scale(y, 1 / sy), scale(z, 1 / sz)];
  if (Math.abs(dot(x, y)) > SAME || Math.abs(dot(y, z)) > SAME || Math.abs(dot(x, z)) > SAME) return undefined;

  const alongAxis = Math.abs(sy - 1) > SAME;
  const across = Math.abs(sx - 1) > SAME || Math.abs(sz - 1) > SAME;
  if (alongAxis && c.scaling !== 'yonly' && c.scaling !== 'yandr') return undefined;
  if (across && ((c.scaling !== 'ronly' && c.scaling !== 'yandr') || Math.abs(sx - sz) > SAME)) return undefined;

  if (determinant(m) < 0) {
    if (!c.mirrorable) return undefined;
    // Turning x back gives a true rotation, and the same shape: all of them are symmetric in x.
    x = scale(x, -1);
  }
  return {
    ...c,
    position: applyTransform(by, c.position),
    rotation: [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]],
    body: alongAxis || across ? resize(c.body, sy, sx) : c.body,
  };
}

function resize(body: Declared['body'], along: number, across: number): Declared['body'] {
  if (body.kind === 'cylinder') {
    return {
      ...body,
      sections: body.sections.map((s) => ({ ...s, length: s.length * along, radius: s.radius * across })),
    };
  }
  if (body.kind === 'clip') return { ...body, length: body.length * along, radius: body.radius * across };
  if (body.kind === 'fingers') {
    return {
      ...body,
      fingers: body.fingers.map((f) => ({ ...f, width: f.width * along })),
      radius: body.radius * across,
    };
  }
  return body;
}

/** Length along the axis. */
export function connectionLength(c: Declared['body']): number {
  if (c.kind === 'cylinder') return c.sections.reduce((sum, s) => sum + s.length, 0);
  if (c.kind === 'clip') return c.length;
  if (c.kind === 'fingers') return c.fingers.reduce((sum, f) => sum + f.width, 0);
  return 0;
}

function finish(c: Declared): Connection {
  const axis = turn(c.rotation, [0, -1, 0]);
  return {
    ...c.body,
    position: c.centered ? add(c.position, scale(axis, -connectionLength(c.body) / 2)) : c.position,
    axis,
    rotation: c.rotation,
    ...(c.group !== undefined && { group: c.group }),
    source: c.source,
  };
}

/** Some shapes are described twice, by a part and by a file it uses, since LDraw moved them. */
function withoutRepeats(connections: readonly Connection[]): Connection[] {
  const seen = new Set<string>();
  return connections.filter(({ position, axis, rotation: _, source: __, ...shape }) => {
    // Adding 0 turns -0 into 0.
    const place = [...position, ...axis].map((v) => Math.round(v * 100) / 100 + 0);
    const key = JSON.stringify([shape, place]);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function need(props: Props, key: string, source: string): string {
  const value = props.get(key);
  if (value === undefined) throw new Error(`Shadow line without [${key}] in ${source}`);
  return value;
}

function list(text: string): number[] {
  const out = text.split(/\s+/).map((word) => (word === '' ? NaN : Number(word)));
  if (out.some(Number.isNaN)) throw new Error(`Bad numbers in shadow line: "${text}"`);
  return out;
}
