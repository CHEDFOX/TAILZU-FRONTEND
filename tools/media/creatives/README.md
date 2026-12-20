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
out/           what a render writes (not in git)
```

## Render

```sh
PW=$(npm root -g)/..                                   # or any dir whose node_modules has playwright
PW_ROOT=$PW node tools/media/trailer/render.mjs $PWD/tools/media/creatives/out --page tools/media/creatives/peek.html \
  --ratio 9x16,4x5,1x1 --name x0-blip-peek --poster 9.6                            # the films, with sound, and a still of each
PW_ROOT=$PW node tools/media/trailer/render.mjs $PWD/tools/media/creatives/out --page tools/media/creatives/peek.html \
  --ratio 9x16 --stills --every 0.4 --scale 0.33                                 # a contact sheet of the whole film
```

Give the output folder as a full path (the contact sheet needs one). A page lays itself out at any size, so one page gives
the Reel (9x16), the feed post (4x5) and the square (1x1). Opened in a browser with no `?w=&h=`, a page plays in a loop.

Another query, without touching the file: `--query "q=Find%20my%20keys.%0AThey%20are%20not%20in%20the%20fridge."`
(`%0A` is a line break; about 26 letters fit on a line). `hint=` changes the grey words the box starts with.

## A new creative

A page that loads `../trailer/engine.js`, `blipHead.js` and `kit.js`, and calls
`CR.start({ duration, init(S), frame(t, S), cues(S) })`. `frame` draws the moment `t` in a space 1080 wide (`S.W` x `S.H`);
`cues` lists the sounds (`../sound.mjs`'s kinds). Everything is a pure function of `t`.

Blip's head is `CR.head(S, { x, edge, s, tilt, look, lid, brow, mouth, glow, wobL, wobR })`: `edge` says which row of his
head sits on the edge he peeks over (`CR.BLIP.antennae`, `.eye`, `.grin`), the rest is his face. After a change to the
icon's design, run `node tools/media/creatives/head.mjs` again.
