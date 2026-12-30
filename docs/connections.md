# Connection points

LDraw files only draw a part. How it connects comes from the [LDCad shadow library](https://github.com/RolandMelkert/LDCadShadowLibrary): for many LDraw files it has a file of the same name with lines like `0 !LDCAD SNAP_CYL [gender=M] [secs=R 6 4]`, "a round peg of radius 6, length 4", which is a stud. [LDCad's page](https://www.melkert.net/LDCad/tech/meta) describes the lines. `library.connections(id)` reads them ([`src/ldraw/connections.ts`](../src/ldraw/connections.ts)), then [our own data](#our-own-data) for the parts of the sets this project was made with.

## The four kinds

Counted over all 20,549 real parts of LDraw's 2026-11 release with `npm run survey`. **15,832 of them (77%) have at least one connection described.**

| Kind | Found | What it is |
|---|---:|---|
| `cylinder` | 287,706 | A peg (`male`) or hole (`female`): studs, tubes, pins, axles, bars. A row of sections, each round, axle-shaped or square, with radius and length |
| `clip` | 2,613 | Grips a round peg of its radius from the side |
| `generic` | 1,619 | Anything else with a counterpart: ball joints, window glass, train couplings |
| `fingers` | 1,014 | Interlocking hinge fingers, turning around their axis |

By cross-section there are 625 distinct shapes, but few matter: studs (male round r6), the holes that take them (female r6, round or square), bars and hollow studs (r4), clips (r4), pin holes (r8 + r6 + r8), axles and axle holes.

126 `group` names mark shapes that fit only their own counterpart, such as `hgBrC` for the two halves of the classic brick hinge.

## How to use them

- `position` is where the shape starts and `axis` the unit direction it runs in, in the part's own frame. A stud's axis points out of the brick; a hole's points into it. So a stud sits in a hole when both have the same position and axis. For `generic`, `position` is the middle.
- `rotation` is the full orientation, needed for axle and square shapes.
- `closed` ends let nothing through. `slides` means the other half can sit anywhere along the shape.
- **An empty list means nobody has described the part**, not that it connects to nothing. A checker must say "unknown" there.
- Shapes with a `group` match only the same group.
- Holes are described where a stud can sit, not as the space that is empty: a tube between four holes, for instance, is not its own hole. So a missing match is not proof that two parts do not connect.
- Parts may have more shapes than are useful: the small peg under a 1 x 2 plate (male r4) is listed too.

## How they are read

A part inherits the connections of every file it is drawn from, placed as it places the file; then the lines of its own shadow file add to that or clear it. That is how nearly every part with studs gets them, from `stud.dat`.

- **Stretched files lose their shapes.** LDraw parts stretch a stud or a peg to draw something else. A shape survives scaling only as its `scale` property allows.
- **Mirrored files keep them.** LDCad's page gives `mirror=none`, drop it, as the default for clips and fingers. We keep them, and correct the rotation, because their mirror image is the same shape; an explicit `mirror=none` is obeyed. Generic shapes are kept only when round.
- **`SNAP_INCL`** takes the other shadow file's own lines and those it includes, but not what its part inherits. The page says "non recursively"; without following includes, parts that include `3003.dat` would get nothing.
- **`grid` has a second form** the page does not mention: three counts and three steps, for x, y and z.
- **Fingers are centered on their position** unless the line says `center=false`. The page gives the opposite default, but then they would stick out of their parts: of 281 finger shapes, 190 fit inside their part only when centered, 3 only when not.
- **Repairs:** 7 files have a mirrored or inexact `ori`; the axis is kept and the rest made a true rotation. A shape described twice at one place is listed once.
- `MIRROR_INFO` and `HINTS` are for LDCad's editor and are skipped. An unknown `SNAP_` line is an error, so an update of the library cannot lose shapes silently.

## Our own data

The builds in this repo are made from [14 sets](../README.md#the-sets-they-are-made-from), "our sets" below. The shadow library left out 23 of their parts, described others by their studs only, and has a few holes that grip nothing. [`src/ldraw/own-connections.ts`](../src/ldraw/own-connections.ts) mends that, by LDraw file name: `add` holds lines in the shadow library's notation, `drop` the positions of shapes to remove. It is applied after the shadow file of the same name, and parts that use the file inherit it. When a `drop` finds nothing, reading the part fails: the shadow library has changed there, and the entry should be looked at again.

**Every part of our sets is described.** `library.note(id)` marks those that are described but do not hold a build together:

- `accessory`: a tyre, a pane of glass, a visor, a train wheel. `with` lists the parts it goes with.
- `top only`: has studs above and nothing that grips below, such as a baseplate.

How the points were found:

- **Holes for studs** come from the part's surface: a place where a stud of radius 6 and length 4 is free to enter and is touched on opposite sides. [`test/library/stud-fit.ts`](../test/library/stud-fit.ts) computes that, and a test compares it with the described holes of every owned part.
- **Not counted as holes**: places half a stud off, between the tubes and walls; notches that let the stud of a neighbour pass; curves of arches that happen to be as wide as a stud. The test lists the parts where that was decided by eye.
- **A hole that touches a stud on no side is dropped**, as in the open middle of 45677. One that touches it on one or two sides stays: other studs of the same brick hold it there.
- **Pairs** (tyre and rim, glass and frame, visor and helmet, trigger and blaster) have a `group` of their own. Their places are those of LDraw's own assemblies, such as `42610c02.dat`, those that a drawing's header names, as for the second pane of 73878, or the pivots drawn on both parts.

Only holes for studs are checked against the shape. Clips, pins, bars and pairs were found by going through the owned parts' drawings, and tests join one of each kind. **A part from a set that we do not own yet may still be missing points**: add the set to `test/library/owned.ts` and the tests name the parts to look at.

The shadow library is under CC BY-SA 4.0, and so is what is derived from it, such as a table of connections. Two things in `own-connections.ts` are: the ends of train tracks, and the second window of 73878. That file therefore carries the same license, not the MIT license of the rest ([ATTRIBUTION.md](../ATTRIBUTION.md)).
