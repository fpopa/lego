# The Day Shift

![A small gilded theater: on the stage shines a sun with a face, and in the cellar below somebody polishes the moon](../builds/the-day-shift/cover.jpg)

In the smallest theater in town the sun goes up on time, because somebody behind the stage turns the sky. While the sun is on, the moon hangs in the cellar and is polished for the evening.

797 pieces of 93 kinds, 153 steps, six sub-assemblies: the sky with the sun in it, the crank, the stage, the top of the front, and the roof. Sixteen boxes together have every piece: 10698, 10713, 11036, 11040, 11045, 11198, 11206, 31010, 40904, 60304, 60411 twice, 60442, 60447, 60455 and 60491. The freight train (60509) and the tracks (60205) stay whole. All five rules of the checker pass, nothing is `unknown`, and nothing lies loose for more than 4 steps. Made by `designs/day-shift.ts`; `npm run app -- designs/day-shift.json --open` shows the steps.

## What is on it

| Side | What is there |
|---|---|
| Stage | A tree, a hill and a house with its light on, all in front of the sky; a curtain in folds, held aside by golden cords; ten footlights |
| Boxes | Two of the audience, one with binoculars |
| Front | A gilded gable with a laughing and a crying mask, two flags, and a poster for each half of the day: a small sun and a small moon |
| Cellar | Whatever is not on stage, a mop, a bin, and tea on a table |
| Back | A gallery with a ladder, the wheel and the one who turns it; on the grass a cloud, two bolts of lightning and a crate of stars for other plays |
| Left and right | The programme, and somebody who reads it; the stage door with its lamp, and somebody with a flower |

![Dusk, and night](images/large/day-shift-night.jpg)

## The sky

The sky is a disc of bricks almost as high as the house, day on one half and night on the other. It hangs on one axle, which runs through two bearings in a post at the back and ends in a wheel.

- **Checked:** no piece touches another at 72 places, every 5 degrees all the way around. A test repeats every 15 degrees, and that everything is joined there.
- **Balanced, by calculation:** the sun is heavier than the moon, and at first the sky would have rolled over to night by itself. Two clouds beside the moon and a narrower rim above the sun put the center of gravity 0.6 mm from the axle, where it had been 4 mm.
- **Not tested:** with real bricks, and so whether the friction of the axle holds the sky wherever you leave it.
- **Not tested:** the room for the sky to turn. It is calculated only, from the drawn shapes, with no allowance for how real pieces sit. This is why the build is in the app and not on the showcase page.
- The moon sleeps, and is the right way up only on the stage.

![From behind: the gallery and the wheel](images/large/day-shift-back.jpg)

## How it is made

- The stage, the top of the front and the roof are each built on the table and then go on in one piece. The roof comes off again, to look at the sky from above.
- The sky goes in from the front, before there is a stage.
- The boxes stand on 2 x 4 bricks that reach out of the front, with red slopes under them.
- `designs/people.ts` puts a minifigure together and gives it something to hold.

## What two judges said

They gave 3.63 and 3.75 of 5, beside official sets of its size, and liked most that the one off duty is polished, the two faces, and the front of the stage. Mended after that: the gaps below the edge of the roof and beside the masks, magenta strips that belonged to nothing, posters nobody could read, a bare opening at the back, and a crank that did not look like one. It has not been judged again.

## Weak points

- The red side walls are plain.

- By day the back of the sky can be seen from behind, with its rows of plain bricks, and so can white and blue bricks in the night that hold the moon and its clouds.
- While the sky turns, light shows past its steps.
- The clouds of the night are square, because they are also its weights.
- Five of the six people wear shirts that are drawn plain. The real ones have stripes, pockets or a print, and the steps say so.
- Studs show on the sun, the hill and the grass, on purpose.
