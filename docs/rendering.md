# Rendering

```sh
npm run render -- examples/cottage.json                  # the main view
npm run render -- examples/cottage.json --view back      # hero, front, right, back, left, hero-back, top, bottom
npm run render -- examples/cottage.json --angle=-30,15   # any side: degrees around from the front, and up
npm run render -- examples/cottage.json --sheet          # six sides on one picture
```

![Six sides of the cottage](images/cottage-sheet.jpg)

Pictures go to `out/`. One takes about two seconds on a Mac, a sheet about five; 1,500 pieces take about three.

## How it works

`src/render/` is three.js code with no knowledge of where it runs. The command runs it in the installed Chrome; the app uses the same files, so whoever judges a picture sees what the app shows.

- `renderModel` collects the pieces, their shapes and the colors. It is plain data and can be sent to a browser (`encodeModel`, `decodeModel`).
- `buildScene` turns that into three.js objects.
- `Studio` photographs them. **One picture is the average of many quick ones** (192 by default), each with the lights and the pixel grid moved a little. That gives soft shadows, darker corners and smooth lines without tricks. The app calls `sample` a few times per frame and `present`s what there is. While the view moves it takes `plain` samples, which are cheaper: fewer shadows, and the rest of the light even.

## Choices

- **Colors** are LDraw's values, with no film-like color shift. The light is set so that a top surface comes out near its table value; sides are darker, as in a photo.
- **Transparent plastic** is drawn over a finished picture of the solid parts. See below.
- **Edges** are LDraw's own edge lines, half see-through; on transparent parts a darker shade of the part, and fainter inside. Curved parts get an outline that follows the camera.
- **A hair of space** (0.12 LDU a side) is left around every part, so that seams show as on real bricks.
- **Round shapes** are drawn with 48 sides where LDraw has them, in place of 16. Only for pictures: `library.geometry(id)` keeps the standard shape.
- **The main lamp follows the camera**, so every side is well lit.
- Studs are plain: no logo.

## Transparent parts

![Transparent parts alone, stacked, and in front of solid bricks](images/transparent.jpg)

`npm run render -- examples/transparent.json --angle=12,24` draws this test scene.

- **Color.** Each surface absorbs its share, more at a slant, so walls seen edge-on are darker. The shares are summed, so the order of parts does not matter. LDraw's value for a dark color would turn a brick black after a few walls; most of its darkness is divided out and the hue kept.
- **Bending.** Each surface shifts what lies behind it by its slope. The two faces of a flat wall cancel out; rims, corners and round walls do not, and that is what makes a clear part visible. It is a shift in the picture, not a traced ray, and it moves only solid parts: one transparent part does not bend the view of another.
- **Reflections** come from the nearest surface only.
- **Stacks** have a limit on how much light all three colors lose alike, because a real stack is also lit from its sides.
- **Shadows** are tinted. A shadow is all or nothing, so one sample is three quick pictures in red, green and blue light, and a red brick lets the red one pass more often. A picture is made of whole samples (`samplesFor`), or it would have a color cast.
- Solid parts near transparent ones take on a little of that tinted light. Without transparent parts nothing changes.
