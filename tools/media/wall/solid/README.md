# Solid

Films that are not drawn but built: clay, plaster, one hard light, a camera with a shutter and a lens. Blender does the photographing (`bpy`, no window, no graphics card needed).

- `kit.py` what things are made of: paint, plaster, a bot with joints, a brick that is a post (an eye, some lines, a tail), hearts, lamps, the camera, the air.
- `flesh.py` people: a hand that holds a brick, and somebody who sits with their hands behind their head. Rods and balls melted into each other, with a skin laid over.
- `brick.py` the film `brick`: seven shots, each a function of the beat (144 a minute; a beat is ten pictures of 24 a second).
- `robot.py` the film `robot`: eight shots, a beat is twelve pictures (120 a minute). The light of the box is the light of the film, and `mood(b)` says what it is. From beat 17.5 on there is no cut.
- `lens.py` the lab, for `robot`: the pictures come as `.exr` with all of their light, and here they get beams out of the box, a glow, a film curve and grain; it also puts the first picture into the pupil of the last ones, which is how the film goes round.
- `robot.sh` all of `robot`: pictures, lab, sound. `InstrumentSans-Bold.ttf` is the type of the letters (SIL Open Font License, `InstrumentSans-OFL.txt`).
- `small.py` the film `small`: six shots, thirty-six beats of twelve pictures (120 a minute). `T` says when each card is hit, `lay()` finds the curve on which the last of them looks at the back of the wall, and `falls(b)` how far each has leant over: it cannot go through the next one. The window is as high as somebody stands far from the wall, and the sun comes in at 45 degrees, so the light lies where the window will.
- `small.sh` all of `small`: pictures, lab (`lens.py --look plain`: daylight, no beams), sound.
- `odd.py` the eight of `odd jobs` (`mumble toast press feet tower trunk sofa half`): one stage, one lens, one sun, a world of one colour each (`FILMS`), sixteen or twenty beats without a cut. A story is numbered from its own beginning; two of the films start somewhere else in it (`odd.sh`, and `START` in `../clips/odd.js`).
- `odd.sh <film> <out>` all of one of them: pictures, turning, lab, sound.
- `make.sh` all of `brick`: pictures, then the film, then the sound from `../clips/brick.js` and `../music/brick.ogg`.

```bash
python3.13 -m venv v && v/bin/pip install bpy==5.3.1 numpy scikit-image   # needs libegl1
v/bin/python brick.py out 0 79 --step 5 --pct 36 --spp 4                  # a quick look at the first shot
PY=v/bin/python ./make.sh out                                             # everything; about 45 minutes on four cores
```

Pictures that are already there are not made again, so it can be stopped and started. A chunk of pictures must stay inside one shot (`SHOTS`).

What to keep: in `brick`, people are plaster, big, and slow; bots are the only colour; red belongs to one of them. Walls further back have no lines on their bricks and are nearly dark, or nobody finds the ones in front.

In `robot` the posts are black stone and only what is written on them has a colour, and it is light; as painted bricks they looked like a toy. The box stays red from the second "no" to the last, a little brighter at each: on and off would be more than three flashes a second.

In `odd.py` nothing may go from one edge of the picture to the other while it can be seen: with the shutter open that is a smear over everything, so it is made tiny for as long as it takes. And blocks that lie across are a second shape and not the first one turned: turned by exactly a right angle, a face now and then throws a shadow on itself.
