#!/bin/bash
# robot.sh <out dir>: every picture of `robot` (four at a time, one core each), then the lab, then the sound. PY is a python that has bpy.
set -e; H=$(cd "$(dirname "$0")" && pwd); O=$(mkdir -p "$1" && cd "$1" && pwd); PY=${PY:-python3}
for r in 0-47 48-59 60-65 66-71 72-83 84-143 144-209 210-383; do a=${r%-*}; z=${r#*-}; for ((i=a; i<=z; i+=12)); do e=$((i+11)); echo $i $((e > z ? z : e)); done; done | xargs -P "${JOBS:-4}" -L1 sh -c '"'"$PY"'" "'"$H"'/robot.py" "'"$O"'/film" $0 $1 --spp 9 --threads 1 | grep FRAME'
"$PY" "$H/lens.py" "$O/film" "$O/robot0.mp4" --jobs "${JOBS:-4}"
cd "$H/.." && node render.mjs "$O" robot --remix "$O/robot0.mp4"
