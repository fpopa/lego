# The checker

Decides whether a build can really be built. Plain code: the same file always gets the same answer.

```sh
npm run check-build -- examples/gate.json                                 # every rule but the inventory
npm run check-build -- examples/gate.json --inventory pieces.json         # that one too
npm run check-build -- examples/gate.json --rules collision,connection    # only these
npm run -s check-build -- examples/gate.json --json                       # for a program
```

In code: `await checkBuild(build, library, { rules, inventory, memory })` in [`src/checker/check.ts`](../src/checker/check.ts), after `parseBuild` and `checkPieces`.

**Checking drafts of a design.** This command and `npm run design` keep what they worked out for a build file in `checks/` in the data folder, and the next run on the same file uses it. This changes no answer: what it keeps about parts is true in any build, and forces are only a place to start from. A change in the checker or a new download starts over, and the folder can be deleted at any time. In code, pass the same `new Memory()` ([`memory.ts`](../src/checker/memory.ts)) for every draft.

| Rule | Question |
|---|---|
| `collision` | Do no two pieces take up the same space? |
| `connection` | Is every piece joined to the rest? |
| `stability` | Does it stand and hold together by itself, finished and after each step? |
| `order` | Can each piece be brought to its place in its step, and does it join something there? |
| `inventory` | Are the pieces there? |

Each answers `pass`, `fail` or `unknown`, with findings. A finding names the pieces by path, says what is wrong and where, and, where it can, what would mend it. Positions and moves are in LDU in the build's own frame, or in the assembly's for a step of an assembly; collision and connection always use the build's, so there a piece inside a turned assembly has to be moved in the assembly's frame. The build's verdict is the worst of its rules'. Exit code: 0 pass, 1 fail, 2 not a valid build file or a wrong option, 3 unknown.

**`unknown` is not a pass.** It means the data cannot tell, and the finding says what is missing.

**`accepted`** lists what looks like a breach and is known to be right. It does not count against the build.

## Collision

No two pieces may take up the same space. Both real shapes are cut by lines 1 LDU apart in three directions; where a stretch of a line is inside both, the distance from its middle to the nearest face of either part gives the overlap's thickness.

| Limit | LDU | Why |
|---|---:|---|
| Any two pieces | 0.5 | 0.2 mm. Parts in their proper places overlap by 0: measured on studs, clips, bars, tires on rims |
| Pieces that are joined | 1 | A pin's lip and snug fits are drawn as overlaps: pins up to 0.5, hair on a head 0.8 |
| Hips, arms, wrists | 1.5 | LDraw's hips overlap the legs by up to 1.3 when the legs swing |
| Ball in socket | 2 | The old tow ball (3731 in 3730) overlaps its socket by 1.7 |

So a brick that is 1 LDU too low is caught, and the drawing's own inaccuracy is not.

**Known overlaps.** Two kinds of parts are drawn into each other although the real ones fit. They are `accepted`, for exactly these parts and no thicker than this ([`known.ts`](../src/checker/known.ts)):

- Air tanks (3838) around the neck under a head (3626, its variants and prints), up to 1 LDU: the tanks lift the head a little.
- Links of a hose (754, 755, 756) in each other, up to 3 LDU: one bent hose is drawn as stiff pieces. They count as joined.

`unknown` here means that a drawing has faces missing where the two parts meet, so that its inside cannot be told from its outside.

## Connection

Every piece must be joined to the rest. Two pieces are joined

1. **by described connections**: a stud, pin, axle or bar in a hole of its size, a clip on a bar, hinge fingers, a ball in its socket, matching halves ([connections.md](connections.md)). Axes within 0.5 LDU and 1.5 degrees; studs pushed home within 0.5 LDU, pins with a base within 2; at least 1 LDU of grip.
2. **by shape**, where the descriptions do not join them but the shapes prove it: a described peg is touched on all sides (no gap over 112 degrees) and pushed home, such as a round plate between four studs; or neither piece can move in any of 26 directions, such as a tire on its rim.

The largest group of joined pieces counts as "the rest"; every other group is a finding:

