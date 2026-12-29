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

`src/render/` is three.js code with no knowledge of where it runs. The command runs it in the installed Chrome; the app is meant to use the same files, so what is judged is what the user sees.

- `renderModel` collects the pieces, their shapes and the colors. It is plain data and can be sent to a browser (`encodeModel`, `decodeModel`).
- `buildScene` turns that into three.js objects.
- `Studio` photographs them. **One picture is the average of many quick ones** (256 by default), each with the lights and the pixel grid moved a little. That gives soft shadows, darker corners and smooth lines without tricks. An app can call `sample` once per frame and `present` what there is: rough at once, fine within seconds of holding still.

## Choices

- **Colors** are LDraw's values, with no film-like color shift. The light is set so that a top surface comes out near its table value; sides are darker, as in a photo.
- **Transparent plastic** multiplies what is behind it by its tint, then adds gloss. It needs no sorting, so any number of clear parts can overlap. Light is not bent.
- **Edges** are LDraw's own edge lines, half see-through. Curved parts get an outline that follows the camera.
- **A hair of space** (0.12 LDU a side) is left around every part, so that seams show as on real bricks.
- **Round shapes** are drawn with 48 sides where LDraw has them, in place of 16. Only for pictures: `library.geometry(id)` keeps the standard shape.
- **The main lamp follows the camera**, so every side is well lit.
- Studs are plain: no logo.
