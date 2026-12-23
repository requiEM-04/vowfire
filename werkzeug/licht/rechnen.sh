#!/bin/sh
# Licht einer Karte neu rechnen, nötig nach jeder Änderung an karte.js, bau.js oder requisiten.js
# sh werkzeug/licht/rechnen.sh rohbau 400   (Strahlen je Texel; 36 reicht als Vorschau)
set -e; cd "$(dirname "$0")"; T=${TMPDIR:-/tmp}/vw_licht; mkdir -p "$T"; PY=${PY:-/opt/bpyenv/bin/python}
gcc -O3 -march=native -ffast-math -fopenmp backen.c -o "$T/backen" -lm 2>/dev/null
node szene.mjs "$1" "$T/$1.bin" "$T/$1.json"; "$T/backen" "$T/$1.bin" "$T/$1.out" "${2:-400}"
"$PY" packen.py "$T/$1.bin" "$T/$1.out" "$T/$1.json" "../../assets/licht_$1"
