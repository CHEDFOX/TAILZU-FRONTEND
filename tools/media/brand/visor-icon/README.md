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
| `icon.svg` | 1024. The head on `GROUND`, full bleed (the OS rounds the corners) |
| `adaptive-fg.svg`, `adaptive-bg.svg` | Android's adaptive layers. The head stays inside the 66 dp safe circle; the background is the plain ground |
| `mono.svg` | Android 13+ themed icon: the head in white with the visor cut out, drawn smaller |
| `splash.svg` | 544, which is 4x the splash's 136 pt. It stays inside the circle Android 12+ cuts the splash to |

Every layer is centred on the head's own middle (x = 1000.5). It is sized by the smallest circle around the head with its centre on that line, so the feelers never decide where the head sits.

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
