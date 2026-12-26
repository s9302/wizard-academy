#!/bin/bash
# Builds the game's model packs from the scripts here (needs Blender, see
# README.md):  ./build.sh            all of them
#              ./build.sh castle     just one
set -e
cd "$(dirname "$0")" && source ./blender.sh
OUT=$PWD/../client/src/models && mkdir -p "$OUT"
declare -A SCRIPT=([academy]=academy.py [arena]=arena.py [castle]=architecture.py [nature]=nature.py [furniture]=furniture.py [weapons]=weapons.py [people]=people.py [snakerins]=snakerins.py [liondor]=liondor.py [monsters]=monsters.py [school]=school.py [library]=library.py [lake]=lake.py [sorting]=sorting.py [chamber]=chamber.py [dorms]=dorms.py [forest]=forest.py [shack]=shack.py [things]=things.py [quidditch]=quidditch.py [elves]=elves.py [cloister]=cloister.py [vault]=vault.py [brooms]=brooms.py)
make() { "${BLENDER[@]}" --python "${SCRIPT[$1]}" -- "$OUT/$1.pack" 2>&1 | grep -v "^Blender\|^$\|Read prefs\|quit"; }
# Two at a time.
for pack in "${@:-${!SCRIPT[@]}}"; do
  [ -n "${SCRIPT[$pack]}" ] || { echo "no pack called $pack"; exit 1; }
  make "$pack" &
  [ "$(jobs -r | wc -l)" -lt 2 ] || wait -n
done
wait
