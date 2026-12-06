# Visor icon

The app icon and splash: the bot's head in deep black with its red visor, the face bigger than the picture.

- **Icon:** the face on a lighter black.
- **Splash:** the same face, as big and as near the bottom, over a whole phone screen of white. The launch turns the white to the head's own black, so the head disappears into it and only the visor is left (`app/src/launch/LaunchCurtain.tsx`).

The effect only works if the head is one flat `FACE` black. There is no shading on it, and no black rim around the visor. Any other shade would still show once the ground has turned black. `app/src/launch/launchCore.test.ts` reads the shipped splash and fails if any pixel is neither the head's black nor the visor's red.

## The head

`outline.d` is the head as traced. `gen.mjs` makes its top round: from the top of one ear over to the other, two quarter ellipses meeting at `DOME_TOP` (440 in the 2000 frame; the traced top was nearly flat at 533). The antennas are exactly as drawn, not turned, stretched or moved across. Each is lifted with the top of the head so its foot is sunk into it again. Every picture uses this one head.

## Files

| File | What |
| --- | --- |
| `outline.d` | The head's outline (feelers and ears included), traced from the design, in a 2000 frame |
| `gen.mjs` | Draws everything from `outline.d`. The visor is drawn in vector, measured from the design and made symmetric: a red gradient, a glow low in the middle, darker sides, two slanted streaks and a lit lip along the top |
| `face.svg` | The master: the head and visor on transparent, 2000 frame |
| `icon.svg` | 1024. The face bigger than the icon on `GROUND` (`ICON`). Its sides, ears and chin run off the edges. The right antenna reaches further out than the face is wide, so it runs off the right edge before its tip; the left antenna stays whole (`gen.mjs` stops with an error if it comes within 24 px of the icon's rounded edge). The OS rounds the corners |
| `adaptive-fg.svg`, `adaptive-bg.svg` | Android's adaptive layers. The same face, as big as it can be with the left antenna inside the circle most launchers cut the middle 72 dp to; the right antenna runs off the circle. The background is the plain ground |
| `mono.svg` | Android 13+ themed icon: the whole head in white with the visor cut out, drawn smaller |
| `splash.svg` | 1290 x 2796, a whole phone screen, on transparent (`SPLASH`: the face's `scale` on the 2000 frame, and `domeAt`, how far down the screen the top of the dome sits). The face as big across it as the icon has it, near the bottom, the sides off both edges and the head going straight on down past the bottom. A 16:9 screen (the iPhone SE) loses a little of the top and bottom: there a sliver of the visor's bottom edge goes, and `gen.mjs` stops with an error if more than 40 px of it would, or any of the antennas |
| `blank.svg` | 64, nothing: Android's native splash |
| `base.svg` | The splash without its antennas and without the light on the glass: what the launch curtain draws under them |
| `streaks.svg` | The light on the glass alone, unclipped, in its own box: the curtain clips it to the glass and slides it |
| `antenna-{L,R}{0,1,2}.svg` | Each antenna's three links, each the size of the antenna's box, so they stack where the splash has them. A link is the antenna cut along its centreline at the joints (`JOINTS`, of the stalk's length from the foot), with a disc of the stalk's width at its lower joint so no gap opens when it turns; the last link has the knob |

Every layer is centred on the head's own middle (x = 1000.5), so the antennas never decide where the head sits.

## The splash on each platform

iOS's native splash fills the screen with `splash.png` (full-screen image, scaled to cover, centred). The launch curtain draws the same art the same way on the same white, so the join is one picture replacing itself.

Android's splash, from API 31, is the system one: a colour and a small centred icon in a circle, with no full-screen picture. So there the native splash is the white alone (`blank.png`), and the face comes in with the curtain.

## The launch's parts

The curtain draws the splash from `base`, `streaks` and the six links, which at rest are `splash.png` itself (the launch
test composites them and compares). `--app` also writes `app/src/launch/launchRig.ts`: where each part sits in the
picture, the glass's rounded rectangle (the light's clip: React Native's circular corners, the bottom ones no bigger than
the glass's own elliptical ones), and each antenna's joints, knob middle, stalk half-width and knob radius, for the
physics in `launchCore.ts` (`swing`). Change the head, the antennas or `SPLASH`, re-run with `--app`, and the rig and the
swing follow.

## Regenerating

    node tools/media/brand/visor-icon/gen.mjs              # the SVGs here
    node tools/media/brand/visor-icon/gen.mjs --app app    # and the app's PNGs

`--app` writes these into `app/assets` through `../blip-icon/kit/png.mjs`:

- `icon.png`
- `adaptive-icon.png`
- `adaptive-icon-background.png`
- `adaptive-icon-monochrome.png`
- `launch/splash.png`
- `launch/blank.png`
- `launch/base.png`, `launch/streaks.png`, `launch/antenna-{L,R}{0,1,2}.png`

and writes `app/src/launch/launchRig.ts`.

`icon.png` and the background are then flattened to RGB, because the App Store refuses an icon with an alpha channel. If you change `GROUND`, change `adaptiveIcon.backgroundColor` in `app/app.config.ts` too (the launch test checks it). New icon or splash art needs a new native build.
