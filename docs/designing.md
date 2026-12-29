# Writing a design

A design is code that places parts, in [`designs/`](../designs). `npm run design -- designs/whale.ts` runs it, writes `designs/whale.json` next to it, and reports pieces, colors against stock, and what the checker says. It exits with 1 when a piece is not in the boxes or a rule does not pass. A test runs every design, so commit the `.json` that belongs to the code.

Nothing is placed by typing coordinates in LDU. In [`src/design/`](../src/design):

| What | How |
|---|---|
| On studs | `b.put(part, color, x, z)`: `x` and `z` count studs, and name the part's corner nearest to zero after `turn` quarter turns. It comes down on the highest studs under it. `level`, in plates, puts it at a height instead, for what hangs from a later piece or slides under one |
| On a side | `const side = b.surface(piece, facing(isStud, [0, 0, -1]))`, then `b.put(..., { on: side })`. Cell 0, 0 is that stud's; `z` runs up |
| Anything else | `b.join(part, color, ownPoint, piece, itsPoint, { turn, slide, flip })` for a bar in a clip, a pin, a hinge |
| A whole layer | `course(b, level, drawing, palette)`: a string per row, a letter per color. It picks bricks (or `kinds: PLATES`) that are in stock and tie the pieces below together. A letter with several colors takes what is there: for what nobody sees |
| For later | `b.stock.hold(part, color, n)` keeps pieces back until the function it returns is called |

Limits:

- `put` does not look for obstacles, and `course` prefers a good bond but does not promise one. The checker finds both; read its report after every change.
- `course` gives the same bricks for the same drawing and stock. A change low in a design can change the bricks above it.
- A design has one list of steps so far, with no sub-assemblies.
