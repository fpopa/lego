# The Gold Tooth

![Six sides](images/small/tooth.jpg)

One tooth in the crocodile's mouth is of gold, and the crocodile is asleep. So the burglar takes a crowbar and a sack, and tiptoes in. From the other side, that eye is open.

127 pieces of 36 kinds, 32 steps, two sub-assemblies: the burglar and the head. Three boxes: 10698, 60455 and 40904. All five rules of the checker pass, and nothing is `unknown`. Made by `designs/tooth.ts`; `npm run app -- designs/tooth.json --open` shows the steps.

![The other side](images/small/tooth-eye.jpg)

## The mouth

![Shut, without the burglar](images/small/tooth-shut.jpg)

The head turns on two hinges that click every 22.5 degrees. It is built at 45.

- **Checked:** without the burglar, collision and connection pass at eleven places from shut to 45 degrees, every 4.5 degrees. A test repeats it. The head also stays up at 22.5 and 45, by the checker's estimate of what a hinge holds.
- With the burglar in it, the mouth fits at 45 degrees only. One click further down, the teeth are in the burglar's shirt.
- At 67.5 degrees the head would run into the back.
- **Not tested:** any of it with real bricks.

## How it is made

- The upper teeth are brackets. Each hangs from the edge of the jaw by its plate, with the flap down.
- The nostrils are the square holes in the backs of two headlight bricks. The eyes sit in the fronts of two more.
- The jaw is one stud narrower on each side at the tip than at the cheeks, and the top of the snout slopes to the front and to the sides.
- Four curved bricks lie across the body and make the round back. Under it, four bricks that slope inward make the belly.
- The head is built level and then put on at an angle. For that a sub-assembly can now have a frame of its own ([designing.md](designing.md)).

## Weak points

- The burglar's shirt is drawn white. The real one has the black stripes of a prison shirt, and the step says so.
- The legs are stacks in three greens. There are no curved pieces in these colors.
- The upper teeth show their hollow side from below.
- The gold is plain yellow: none of the three boxes has a tooth in real gold.
- Studs show on the head, the tail and the feet, on purpose.
