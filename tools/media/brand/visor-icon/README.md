# Visor icon

The app icon and splash: the bot's head in deep black with its red visor.

- **Icon:** the head on a lighter black.
- **Splash:** the head on white. The launch turns the white to the head's own black, so the head disappears into it and only the visor is left (`app/src/launch/LaunchCurtain.tsx`).

The effect only works if the head is one flat `FACE` black. There is no shading on it, and no black rim around the visor. Any other shade would still show once the ground has turned black. `app/src/launch/launchCore.test.ts` reads the shipped splash and fails if any pixel is neither the head's black nor the visor's red.

## Files

| File | What |
| --- | --- |
| `outline.d` | The head's outline (feelers and ears included), traced from the design, in a 2000 frame |
| `gen.mjs` | Draws everything from `outline.d`. The visor is drawn in vector, measured from the design and made symmetric: a red gradient, a glow low in the middle, darker sides, two slanted streaks and a lit lip along the top |
| `face.svg` | The master: the head and visor on transparent, 2000 frame |
| `icon.svg` | 1024. The face bigger than the icon on `GROUND`: its sides, ears and chin run off the edges, and both antennas stay whole (`ICON`; the OS rounds the corners) |
| `adaptive-fg.svg`, `adaptive-bg.svg` | Android's adaptive layers. The same face, as big as it can be with both antennas inside the circle most launchers cut the middle 72 dp to; the background is the plain ground |
| `mono.svg` | Android 13+ themed icon: the head in white with the visor cut out, drawn smaller |
| `splash.svg` | 544, which is 4x the splash's 136 pt. It stays inside the circle Android 12+ cuts the splash to |

Every layer is centred on the head's own middle (x = 1000.5), so the antennas never decide where the head sits.

The right antenna reaches further out than the face is wide. So in the icon, where the face is wider than the icon, both antennas are moved in along the top of the head, closer together. Each keeps its exact shape and size, with its foot sunk into the head where it now stands. `gen.mjs` stops with an error if either antenna would come within 24 px of the icon's rounded edge.

The themed icon and the splash keep the head as traced. They are sized by the smallest circle around the head with its centre on that middle line, so they stay inside the circles they are cut to.

## Regenerating

    node tools/media/brand/visor-icon/gen.mjs              # the SVGs here
    node tools/media/brand/visor-icon/gen.mjs --app app    # and the app's PNGs

`--app` writes these into `app/assets` through `../blip-icon/kit/png.mjs`:

- `icon.png`
- `adaptive-icon.png`
- `adaptive-icon-background.png`
- `adaptive-icon-monochrome.png`
- `launch/splash.png`

`icon.png` and the background are then flattened to RGB, because the App Store refuses an icon with an alpha channel. If you change `GROUND`, change `adaptiveIcon.backgroundColor` in `app/app.config.ts` too (the launch test checks it). New icon art needs a new native build.
