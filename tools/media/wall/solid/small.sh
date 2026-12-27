#!/bin/bash
# small.sh <out dir>: every picture of `small` (four at a time, one core each), then the lab, then the sound. PY is a python that has bpy.
set -e; H=$(cd "$(dirname "$0")" && pwd); O=$(mkdir -p "$1" && cd "$1" && pwd); PY=${PY:-python3}
for r in 0-59 60-104 105-161 162-239 240-305 306-431; do a=${r%-*}; z=${r#*-}; for ((i=a; i<=z; i+=6)); do e=$((i+5)); echo $i $((e > z ? z : e)); done; done | xargs -P "${JOBS:-4}" -L1 sh -c '"'"$PY"'" "'"$H"'/small.py" "'"$O"'/film" $0 $1 --spp 6 --threads 1 | grep FRAME'
"$PY" "$H/lens.py" "$O/film" "$O/small0.mp4" --look plain --last 431 --jobs "${JOBS:-4}"
cd "$H/.." && node render.mjs "$O" small --remix "$O/small0.mp4"
