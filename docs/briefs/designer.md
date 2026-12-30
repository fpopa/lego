# Brief: design a build from my sets

*For the person: fill in the first part, then give this whole file to an AI agent that works in a checkout of this repo. How: `docs/make-your-own.md`.*

## What I have and want

- **My sets**, with the number of boxes: `<10698, 31058:2, ...; or: those in the app, which npm run inventory -- --mine names>`
- **Size**: `<about 150 pieces for a first one; 400 to 800 for one to show>`
- **Subject**: `<your choice, or: a creature, a machine, a vehicle, an object from daily life, a scene; and what I do not want>`
- **Name**, in lower case with dashes: `<my-build>`

Below, `NAME` is that name.

## The goal

A build that would stand beside an official set of similar size, and that I am glad to build. It uses only pieces from my sets, all five rules of the checker pass, and nothing is `unknown`. Its steps and sub-assemblies read like a real booklet. It has one idea that makes me smile: a house the mapmaker forgot, a tug that brings an island home.

## Read first

1. `AGENTS.md`: the commands, the units, and which way is up.
2. `docs/designing.md`: how a design is written. `src/design/builder.ts` has every call with its options.
3. `docs/checker.md`: what each rule asks, and when not to trust it.
4. `designs/robot.ts`, a small finished design, for how the calls are used; `designs/tug.ts` is a large one. They are made of other sets than mine, so do not copy their parts, and do not import `designs/sets.ts`: put my sets into the design itself.

## Work in this order

1. **Inventory first.** Run `npm run -s inventory -- <my sets> --list`, or with `--mine` in place of the numbers for the sets in the app. A set that is switched off there is not to be used. Note what there is much of **by shape and color, not by set**: curves, slopes, tiles, round parts, parts with studs on their side. Plain bricks alone make plain walls. Leave out the parts marked "connections not described": the checker cannot answer for them. Then choose the subject that these pieces are good at.
2. **Three concepts**, each a rough model with a picture. Rough is enough. Show each picture to an agent that knows nothing of the work, with only the question "What is this?". Go on with the one that is recognized and has the best idea, and tell me what you chose and why. For a small build, one rough model and one such question will do.
3. **One sample at final quality**: the hardest and most looked-at part, such as the face, the front or the mechanism. Look at it in close-up before you build the rest.
4. **The whole.** Look at every side at eye level, at the back and at the underside.

After every change run `npm run design -- designs/NAME.ts` and read the whole report. It begins with what is to be mended: the line of your design, what is wrong there, and places or pieces that would fit. Mend from the top, since the first is often the cause of the next, and take what it offers only where it is also what you want to see. For a rough model use `--sketch`, which leaves that out. After every change that can be seen, take pictures and look at them:

```sh
npm run render -- designs/NAME.json --sheet                          # six sides
npm run render -- designs/NAME.json --angle=50,18 --size 2400x1800   # a close look
```

Before you show it to a judge, run `npm run design -- designs/NAME.ts --look`. It lists narrow gaps, plain walls and bare studs, and marks them in `out/NAME-gaps.png`, `-walls.png` and `-studs.png`. Open the three pictures. For each place marked, mend it or say why it is meant. Do not work toward shorter lists: they are not a score, and they miss stray colors and small notches, which you find in close-ups.

## What judges held against earlier builds

- Plain walls of stacked bricks. They want relief, sideways building, and curves where they mean something.
- Gaps that one can see through, clear spacer plates, single stray studs, a plate of another color in an edge, a raw back.
- Figures too large for their rooms, or a head on a block.
- Things whose purpose does not read: a bare bar as a fishing rod, two triangles as a painting.
- Anything that looks as if it rests on nothing.

What they praised: a story in one look, a clear silhouette, few colors used on purpose, and something that lifts out or opens and still looks finished.

## Good steps

- Two to eight pieces in a step; `perStep` in the design splits longer ones.
- What is built in the hand is a sub-assembly.
- No piece lies loose on the table for long. The checker accepts loose pieces and says so: run `npm run check-build -- designs/NAME.json --rules order` and keep the wait to a few steps.

## Finish

1. `npm run design -- designs/NAME.ts` ends with five times `pass`.
2. `npm run add-build -- designs/NAME.json --name NAME --preview`, then write `out/builds/NAME/about.json`: the story, the color of the page, the sides for the pictures and their captions. `docs/home.md` describes it. Run the command again for the new pictures, and look at each. `npm run app -- --builds out/builds` shows the page.
3. If you can open a browser, go through the steps there and look at them: this is what I will build from. If you cannot, say so, and I will.
4. Tell me: what it is, how many pieces and steps, what you could not check, and your own honest score with the worst points first.

## Limits

- Never say that a build passes, looks good or was looked at unless you ran the command or opened the picture.
- If my pieces do not suffice for an idea, change the idea. Do not weaken a rule, the checker, or the list of pieces.
- Do not fetch from rebrickable.com: it refuses automated readers. The same goes for any site that shows a bot check or bars agents in its `robots.txt`.
- Never commit downloaded data or pictures of official sets.
- Do not run `add-build` without `--preview`, and do not commit or publish anything, before I have said yes.
