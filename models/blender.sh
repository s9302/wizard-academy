# Finds Blender (5.2 or newer); set BLENDER_BIN to use another one.
BLENDER_BIN=${BLENDER_BIN:-$HOME/tools/blender/blender}
LIBS=$HOME/tools/blender-libs/root/usr/lib/x86_64-linux-gnu # libraries this computer lacks
[ -d "$LIBS" ] && export LD_LIBRARY_PATH=$LIBS
export PYTHONDONTWRITEBYTECODE=1
BLENDER=(nice -n 15 "$BLENDER_BIN" --background --factory-startup --disable-autoexec --python-exit-code 1)
