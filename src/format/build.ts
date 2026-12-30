/**
 * The build format: one JSON file per build, read by the checker, the renderer and the app.
 * The written description, with units and axes, is docs/build-format.md. Keep the two in step.
 */
import { z } from 'zod';
import { compose, IDENTITY, isRotation, ORIGIN, type Mat3, type Transform, type Vec3 } from '../transform.ts';

/** LDraw's two placeholder colors mean "whatever the user of this part chose". A build has to choose. */
const PLACEHOLDER_COLORS = [16, 24];

const n = z.number();
const vec3 = z.tuple([n, n, n]);
const mat3 = z
  .tuple([n, n, n, n, n, n, n, n, n])
  .refine((m) => isRotation(m), {
    message:
      'must be a pure rotation: rows and columns of length 1, at right angles, not mirrored (write at least 6 decimals)',
  });

const id = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/, 'must be letters, digits, "-", "_" or "."');

const color = z
  .int()
  .nonnegative()
  .refine((c) => !PLACEHOLDER_COLORS.includes(c), { message: '16 and 24 are placeholders, not colors' });

/** The real piece to take where LDraw has only its shape: a torso, legs or a head without the print. */
const yours = z.strictObject({
  /** Its number in Rebrickable's catalog, such as "973c27h01pr4202". */
  part: z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]*$/, 'must be a number of the catalog of sets'),
  /** What the builder sees on it, in our own words, to follow "Yours has": "blue overalls". Left out when there is nothing to tell it by. */
  look: z.string().trim().min(1, 'must not be empty').optional(),
  /** Colors of a torso's arms and hands, where they are not the torso's. They are drawn. */
  arms: color.optional(),
  hands: color.optional(),
});

const partPlacement = z.strictObject({
  /** Unique within its list of steps (the build's own, or one assembly's). */
  id,
  /** LDraw part id without ".dat", such as "3001". */
  part: z.string().regex(/^[a-z0-9][a-z0-9_-]*$/, 'must be an LDraw part id in lower case, without ".dat"'),
  /** LDraw color code, such as 4 for red. */
  color,
  yours: yours.optional(),
  position: vec3,
  rotation: mat3.optional(),
});

const assemblyPlacement = z.strictObject({
  id,
  /** Key in `assemblies`. */
  assembly: id,
  position: vec3,
  rotation: mat3.optional(),
});

const placement = z.union([partPlacement, assemblyPlacement]);

const step = z.strictObject({
  title: z.string().optional(),
  note: z.string().optional(),
  add: z.array(placement).min(1, 'a step must add something'),
});

const steps = z.array(step).min(1, 'needs at least one step');

const buildSchema = z.strictObject({
  format: z.literal('brick-build'),
  version: z.literal(1),
  title: z.string().trim().min(1, 'must not be empty'),
  description: z.string(),
  steps,
  assemblies: z.record(id, z.strictObject({ title: z.string().trim().min(1), steps })).optional(),
});

export type Build = z.infer<typeof buildSchema>;
export type Step = z.infer<typeof step>;
export type Yours = z.infer<typeof yours>;
export type PartPlacement = z.infer<typeof partPlacement>;
export type AssemblyPlacement = z.infer<typeof assemblyPlacement>;
export type Placement = PartPlacement | AssemblyPlacement;

export interface Problem {
  /** Where in the file, such as `steps[2].add[0].color`. */
  readonly path: string;
  readonly message: string;
}

export type ParseResult =
  | { readonly ok: true; readonly build: Build }
  | { readonly ok: false; readonly problems: readonly Problem[] };

export function isAssembly(p: Placement): p is AssemblyPlacement {
  return 'assembly' in p;
}

/** Checks parsed JSON against the format. Everything found is reported, not just the first problem. */
export function parseBuild(json: unknown): ParseResult {
  const parsed = buildSchema.safeParse(json);
  const problems = parsed.success ? structuralProblems(parsed.data) : describeIssues(parsed.error.issues, json);
  return parsed.success && problems.length === 0 ? { ok: true, build: parsed.data } : { ok: false, problems };
}

/** What `checkPieces` needs to know about the part library. `Library` has it. */
export interface PieceCatalog {
  hasPart(id: string): boolean;
  /** The current id when LDraw has renamed the part. */
  movedTo(id: string): string | undefined;
  hasColor(code: number): boolean;
}

/** Checks that every part and color exists in the LDraw library. */
export function checkPieces(build: Build, catalog: PieceCatalog): Problem[] {
  const problems: Problem[] = [];
  for (const [list, prefix] of stepLists(build)) {
    for (const [p, path] of placements(list, prefix)) {
      if (isAssembly(p)) continue;
      const moved = catalog.movedTo(p.part);
      if (!catalog.hasPart(p.part)) {
        problems.push({ path: `${path}.part`, message: `LDraw has no part "${p.part}"` });
      } else if (moved !== undefined) {
        problems.push({ path: `${path}.part`, message: `LDraw renamed part "${p.part}" to "${moved}"; use that id` });
      }
      if (!catalog.hasColor(p.color)) {
        problems.push({ path: `${path}.color`, message: `LDraw has no color ${p.color}` });
      }
      for (const limb of ['arms', 'hands'] as const) {
        const code = p.yours?.[limb];
        if (code !== undefined && !catalog.hasColor(code)) problems.push({ path: `${path}.yours.${limb}`, message: `LDraw has no color ${code}` });
      }
    }
  }
  return problems;
}

