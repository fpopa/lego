# The Stand-in

![Six sides](images/small/clock.jpg)

The cuckoo has gone travelling, so a frog does the hours. It has a balcony, a lily pad, and a pizza for a pendulum. Around the back is the cuckoo's room, with a map on the wall, a telescope, and an egg that somebody should look after.

171 pieces of 47 kinds, 45 steps, four small sub-assemblies: two halves of the roof and two weights. Two boxes: 31010 and 40904. All five rules of the checker pass, nothing is `unknown`, and nothing lies loose on the table. Made by `designs/clock.ts`; `npm run app -- designs/clock.json --open` shows the steps.

![The cuckoo's room, with the door open](images/small/clock-room.jpg)

## What moves

A test tries each of these for collision and connection:

- **The hands** turn on one stud: all twelve full hours, and 3:15, 3:30 and 3:45. It is built at five to one, and one o'clock is a cookie.
- **The pendulum** swings 40 degrees to each side.
- **The door** at the back opens outward, to 90 degrees. The post beside it stops it there.
- **Not tested:** any of it with real bricks. Nor does anything drive the clock: you turn the hands yourself.

## How it is made

- Four red bricks in the front wall have studs on their side. Four 4 x 4 plates hang on them, and the dial is built on those, facing you.
- The dish stands two plates in front of the board, so that the tiles of the hours can run under its edge.
- Each hand ends in a plate with a tooth, for the point.
- Each half of the roof is a 6 x 8 plate that grips the bar of a hinge plate with one clip. So the slope can be any angle; it is 47.3 degrees, just clear of the gable.
- The doorway behind the frog is red, because green stands out against it.
- The frame of the door is set with its lip to the inside. The other way around, the door would open only into the egg.

## Weak points

- The hours are tiles without numbers: neither box has any.
- The frog and the pendulum's arm stand half a stud left of the middle. The only 2 x 2 plate with a stud in its center carries the hands.
- Each half of the roof hangs on one clip, at the back. It rests on nothing at the front, so it can be pushed up or down.
- The hinges show at the back, under the ridge.
- The hands are thick: three plates, one on the other.
- Studs show on the balcony, on the roof, and on the foot at the back.
