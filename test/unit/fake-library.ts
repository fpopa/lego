import { Library } from '../../src/ldraw/library.ts';

export const COLORS = `
0                              // LEGOID  21 - Bright Red
0 !COLOUR Red       CODE   4   VALUE #B40000   EDGE #333333
0 !COLOUR Trans_Red CODE  36   VALUE #C91A09   EDGE 4   ALPHA 128
0 !COLOUR Rubber_X  CODE 256   VALUE #212121   EDGE #595959   RUBBER
0 !COLOUR Glitter_X CODE 114   VALUE #DF6695   EDGE #9A2A66   ALPHA 128   MATERIAL GLITTER VALUE #B92790 FRACTION 0.17 VFRACTION 0.2 SIZE 1
`;

/** A library of hand-written files, so the reading rules are tested without the download. */
export function fakeLibrary(official: Record<string, string>, shadow: Record<string, string> = {}): Library {
  return new Library({
    official: (name) => official[name],
    shadow: (name) => shadow[name],
    colors: () => COLORS,
  });
}
