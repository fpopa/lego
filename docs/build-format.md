# The build format

One JSON file describes one build: which pieces, in which color, where, and in which order they go on. The checker, the renderer and the app all read it. The types and the validator are in [`src/format/build.ts`](../src/format/build.ts); small examples are in [`examples/`](../examples).

```sh
npm run validate -- examples/gate.json
```

## Units and axes

The same as LDraw's, so a part's position here is its position there, with no conversion anywhere.

- **Unit: LDU.** 1 LDU is 0.4 mm. A 1 x 1 brick is 20 wide, 20 deep and 24 tall; a plate is 8 tall; a stud is 4 tall and 12 across.
- **Axes: right-handed, and `-y` is up.** With `x` to the right and `y` down, `z` points away from the viewer. A brick on top of another has a `y` that is smaller by 24.
- **Origin of a part:** where LDraw put it. For most bricks and plates that is the middle of the top face, without the studs. So a plate at `y: 0` fills 0 to 8, and a brick standing on it is at `y: -24`. `npm run part -- 3001` prints any part's extent and connection points.
- **Front: the side facing `-z`.** That is what the renderer calls the front, with `+x` on the right.
- The build may sit anywhere; nothing has to be at 0.

## The file

```jsonc
{
  "format": "brick-build",
  "version": 1,
  "title": "Small gate",
  "description": "What it is, and its story.",
  "steps": [ /* the build itself */ ],
  "assemblies": { "pillar": { "title": "Pillar", "steps": [ /* ... */ ] } }  // optional
}
```

**Steps** are the building order. Each has `add`, the pieces it puts on (at least one), and may have a `title` and a `note`. A piece exists because a step adds it, so no piece can be missing from the instructions.

**A piece** in `add` is a part:

| Field | Meaning |
|---|---|
| `id` | Unique within its list of steps. Letters, digits, `-`, `_`, `.` |
| `part` | LDraw id in lower case, without `.dat`: `"3001"` |
| `color` | LDraw color code: `4` is red. 16 and 24 are LDraw's placeholders and are refused |
| `yours` | Optional, for a torso, legs or a head whose print LDraw lacks, or lacked when the build was made: the real piece to take. `part` is its number in Rebrickable's catalog, `look` what one sees on it, in our own words, to follow "Yours has": `"blue overalls"`; left out when there is nothing to tell it by. `arms` and `hands` are LDraw colors, where they are not the torso's |
| `position` | `[x, y, z]`, LDU |
| `rotation` | Optional, see below. Left out: not turned |

or a sub-assembly, with `assembly` (its key in `assemblies`) in place of `part` and `color`. An assembly has its own steps and its own origin, may contain other assemblies, and may be placed many times; it is built on its own and then put on as one. Each placed copy uses its own pieces.

**`rotation`** is nine numbers, a 3 x 3 matrix row by row, the order LDraw uses:

```
[a, b, c,  d, e, f,  g, h, i]     x' = a*x + b*y + c*z + position.x
                                  y' = d*x + e*y + f*z + position.y
                                  z' = g*x + h*y + i*z + position.z
```

It must be a pure rotation: not mirrored, not scaled. Write at least 6 decimals (`0.707107`, not `0.71`). A quarter turn around the vertical is `[0,0,1, 0,1,0, -1,0,0]`.

## Naming a piece

`flattenBuild` resolves the assemblies into a plain list of pieces in building order. Each gets a `path`, the ids from the build down, such as `pillar-left/upper`. It is unique, so it is the name to use when reporting something about a piece. `steps` says when it goes on: `[1, 0]` is the first step of an assembly that the build's second step adds.

## What the validator covers

`parseBuild` checks the shape of the file, ids, rotations, and that assemblies exist, are used and do not contain themselves. It reports every problem with its place. `checkPieces` checks that LDraw has each part and color, and names the new id of a renamed part. Whether the pieces fit, hold and can be put on is the checker's work, not the format's.
