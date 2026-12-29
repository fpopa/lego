/** Reads LDraw's color table, LDConfig.ldr. */

export type Finish = 'solid' | 'chrome' | 'pearlescent' | 'rubber' | 'matte-metallic' | 'metal' | 'glitter' | 'speckle';

export interface Color {
  readonly code: number;
  /** Such as "Trans_Light_Blue". */
  readonly name: string;
  /** "#rrggbb" */
  readonly value: string;
  /** "#rrggbb", for the part's edge lines. */
  readonly edge: string;
  /** 1 is solid; transparent colors are around 0.5. */
  readonly opacity: number;
  /** Glow in the dark and similar, 0 to 1. */
  readonly luminance: number;
  readonly finish: Finish;
  /** The LEGO Group's own number for the color, where LDraw lists one. */
  readonly legoId?: number;
}

const FINISHES: Record<string, Finish> = {
  CHROME: 'chrome',
  PEARLESCENT: 'pearlescent',
  RUBBER: 'rubber',
  MATTE_METALLIC: 'matte-metallic',
  METAL: 'metal',
};

export function parseColors(text: string): Map<number, Color> {
  const colors = new Map<number, Omit<Color, 'edge'> & { edge: string }>();
  let legoId: number | undefined;

  for (const line of text.split(/\r?\n/)) {
    const comment = /^0\s+\/\/\s*LEGOID\s+(\d+)/.exec(line);
    if (comment) {
      legoId = Number(comment[1]);
      continue;
    }
    const match = /^0\s+!COLOUR\s+(\S+)\s+(.*)$/.exec(line.trim());
    if (!match) {
      if (line.trim() !== '') legoId = undefined;
      continue;
    }
    // A MATERIAL comes last and has its own VALUE, ALPHA and LUMINANCE, which are the grains'.
    const [own = '', material] = match[2]!.split(/\bMATERIAL\b/);
    const words = own.trim().split(/\s+/);
    const after = (key: string): string | undefined => {
      const i = words.indexOf(key);
      return i < 0 ? undefined : words[i + 1];
    };
    const finishWord = words.find((w) => w in FINISHES);
    const materialName = material?.trim().split(/\s+/)[0]?.toLowerCase();
    colors.set(Number(after('CODE')), {
      code: Number(after('CODE')),
      name: match[1]!,
      value: hex(after('VALUE')!),
      edge: after('EDGE')!,
      opacity: Number(after('ALPHA') ?? 255) / 255,
      luminance: Number(after('LUMINANCE') ?? 0) / 255,
      finish:
        materialName === 'glitter' || materialName === 'speckle' ? materialName : finishWord ? FINISHES[finishWord]! : 'solid',
      ...(legoId !== undefined && { legoId }),
    });
    legoId = undefined;
  }

  // An edge is a color value, or the code of another color.
  for (const color of colors.values()) {
    color.edge = /^\d+$/.test(color.edge) ? (colors.get(Number(color.edge))?.value ?? '#333333') : hex(color.edge);
  }
  return colors;
}

function hex(value: string): string {
  return `#${value.replace(/^(#|0x)/i, '').toLowerCase()}`;
}
