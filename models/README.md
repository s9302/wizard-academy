# Models

The castle, furniture, plants, crates and weapons are modeled in
[Blender](https://www.blender.org) by the Python scripts here, not by hand:
change a number, run the script, and the whole castle is rebuilt.

| Script | Pack (`client/src/models/`) | What's in it |
|---|---|---|
| `architecture.py` | `castle.pack` | Facade, towers, windows, vaults, arches, stairs, the bridge |
| `furniture.py` | `furniture.pack` | Tables, chairs, bookcases, beds, lamps, armor, cauldrons |
| `nature.py` | `nature.pack` | Trees, pines, bushes, hedges, ivy, rocks |
| `arena.py` | `arena.pack` | What stands around in the arenas: crates, barrels, casks, sacks |
| `weapons.py` | `weapons.pack` | Weapons, and the hands and sleeves you see holding yours |

```sh
./build.sh            # every pack (about a minute)
./build.sh castle     # just one
```

You need Blender 5.2 or newer. The scripts look in `~/tools/blender`; set
`BLENDER_BIN` to use another one. The packs are in git, so you only need
Blender to change a model, not to run or deploy the game.

## How it fits together

- **`lib/shapes.py`**: the building blocks (moldings, arches, tracery, turned
  legs, roofs). A `Piece` collects shapes made of named materials, for
  example `"trim:rock"`: the level's trim color, drawn with the rough stone
  pattern. `"#5a3a22:wood"` is a fixed color. Adding `+fine` marks small
  ornament that is left out on Low and far away; `+glow` makes it shine.
  Every model is built twice: `far(True)` makes the same shapes with fewer
  sides and corners, for the version you see from a distance.
- **`lib/pack.py`**: turns the pieces into triangles, bakes soft shading into
  the corners (ambient occlusion) and writes a pack: positions, normals,
  pattern coordinates and colors as small integers, gzipped. The far version
  (`name~`) is thinned out until it has a fifth of the triangles. Each model
  is kept in `.cache/`, so only the ones you changed are built again.
- **`client/src/graphics/models.ts`** loads the packs at startup, and
  `StaticBatch.model()` merges the models into the level. So a castle made of
  hundreds of pieces is still drawn as a few big ones, and everything shares
  one material (`surface.ts`), whatever the quality setting.

Everything is in the game's own space: meters, y up, and the front of a
model faces +z.

Models are only what you see. What you bump into is still the plain boxes in
`shared/src/levels/`, which the server and the bots know too: mark a box
`invisible` where a model stands in its place.

The hands are the one shape that doesn't come from a script. `data/hand.json`
is "Hand - Stylized" from Blender Studio's
[Human Base Meshes](https://www.blender.org/download/demo-files/), which are in
the public domain (CC0). `lib/hand.py` bends its fingers around a grip.

## Looking at models

With the dev server running (`npm run dev:client`), open
`/dev/models.html?pack=/src/models/furniture.pack` for every model in a pack
side by side, or `/dev/level.html?level=academy` for a whole level without
logging in. `preview.sh` makes pictures of single models while you work on
them; a `~` in front shows the far version:

```sh
./preview.sh furniture.py chairs.png 'chair()' '~chair()'
```
