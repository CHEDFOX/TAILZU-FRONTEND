#!/bin/bash
# make.sh <out dir>: every picture of `brick` (four at a time, one core each), then the film with its sound. PY is a python that has bpy.
set -e; H=$(cd "$(dirname "$0")" && pwd); O=$(mkdir -p "$1" && cd "$1" && pwd); PY=${PY:-python3}
for r in 0-79 80-119 120-159 160-239 240-319 320-399 400-439; do a=${r%-*}; z=${r#*-}; for ((i=a; i<=z; i+=20)); do e=$((i+19)); echo $i $((e > z ? z : e)); done; done | xargs -P "${JOBS:-4}" -L1 sh -c '"'"$PY"'" "'"$H"'/brick.py" "'"$O"'/film" $0 $1 --threads 1 | grep FRAME'
ffmpeg -nostdin -v error -y -framerate 24 -i "$O/film/%04d.png" -vf "scale=1080:1920:flags=lanczos,unsharp=5:5:0.45:3:3:0,vignette=PI/7,noise=alls=2:allf=t,format=yuv420p" -c:v libx264 -preset slow -crf 20 -maxrate 16M -bufsize 32M -movflags +faststart "$O/brick0.mp4"
cd "$H/.." && node render.mjs "$O" brick --remix "$O/brick0.mp4"
