#!/bin/bash
# odd.sh <film> <out dir>: every picture of one of the ODD JOBS (four at a time, one core each), then the lab, then the sound. PY is a python that has bpy.
# A film goes round, so it may begin anywhere: `trunk` and `half` begin where they are strangest. The pictures are numbered as the story goes, and turned here.
set -e; H=$(cd "$(dirname "$0")" && pwd); F=$1; O=$(mkdir -p "$2" && cd "$2" && pwd); PY=${PY:-python3}; J=${JOBS:-4}
case $F in toast|sofa) N=240;; *) N=192;; esac; case $F in trunk) A=183;; half) A=33;; *) A=0;; esac
for ((i=0; i<N; i+=6)); do echo $i $((i+5)); done | xargs -P "$J" -L1 sh -c '"'"$PY"'" "'"$H"'/odd.py" '"$F"' "'"$O"'/story" $0 $1 --spp 6 --threads 1 | grep FRAME'
rm -rf "$O/film"; mkdir -p "$O/film"; for ((k=0; k<N; k++)); do for e in exr json; do ln -s "$O/story/$(printf %04d $(((k+A)%N))).$e" "$O/film/$(printf %04d $k).$e"; done; done
"$PY" "$H/lens.py" "$O/film" "$O/${F}0.mp4" --look plain --last $((N-1)) --jobs "$J"
cd "$H/.." && node render.mjs "$O" "$F" --remix "$O/${F}0.mp4"
