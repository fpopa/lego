/** What a build's designer says about it: about.json, written by hand. Described in docs/home.md. */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { isAssembly, type Build, type Step } from '../format/build.ts';
import { VIEWS, type View } from '../render/views.ts';

/** The color of all text and buttons on a build's page. The same as --ink in home.css. */
export const INK = '#16222c';
/** What the Web Content Accessibility Guidelines ask for text (level AA). */
const LEAST_CONTRAST = 4.5;

const side = z.strictObject({
  /** Degrees around the build from its front, as in `npm run render -- --angle`, and up. */
  angle: z.number().min(-360).max(360),
  height: z.number().min(-90).max(90),
});

const about = z.strictObject({
  story: z.string().trim().min(1, 'must not be empty').max(400),
  /** What it is, in one sentence, for a list. */
  short: z.string().trim().min(1, 'must not be empty').max(90).optional(),
  /** The color of its pages. */
  page: z
    .string()
    .regex(/^#[0-9a-f]{6}$/, 'must be a color such as "#7cc0c4", in lower case')
    .refine((color) => contrast(color, INK) >= LEAST_CONTRAST, { error: ({ input }) => `${String(input)} is too dark for the text on it, which is ${INK}: take a lighter color` }),
  side,
  pictures: z.array(z.strictObject({ side, caption: z.string().trim().min(1), leaveOut: z.array(z.string()).optional() })).max(12),
  techniques: z.array(z.string().trim().min(1)).max(3).optional(),
  afterwards: z.string().trim().min(1).optional(),
  /** What judges who did not design it gave it, on average, from 1 to 5. */
  judged: z.number().min(1).max(5).optional(),
  /** True when it was changed after they gave that, and not judged again. */
  changedSinceJudged: z.boolean().optional(),
  /** False keeps it off the showcase page. The app shows it all the same. */
  website: z.boolean().optional(),
}).refine((a) => a.changedSinceJudged !== true || a.judged !== undefined, { path: ['changedSinceJudged'], error: 'needs "judged", the score from before the change' });
export type About = z.infer<typeof about>;
export type Side = z.infer<typeof side>;

export function readAbout(json: unknown, build: Build): { ok: true; about: About } | { ok: false; why: string } {
  const parsed = about.safeParse(json);
  if (!parsed.success) return { ok: false, why: z.prettifyError(parsed.error) };
  const unknown = parsed.data.pictures.flatMap((p) => p.leaveOut ?? []).find((id) => build.assemblies?.[id] === undefined);
  if (unknown !== undefined) return { ok: false, why: `leaveOut: the build has no sub-assembly "${unknown}"` };
  return { ok: true, about: parsed.data };
}

/** One sentence: its own, or the first of the story. */
export function shortOf({ short, story }: About): string {
  return short ?? story.split(/(?<=[.!?]) /)[0]!;
}

/** To start from. */
export function defaultAbout(build: Build): About {
  const { azimuth: angle, elevation: height } = VIEWS.hero;
  return { story: build.description.trim() || build.title, page: '#c9dbe3', side: { angle, height }, pictures: [] };
}

export interface PictureOf {
  readonly file: string;
  readonly view: View;
  readonly leaveOut: readonly string[];
}

/** The pictures of a build, the main one first. */
export function picturesOf({ side: main, pictures }: About): PictureOf[] {
  const view = ({ angle, height }: Side): View => ({ azimuth: angle, elevation: height });
  return [
    { file: 'cover.jpg', view: view(main), leaveOut: [] },
    ...pictures.map((p, i) => ({ file: `picture-${i + 1}.jpg`, view: view(p.side), leaveOut: p.leaveOut ?? [] })),
  ];
}

/** Changes when the pictures have to be taken again: with their sides and the color of the page, not with the words. */
export function pictureKey(of: About): string {
  return createHash('sha256').update(JSON.stringify([of.page, picturesOf(of)])).digest('hex');
}

/** The build without some of its sub-assemblies, for a look inside. */
export function without(build: Build, assemblies: readonly string[]): Build {
  if (assemblies.length === 0) return build;
  const strip = (steps: Step[]): Step[] => steps.map((s) => ({ ...s, add: s.add.filter((p) => !isAssembly(p) || !assemblies.includes(p.assembly)) }));
  return {
    ...build,
    steps: strip(build.steps),
    ...(build.assemblies && { assemblies: Object.fromEntries(Object.entries(build.assemblies).map(([id, a]) => [id, { ...a, steps: strip(a.steps) }])) }),
  };
}

/** Between two colors such as "#16222c", from 1 to 21, as the same guidelines define it. */
export function contrast(a: string, b: string): number {
  const light = (color: string): number => {
    const [red, green, blue] = [1, 3, 5].map((i) => {
      const c = parseInt(color.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as [number, number, number];
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [high, low] = [light(a), light(b)].sort((x, y) => y - x) as [number, number];
  return (high + 0.05) / (low + 0.05);
}
