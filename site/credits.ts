/** The attribution that goes with the files, for whoever takes them without the pages. */

export function credits(authors: readonly string[]): string {
  return `CREDITS AND LICENSES

Part shapes and colors
  The files build.bin hold shapes and colors of parts from the LDraw.org Parts Library.
  By: ${authors.join(', ')}, and the authors of the files their parts are made of.
  Source: https://library.ldraw.org/library/updates/complete.zip (https://www.ldraw.org)
  License: Creative Commons Attribution 4.0 International, https://creativecommons.org/licenses/by/4.0/
  Some of them also: Creative Commons Attribution 2.0, https://creativecommons.org/licenses/by/2.0/
  Changed: converted to triangles and edge lines, with curves smoothed; places rounded to 0.02 LDraw units and
  directions to about half a degree; packed.
  "LDraw" is a trademark owned and licensed by the Estate of James Jessiman.

Sets and their pieces
  From Rebrickable (https://rebrickable.com), through rb.db by ojuuji (https://github.com/ojuuji/rb.db).

How parts connect, and how bricks hold
  The checker that ran before these files were made uses the LDCad Shadow Library by Roland Melkert and contributors
  (https://github.com/RolandMelkert/LDCadShadowLibrary, Creative Commons Attribution-ShareAlike 4.0 International).
  None of its data is in these files. The method for stability is that of BrickGPT (https://arxiv.org/abs/2505.05469)
  and StableLego (https://arxiv.org/abs/2402.10711).

Typefaces
  Young Serif, by Bastien Sozeau (https://github.com/noirblancrouge/YoungSerif), and
  Figtree, by Erik Kennedy (https://github.com/erikdkennedy/figtree).
  License: SIL Open Font License 1.1, https://openfontlicense.org. The texts are in licenses.txt.

Code
  The 3D view uses three.js (https://threejs.org), under the MIT license. The text is in licenses.txt.

LEGO is a trademark of the LEGO Group, which does not sponsor, authorize or endorse this site.
`;
}
