# Solid

Films that are not drawn but built: clay, plaster, one hard light, a camera with a shutter and a lens. Blender does the photographing (`bpy`, no window, no graphics card needed).

- `kit.py` what things are made of: paint, plaster, a bot with joints, a brick that is a post (an eye, some lines, a tail), hearts, lamps, the camera, the air.
- `flesh.py` people: a hand that holds a brick, and somebody who sits with their hands behind their head. Rods and balls melted into each other, with a skin laid over.
- `brick.py` the film `brick`: seven shots, each a function of the beat (144 a minute; a beat is ten pictures of 24 a second).
- `make.sh` all of it: pictures, then the film, then the sound from `../clips/brick.js` and `../music/brick.ogg`.

```bash
python3.13 -m venv v && v/bin/pip install bpy==5.3.1 numpy scikit-image   # needs libegl1
v/bin/python brick.py out 0 79 --step 5 --pct 36 --spp 4                  # a quick look at the first shot
PY=v/bin/python ./make.sh out                                             # everything; about 45 minutes on four cores
```

Pictures that are already there are not made again, so it can be stopped and started. A chunk of pictures must stay inside one shot (`SHOTS`).

What to keep: people are plaster, big, and slow; bots are the only colour; red belongs to one of them. Walls further back have no lines on their bricks and are nearly dark, or nobody finds the ones in front.
