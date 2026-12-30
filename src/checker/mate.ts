/** Which described connection points of two parts join. The data and its gaps: docs/connections.md. */
import {
  connectionLength,
  type Bounding,
  type ClipConnection,
  type Connection,
  type CylinderConnection,
  type FingersConnection,
  type GenericConnection,
  type Section,
} from '../ldraw/connections.ts';
import { add, applyTransform, column, dot, length, multiply, scale, turn, type Transform, type Vec3 } from '../transform.ts';

/** How far apart two axes, or two seats, may be and still count as together, LDU. */
export const SEAT = 0.5;
/** The same for a pin with a base, such as a wheel's: it turns, so it is given some play. */
export const PIN_SEAT = 2;
/** How far two radii may differ and still grip, LDU. */
export const GRIP = 0.3;
/** Axes within this many degrees of each other count as parallel. */
export const PARALLEL_DEGREES = 1.5;
const PARALLEL = Math.cos((PARALLEL_DEGREES * Math.PI) / 180);
/** The least length, LDU, over which a peg must sit in its hole or clip. */
export const ENGAGED = 1;

export interface Mate {
  /** In words: "stud in hole". */
  readonly name: string;
  /** Index of the connection in each part's own list. */
  readonly a: number;
  readonly b: number;
  /** Middle of the joined stretch, and the direction it runs in, in the build's frame. */
  readonly at: Vec3;
  readonly axis: Vec3;
  /** Of the joined stretch, LDU. */
  readonly length: number;
  readonly radius: number;
}

/** The direction in which a clip is open, where the bar goes in: in the data, against its own z. */
export function clipMouth({ rotation }: ClipConnection): Vec3 {
  return scale(column(rotation, 2), -1);
}

/** Carries a connection from the part's frame to the build's. */
export function placeConnection(c: Connection, t: Transform): Connection {
  return {
    ...c,
    position: applyTransform(t, c.position),
    axis: turn(t.rotation, c.axis),
    rotation: multiply(t.rotation, c.rotation),
  };
}

type Joined = Omit<Mate, 'a' | 'b'>;

/** How two placed connections join, or undefined when they do not. */
export function join(a: Connection, b: Connection): Joined | undefined {
  if (a.group !== b.group) return undefined;
  if (a.kind === 'cylinder' && b.kind === 'cylinder') {
    if (a.gender === b.gender) return undefined;
    return a.gender === 'male' ? pegInHole(a, b) : pegInHole(b, a);
  }
  if (a.kind === 'clip' && b.kind === 'cylinder') return clipOnPeg(a, b);
  if (a.kind === 'cylinder' && b.kind === 'clip') return clipOnPeg(b, a);
  if (a.kind === 'fingers' && b.kind === 'fingers') return hinge(a, b);
  if (a.kind === 'generic' && b.kind === 'generic') return counterparts(a, b);
  return undefined;
}

/** A stretch along the first shape's axis. */
interface Stretch {
  readonly from: number;
  readonly to: number;
}

/** Where `other` lies along `c`'s axis: its start, and +1 or -1 for its direction. Undefined when not on one line. */
function along(c: Connection, other: Connection): { start: number; sign: 1 | -1 } | undefined {
  const cos = dot(c.axis, other.axis);
  if (Math.abs(cos) < PARALLEL) return undefined;
  const sign = cos > 0 ? 1 : -1;
  const r = add(other.position, scale(c.position, -1));
  const start = dot(r, c.axis);
  // Measured in the middle of the other shape, so a slight angle does not add up over its length.
  const half = connectionLength(other) / 2;
  const middle = add(r, scale(other.axis, half));
  const off = add(middle, scale(c.axis, -dot(middle, c.axis)));
  return length(off) <= SEAT ? { start, sign } : undefined;
}

function* sections(c: CylinderConnection, start = 0, sign: 1 | -1 = 1): Generator<Section & Stretch> {
  let s = start;
  for (const section of c.sections) {
    const next = s + sign * section.length;
    yield { ...section, from: Math.min(s, next), to: Math.max(s, next) };
    s = next;
  }
}

