# The Seam

![A sewing machine sews a road into a patchwork quilt](images/sewing.jpg)

The country is a quilt, and somebody has to sew the roads into it. A sewing machine puts in the white line, stitch by stitch, and a road crew looks after the seam.

634 pieces of 99 kinds, 115 steps, three sub-assemblies: the arm, and the head and its lid in it. All five rules of the checker pass, and nothing is `unknown`. Made by `designs/sewing.ts`; `npm run app -- designs/sewing.json --open` shows the steps.

## What is on it

| Part | What is there |
|---|---|
| Machine | White and turquoise, with a grooved reel that looks like wound thread, eight stitches to choose from, a green and a red button, three vents and a hand wheel that is made to move the needle |
| Needle and foot | A gray needle that comes down onto the road, and a black foot around it. In front of them lie the stitches; behind them the road is still bare |
| Quilt | A lake, a plowed field and a meadow to the left; grain, tulips and grass to the right. It hangs over the front of the table in patches of triangles, its right side is rounded in three colors, and the road hangs over the front and the back |
| Road crew | One with a crowbar, one with binoculars at the needle, one who has picked flowers; cones, and a sign at the roadside |
| Table | Wood on legs, with bobbins and folded cloth, and a small cupboard whose door opens |

![The hand wheel](images/sewing-wheel.jpg)

## The hand wheel and the needle

![The shaft and the crank, with the front of the arm and the head left away](images/sewing-crank.jpg)

The wheel sits on a shaft of four axles that runs through the arm in three bearings. At its end is a round plate. One of its studs, half a stud off the middle each way, carries a plate three studs long, and that lifts the needle, which slides in two clips. A round 1 x 1 plate on either side keeps the long plate clear of the other studs.

- The needle moves 29 LDU, about 12 mm, between touching the road and its highest place.
- **Checked:** collision and connection pass at 36 places of the wheel, every 10 degrees all the way around, with shaft, crank and needle where they are then. To repeat it, change `TURNED` in the design.
- **Not tested:** the whole of it with real bricks, and so how easily it turns in the hand. The checker looks at a build at rest. The joints of the crank are studs, which are not made for turning and may work loose.

![From behind](images/sewing-back.jpg)

![Without the arm](images/sewing-under.jpg)

## How it is made

- The arm is built in the hand, with the shaft in it, and set down onto the pillar in one go.
- The lid of the head comes off, to see the crank.
- The patches at the front and the road at the back are built sideways, on bricks in the lowest layer whose studs point out. So are the front and back of the pillar, the stitch buttons and the round face of the head.
- The table is hollow. Its frame is built around, from one corner back to it, and locks as it grows. Then come four times three posts, each with a row of long plates that reaches from wall to wall. On the table no piece lies loose for more than one step; in the arm one does for three.
- The road is smooth except for four studs under the foot, which hold it.

## Weak points

- **No thread runs from the reel to the needle.** There is no string in the sets. The one hose is stiff in the part library, so it can only be drawn straight: tried from the reel to the needle, it looked like a stick that leans on the machine. The ring that asked for a thread is gone.
- **The needle is a plain gray rod**, without a point. The stud near its end points to the right, as the two on top do, and those must face away from the crank.
- The hand wheel has not been tried with real pieces; see above.
- The triangles have cut tips, so small notches stay where four of them meet. The plate behind is now in a color of the quilt.
- The pillar has straight edges. There are six bricks with a cut corner, and it would take fourteen. It has a sloped foot instead.
- The cloth in front is two layers thick, and seen from the right the plate behind the tiles shows as an orange line.
- The three vests are drawn plain. The real ones have stripes or pockets, and the steps say so.
- Studs show on the fields, on purpose.
- Lifting it by the arm has not been tested. Lift it by the table.
