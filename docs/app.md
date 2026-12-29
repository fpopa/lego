# The app

```sh
npm run app -- examples/cottage.json          # prints the address; --open opens the browser
```

One page shows one build, in two ways. It runs on this computer only. When the build file changes, the page reloads.

![A step](images/app-step.jpg)

- **Instructions**: one step at a time. Arrow keys, the buttons or the slider move between steps; Home and End go to the ends. The model can be turned on every step.
- **3D view**: the finished build. Drag turns, the wheel or two fingers zoom, the right button or two fingers pan, a double click or `0` resets. Arrow keys turn, `+` and `-` zoom.

The address holds the place (`#7`, `#3d`), so a reload stays there.

![The 3D view](images/app-3d.jpg)

## How the steps are shown

- **Order.** Each step of the build file is a page. The steps of a sub-assembly come right before the step that puts it on, on a sand-colored background and in their own frame. When that step needs three flowers, the flower is shown once, with "Make 3" and the parts for all three. Added up, the parts boxes hold exactly the pieces of the build.
- **What is new** has an orange line around it, and a faint one where something hides it. On a first step everything is new, so nothing is marked.
- **The parts box** gives each part's size in studs, as read from LDraw's name for it, and its color's name. Axles, bars, beams and hoses have their length in a ring: an axle as long as 4 studs is a 4. The rules are in `src/app/labels.ts`. A rod with something on its end that makes it longer than its name says gets no number.
- **The camera** stays where it is unless moving helps (`src/app/camera.ts`). For each new piece the share that is in view is measured, by drawing it small with and without the rest. When the new pieces are mostly hidden and another side is clearly better, the camera goes there, and later steps stay on that side. It moves back only when the build outgrows the picture.

![A sub-assembly](images/app-assembly.jpg)
![Putting it on](images/app-place.jpg)
![On a phone](images/app-phone.jpg)

## How it works

- `src/server/app.ts` starts [Vite](https://vite.dev), which serves the TypeScript as it is, without a build step. It adds one address, `/build.bin`: the build file with the shapes of the parts in it and nothing else from the library. Other folders are not served.
- `src/data/shapes.ts` keeps the shapes, ready for drawing, in `shapes/` in the data folder: about 60 MB for 150 parts. Working them out is most of the time it takes to open a build for the first time. A new download or a change in the code that makes them starts over, and what nobody has used for two weeks is deleted. The folder can be deleted at any time.
- `src/app/booklet.ts` works out the pages and `camera.ts` where the camera goes. Neither draws anything; the tests are on these two.
- `src/app/stage.ts` draws with the same `Studio` and scene as `npm run render`. While the view moves, a frame is as many quick pictures as fit in 10 ms, with fewer pixels for large builds, and an even light in place of most of the lamps. When it stands still, the picture is made again in full, and then drawing stops.
- `src/app/main.ts` ties them to the page. There is no framework: it is one page with a dozen elements.