function shared(a: Stretch, b: Stretch): Stretch {
  return { from: Math.max(a.from, b.from), to: Math.min(a.to, b.to) };
}

function pegInHole(peg: CylinderConnection, hole: CylinderConnection): Joined | undefined {
  const line = along(peg, hole);
  if (!line) return undefined;
  const base = seat(peg);
  if (base !== undefined && !hole.slides && !mouths(hole, line).some((m) => Math.abs(m - base) <= (hasStud(peg) ? SEAT : PIN_SEAT))) {
    return undefined;
  }

  let held = 0;
  let [from, to] = [Infinity, -Infinity];
  let gripping: (Section & Stretch) | undefined;
  for (const p of sections(peg)) {
    for (const h of sections(hole, line.start, line.sign)) {
      const both = shared(p, h);
      const size = both.to - both.from;
      if (size <= 0) continue;
      if (p.radius > h.radius + GRIP) {
        if (size > SEAT && !p.flexible && !h.flexible) return undefined;
        continue;
      }
      if (h.radius - p.radius > GRIP || !profilesFit(p, h, peg, hole)) continue;
      held += size;
      from = Math.min(from, both.from);
      to = Math.max(to, both.to);
      gripping ??= p;
    }
  }
  if (!gripping || held < ENGAGED) return undefined;
  return stretch(pegName(peg, gripping), peg, from, to, gripping.radius);
}

/**
 * Where along the peg the other part comes to rest, or undefined for a pin or bar that may stop
 * anywhere. A stud rests at its base, also when it is drawn as the end of a longer peg, as on a
 * round 1 x 1 plate, whose rim a clip can grip.
 */
function seat(peg: CylinderConnection): number | undefined {
  if (peg.closed.start && !peg.slides) return 0;
  const last = peg.sections.at(-1)!;
  const before = peg.sections.at(-2);
  if (!before || before.radius <= last.radius + GRIP || !isStud(last)) return undefined;
  return connectionLength(peg) - last.length;
}

/** A stud, alone or at the end of a longer peg. */
export function hasStud(c: Connection): boolean {
  return c.kind === 'cylinder' && c.gender === 'male' && seat(c) !== undefined && isStud(c.sections.at(-1)!);
}

function isStud(s: Section): boolean {
  return !s.flexible && s.shape === 'round' && Math.abs(s.radius - 6) <= GRIP && s.length >= 3 && s.length <= 5;
}

/** Where the open ends of the hole are along the peg's axis, 0 being the peg's base. */
function mouths(hole: CylinderConnection, { start, sign }: { start: number; sign: 1 | -1 }): number[] {
  const end = start + sign * connectionLength(hole);
  return [...(hole.closed.start ? [] : [start]), ...(hole.closed.end ? [] : [end])];
}

function profilesFit(p: Section, h: Section, peg: Connection, hole: Connection): boolean {
  if (h.shape === 'round') return p.shape !== 'square';
  if (p.shape === 'round') return h.shape === 'square';
  if (p.shape === 'square' && h.shape === 'axle') return false;
  // Both have corners: they fit at every quarter turn.
  const x = turn(peg.rotation, [1, 0, 0]);
  const cos = Math.abs(dot(x, turn(hole.rotation, [1, 0, 0])));
  return cos >= PARALLEL || cos <= Math.sqrt(1 - PARALLEL * PARALLEL);
}

function pegName(peg: CylinderConnection, { shape, radius }: Section): string {
  if (shape === 'axle') return 'axle in hole';
  if (Math.abs(radius - 6) <= GRIP) return hasStud(peg) ? 'stud in hole' : 'pin in hole';
  if (Math.abs(radius - 4) <= GRIP) return 'bar in hole';
  return 'peg in hole';
}

