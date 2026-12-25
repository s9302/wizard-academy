#!/bin/bash
# Builds the game's model packs from the scripts here (needs Blender, see
# README.md):  ./build.sh            all of them
#              ./build.sh castle     just one
set -e
cd "$(dirname "$0")" && source ./blender.sh
OUT=$PWD/../client/src/models && mkdir -p "$OUT"
declare -A SCRIPT=([castle]=architecture.py [nature]=nature.py [furniture]=furniture.py)
make() { "${BLENDER[@]}" --python "${SCRIPT[$1]}" -- "$OUT/$1.pack" 2>&1 | grep -v "^Blender\|^$\|Read prefs\|quit"; }
# Two at a time.
printf '%s\n' "${@:-${!SCRIPT[@]}}" | while read -r pack; do
  [ -n "${SCRIPT[$pack]}" ] || { echo "no pack called $pack"; exit 1; }
  make "$pack" &
  [ "$(jobs -r | wc -l)" -lt 2 ] || wait -n
done
wait
