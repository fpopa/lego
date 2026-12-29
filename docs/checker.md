# The checker

Decides whether a build can really be built. Plain code: the same file always gets the same answer.

```sh
npm run check-build -- examples/gate.json          # for reading
npm run check-build -- examples/gate.json --json   # for a program
```

In code: `checkBuild(build, library)` in [`src/checker/check.ts`](../src/checker/check.ts), after `parseBuild` and `checkPieces`.

Each rule answers `pass`, `fail` or `unknown`, with findings. A finding names the pieces by path, says what is wrong and where, and, where it can, which move would mend it. Positions and moves are in the build's own frame, in LDU: a piece inside a turned assembly has to be moved in the assembly's frame. The build's verdict is the worst of its rules'. Exit code: 0 pass, 1 fail, 2 not a valid build file, 3 unknown.

**`unknown` is not a pass.** It means the data cannot tell, and the finding says what is missing.

Stability, order and inventory are not checked yet.

## Collision

No two pieces may take up the same space. Both real shapes are cut by lines 1 LDU apart in three directions; where a stretch of a line is inside both, the distance from its middle to the nearest face of either part gives the overlap's thickness.

| Limit | LDU | Why |
|---|---:|---|
| Any two pieces | 0.5 | 0.2 mm. Parts in their proper places overlap by 0: measured on studs, clips, bars, tires on rims |
| Pieces that are joined | 1 | A pin's lip and snug fits are drawn as overlaps: pins up to 0.5, hair on a head 0.8 |
| Hips, arms, wrists | 1.5 | LDraw's hips overlap the legs by up to 1.3 when the legs swing |
| Ball in socket | 2 | The old tow ball (3731 in 3730) overlaps its socket by 1.7 |

So a brick that is 1 LDU too low is caught, and the drawing's own inaccuracy is not.

`unknown` here means that a drawing has faces missing where the two parts meet, so that its inside cannot be told from its outside.

## Connection

Every piece must be joined to the rest. Two pieces are joined

1. **by described connections**: a stud, pin, axle or bar in a hole of its size, a clip on a bar, hinge fingers, a ball in its socket, matching halves ([connections.md](connections.md)). Axes within 0.5 LDU and 1.5 degrees; studs pushed home within 0.5 LDU, pins with a base within 2; at least 1 LDU of grip.
2. **by shape**, where the descriptions do not join them but the shapes prove it: a described peg is touched on all sides (no gap over 112 degrees) and pushed home, such as a round plate between four studs; or neither piece can move in any of 26 directions, such as a tire on its rim.

The largest group of joined pieces counts as "the rest"; every other group is a finding:

- `fail` when nothing could hold it. The message says what it touches, and the shortest move, up to 12 LDU, that would join it.
- `unknown` when something may hold it: a part nobody described touches another, a part with described studs but no holes stands on something, or a peg sits snugly where no hole is described.

## When not to trust it

- **Grip is not measured.** One stud counts as joined, however heavy the rest is. That will be the stability rule's.
- **Descriptions can be wrong or missing.** 23% of LDraw's parts have none, and some have only their studs. A wrong one gives a wrong answer without a warning.
- **"Pass" on collision is about shapes at rest.** Whether a piece can be brought there is the order rule's.
- **Rigid parts only.** Hoses, strings, cloth and rubber are taken as drawn, so a bent hose that touches is a collision.
- **An overlap under 1 LDU wide in two directions can slip through** between the lines.
- **Parts that need force to go together** in reality, such as a head pushed up by a neck bracket (3838 on 3626: 0.9), come out as a collision.
- **Suggested moves look at the pieces as they stand.** A move clears the pair and runs into nothing else, but it may not be what the design wants.

## Speed

On this project's Mac (8 cores, one used): a wall of 505 bricks in 1 second, set 7140 (291 pieces of many kinds) in 2, set 10174 (1,214 pieces) in 13. Builds with many mistakes are the slow ones, since every finding looks for a way out.
