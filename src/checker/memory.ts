/**
 * What a check can use of the ones before it. Answers about parts and how two of them lie to each
 * other are true in any build, and from one draft of a design to the next nearly all are the same.
 */
import type { Contact, Mass } from './contact.ts';
import type { Overlap, Shape } from './overlap.ts';

/** The forces found for the stages of a build, or of one of its assemblies. */
export interface Held {
  /** What the forces are between, with how many there are, in the order in which `changes` counts them. */
  readonly between: readonly (readonly [name: string, count: number])[];
  /** By step: whether it held, and the forces that are not what they were in the entry before, as index, value, index, value... */
  readonly changes: readonly (readonly [step: number, holds: boolean, changed: readonly number[]])[];
}

/** What `Memory.save` gives: plain data. */
export type Saved = Readonly<Record<(typeof KINDS)[number], readonly (readonly [string, unknown])[]>>;

const KINDS = ['overlaps', 'contacts', 'masses', 'blocks', 'held'] as const;

/** Of one part library. Each map keeps its entries in the order of their last use. */
export class Memory {
  readonly shapes = new Map<string, Shape>();
  /** Null: they do not overlap. */
  readonly overlaps = new Map<string, Overlap | null>();
  readonly contacts = new Map<string, readonly Contact[]>();
  readonly masses = new Map<string, Mass>();
  readonly blocks = new Map<string, boolean>();
  /** By assembly. These are no answers, only a place to start from: whether they still hold is worked out each time. */
  readonly held = new Map<string, Held>();

  /** `saved` must come from the same part library and the same version of this code. */
  constructor(saved?: Saved) {
    for (const kind of KINDS) for (const [key, value] of saved?.[kind] ?? []) (this[kind] as Map<string, unknown>).set(key, value);
  }

  /** The answers used last, at most so many of each kind. */
  save(most: number): Saved {
    return Object.fromEntries(KINDS.map((kind) => [kind, [...this[kind]].slice(-most)])) as unknown as Saved;
  }
}

/** Looks an answer up, and marks it as used. */
export function recall<T>(map: Map<string, T>, key: string): T | undefined {
  const found = map.get(key);
  if (found === undefined) return undefined;
  map.delete(key);
  map.set(key, found);
  return found;
}
