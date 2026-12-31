# The inventory of your sets

Turns set numbers into one list of pieces, named the way builds name them: LDraw part and LDraw color ([build format](build-format.md)).

```sh
npm run data:sets                                         # once: downloads the catalog of sets
npm run inventory -- 60411:2 40904                        # a report to read
npm run inventory -- 60411:2 40904 --list                 # every piece by shape and color, the most first
npm run inventory -- --mine --list                        # the same for the sets in the app
npm run -s inventory -- 60411:2 40904 --out pieces.json   # and the data itself
```

`--mine` in place of the numbers counts the sets in [the app](home.md#your-sets), without those that are switched off there. It names both on the error output, so `--out` and `--list` stay clean.

A set is `<number>[@<version>][:<boxes>]`. The number is the one on the box (`60411`) or the catalog's (`60411-1`). `60411` means `60411-1`; where several sets share a box number, as minifigure series do, `sameNumber` lists the others.

In code it is `countPieces(sets, catalog, library)` in [`src/catalog/inventory.ts`](../src/catalog/inventory.ts), which also holds the types. It takes any set in the catalog, and throws one error that names every set it cannot find.

## The list

```jsonc
{
  "catalog": "2026-12-29",                              // the day of the catalog's data
  "sets": [{
    "set": "60411-1", "name": "...", "year": 2024,
    "boxes": 2,                                         // how many you have; the numbers below are for one
    "listed": 87,                                       // its size according to the catalog
    "count": 87, "unsure": 0, "spare": 1,
    "versions": [1], "sameNumber": []                   // and "version", when one was asked for
  }],
  "pieces": { "count": 174, "unsure": 0, "spare": 2 },  // everything, all boxes
  "lines": [{
    "part": "85984", "name": "Slope Brick 31  1 x  2 x  0.667",
    "color": 4, "colorName": "Red", "kind": "slopes",
    "count": 0, "similar": 2, "unsure": 0, "spare": 0,
    "from": [{ "part": "85984pr0044", "name": "...", "match": "print", "count": 2, "unsure": 0, "spare": 0 }]
  }],
  "unmapped": [{
    "part": "93560", "name": "Helmet, Sports [Plain]",  // Rebrickable's number
    "color": 368, "colorName": "Neon_Yellow", "kind": "minifigure",
    "reason": "no-shape", "ldraw": "93560",
    "count": 2, "unsure": 0, "spare": 0
  }]
}
```

There is one line for each part and color. Its numbers never overlap:

| Field | Pieces |
|---|---|
| `count` | Exactly this part in this color. **What a build may rely on** |
| `similar` | Of this shape, but not quite what is drawn. `from` says why, in `match` |
| `unsure` | In some versions of the set only, see below |
| `spare` | Extras the catalog marks as spare. A box may hold others |

`match` is `exact`, or for `similar` pieces:

- `print`: the piece has a print that LDraw lacks. The shape is right, the picture is missing.
- `mold`: LDraw lacks this version of the mold, and another is drawn. Details may differ.
- `assembly`: a minifigure's legs, or its torso with arms and hands. LDraw's is in one color; the name in `from` tells the real colors, and `arms` and `hands` there give them as LDraw codes where they are not the torso's.

A build may use a `similar` torso, legs or head on purpose, by naming the real piece from `from` ([`yours`](build-format.md)). It is counted against that piece's own number.

LDraw draws more prints with every release, and such a piece is then `exact`, on a line of its own. `plain` in `from` names the part without the print. A build that names the piece and draws it plain stays right, whichever release was downloaded; the piece then no longer counts as an exact one for the same build. A number that the catalog itself drops is reported as missing, with the number: nothing says which piece it became.

`kind` is one of `bricks`, `plates`, `tiles`, `slopes` (curved ones and wedges too), `round`, `wheels`, `windows`, `technic`, `minifigure`, `special`, and `other` for what does not go with normal bricks: Duplo, stickers, books, cases. It follows Rebrickable's part categories ([`kinds.ts`](../src/catalog/kinds.ts)).

**`unmapped`** pieces cannot be placed in a build. `reason` is `sticker`, `no-shape` or `no-color`. `ldraw` is LDraw's number for the part when it has one that the downloaded library lacks. `color` is missing when LDraw does not have the color.

**One id per shape.** LDraw has renamed parts, and second numbers for one shape: `3556` is `3001`. The list always uses the last one, `library.canonical(id)`. Whoever compares a build with the list must pass the build's ids through it too.

## How the catalog is read

- **Versions.** 1,311 sets have more than one inventory, because the contents changed over the years or were entered twice. Nobody can tell from the number which one is in the box, so `count` is what all versions have, and the rest of the largest is `unsure`. For half of these sets of 20 pieces or more, at least 97% is certain; for a few, such as 10030-1, made in old and in new grays, little is. Name the version (`10030@2`) to count that one. Empty versions are passed over.
- **Minifigures** have inventories of their own; their parts are counted as pieces.
- **Sets inside sets** are opened, to any depth. The listed size leaves them out, so a gift pack counts more than it lists.
- **Other differences from the listed size** are the catalog's: about 1,400 of the sets with one version differ, most of them such packs.
- **From part to LDraw part**, the first that the library has: Rebrickable's own mapping; the same number; for a print, the part without it; another mold of the part, over any number of steps; for legs and torsos, the plain LDraw ones, by the scheme of Rebrickable's numbers. "Alternate" parts, which only often work in place of each other, are not used.
- Over the catalog's sets from 2020 on, 97% of the pieces are exact, 1.7% similar, and 1.1% have no shape.
