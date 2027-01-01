# Writing a design

A design is code that places parts, in [`designs/`](../designs). `npm run design -- designs/whale.ts` runs it, writes `designs/whale.json` next to it, and reports pieces, colors against stock, [what is wrong with a line of the design](#what-it-tells-you), and what the checker says on all five rules (`--rules collision,connection` for a quick look). It exits with 1 when a piece is not in the boxes or a rule does not pass. Tests run several designs again and compare, so commit the `.json` that belongs to the code. For a design from your own sets: [make-your-own.md](make-your-own.md).

The smallest design that works, for a set that you have. Save it as `designs/tower.ts`:

```ts
import type { Design } from '../src/design/design.ts';
import { course } from '../src/design/courses.ts';
import type { Builder } from '../src/design/builder.ts';

const RED = 4;
const AZURE = 322;

export default {
  title: 'A small tower',
  description: 'Two layers of bricks and a roof.',
  sets: [{ set: '10698-1', count: 1 }],
  design(b: Builder) {
    b.step('Walls');
    for (const level of [0, 3]) course(b, level, ['RRRR', 'RRRR'], { R: RED });
    b.step('Roof');
    b.put('3020', AZURE, 0, 0);
  },
} satisfies Design;
```

A small one from start to end is [`designs/robot.ts`](../designs/robot.ts): 129 pieces from sets 10698 and 31058, with a face built sideways and a head that turns.

Nothing is placed by typing coordinates in LDU. In [`src/design/`](../src/design):

| What | How |
|---|---|
| On studs | `b.put(part, color, x, z)`: `x` and `z` count studs, and name the part's corner nearest to zero after `turn` quarter turns. It comes down on the highest studs under it. `level`, in plates, puts it at a height instead, for what hangs from a later piece or slides under one |
| On a side | `const side = b.surface(piece, facing(isStud, [0, 0, -1]))`, then `b.put(..., { on: side })`. Cell 0, 0 is that stud's; `z` runs up |
| Anything else | `b.join(part, color, ownPoint, piece, itsPoint, { turn, slide, flip })` for a bar in a clip, a pin, a hinge |
| A whole layer | `course(b, level, drawing, palette)`: a string per row, a letter per color. It picks bricks (or `kinds: PLATES`) that are in stock and tie the pieces below together. A letter with several colors takes what is there: for what nobody sees. `resting: true` refuses pieces with nothing under them, for a floor that spans gaps |
| A sub-assembly | `b.assembly(key, title, () => { ... })`: what is placed inside is built on its own and goes on as one, in the running step. Places stay the same as outside. With a place and a rotation as the last argument it has a frame of its own, for what is tilted as a whole: the head in `designs/tooth.ts` is built level and hangs open at 45 degrees |
| Somebody to wear what LDraw lacks | `b.place('76382', WHITE, at, { yours: { part: '973c27h01pr4202', look: 'blue overalls' } })`, also in `put` and `join`: a torso, legs or a head that `npm run inventory` lists as similar, by its number there. The picture shows it plain, with its arms and hands in their colors, and the steps say "Yours has blue overalls" |
| For later | `b.stock.hold(part, color, n)` keeps pieces back until the function it returns is called |

**Which way it faces.** The front is where `z` is smallest. Slopes, curved slopes and bricks with a stud on one side all follow one rule: with `turn` 0 the low end, or the stud, is at the front, with 1 at the right, 2 at the back, 3 at the left. Wings and other shapes do not: look at a picture.

Things that are easy to miss:

- `facing` looks at the part as LDraw draws it, before it is turned. The side stud of a brick is `facing(isStud, [0, 0, -1])` whatever its `turn`.
- `nth(isStud, 2)` counts in the order of the part's file, from 0. `npm run part -- <id>` prints that order, with the place of each stud.
- **A turntable** (3680 and 3679): `join` by its pin puts the top 4 LDU too low. Place it where the base is: `const base = b.put('3680', ...); b.place('3679', color, base)`.
- **At an angle**: a surface is only a place and a rotation, so you can write one by hand and build on it with `{ on }`. The head of the robot does.

Limits:

- `put` does not go around obstacles, and `course` prefers a good bond but does not promise one. The report names what runs into something; read it after every change.
- `course` gives the same bricks for the same drawing and stock. A change low in a design can change the bricks above it.
- `perStep` in a design splits longer steps ([`pace.ts`](../src/design/pace.ts)), from the bottom up, each piece after one it joins; the last step may have two more. `along` names, for the title of a step, a line that its pieces follow instead, such as around a frame: a wide wall then locks as it grows, rather than lying loose until its second layer. Only within a step you wrote: start a new `b.step` where the order matters, such as before a part that is pushed in from below.
- A sub-assembly is placed once. For copies, call it again with another key.

## What it tells you

Every piece is checked as it is placed. The report begins with what is to be mended, in the order of placing, so that the first line is the most likely cause of the others:

```
2 things to mend, in the order of placing:
  designs/tower.ts:12, from 31, step "Walls": "p9" (3001 in 4 at x 3, z 0, level 0) overlaps "p2" (3001 in 4 at x 0, z 0, level 0), from designs/tower.ts:11, by 4.23 LDU, at x 3, z 0 to 1. It fits at x 4, z 0, level 0, or at x 3, z 0, level 3. Or a 3003 at x 4, z 0, level 0 (4 left).
  designs/tower.ts:20, step "Roof": The boxes have only 8 of 3002 (Brick 2 x 3) in color 0 (Black), and the design uses 9. Left in color 0 (Black): 4 of 3004; left of 3002: 4 in color 1 (Blue).
```

- **The line** is that of the design. "12, from 31" is line 12, in a function that line 31 called. The other rules name it too.
- **Where** is said as you write it: `x`, `z` and `level` on the same surface, `turn` and `slide` for what was joined, and for a `course` the row and the letter of the drawing, counted from 1.
- **What fits** was tried: there the piece runs into nothing that was there when it was placed, and is joined. What comes later in the design was not looked at.
- **What touches nothing** is told once the design has run, because a piece may hang from one that comes later.
- Of one line at most three things are told, and fourteen in all.
- A design that stops, such as for a `put` with no stud below it, says the line, the nearest place that has studs, and what was wrong before that. It writes no build file.

These are the checker's rules and its code ([`live.ts`](../src/design/live.ts)), and its word is the last one: a design with nothing to mend passes `collision`, `connection` and `inventory`. It costs next to no time, since the checker uses what was worked out while placing: 840 pieces take about four seconds with both.

**For a sketch**, look past it on purpose: `b.loosely(() => { ... })` for some pieces, or `--sketch` for the whole run. The rules below still fail, and the report counts what was passed over.

In code, `new Live(library, stock)` goes to `runDesign` as its last argument; `troubles` is what is certain so far, `settle(report.rules)` all of it.

## What to look at

`npm run design -- designs/<name>.ts --look` also lists what judges keep naming, the largest first, and marks the first eight of each kind in a picture in `out/`:

| | What it lists | Counted in |
|---|---|---|
| Narrow gaps | Slots up to 14 LDU wide and at least 10 deep, or right through | LDU of length, from 24 |
| Plain walls | Upright flat faces of one color, whatever the number of bricks | studs squared, from 12 |
| Bare studs | Studs with nothing on them, side by side in one color | studs, from 4 |

It looks from the front, the back, both sides, above and the two corners of the sheet, not from below. For each place it names the sides, three pieces, and the lines that place them.

The last thing it lists is not for the eye but for the hands: **what lies loose beside the rest**. The order rule passes parts that lie side by side on the table until a later step joins them, and on a real table they slide apart. So it names a group of pieces that nothing joins to the others

- after three steps in a row or more, when it has grown to five pieces or more, or
- after five steps in a row or more, whatever its size.

```
  1. assembly "grill", steps 3 to 5: 7 pieces lie loose beside the other 9: grill/p6 (3020 in 0, designs/grill.ts:23, from 31), ... and 4 more. Joined in step 6 by grill/p19 (3633 in 0, designs/grill.ts:23, from 36): place that sooner, or these later
```

Usually another order mends it, with the same pieces: put a plate across the joint before building on both sides, or finish one side and let the other grow out of it. Feet, and a floor that the next step or two lock, are not named. Steps are counted after `perStep` has split them, so a slower pace can bring a place onto the list.

**None of this fails a build**, and a long list is not a bad build: a gap can be a window, and studs can be a meadow. Open the picture and decide for each. Do not compare totals between builds or drafts. How far it agrees with judges, and what it misses, is in [`look.md`](look.md), and so is where the limits for loose pieces come from.

## Before you start, and before you show it

- **Choose the main color by the shapes you own in it, not only by the count.** The 14 sets behind the builds in this repo hold 453 white pieces, but most are plain bricks, and few are curves, tiles or round corners: that is what holds [the whale](whale.md) back. List the curved and smooth parts first (`npm run inventory`), decide what they cover, and make the build small enough for them to be most of what is seen. Remove a plain wall rather than decorate it.
- **Look at close-ups, not only at the main view.** Render the face and every joint large: `npm run render -- <file> --angle=50,18 --size 2400x1800`, and the same from behind and above. `--look` finds most exposed studs and longer slots. Small notches and a stray color show only in close-ups.
- Score it yourself on close-ups before anybody else has to.
