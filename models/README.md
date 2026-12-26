# Models

The people, monsters, the castle, furniture, plants and weapons are modeled in
[Blender](https://www.blender.org) by the Python scripts here, not by hand:
change a number, run the script, and the whole castle is rebuilt.

| Script | Pack (`client/src/models/`) | What's in it |
|---|---|---|
| `architecture.py` | `castle.pack` | Facade, towers, windows, vaults, arches, stairs, the bridge |
| `academy.py` | `academy.pack` | The castle's own pieces: the hall, the towers, their common rooms |
| `liondor.py` | `liondor.pack` | Gryffindor's tower: the keep, the balcony, the gate, the statues, the test of courage |
| `dorms.py` | `dorms.pack` | The dormitories hung on Gryffindor's and Ravenclaw's towers, Hufflepuff's tower with its extra floor |
| `furniture.py` | `furniture.pack` | Tables, chairs, bookcases, beds, lamps, armor, cauldrons |
| `nature.py` | `nature.pack` | Trees, pines, bushes, hedges, ivy, rocks |
| `forest.py` | `forest.pack` | The Forbidden Forest: old trees, ferns, the gate, webs, and its animals (centaurs, unicorns, deer, thestrals, Buckbeak, spiders, Grawp) |
| `shack.py` | `shack.pack` | The Shrieking Shack: its crooked outside and roof, the fence, the ruined furniture |
| `arena.py` | `arena.pack` | What stands around in the arenas: crates, barrels, casks, sacks |
| `weapons.py` | `weapons.pack` | Weapons, and the hands and sleeves you see holding yours |
| `people.py` | `people.pack` | Heads, hair, hats, glasses, outfits, hands, the broom |
| `monsters.py` | `monsters.pack` | Monsters and bosses |
| `chamber.py` | `chamber.pack` | Bathrooms, the pipes, the Chamber of Secrets |
| `snakerins.py` | `snakerins.pack` | The dungeons, Slytherin's common room, the stone serpent, the owls |
| `cloister.py` | `cloister.pack` | The Cloister, the Covered Bridge, the Headmaster's tower, and what's under the trapdoor: the three-headed dog, chess pieces, the mirror |
| `school.py` | `school.pack` | The Schoolroom Wing: desks, a dragon's bones, the organ, rune stones, the teachers' lounge |
| `library.py` | `library.pack` | The library's hall: its roof and gables, a ladder on wheels, reading lamps, piles of books |
| `lake.py` | `lake.pack` | The boathouse: its roof and gables, the arch over the water, rowing boats, reeds, lily pads |
| `sorting.py` | `sorting.pack` | The Sorting Hat, torn in two so that it can talk, and its stool |
| `quidditch.py` | `quidditch.pack` | The Ditchquid stadium: the towers in the houses' colors, the stands, the hoops' poles |
| `elves.py` | `elves.pack` | Where the house-elves sleep: double bunks with patchwork quilts, a line of odd socks |
| `brooms.py` | `brooms.pack` | The brooms to choose from in the Wardrobe (the school's own is in `people.pack`) |
| `things.py` | `things.pack` | Pickups, boulders, ice, flagpoles, the Ditchquid ball |

```sh
./build.sh            # every pack (a few minutes)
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
  pattern coordinates and colors as small integers, gzipped. Triangles are put
  in an order where each is next to the last few, and every number is written
  as the step from the one before: that halves the download. The far version
  (`name~`) is thinned out until it has a fifth of the triangles. Each model
  is kept in `.cache/`, so only the ones you changed are built again.
- **`client/src/graphics/models.ts`** loads the packs at startup, and
  `StaticBatch.model()` merges the models into the level. So a castle made of
  hundreds of pieces is still drawn as a few big ones, and everything shares
  one material (`surface.ts`), whatever the quality setting.

Everything is in the game's own space: meters, y up, and the front of a
model faces +z.

People stand straight with their arms down, in the middle of the space, looking
toward -z. `lib/body.py` has their measurements, which match the skeleton in
`client/src/motion/rig.ts`, and says how clothes bend: a shape is laid along a
chain of joints (shoulder, elbow, hand), and each corner's place along it
decides which joints move it. `lib/clothes.py` and `lib/wardrobe.py` sew the outfits, `lib/hair.py`
and `lib/hats.py` fit theirs to the head, and `lib/head.py` turns one face into
ten movements that the game mixes (and beards get the same ones).

Monsters are made of clay (`lib/clay.py`). A shape there isn't a list of corners
but a rule: how far is this point from the surface? Two such rules can be
blended, so an arm grows out of a shoulder without a seam, and anything can be
pressed into them (a groove, an eye socket, wrinkles). At the end the clay is
turned into triangles, many where it's detailed and few where it's flat, and
each corner follows the joints nearest to it along the bones. `Beast` collects
the clay and everything that sits on it: claws, teeth, fur, rags, armor.
They look toward -z as well, and their joints have the names that
`client/src/motion/` uses.

Models are only what you see. What you bump into is still the plain boxes in
`shared/src/levels/`, which the server and the bots know too: mark a box
`invisible` where a model stands in its place.

Hands and heads are the two shapes that don't come from a script.
`data/hand.json` is "Hand - Stylized" and `data/head.json` "Head - Stylized"
(`GEO-head_stylized`), both from Blender Studio's
[Human Base Meshes](https://www.blender.org/download/demo-files/), which are in
the public domain (CC0). `lib/hand.py` bends the fingers around a grip, and
`lib/head.py` makes the head older and works out how its face moves.

## Looking at models

With the dev server running (`npm run dev:client`), open
`/dev/models.html?pack=/src/models/furniture.pack` for every model in a pack
side by side, or `/dev/level.html?level=academy` for a whole level without
logging in. `preview.sh` makes pictures of single models while you work on
them; a `~` in front shows the far version:

```sh
./preview.sh furniture.py chairs.png 'chair()' '~chair()'
./preview.sh people.py face.png 'person("smile", hair.short(), hats.classic())'
```

People, weapons and monsters have viewers of their own that pose them:
`/dev/people.html`, `/dev/held.html` and `/dev/creatures.html`.