function clipOnPeg(clip: ClipConnection, peg: CylinderConnection): Joined | undefined {
  if (peg.gender !== 'male') return undefined;
  const line = along(clip, peg);
  if (!line) return undefined;
  for (const p of sections(peg, line.start, line.sign)) {
    if (Math.abs(p.radius - clip.radius) > GRIP) continue;
    const { from, to } = shared(p, { from: 0, to: clip.length });
    if (to - from >= Math.min(ENGAGED, clip.length)) return stretch('clip on bar', clip, from, to, clip.radius);
  }
  return undefined;
}

function hinge(a: FingersConnection, b: FingersConnection): Joined | undefined {
  const line = along(a, b);
  if (!line || Math.abs(a.radius - b.radius) > GRIP) return undefined;
  let [from, to, held] = [Infinity, -Infinity, 0];
  for (const p of fingers(a, 0, 1)) {
    for (const q of fingers(b, line.start, line.sign)) {
      const both = shared(p, q);
      const size = both.to - both.from;
      if (size <= 0) continue;
      if (p.gender === q.gender) {
        if (p.gender === 'male' && size > SEAT) return undefined;
        continue;
      }
      held += size;
      from = Math.min(from, both.from);
      to = Math.max(to, both.to);
    }
  }
  return held >= ENGAGED ? stretch('hinge', a, from, to, a.radius) : undefined;
}

function* fingers(c: FingersConnection, start: number, sign: 1 | -1): Generator<Stretch & { gender: string }> {
  let s = start;
  for (const { gender, width } of c.fingers) {
    const next = s + sign * width;
    yield { gender, from: Math.min(s, next), to: Math.max(s, next) };
    s = next;
  }
}

function counterparts(a: GenericConnection, b: GenericConnection): Joined | undefined {
  if (a.gender === b.gender || a.bounding.shape !== b.bounding.shape) return undefined;
  if (length(add(a.position, scale(b.position, -1))) > SEAT) return undefined;
  const ball = a.bounding.shape === 'sphere';
  if ((ball || a.matchSize || b.matchSize) && !sameSize(a.bounding, b.bounding)) return undefined;
  if (!a.free && !b.free && Math.abs(dot(a.axis, b.axis)) < PARALLEL) return undefined;
  const radius = a.bounding.shape === 'sphere' || a.bounding.shape === 'cylinder' ? a.bounding.radius : 0;
  return { name: ball ? 'ball in socket' : 'matching halves', at: a.position, axis: a.axis, length: 0, radius };
}

function sameSize(a: Bounding, b: Bounding): boolean {
  const numbers = (x: Bounding): number[] => Object.values(x).flat().filter((v): v is number => typeof v === 'number');
  const [p, q] = [numbers(a), numbers(b)];
  return p.length === q.length && p.every((v, i) => Math.abs(v - q[i]!) <= SEAT);
}

function stretch(name: string, c: Connection, from: number, to: number, radius: number): Joined {
  return { name, at: add(c.position, scale(c.axis, (from + to) / 2)), axis: c.axis, length: to - from, radius };
}

/** Farthest that `moveToJoin` looks, LDU: a little over half a stud's spacing. */
export const NEAR_MISS = 12;

/** The shortest straight move of `a` that makes it join `b`, when a short one does. */
export function moveToJoin(a: Connection, b: Connection): Vec3 | undefined {
  if (a.group !== b.group) return undefined;
  const r = add(b.position, scale(a.position, -1));
  // How far to go along the axis: not at all, or to bring one end of `a` to one end of `b`.
  const [endA, endB] = [scale(a.axis, connectionLength(a)), scale(b.axis, connectionLength(b))];
  const ends = [r, add(r, endB), add(r, scale(endA, -1)), add(add(r, endB), scale(endA, -1))];
  const sideways = add(r, scale(a.axis, -dot(r, a.axis)));
  let best: Vec3 | undefined;
  for (const move of [sideways, ...ends]) {
    if (length(move) > NEAR_MISS || (best && length(move) >= length(best))) continue;
    if (join({ ...a, position: add(a.position, move) }, b)) best = move;
  }
  return best;
}
