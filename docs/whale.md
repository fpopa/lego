# The White Whale Who Came Home

It passes all five rules. A judge who had not designed it gave its first version, with another floor, 3.1 of 5, and 2 for finish; the bar is 4.0 with nothing below 3. So it was left aside at first, and the [canal street](street.md) was designed next. Since 2026-12-31 it is among the finished builds, as it was: the owner wanted it there. What would make it better is under [Taking it up again](#taking-it-up-again).

![Six sides](images/whale.jpg)

The whale that once sank ships now carries a lighthouse on its back, to bring them home. Its keepers live in its belly: lift the island off to look in.

575 pieces of 85 kinds, 109 steps, 10 sub-assemblies; 33 cm long, 23 cm high, 21 cm across the flippers. Twelve boxes together have every piece: 10713, 11036, 11040, 11045, 11206, 40904, 60304, 60411 twice, 60442, 60455 and the freight train, 60509. All five rules of the checker pass, and nothing is `unknown`. Made by `designs/whale.ts`; `npm run app -- designs/whale.json --open` shows the steps.

![The home in the belly, with the island off](images/whale-inside.jpg)

**To play with.** The island lifts off by the tower: four studs hold it, on a smooth rim. The flukes and the flippers move on hinges and clips. The boat comes off the water.

**How it is made**

- The snout is two curved slopes hung on the front of the head, sideways. Bricks pointing forward carry them.
- The belly climbs to the tail on three inverted wedges, each a step higher than the one before.
- The teeth hold up the head.
- The chin goes on from below.
- Two thick slabs make the base. Plates in their pockets tie them together and hold the sea.

**Weak points**

- The flanks are still brick walls, with steps toward the tail. The waves and flippers cover the lowest ones only.
- The flukes lie flat. Their hinge clicks in steps of 22.5 degrees, and one click up looks like a bird.
- The flukes and the sea show their studs: white and turquoise have few tiles.
- The flippers sit in clips. The checker says they hold; a hand may push them down.
- The checker looks at a build at rest. Lifting the whale by its body or its flippers was not tested: move it by its base.
- Both figures wear the same rescue uniform, the only one in the boxes.

## A floor that holds the walls

Since 2027-01-01 the whale has another floor. The first design is kept as `designs/whale-first.ts`, with its build file.

In the first one no plate crossed from the floor of the home to the walls. So both walls, 26 and 30 pieces, lay loose beside the middle for 15 steps, and the floor was in two halves for five. Now dark plates two studs wide reach from under the floor to under the walls, and a brown plate crosses the middle of the floor. Each wall is joined in the step that begins it, and `--look` names nothing loose.

| | `whale-first.ts` | `whale.ts` |
|---|---|---|
| Pieces | 571 | 575 |
| Steps, of them in the body | 110, 33 | 109, 32 |
| Lowest edge at the water, on the side of the boat | Black at the back, dark gray in front | All dark gray |
| Lowest edge at the water, on the other side | All black | Black at the back, dark gray in front |
| White edge above it, on the side of the boat | Joints after 6 and 12 studs | Joints after 4, 8 and 12 |
| Floor of the home | Two joints in one line | Three joints, no longer in one line |

Only the two layers of the floor differ. Everything above them is brick for brick the same, and the same twelve boxes have every piece. In the first step eight plates lie side by side; the second step locks them.

**Also tried:** white plates two studs wide on top of the floor, across the same joint. That takes 569 pieces and leaves the outside as it is but for the joints in the white edge on the other side, but the home gets a white strip along both walls. Building the furniture before the walls, with the pieces of the first design, mends the floor only: the walls still lie loose for 12 steps.

## Taking it up again

`designs/whale-low.ts` is a second shape, without sea, island or room: its stand-ins use pieces that are not in the boxes, and it has only been checked for collisions.

![Old and new: face and tail](images/whale-low.jpg)

**Keep**

- The line of the head from the first bare body.
- The low waterline. The whale is cut off at the water, so half of the plain wall is gone.
- Flukes whose curved edge leads, with a notch between them, on a stalk that rises from the water.
- The 6 x 6 dome in the ring of the two round brow corners, and the boomerang as an eyebrow.

**Missing**

- From the front the low whale looks like an armored vehicle: upright round corners and a flat panel.
- The fins are pucks, and the tops of the flukes are a patchwork.
- The boxes hold 453 white pieces, but few curves and hardly any tiles: 5 of 1 x 2, 1 of 1 x 4, none of 2 x 2 or 2 x 4.

**What would solve it.** All white: a dozen 2 x 4 or 2 x 2 tiles for the flukes, a pair of large wedge plates for swept fins, about eight 2 x 2 or 2 x 4 curved slopes for the flanks, and round corners two or three bricks high for the front of the head.
