# Writing a design

A design is code that places parts, in [`designs/`](../designs). `npm run design -- designs/whale.ts` runs it, writes `designs/whale.json` next to it, and reports pieces, colors against stock, and what the checker says on all five rules (`--rules collision,connection` for a quick look). It exits with 1 when a piece is not in the boxes or a rule does not pass. Tests run several designs again and compare, so commit the `.json` that belongs to the code. For a design from your own sets: [make-your-own.md](make-your-own.md).

Nothing is placed by typing coordinates in LDU. In [`src/design/`](../src/design):

| What | How |
|---|---|
| On studs | `b.put(part, color, x, z)`: `x` and `z` count studs, and name the part's corner nearest to zero after `turn` quarter turns. It comes down on the highest studs under it. `level`, in plates, puts it at a height instead, for what hangs from a later piece or slides under one |
| On a side | `const side = b.surface(piece, facing(isStud, [0, 0, -1]))`, then `b.put(..., { on: side })`. Cell 0, 0 is that stud's; `z` runs up |
| Anything else | `b.join(part, color, ownPoint, piece, itsPoint, { turn, slide, flip })` for a bar in a clip, a pin, a hinge |
| A whole layer | `course(b, level, drawing, palette)`: a string per row, a letter per color. It picks bricks (or `kinds: PLATES`) that are in stock and tie the pieces below together. A letter with several colors takes what is there: for what nobody sees. `resting: true` refuses pieces with nothing under them, for a floor that spans gaps |
| A sub-assembly | `b.assembly(key, title, () => { ... })`: what is placed inside is built on its own and goes on as one, in the running step. Places stay the same as outside |
| Somebody to wear what LDraw lacks | `b.place('76382', WHITE, at, { yours: { part: '973c27h01pr4202', look: 'blue overalls' } })`, also in `put` and `join`: a torso, legs or a head that `npm run inventory` lists as similar, by its number there. The picture shows it plain, with its arms and hands in their colors, and the steps say "Yours has blue overalls" |
| For later | `b.stock.hold(part, color, n)` keeps pieces back until the function it returns is called |

Limits:

- `put` does not look for obstacles, and `course` prefers a good bond but does not promise one. The checker finds both; read its report after every change.
- `course` gives the same bricks for the same drawing and stock. A change low in a design can change the bricks above it.
- `perStep` in a design splits longer steps ([`pace.ts`](../src/design/pace.ts)), from the bottom up, each piece after one it joins; the last step may have two more. `along` names, for the title of a step, a line that its pieces follow instead, such as around a frame: a wide wall then locks as it grows, rather than lying loose until its second layer. Only within a step you wrote: start a new `b.step` where the order matters, such as before a part that is pushed in from below.
- A sub-assembly is placed once. For copies, call it again with another key.

## Before you start, and before you show it

- **Choose the main color by the shapes you own in it, not only by the count.** The 14 sets behind the builds in this repo hold 453 white pieces, but most are plain bricks, and few are curves, tiles or round corners: that ended [a whale](whale.md). List the curved and smooth parts first (`npm run inventory`), decide what they cover, and make the build small enough for them to be most of what is seen. Remove a plain wall rather than decorate it.
- **Look at close-ups, not only at the main view.** Render the face and every joint large: `npm run render -- <file> --angle=50,18 --size 2400x1800`, and the same from behind and above. Exposed studs, slots between bricks, and a stray color show there and nowhere else.
- Score it yourself on close-ups before anybody else has to.
