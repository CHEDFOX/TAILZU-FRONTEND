# X0 Bot · creatives (ads and posts on white, with Blip)

Short films and stills for ads and feed posts: plain white, Blip himself, and one idea each. Drawn from time on a canvas,
like the trailer and the films on footage, so the render is the design exactly.

```
kit.js         what every creative shares: CR.start (the page wiring), CR.head (Blip's head, peeking over an edge),
               CR.typed / CR.typeBox (a query being written in a type box), CR.track and CR.spring (motion)
head.mjs       Blip's head as a rig: the refined icon's dotted head on paper (../brand/blip-icon/refined/gen.mjs),
               written out in parts so his eye, lid, brow, antennae and mouth can move  ->  blipHead.js
blipHead.js    written by head.mjs; do not edit by hand
peek.html      creative 01, "Blip peeks at the type box": he comes up over the bottom edge and reads a query as it is typed
plan.mjs       Nudj's own screen for creative 02, made by the backend's own code  ->  planScreens.json
planScreens.json  written by plan.mjs; do not edit by hand
remind.html    creative 02's stage: white, one grid, the ad kit's headline and mark, and frames for the desktop app's own
               window page and its own Blip
remind.mjs     creative 02, "Say it once. It's handled.": the layout and the beats; captures the stage frame by frame
out/           what a render writes (not in git)
```

## Creative 02: "Say it once. It's handled."

An ad, not a screen recording: the headline says its first line at the start and its second when the to-do lands (the
last word by hand, underlined in Nudj's ochre), everything stands on one left margin, and it ends on the X0 painted
large. The headline, the mark and the end are the ad kit's (`../ad/adkit.js`, `../trailer/engine.js`).

Nothing of the app or of Blip is drawn here. A sentence is typed into Nudj's box; the to-do the app reads in it, its row in the list and
the "Added ... Undo" under the box are the backend's own (`plan.mjs` runs `calendar/words.ts` readLine,
`botsBots/planRows.ts` rowOf and `screens/bots/planPage.ts` on the sentence), drawn by the desktop app's own window page
(`src/app/app.html`, its renderer told to paint that screen). Blip is the desktop's `src/shared/blip.js`: at the edge as
the rest window draws him (`src/dictation/rest/rest.js`), whole as the app's small Blip plays his catalog (travel, done); his double take at the sentence is one of his own acts.
The film only says when. Both need the other repositories checked out beside this one (or `--desk`, `--back`).

```sh
node tools/media/creatives/plan.mjs --q "Remind me to tell the cat he's not the boss at 8 am"     # another sentence
PW_ROOT=$PW node tools/media/creatives/remind.mjs $PWD/tools/media/creatives/out --ratio 9x16,4x5,1x1 --poster 7.4
PW_ROOT=$PW node tools/media/creatives/remind.mjs $PWD/tools/media/creatives/out/remind --stills 1,3,5,7,9
```

`plan.mjs` refuses a sentence the app would not add as a to-do for today or tomorrow, and prints what the app read in
it. It runs the backend's code where its packages are: `TAILZU-BACKEND/tulmi` after `npm install` there, or `--work <dir>`.

## A new creative

A page that loads `../trailer/engine.js`, `blipHead.js` and `kit.js`, and calls
`CR.start({ duration, init(S), frame(t, S), cues(S) })`. `frame` draws the moment `t` in a space 1080 wide (`S.W` x `S.H`);
`cues` lists the sounds (`../sound.mjs`'s kinds). Everything is a pure function of `t`.

Blip's head is `CR.head(S, { x, edge, s, tilt, look, lid, brow, mouth, glow, wobL, wobR })`: `edge` says which row of his
head sits on the edge he peeks over (`CR.BLIP.antennae`, `.eye`, `.grin`), the rest is his face. After a change to the
icon's design, run `node tools/media/creatives/head.mjs` again.