/** One physical piece, placed in the build's own frame. */
export interface PlacedPart extends Transform {
  /** Ids from the build down to the part, joined by "/": "wheel-left/tire". Unique in the build. */
  readonly path: string;
  readonly part: string;
  readonly color: number;
  /** The real piece to take, where it is not quite what is drawn. */
  readonly yours?: Yours;
  /** Step index at each level, outermost first; compare them left to right for the building order. */
  readonly steps: readonly number[];
}

/**
 * Every piece of the build with sub-assemblies resolved, in the order the steps place them. Given
 * other steps, such as those of one assembly, it places only their pieces, in the frame they are in.
 */
export function flattenBuild(build: Build, steps: readonly Step[] = build.steps): PlacedPart[] {
  const out: PlacedPart[] = [];
  const visit = (list: readonly Step[], frame: Transform, path: string, at: readonly number[]): void => {
    list.forEach((s, i) => {
      for (const p of s.add) {
        const own = { position: p.position as Vec3, rotation: (p.rotation as Mat3 | undefined) ?? IDENTITY };
        const placed = compose(frame, own);
        const here = path === '' ? p.id : `${path}/${p.id}`;
        if (isAssembly(p)) {
          const assembly = build.assemblies?.[p.assembly];
          if (!assembly) throw new Error(`No assembly "${p.assembly}": run parseBuild first`);
          visit(assembly.steps, placed, here, [...at, i]);
        } else {
          out.push({ path: here, part: p.part, color: p.color, ...(p.yours && { yours: p.yours }), steps: [...at, i], ...placed });
        }
      }
    });
  };
  visit(steps, ORIGIN, '', []);
  return out;
}

function stepLists(build: Build): [readonly Step[], string][] {
  return [
    [build.steps, 'steps'],
    ...Object.entries(build.assemblies ?? {}).map(([name, a]): [readonly Step[], string] => [
      a.steps,
      `assemblies.${name}.steps`,
    ]),
  ];
}

function* placements(list: readonly Step[], prefix: string): Generator<[Placement, string]> {
  for (const [i, s] of list.entries()) {
    for (const [j, p] of s.add.entries()) yield [p, `${prefix}[${i}].add[${j}]`];
  }
}

/** What the schema alone cannot say: unique ids, and assemblies that exist, are used and do not contain themselves. */
function structuralProblems(build: Build): Problem[] {
  const problems: Problem[] = [];
  const assemblies = build.assemblies ?? {};
  const uses = new Map<string, string[]>();

  for (const [list, prefix] of stepLists(build)) {
    const seen = new Map<string, string>();
    const used: string[] = [];
    for (const [p, path] of placements(list, prefix)) {
      const first = seen.get(p.id);
      if (first !== undefined) problems.push({ path: `${path}.id`, message: `"${p.id}" is already used at ${first}` });
      else seen.set(p.id, path);
      if (!isAssembly(p)) continue;
      if (Object.hasOwn(assemblies, p.assembly)) used.push(p.assembly);
      else problems.push({ path: `${path}.assembly`, message: `there is no assembly "${p.assembly}"` });
    }
    uses.set(prefix, used);
  }

  const usedBy = (name: string): string[] => uses.get(`assemblies.${name}.steps`) ?? [];
  const reachable = new Set<string>();
  const visit = (name: string): void => {
    if (reachable.has(name)) return;
    reachable.add(name);
    usedBy(name).forEach(visit);
  };
  uses.get('steps')?.forEach(visit);

  for (const name of Object.keys(assemblies)) {
    if (reachesItself(name, usedBy)) {
      problems.push({ path: `assemblies.${name}`, message: 'contains itself' });
    } else if (!reachable.has(name)) {
      problems.push({ path: `assemblies.${name}`, message: 'is never placed in the build' });
    }
  }
  return problems;
}

function reachesItself(start: string, usedBy: (name: string) => string[]): boolean {
  const seen = new Set<string>();
  const queue = [...usedBy(start)];
  for (let name = queue.pop(); name !== undefined; name = queue.pop()) {
    if (name === start) return true;
    if (seen.has(name)) continue;
    seen.add(name);
    queue.push(...usedBy(name));
  }
  return false;
}

type Issue = z.core.$ZodIssue;

function describeIssues(issues: readonly Issue[], json: unknown): Problem[] {
  return issues.flatMap((issue): Problem[] => {
    // A placement is a part or an assembly. Report against the one that was meant, not both.
    if (issue.code === 'invalid_union') {
      const value = issue.path.reduce<unknown>((at, key) => (at as Record<PropertyKey, unknown> | undefined)?.[key], json);
      if (typeof value !== 'object' || value === null || !('part' in value || 'assembly' in value)) {
        return [{ path: formatPath(issue.path), message: 'must place a "part" or an "assembly"' }];
      }
      const branch = issue.errors['part' in value ? 0 : 1] ?? [];
      return describeIssues(branch, value).map((p) => ({
        path: [formatPath(issue.path), p.path].filter(Boolean).join('.'),
        message: p.message,
      }));
    }
    return [{ path: formatPath(issue.path), message: issue.message }];
  });
}

function formatPath(path: readonly PropertyKey[]): string {
  return path.reduce<string>(
    (text, key) => (typeof key === 'number' ? `${text}[${key}]` : text === '' ? String(key) : `${text}.${String(key)}`),
    '',
  );
}
