# How far `--look` agrees with judges

`npm run design -- <design> --look` lists narrow gaps, plain walls and bare studs. [`designing.md`](designing.md) says how to use it. This page says how much to trust it.

## What it was set against

Ten reports: two judges each on five versions of three builds, the sewing machine, the street before and after its last changes, and the tug before and after. The judges were agents that saw pictures and a short text about the build. Every place they named was written down first, and then looked for in the lists.

**This is a small sample, and the agreement is a best case.** The limits, such as how narrow a gap is, were settled with these same five versions in view, and nothing was held back to test them on. The two judges of one version often name the same place, so ten reports are fewer than ten opinions. The whale is left out: only a summary of its judges is kept, in [`whale.md`](whale.md).

## What was kept

| Measure | Places judges named | In the first eight of the list | What it missed |
|---|---:|---:|---|
| Plain walls | 9 | 8 | The narrow piers at the back of the street |
| Bare studs | 5 | 4 | The studded door of the cheese house, which comes ninth |
| Narrow gaps | 6 | 3 | Two on the sewing machine: the small notches at the diamonds, and the slot under the head's cap. Of the recess under the first tug's island it marks one end only |

- **Plain walls agree best.** The cottage, the hull, the pillar and the table's sides are at or near the top. It also lists the edge of a quay and the flat side of a roof, which nobody minded.
- **Bare studs are found, but not whether they are meant.** The largest on each list are meadows, fields and water. One judge called the sewing machine's fields meant, the other said they read as a baseplate. The ones to mend are the small groups further down, such as the row of 8 under the first tug's island.
- **Narrow gaps agree about half.** Where it finds the place it is near the top: the slot under the tug's island, which both judges named, is the first of 12. But most of the others are window reveals, railings and joints of a hinge. On the later street it lists 14, and no judge named one.

**The totals say nothing.** The street's gaps went from 13 to 14 and its bare studs from 245 to 243 between the two versions, while the judges stopped naming its slots and its canal. So there is no score, and there should not be one.

## Set against three later builds

The limits were not touched for these, so this is the fairer test: eight reports, two judges each on The Day Shift, The Lodger, and Afraid of the Dark before and after it was reworked. Again the places were written down first.

| Measure | Places judges named | In the first eight of the list | What it missed |
|---|---:|---:|---|
| Plain walls | 6 | 5 | The narrow white front columns of The Lodger, the left one fourteenth |
| Bare studs | 6 | 3 | A row of red studs in the slot under the theater's roof, not listed at all. Two studs at each corner of a headboard: fewer than four are not listed. The wall around The Lodger's roof, listed piece by piece from the twelfth place on |
| Narrow gaps | 3 | 0 | The holes beside the theater's pediment, the light around its turning sky, the slots at the foot of the quilt |

- **Trust the walls**, and look at every side it names.
- **Read the whole list of bare studs**, and look at edges and corners yourself. What judges mind is often two studs, or a row that the list cuts up.
- **Do not lean on the gaps.** On The Day Shift the first eight are folds of the curtain, balusters, a door and flags, which nobody minded. An empty list does not mean that there are no slots.
- **It sees nothing of what cost Afraid of the Dark most.** Its lowest score, 2.5 from every judge, was for techniques: stacked bricks, bodies that are all alike, nothing on a joint. There is no measure for that.

The sample is small here too: fifteen places, and an agent, the one that designed the three builds, decided which of them the lists name.

## Pieces that lie loose

No judge looked at this: judges see finished builds. It comes from a grill whose right half lay unjoined beside the left for three steps, which the order rule accepts. The limits were set by looking at pictures of every place in the eleven builds of [`builds/`](../builds), and that grill before its repair, where a group stays unjoined for two steps or more. They are 50 places.

| | Places | What they are |
|---|---:|---|
| Named | 11 | Five pieces or more for three steps or more: the grill, both walls of a whale for 15 steps, the front of a base for 9, and two other strips of that base, one of them for 40, a headboard for 6, the front strips of two shops with a door or a window on them, and the start of a wall with flowers. And the front half of the whale's floor, four pieces for five steps |
| Not named, two steps | 24 | Floors and first layers, where the next step or the one after locks them |
| Not named, one to four pieces for three or four steps | 15 | Single plates at the edge of a floor, between others that keep them in place, until the walls go on |

What lies loose for a single step was not counted: nearly every build starts so, and real booklets do.

- **Nothing was held back to test the limits on**, and one agent judged the pictures. They are where a gap was seen between fiddly and normal, not a measured one.
- **It counts pieces, not size or weight.** Three large plates are as few as three small ones, so a large part of a floor that waits for four steps is not named.
- **It does not know what keeps a piece in place**, such as neighbors on all sides, nor whether new pieces are pressed onto the loose part.
- **Where two groups meet, the one with fewer pieces is called loose.** It may be the better one to start from.
- **What only may hold does not count as joined**, as in the order rule. What is joined to nothing at all is the connection rule's.

[`loose.ts`](../src/look/loose.ts) works on the checker's own joints and steps. It takes well under a second, since the checker has worked out the rest.

## What was tried and dropped

- **Scattered single colors.** Two ways were tried. Small patches of a color within another marked 195 places in the five versions, mostly trim and window frames, and missed the lime ledge that both judges of the later tug named. Colors seen in only one or two places found that ledge and the first tug's teal window frames, two of the nine things named about color, among 37 that it listed. Whether a color is a leftover or an accent is for the eye.
- **Pieces that hide in no view.** There are 42 to 157 of them in each version, inside walls and floors, where they belong. No judge named one.
- **Pieces that stand alone** were not measured. The checker already fails a piece that is joined to nothing. One judge named a slab that looked afloat on the street's roof.
- **Floors and roofs** as plain faces. They are the largest faces of all: roads, pavements, table tops. Judges named two, the bare table top of the sewing machine and the roof of the first tug's cottage.

## How it works

[`view.ts`](../src/look/view.ts) works out for each point of an 800 x 600 picture which piece is seen, which of its faces, and how far away, with the camera of the renderer. [`measures.ts`](../src/look/measures.ts) reads the places from that, and [`picture.ts`](../src/look/picture.ts) draws them. There is no browser and no chance in it, so the same build gives the same list. It takes about two seconds for 840 pieces.

- What is clear counts as not there, so a gap behind a window can be listed.
- People, animals and plants are left out of the gaps and the studs.
- The same place seen from several sides is listed once, with the size from the side where it is largest.
