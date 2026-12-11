# Visor icon

The app icon and the splash, both drawn by `gen.mjs` from one traced outline.

- **Icon:** the bot's head in deep black with its red visor, the face bigger than the picture, on a lighter black.
- **Splash:** the glasses alone. The red visor in the middle of a black screen, with nothing of the head. The launch sways the light on the glass, then opens through the glass into the app (`app/src/launch/LaunchCurtain.tsx`).

## The head

`outline.d` is the head as traced. `gen.mjs` makes its top round: from the top of one ear over to the other, two quarter ellipses meeting at `DOME_TOP` (440 in the 2000 frame; the traced top was nearly flat at 533). The antennas are exactly as drawn, not turned, stretched or moved across. Each is lifted with the top of the head so its foot is sunk into it again. Every picture uses this one head.

## The light on the head

The head is lit from the upper left, so it reads as a round, glossy thing and not a cut-out. The body is `FACE` (`#000000`) everywhere. The light is white layers over it, clipped to it (`LIT`):

| Layer | What |
| --- | --- |
| `rim` | The outline stroked in white and blurred, faded out from the top of the dome down to the ears: a soft edge along the top |
| `band`, `bloom` | The broad highlight on the dome's left shoulder, and its soft spread |
| `DEEP` | The icon's own light: no reflection on the face (no band), only the faint rim along the top of the dome and a low edge on the antennas, and the glass in its `deep` grade (`GRADE`): a matt, glassy, deep black head with a deep red. The launch's glasses keep the `lit` grade |
| `band2` | A thin highlight on the right |
| `antenna` | An edge of light along the upper left of each stalk and knob (the antenna, less itself moved down and right) |
| `knob` | A small glint on each knob |

Nothing lightens the black itself. A haze over the whole head (a "volume" light) makes it grey, which is what the icon must not be. `app/src/launch/launchCore.test.ts` reads the shipped icon and fails if less than 80% of the head is black itself, or if the highlight is missing or large.

## Files

| File | What |
| --- | --- |
| `outline.d` | The head's outline (feelers and ears included), traced from the design, in a 2000 frame |
| `gen.mjs` | Draws everything from `outline.d`. The visor is drawn in vector, measured from the design and made symmetric: a red gradient, a glow low in the middle, darker sides, two slanted streaks and a lit lip along the top |
| `face.svg` | The master: the lit head and visor on transparent, 2000 frame |
| `icon.svg` | 1024. The face bigger than the icon on `GROUND` (`ICON`). Its sides, ears and chin run off the edges. The right antenna reaches further out than the face is wide, so it runs off the right edge before its tip; the left antenna stays whole (`gen.mjs` stops with an error if it comes within 24 px of the icon's rounded edge). The OS rounds the corners |
| `adaptive-fg.svg`, `adaptive-bg.svg` | Android's adaptive layers. The same face, as big as it can be with the left antenna inside the circle most launchers cut the middle 72 dp to; the right antenna runs off the circle. The background is the plain ground |
| `mono.svg` | Android 13+ themed icon: the whole head in flat white with the visor cut out, drawn smaller. Not lit: the launcher tints one shape |
| `splash.svg` | A square (`SPLASH.size`, 1200 px): the glass across its middle, the light on it where its sway starts. Transparent but for the glass's box |
| `glass.svg` | The glass's paint without its light, filling the box (not cut to the glass's shape) |
| `streaks.svg` | The light alone, in its own box |
| `frame.svg` | The ground's black all over the box, with the glass's shape cut out of it |
| `blank.svg` | 64, nothing: Android's native splash |

Every layer is centred on the head's own middle (x = 1000.5), so the antennas never decide where the head sits.

## The splash on each platform

The native splash is plain black on both platforms (`app.config.ts`): no picture of the glasses ships in the binary, so the launch can be anything the server says. The launch draws the glasses `SPLASH.points` (180) points wide in the middle of the screen; the glass is `SPLASH.glass` (168) points across.

Android's splash, from API 31, is the system one: a colour and a small icon cut to a circle, too small for the glasses. So there the native splash is the black alone (`blank.png`), and the glasses fade in with the launch.

## The launch's parts

The launch draws the glasses in three layers, one over the other, in one box:

1. `glass.png`, the glass's paint.
2. `streaks.png`, the light. It is the only layer that moves; the box cuts it off.
3. `frame.png`, the ground's black with the glass's shape cut out.

The frame is what gives the glass its shape. React Native can only clip to circular corners, and the glass's bottom corners are ellipses; Android also leaves a rounded clip jagged. A frame is exact and smooth on both. It only works because the ground is black and stays black.

`splash.svg` is those same three layers, so the launch's drawing of them is the splash. The launch test composites them on black and compares; the only differences are along the soft edge of the round corners, where two renderings of one curve land up to a sixth of a pixel apart.

`--app` also writes `app/src/launch/launchRig.ts`: the box, the light's place and its sway (`SPLASH.from`, `SPLASH.by`, in picture px), and the glass as a rounded rectangle, which is the shape the launch opens through. Change the visor or `SPLASH`, re-run with `--app`, and the rig follows.

## Regenerating

    node tools/media/brand/visor-icon/gen.mjs              # the SVGs here
    node tools/media/brand/visor-icon/gen.mjs --app app    # and the app's PNGs and launchRig.ts

`--app` writes these into `app/assets` through `../blip-icon/kit/png.mjs`:

- `icon.png` (flattened to RGB: the App Store refuses an alpha channel)
- `adaptive-icon.png`
- `adaptive-icon-background.png`
- `adaptive-icon-monochrome.png`
- `launch/blank.png` (the native splash's icon on both platforms: nothing)
- `launch/glass.png`, `launch/streaks.png`, `launch/frame.png`

The icon and the splash are native assets: a change to either needs a new native build.

## The launch's head and the header face

`gen.mjs --app app --server <backend>` also writes the head alone (`app/assets/launch/head.png`, 512 px), the header face (the head with the
glasses and the light at rest, `header-face.svg`, `app/assets/launch/face.png` and `@2x/@3x/@4x` at 44 pt) and the backend's
`shared/launch/face-rig.json`. The launch grows the head round the flying glasses; the app's header draws `face.png` in the same place
and size. The generator is the one source of that geometry (`launchRig.ts` `head`).

## The bots' faces

Each bot's face wears glasses in its own colour; Xobe keeps the red. `gen.mjs` writes `header-face-<colour>.svg` here and, with `--app`,
`app/assets/launch/faces/face-<colour>.png` (1x to `@4x`, 44 pt, the same path as `face.png`) for moss, clay, ochre, sea, pine, plum, sand,
stone, ash, slate and made. The app bundles them as `LaunchFace.<colour>` (`app/src/media/resolveMedia.ts`); `LaunchFace` stays the red.

Each colour is its own `lit` grade in `GRADE`, derived by `botGrade` from the bot's hex (the backend's palette.ts) the way the red one is built:
the same four body stops, glow, lip and streak tints, at the red's luminance profile, in the colour's hue. The palette is muted, so saturation is
lifted (S = min(.26 + .7 s, .04 + 3 s), at most .62) and gray-ish colours and amber are brightened so each reads at 30 pt and no two are alike;
`made` is plain gray. The red `lit` and `deep` grades are written out as they were: their output is unchanged. If the palette changes, change
`BOTS` and re-run `--app`.