- `fail` when nothing could hold it. The message says what it touches, and the shortest move, up to 12 LDU, that would join it.
- `unknown` when something may hold it: a part nobody described touches another, a part with described studs but no holes stands on something, or a peg sits snugly where no hole is described.

## Stability

A stage is the pieces that are there after a step. Each stage stands on a flat table under its lowest point, or, for a sub-assembly, may instead be held by its heaviest piece, since it is built in the hand.

**Method.** The one of BrickGPT ([arXiv 2505.05469](https://arxiv.org/abs/2505.05469)) and StableLego ([2402.10711](https://arxiv.org/abs/2402.10711)): pieces are rigid bodies, and the build holds if there are forces between them, within their limits, that balance every piece in force and in torque. They solve a nonlinear program with Gurobi. Here it is a linear one, solved with [HiGHS](https://highs.dev), which is free. The forces:

| Force | Limit |
|---|---|
| Face on face, at the outline of each flat contact | Pushes without limit, never pulls |
| Stud in its hole, along the stud, at each spot where the hole touches it (three or four) | 980 mN a spot |
| Stud in its hole, sideways | None: it cannot leave that way |
| Pin, bar, axle, clip, hinge, ball: sideways | None |
| The same, sliding along or turning | Friction at four spots at each end; not measured, see below |
| Tire on its rim and other parts locked by shape | None: one body |

The least force that is missing is looked for. If it is nothing, the stage holds. If not, the solution also tells how the pieces start to move, and from that the finding names what comes down and which joint gives way.

**Large builds.** The whole calculation for every stage of a build of 700 pieces takes minutes. So a stage starts from the forces of the one before ([`statics.ts`](../src/checker/statics.ts)), and only the pieces around what is new are worked out again, down to the table. If that is not enough the area is widened, and at last everything is worked out. Neither the shortcuts nor the solver are trusted:

- **A stage holds** only when the forces, added up again for every piece of the stage, balance to within 0.01 mN in all and keep their limits. The lightest pieces weigh about a hundred times that.
- **It fails** only when one motion of the pieces is found in which the weights do more work than all forces of the stage can resist. Such a motion proves it, however it was found.
- **Otherwise** the answer is `unknown`.

Tests compare this with the whole calculation. No force above 100 N is looked for: with larger ones the solver loses its precision.

**Constants**

| Constant | Value | Source |
|---|---:|---|
| Grip of a stud, each spot | 980 mN | Measured for both papers |
| Weight | 0.91 g for each cm³ of the drawn shape | The average over the eight bricks weighed in arXiv 2402.10711, table I; each is within 8% of it. ABS is 1.05, but LDraw's walls are a little thick |
| Gravity | 9.81 m/s² | |

**Why there is a band of `unknown`.** Bricks differ, and nobody has published the grip of clips, hinges and pins. So a stage passes only if it holds with *little* grip, and fails only if it does not hold with *much*:

| | Little | Much |
|---|---:|---:|
| Studs, of 980 mN | 0.8 | 1.25 |
| Pins, bars, axles, clips, hinges, balls, of 980 mN | 0.1 | 2 |
| Joints that nobody described | none | as one body |

Our own choice, not measured. A build whose center of gravity is less than 2 LDU outside its base is `unknown` too.

**What to do about `unknown`.** It should be rare. Of 14 published models with clips, hinges or pins, 7 passed and 6 failed for other reasons; the one `unknown` stood too close to tipping over. None hung on the grip of such a joint. Pieces weigh little, and a tenth of a stud's grip carries most of what hangs on a clip. The finding names the joint. Put a stud or a support beside it, or make what hangs there lighter or shorter.

While the finished build fails, the steps towards it are not looked at, and after three failing steps the rest is left; the summary says so. A finished build that is only `unknown` has all its steps looked at.

## Order

Per step, with sub-assemblies built on their own first and then put on as one:

- **Each piece joins something**: what stands, or another piece of the step. The finding says to which step to move it.
- **Or it lies on the table, and a later step joins it to the rest.** That is how many real booklets start, so it is `accepted`; if it takes longer than the next step, the message says which one, as a hint to join sooner. Whole groups that stay loose for long are listed by [`--look`](designing.md#what-to-look-at).
- **Each piece has a way in.** It goes straight onto its joint, a peg only along its hole, past everything that is there. The step's pieces may go on in any order that works. The finding names what bars the least blocked way, and the step to move the piece to, or the piece that should wait. Such a move is only suggested after the rule has passed it.

**One turn is allowed on the way in**: straight onto the joint, after coming in from any free side. Straight all the way would refuse what hands do easily, such as a flower on a baseplate far below a lamp that hangs over its edge.

Directions tried: along the piece's own joints, and the 26 of a cube's faces, edges and corners. Clips, hinges, balls, tires and matching halves snap or bend, so the two parts of such a joint are never in each other's way. The first direction tried is therefore the one they come apart in: a bar through the mouth of its clip, and the halves of a hinge or ball away from each other.

`waysIn(build, library)` gives the way in of every item as plain data, for showing it.

## Inventory

Takes a list of `{ part, color, count }`, or the file of `npm run inventory`, of which `count` is used ([inventory.md](inventory.md)). Ids are compared by `library.canonical`. For each part and color that is short it says how many, which pieces use it, and in which other colors the same part is left over.

A torso, legs or a head that looks different from what is drawn passes only when the build names the real piece ([`yours`](build-format.md)) and the list has it under `from`, for that part or, when LDraw has its print by now, with that part as its `plain`. It is `accepted`, with its name in the catalog, and the summary says how many there are.

## When not to trust it

- **At rest only.** Nothing is said about play, a knock, carrying it, or pressing the next brick on.
- **Rigid parts only.** Hoses, strings, cloth and rubber are taken as drawn, so a bent hose that touches is a collision. A long plate does not sag.
- **A clip or ball never pops out sideways**, though a real one does under a load far above what these builds weigh.
- **Weights are estimates.** Metal, rubber and hollow parts are weighed as ABS of the drawn shape. A pass says nothing about how close the build is to tipping.
- **Slopes lying on slopes** do not count as support: only faces square to an axis of one of the two parts do.
- **The table has no friction**, so legs that would spread are held by their joints alone.
- **Collisions make the other rules unreliable** where they are: mend them first.
- **Descriptions can be wrong or missing.** Many of LDraw's parts have none. A wrong one gives a wrong answer without a warning.
- **Small things can slip through.** Collision tries lines 1 LDU apart, the way in lines 2 LDU apart.
- **A way in that needs two turns or a twist** counts as none.
- **Room for fingers** is not looked at.
- **Parts that need force to go together** come out as a collision, unless they are in the list of known overlaps.
- **Dense Technic is slow.** Some 800 beams, pins and axles close together take 3 to 4 minutes, more than the minute that is aimed for (see Speed). The answers are as good as any.
- **Suggested moves look at the pieces as they stand.** A move clears the pair and runs into nothing else, but it may not be what the design wants.

## Speed

The command with all rules but the inventory, in seconds, on this project's Mac (8 cores, one used, other work running):

| Build | First time | The same again | One piece less in the middle step |
|---|---:|---:|---:|
| `examples/cottage.json`, 49 pieces in 15 steps | 0.9 | 0.3 | |
| A wall of 505 bricks in 51 steps | 4 | 1 | 2 |
| `designs/whale-first.json`, 571 pieces in 110 steps, 10 assemblies | 13 | 3 | |
| Two rough whales on one floor, 704 pieces in 79 steps | 18 | 2 | 3 |
| The same with an arm that is `unknown` | 28 | 7 | 14 |
| Two canal houses on one floor, 928 pieces in 78 steps | 14 to 22 | 2 to 4 | 7 to 9 |
| The lower 800 pieces of set 10174, in 80 steps | 160 to 235 | 80 to 180 | 105 to 185 |

The last one is as hard as it gets: beams, pins and axles close together, 21 collisions, and 206 pieces that hang on axles, so nearly every stage takes two large calculations.
