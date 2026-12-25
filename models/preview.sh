#!/bin/bash
# Pictures of models while designing them, drawn by the game itself:
#   ./preview.sh architecture.py out.png 'window("a", 2, 2.9, 2, 0.45)' 'buttress()'
# SHOT: more settings for the viewer (client/dev/models.ts), as JSON.
# Needs the dev server (npm run dev) and the preview browser running.
set -e
cd "$(dirname "$0")" && source ./blender.sh
TMP=../client/dev/tmp && mkdir -p $TMP
"${BLENDER[@]}" --python lib/preview.py -- "$1" "$PWD/$TMP/preview.pack" "${@:3}" 2>&1 | grep -v "^Blender\|^$\|Read prefs\|quit"
curl -sS --fail-with-body -X POST --data "${SHOT:-{\}}" -o "$2" "http://localhost:${VIEWER:-5199}/shot" || { cat "$2"; exit 1; }
