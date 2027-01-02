# Store art

Every store image: the app's real screens (the server's builders drawn by the phone and desktop apps), black around them, graded photography as the light, headlines in Newsreader. Sample names and data throughout.

| Store | In `out/` | Size |
| --- | --- | --- |
| App Store, iPhone 6.9" and 6.5" | `app-store/` (10 each) | 1320×2868, 1284×2778 |
| Google Play | `google-play/` (8 + feature graphic) | 1080×1920, 1024×500 |
| Mac App Store | `mac-app-store/` (10) | 2880×1800 |
| Microsoft Store | `windows/` (10 + box, poster, hero, tile) | 3840×2160 and store sizes |

Upload in file-name order. `alternates/` holds spares: swap one in for any numbered shot.

## Rebuild

Needs the three repos side by side, Node, Playwright with Chromium (point `NODE_PATH` at the `node_modules` that has it), and Python with Pillow and NumPy.

Once, restore the render harness `main` no longer keeps (do not commit it):

```
cd TAILZU-BACKEND
git checkout 4244687~1 -- tulmi/scripts/bots-render tulmi/src/experience/bots/fixtures.ts tulmi/src/experience/bots/lint.ts
git apply ../TAILZU-FRONTEND/tools/media/store/harness.patch
cd tulmi && npm ci
```

Then, from `TAILZU-BACKEND/tulmi`:

```
S=../../TAILZU-FRONTEND/tools/media/store
python3 $S/grade.py                                  # fetches the photos, grades them
npx tsx $S/capture.mts                               # iPhone screens
npx tsx $S/capture.mts --platform android
npx tsx $S/capture-desktop.mts                       # desktop window
node $S/compose.mjs                                  # every target, into build/
python3 $S/export.py                                 # out/, checked for size
```

## Where to change things

- Words, photos, crops: `shots.mjs`
- Layout, device frames, keyboard: `layout.mjs`
- Which screens, with what data: `screens.mjs`
- The colour grade: `grade.py`

## Store rules kept

- No prices, "free", rankings or other companies' names in any image.
- Microsoft's 16:9 hero carries no words.
- Built-in bots as shipped. Sitter, Sprout, Coach and Dreams are examples of bots a person makes.
