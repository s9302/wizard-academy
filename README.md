# Wizard Academy

A small multiplayer 3D browser game: walk, run, and jump around in
first person with friends. Built in phases. **Phase 12** added class abilities (wizards
reshape the arena; rogues teleport and vanish; knights charge and fortify)
and three more story trials (Chapters IV–VI, through the Sanctum).

- **Client:** TypeScript, Three.js (rendering), Rapier (physics and character
  controller), built with Vite.
- **Server:** Node.js 24 + TypeScript, WebSockets via `ws`. Node runs the `.ts`
  files directly, so the server has no build step.
- **Database:** Postgres 17 for accounts, XP and best times.
- **Deployment:** Docker Compose. Caddy serves the built client and proxies
  `/ws` and `/api/*` to the game server.

## Where it runs

VM 104 `game` on `pve2` (Ubuntu 24.04), in `~/wizard-academy` as user `spencer`.

| Address | Who can reach it |
|---|---|
| `http://game:8080` (Tailscale IP) | Tailnet devices only |
| `http://127.0.0.1:8081` | The VM itself: this is where cloudflared connects |
| `https://wizardgame.spencersmith.win` | The internet, via the Cloudflare Tunnel |

Both Caddy listeners serve the same site behind the same PIN gate. They differ
only in where the visitor's IP address comes from (see [Access PIN](#access-pin)).

It is **not** reachable from the apartment LAN. That is deliberate, see
[Host firewall](#host-firewall).

## Start, stop, update

On `game`:

```sh
cd ~/wizard-academy
docker compose up -d --build   # start (or rebuild after changes)
docker compose down            # stop
docker compose ps              # status
docker compose logs -f server  # follow the game server log (joins/leaves)
```

Containers restart automatically after a crash or reboot.

**To update**, push new commits to the `game` remote from the dev machine,
then on `game`:

```sh
cd ~/wizard-academy
git pull
docker compose up -d --build
```

Connected players are disconnected during the restart and need to reload.

## First-time setup

```sh
cp .env.example .env
chmod 600 .env
# fill in TAILNET_IP (tailscale ip -4), GAME_PIN, SESSION_SECRET (openssl rand -hex 32),
# POSTGRES_PASSWORD (openssl rand -hex 24)
docker compose up -d --build
```

`.env` is gitignored. Compose refuses to start if `TAILNET_IP`, `GAME_PIN`,
`SESSION_SECRET` or `POSTGRES_PASSWORD` is missing, and the server refuses a PIN shorter than 6
characters or a secret shorter than 32.

## Testing

The check scripts create test accounts, so run them against a **separate
test copy** of the stack, never the real one. On `game`, with a `.env.test`
(different ports, its own secrets, `COOKIE_SECURE=false`,
`ROUND_TIME_SCALE=0.25`; `.env.*` is gitignored):

```sh
docker compose -p wizard-test --env-file .env.test up -d --build   # own containers + database
# ...run the scripts against http://game:<its HTTP_PORT>, e.g.
GAME_PIN=<test pin> node server/scripts/accounts-check.ts http://game:8090
docker compose -p wizard-test --env-file .env.test down -v         # delete it all
```

Scripts: `security-check`, `parkour-check`, `chase-check`, `bots-check`,
`hub-check`, `doors-check`, `charms-check`, `royale-check`, `classes-check`, `abilities-check`, `arena-check`, `unlocks-check`, `story-check`, `admin-check`,
`trials-check`, `features-check`, `boss-check` (`BOSS_ROOM=trial8`, `trial9` or `chamber` for the later bosses), `teams-check`, `horde-check`, `druid-monk-check` and `nullzone-imps-check` (all need an admin account), `ready-check` (needs `ROUND_READY=on`), `mastery-check` (needs an admin account) (the boss ones want `BOSS_HP_SCALE=0.05` on the server),
`accounts-check` (run it last:
it trips the login rate limit for your IP). Each new test account starts with
a failed login (try login, then register), so running everything back to
back can trip the limit too: restart the test server between batches.


- Open `http://game:8080` on a tailnet device, enter a name, click into the
  page to capture the mouse, and move around (see "Controls and movement").
- Open a second browser window (or have someone else on the tailnet join) to
  see another wizard move.
- No second person handy? Run test bots that log in with the PIN and walk in
  circles near spawn (optionally in another room, e.g. `trial1`):

  ```sh
  npm install                 # once, on a machine with Node 24
  GAME_PIN=... node server/scripts/bot.ts http://game:8080 3 [room]
  ```

- Check the in-game protections (speed/teleport/fly rejection, respawn rules,
  flood limit) after changing `MoveCheck.ts` or the limits:

  ```sh
  GAME_PIN=... node server/scripts/security-check.ts http://game:8080
  ```

## Controls and movement

| | |
|---|---|
| **WASD**, **Shift** (or tap W twice) | walk, run |
| **Space**, **C** (held) | jump, crouch |
| **Left click** (hold it to keep attacking) | attack; a click up to 0.2 s early still counts |
| **V** | first person or over your shoulder; remembered |
| **Mouse wheel**, or **1** to **9** (academy) | choose a charm from the bar at the bottom |
| **Left click**, **right click** (academy) | cast it on whoever you're looking at, or on yourself |
| **G**, then **1** to **9** (in the academy also wheel and click) | wave, bow, cheer, laugh, dance and so on; moving ends it |
| **E** (academy) | talk, open or use |
| **B** (academy; tag, infection and the battle royale with brooms on) | get on or off your broom |
| **Mouse wheel** (elsewhere) | swaps hands in the arena; camera distance in the other modes |
| **X** | the camera looks over your other shoulder (also in the pause panel) |
| **Esc** | releases the mouse and opens the pause panel |

The line at the bottom left names only the keys that matter right now (it changes
on a broom); the pause panel lists them all (`KEYS` and `HINTS` in `Game.ts`).
The pause panel also sets the mouse speed, the camera distance, inverted up
and down, and **Camera motion** (the slight bob and lean in first person;
off by default if your computer asks for reduced motion). Crouching makes you
1.2 m tall instead of 1.8 (spells aimed at a standing head fly over you) and
halves your walking speed; you stand back up when there's room.

**How it works**

- **You** (`client/src/PlayerController.ts`): you take about an eighth of a
  second to reach full speed, stop or turn around, and what you see glides up
  stairs instead of popping up a step at a time.
- **The third-person camera** (`client/src/View.ts`, `client/src/ShoulderCam.ts`)
  never goes through a wall. Next to one it moves in behind you or looks over
  your other shoulder, and it sees a wall coming a moment before it gets there.
  With a corner between the two of you, it steps out to look round it.
  What's under the crosshair is what you hit, in both views. In a fight your
  body faces where you aim; anywhere else it faces the way it walks.
- **Everyone else** is drawn a little in the past (120 ms for people, 160 ms
  for monsters) along a smooth curve through the network updates
  (`client/src/motion/Track.ts`). Each update carries the time it was true
  (`server/src/MoveTimer.ts`), so uneven Wi-Fi doesn't show as jerks, and the
  server counts a hit against where your target was on your screen.
- **Bots, monsters and walking bosses** (`server/src/bots/stride.ts`) speed up,
  slow down and round corners like bodies with weight.
- **Bodies** (`client/src/motion/`) are skeletons of joints, and nothing is a
  recorded animation: every pose is worked out from how fast someone moves,
  where they look and what they hold. A foot on the ground stays put until its
  next step. Blink Dash, Flurry Dash and Charge have a lunge pose. On a broom,
  **Q** rolls the rider and broom together (hold **A** to roll left), and the roll
  takes you 3.5 m to the side: far enough to dodge arrows and spells.
  `avatarMotion.ts` is for people (walking, sitting, asleep in bed), `beasts.ts`, `giants.ts` and
  `fliers.ts` for monsters and bosses. To hang a new model on someone, use the
  joints by name: `group.userData.joints` (people) or the `joints` you get from
  `beast()` (monsters and bosses). What they look like: [People](#people) and
  [Monsters and bosses](#monsters-and-bosses).

## Accounts, XP and levels

Past the PIN, everyone signs in with their own account (username + password,
created from the same screen). Your username is your in-game name. There's
no guest play: XP and best times need an owner.

- **Passwords** are hashed with **argon2id** (19 MiB memory, 2 passes; OWASP's
  recommended minimum) and never stored or logged in plain text. Every hash
  has its own random 16-byte **salt**, stored inside the hash string, so two
  players with the same password get different hashes and precomputed tables
  don't work.
- **Login cookie** `wa_account`: 30 days, HttpOnly, SameSite=Lax, Secure in
  production, signed with `SESSION_SECRET`. It carries a session version, so
  bumping `accounts.session_version` logs that account out everywhere.
- **Login limits:** 10 failed logins per IP and per username per 15 minutes;
  20 sign-ups per IP per hour (friends in one house share an IP). Wrong
  username and wrong password get the same message and take the same time,
  so the login can't be used to find out which usernames exist.
- **One connection per account:** joining from another tab or device
  disconnects the first (otherwise extra tabs would multiply XP).
- The API (`/api/register`, `/api/login`, `/api/logout`, `/api/me`) only
  accepts JSON from this site (Content-Type + Origin checks), which blocks
  cross-site form posts.

**XP** (all awarded by the server; amounts in `server/src/xp.ts`):

| | XP |
|---|---|
| First clear of Trial I / II / III | 100 / 150 / 200 |
| First clear of Trial IV / V / VI | 250 / 300 / 400 |
| Clearing it again | a quarter of that, +25 for a new personal best |
| Killing a monster (battle royale, the Tyrant's wolves) | Slime 8, Shadow Wolf 10, Skeleton 10, Fire Imp 12, Zombie 15, Witch 15, Stone Golem 25, Dragon 40; at most 12 kills pay XP per 5 minutes |
| Finishing a tag or infection round | 20 |
| Tag: least time as It | +40 |
| Infection: surviving the curse | +50 |
| Each tag / curse you land (max 10 per round) | +5 / +10 |
| Finishing a battle royale round | 20 |
| Battle royale: last wizard standing / 2nd or 3rd | +75 / +20 |
| Each elimination (max 10 per round) | +15 |
| Rounds with only you and bots | half XP (practice) |

**Levels:** level 2 needs 100 XP, then each level needs 50 more than the last
(`shared/src/progression.ts`). Levels unlock things: see
[Story, spells and unlocks](#story-spells-and-unlocks).

**Database:** Postgres runs in its own container with no published port; only
the game server can reach it. Data lives in the `pgdata` Docker volume, so
it survives rebuilds (`docker compose down -v` would delete it!) and is part
of the VM's nightly Proxmox backup. Schema changes are numbered SQL files in
`server/migrations/`, applied automatically at server start.

```sh
# Poke at the database
docker compose exec postgres psql -U wizard -d wizard
#   SELECT username, xp FROM accounts ORDER BY xp DESC;
#   SELECT * FROM xp_events ORDER BY id DESC LIMIT 20;
```

## The Academy (hub)

After logging in, **Enter the Academy** puts you in the courtyard in front of
the castle. Portal arches stand in a ring around the plaza: the games. The
trials' portals are inside. Walk into one to go there.

- Each portal has a sign with the room's name, how many people are in it
  right now (bots not counted; refreshed every 2 s), and for trials your
  best time.
- **Esc** opens the pause panel. In a room, **Back to the Academy** returns
  you to the hub, standing in front of the portal you used and facing the
  plaza. In the hub, **Exit to menu** goes back to your profile.
- A dropped connection returns you to the menu with the reason.

How it works: every room switch is a fresh WebSocket that says `hello` to the
new room, with `from` set to the room you left. The hub uses `from` to place
you at that room's portal (`server/src/rooms/HubRoom.ts`). The client detects
walking into a portal, which is fine because any room is open to join anyway;
there is nothing to cheat. Portals can only be entered from the front (a back
wall blocks the other side), and one only fires after you've first been
outside all of them, so arriving next to one can't bounce you straight back.

```sh
node client/scripts/walk-hub.ts   # physics bot walks into every portal, and tries the backs
GAME_PIN=... node server/scripts/hub-check.ts http://localhost:3000   # arrival spots, live counts, bad input
```

## Parkour

| Trial | What it asks of you |
|---|---|
| I: The Floating Steps | The gentle one: wide stones, a couple of 4 m running jumps |
| II: The Spiral Spire | Three laps, ~20 running jumps in a row that each climb 0.8 m onto 1.5 m stones; a slip costs a lap |
| III: The Shattered Bridge | 6 m running leaps, 1 m pillars that each rise a full metre, a 0.4 m tightrope |
| IV: The Storm Gate | A zig-zag climb of gate stones, narrow beams with sharp turns, a row of storm teeth, long leaps down |
| V: The Hollow Stair | A broken stair down, tiny stones offset both ways, rising columns, a tightrope that turns |
| VI: The Eye of the Storm | Long leaps down, pillars a full metre apart, a ring of stones round the eye, one last tightrope |

Trials IV–VI are reached through portals inside the **Sanctum** (back wall):
Trial IV opens with the Sanctum (Chapter III), V needs Chapter IV and VI
needs Chapter V; until then a barrier stands in front of the portal.

- The timer starts when you step off the start platform. Reach the three
  checkpoints (teal platforms, crystals light up green) in order, then the
  golden arch.
- Fall off and you reappear at your last checkpoint; the clock keeps running.
  **R** restarts the run; walking back onto the start platform also resets it.
- The leaderboard (top right) shows the best time per account, from Postgres.

The **server judges every run**: it starts the clock, checks checkpoints in
order against the positions it accepted, and stops the clock at the finish.
The client only displays what it's told, so a modified client can't submit a
fake time.

Levels are plain data in `shared/src/levels/` (boxes, spawn, kill height, and
for parkour the start/checkpoint/finish zones), used by both client and
server. `courseKit.ts` has helpers for platforms, checkpoints and the finish
arch. To add a course, copy a trial, register it in `levels/index.ts`, and
check it's beatable with real physics. Varying the bot's jump timing and aim
shows how forgiving it is:

```sh
node client/scripts/simulate-course.ts trial1   # bot runs the course in Rapier
node client/scripts/simulate-course.ts trial3 0.6 4   # ...jumping 0.6 m early with 4 deg aim error
GAME_PIN=... node server/scripts/parkour-check.ts http://game:8080   # rules, via the server
```

## Tag and infection

Both are played in **the Courtyard**, an arena with a fountain, pillars,
raised walkways with ramps, low walls you can vault and tall ones you can't.

- **Tag:** one player is **It** (red aura, red hat, red glow around your
  screen). Look at someone within reach (the crosshair turns into a red ring)
  and **click** to tag them; they become It. No instant tag-backs: the new It
  waits 2 s. Least total time as It wins.
- **Infection, the spreading curse:** one wizard starts cursed (two if 6+ are
  playing). Anyone the cursed touch is cursed too, for the rest of the round.
  Survivors win if anyone is uncursed when time runs out; the curse wins if
  it takes everyone. Late joiners arrive cursed.

**Bots:** press **Esc** in a tag or infection room and use **Bots [−] [+]**
in the pause panel (anyone in the room can, up to 6). Bots count as players,
so one person plus a bot is enough for a round. Bot chasers hunt the nearest
runner; bot runners flee from chasers and otherwise wander. They move at
~85% of your running speed, and their tags go through the same server checks
as yours. They leave when the last real player does.

Bots run on the server. To get around walls they use a **walking map**
(`server/src/bots/NavGrid.ts`): a 2D grid of floor heights built from the
level's boxes, with A* pathfinding. That's not physics; the server still has
no collision engine. A bot can hop up 1 m (crates, low walls, the fountain
rim) and drop down, so ramps work and walls and pillars don't.

**Rounds:** a round starts once 2+ players are in the room: 5 s countdown
(everyone is moved to a different spawn point), 3 minutes of play (chasers
can't tag for the first 3 s, so runners can scatter), then 8 s of results,
then the next countdown. If players leave and fewer than 2 remain, the round
is cancelled rather than declaring a winner.

**Shared code:** both modes are the same rules engine,
`server/src/rooms/ChaseRoom.ts` (tag checks, who's chasing), on top of
`RoundRoom.ts` (the round cycle, bots and XP payout, shared with the battle
royale).
`TagRoom.ts` and `InfectionRoom.ts` only define what a tag *does*, when a
round ends early, and the results.

**Tags are checked by the server:** the round must be live, you must be a
chaser and off cooldown, and the target must have been within 2.2 m of you
at some point in the last 0.4 s. That window is *lag compensation*: you see
other players ~120 ms in the past and your click takes time to arrive, so
checking only the target's newest position would reject fair tags.

```sh
# Plays tag and infection rounds with fake players and checks the rules.
# Needs shortened rounds (testing only):
ROUND_TIME_SCALE=0.25 GAME_PIN=... SESSION_SECRET=... node server/src/index.ts
GAME_PIN=... node server/scripts/chase-check.ts http://localhost:3000
GAME_PIN=... node server/scripts/bots-check.ts http://localhost:3000   # bots: add/remove, no wall clipping, tagging
```

## Battle royale

**Last wizard standing**, in **the Ruins**: an 84 m walled bowl with a raised
dais in the middle, a ring of broken walls (tall ones to hide behind, waist
high ones to shoot over), arches, scattered cover, and four watchtowers with
ramps. Same round cycle as tag: 2+ players (bots count) to start, a 5 s
countdown, then play until one wizard is left.

- **Health 100.** A **Ward** shield (up to 50) soaks damage first. Out of
  health and you're out of the round: you keep walking around as an invisible
  spectator (the screen goes grey) until the next round, or press Esc to leave.
- **Left click** casts the spell you picked in the hub's Spellbook. They share
  one cooldown, so switching can't fire faster:
  - **Arcane Bolt** (everyone): 20 damage, a fast glowing projectile you can
    see coming and dodge. 0.55 s cooldown.
  - **Frost Shard** (Chapter I): 14 damage, and the target moves at 60% speed
    for 1.5 s. 0.55 s cooldown.
  - **Spark Volley** (Chapter II): three sparks in a 12-degree fan, 9 damage
    each, but they only fly 20 m. 0.75 s cooldown.
- **Fireball** (right click): needs charges from a **Fire Tome** pickup (3 per
  tome, up to 6). Slower, 40 on a direct hit, and it explodes: 25 down to 8
  damage to anyone within 3.5 m, unless a wall is between them and the blast.
- **Pickups** float on glowing spots around the arena (the dais, the tower
  tops, inside the arches and the wall ring). Walk into one to take it:
  Fire Tome, Healing Draught (+40 health) or Ward (+50 shield). You only pick
  up what you can use; a taken pickup comes back after 25 s.
- **Brooms** (tag, infection, battle royale; off to start with): anyone can switch
  them on or off for the room in the pause panel, at any time, and then **B** gets
  you on and off. You fly between the map's outer walls and up to 7 m over its
  highest roof (`shared/src/flight.ts`); you can tag, attack and pick things up
  from the air. Anything that throws you (a grapple, a shockwave, lava) or freezes
  you knocks you off; so do your own Charge, Glide and Dragon Form. Bots fly after
  you (`server/src/bots/flying.ts`). Checks: `server/scripts/brooms-sim.ts` (every
  map, no server needed) and `brooms-check.ts`.
- **Powerups** are pickups you carry instead of using at once: you hold one
  at a time (walking over another leaves it there), it shows in the HUD's
  **F** slot, and **F** uses it, once. **Haste Charm** (run 60% faster for
  8 s), **Cloud Boots** (jump four times before landing, for 15 s),
  **Shadow Cloak** (invisible for 6 s, or until you attack) and **Fury Rune**
  (everything you do hits 50% harder for 8 s, monsters too). Bots leave them
  for people. Admins with empty pockets: F still toggles flying.
- **The storm.** The safe circle starts covering the whole arena, then
  shrinks in four stages to nothing. Each stage waits (the next circle shows
  as a white ring on the ground), then closes in. Outside it you take 5, 8, 12,
  then 20 damage a second (30 once it covers everything), and the screen goes purple. About 3.5 minutes in
  all; most rounds end sooner.
- **Bots:** Esc, then Bots [+]. They head into the circle when the storm
  comes, strafe and shoot when they see someone (aiming a little ahead, with
  some error so moving targets can dodge), and grab potions and tomes when
  hurt or out of fireballs. They pause briefly before the first shot at
  someone they just spotted.

**What the server decides:** everything that matters. A cast message only
says "this spell, from here, in this direction". The server checks the
cooldown, the charges, and that "from here" is within 1.5 m of where it
thinks your eyes are (otherwise it uses its own idea). Then it flies the
spell itself, 20 steps a second, testing each step's line segment against
the level's boxes and every player's capsule
(`shared/src/levels/geometry.ts`). That's straight-line math, not a physics
engine: the server still has no collision code for movement. Health, damage,
pickups, the storm and the winner all live on the server.

**Prediction:** your own spells are drawn the moment you click (waiting for
the server would feel laggy); when the server's copy arrives it takes over.
Everyone's spells are drawn on the server's clock, so a bolt flying at you is
where the server thinks it is, and dodging works the way it looks.

Numbers (damage, speeds, cooldowns, storm stages, pickups) are all in
`shared/src/combat.ts`; the arena is `shared/src/levels/arena.ts`.

```sh
node client/scripts/walk-arena.ts   # spell-vs-wall math vs Rapier; ramps walkable; spawns/pickups reachable
ROUND_TIME_SCALE=0.25 GAME_PIN=... SESSION_SECRET=... node server/src/index.ts
GAME_PIN=... node server/scripts/royale-check.ts http://localhost:3000   # combat rules, round, XP
GAME_PIN=... node server/scripts/bots-check.ts http://localhost:3000     # includes a bots-only royale round
```

## Arenas (battle royale)

Nineteen arenas of three sizes, all with high ground: ramps lead up
everything you're meant to stand on. The table has the first nine; the
Ember Forge and Sky Temple are in `arenas2.ts`, and five more built around
teleporters, jump pads and ladders are in `arenas3.ts`; the three full of
water are in `arenas4.ts` (below):

- **The Spire** (medium): four levels, ground, corner terraces (4 m), side
  ledges (8 m) and the summit (12 m), climbed by ramps, or skipped with
  ladders, big jump pads and a teleporter to the top.
- **The Magma Islands** (large): stone islands and bridges over a lava lake,
  a volcano in the middle, basalt lookouts, teleporters between corners.
- **The Treetops** (medium): platforms 5 m up joined by rope bridges, a big
  platform at 9 m, crow's nests at 13 m (ladders and a teleporter).
- **The Quarry** (small): terraces at 2 and 4 m, a bottomless shaft in the
  middle, crane towers with ladders.
- **The Cloud Citadel** (large): islands over the void on narrow bridges,
  a keep, towers with ladders and pads, teleporters across.

**Water arenas** (`shared/src/levels/arenas4.ts`), where you swim and fight
under water, with the best pickups down there:

- **The Sunken Baths** (small, 6 m deep): a marble walk round a pool, an
  island on four legs with a chamber under it, bridges, jump pads to a roof.
- **The Drowned Temple** (medium, 9 m deep): a temple up to its roof in water.
  A pool in the roof leads down into the hall, which has a gate in every wall.
- **The Coral Lagoon** (large, 12 m deep): five islands, a tunnel under the
  middle one with a sinkhole down into it, a sunken galleon whose mast you can
  climb, a coral reef, piers.

What works with your head under water (afloat on the surface, everything does):

| Works | Doesn't |
|---|---|
| Swords, daggers, staffs, maces, fists | Bows |
| Magic Bolt, Frost and Spark, holy light, thorns (12 m) | Fire: Fireball, Dragon Form's flames; it goes out on the surface too |
| Most abilities | Those of air and fire: Tornado, Hellpit, Meteor, Smoke Bomb, Glide, Swarm, Dragon Form, Cyclone, Whirlwind |

An arrow shot into the water from above gets 4.5 m, a thrown knife 6 m
(`drownsAt` in `shared/src/combat.ts`, `DRY_ABILITIES` in `abilities.ts`; the
client and server share them). Bots swim, dive for pickups and after people,
come up for air, and take the weapon that works.

**Parkour maps, no bots** (`shared/src/levels/parkour.ts`, `noBots: true`):
**The Sky Spires** (arena, medium: corner islands, stepping stones and
balance beams to a floating plaza, a spiral of stones up a 16 m tower, sky
platforms by jump pad, teleporters to the top) and **Skyrun Rooftops**
(tag and infection: a 5 x 5 block of rooftops over the void, alleys to jump,
crates as steps, ladders across the gaps to higher roofs, planks, pads and
teleporters; fall in and you're infected). Bots can't get around them: they
can't be added there, and any bots leave when a round moves to one.

| Small (48 m) | Medium (84 m) | Large (120 m) |
|---|---|---|
| **The Pit**: a sunken floor under a raised rim, a tower in the middle | **The Ruins**: the dais, the wall ring, corner watchtowers | **The Highlands**: mesas from 2.5 to 8 m over open grass |
| **Twin Towers**: two 6 m towers and the bridge between | **Sky Bridges**: four 7 m towers joined by a ring of bridges | **The Fortress**: walk the battlements, over the corner towers, hold the keep |
| **The Ziggurat**: a stepped pyramid, corner watchtowers | **The Canyon**: two plateaus, bridges across, a mesa below | **The Rooftops**: a city of roofs, ramps up, a bridge ring at 6 m |

- **Voting:** while the room is waiting and on the results screen (now 12 s),
  every arena of the chosen set (Original or Call of Duty) is on offer:
  Esc, Map to vote; the leaders show on screen.
  When the next countdown starts, the most votes wins (ties, or no votes:
  random among the leaders). The world is rebuilt in place, no reconnect.
- **The storm** starts at each arena's size (35 / 50 / 72 m) and its stages
  scale with it.
- **Falling** never hurts (there's no fall damage).
- **Bots dress for their class** (`CLASS_LOOK` in `shared/src/unlocks.ts`): Knights in Battlemage armor and a horned helm, Wizards in a robe and hat, Rogues in leathers and a hood, Clerics in ivory regalia, Druids in the leaf mantle, Monks in their wraps.
- **Lava** burns (20 each time it catches you, at most every 0.4 s) and
  throws you up and out over its nearest edge; it only kills if you're low.
  The void still takes you out.
- **Landing on someone** while falling hurts them (25 + 3 per meter fallen,
  shields don't help) and bounces you off. Once per fall.
- It's worked out by the server from the positions players send
  (it has no collision for movement), and admins are immune as usual.

Arenas are built with a small kit (`shared/src/levels/arenaKit.ts`: blocks,
ramps between two heights, bridges, walls) in `shared/src/levels/arenas.ts`.
Bridges and arches are marked `overhead`: the bots' walking map plans one
floor per spot, so bots walk under them and don't use them.

```sh
node client/scripts/walk-arenas.ts   # every arena: spawns open, pickups reachable by bots, and
                                     # the real movement can follow the bots' route to each
node client/scripts/swim-arenas.ts   # the water arenas: every pickup down there on one breath, every ladder out
ROYALE_ARENA=baths ROUND_READY=off ROUND_TIME_SCALE=0.25 ... node server/src/index.ts
GAME_PIN=... node server/scripts/water-check.ts http://localhost:3000   # what works under water
# A bots-only round in one arena (ROYALE_ARENA pins the arena, testing only):
ROYALE_ARENA=fortress ROUND_TIME_SCALE=0.25 ... node server/src/index.ts
GAME_PIN=... node server/scripts/arena-bots-check.ts http://localhost:3000 fortress
GAME_PIN=... node server/scripts/arena-check.ts http://localhost:3000   # vote, falls, stomps
```

`royale-check`, `classes-check` and `bots-check` are written for The Ruins:
run them against a server started with `ROYALE_ARENA=arena`.

## Abilities (battle royale)

Every class has two, on **E** and **R** (cooldowns show in their HUD slots):

| | E | R |
|---|---|---|
| **Wizard** | **Stone Wall**: a 4.5 x 2.6 m wall where you aim (up to 18 m), for 15 s. Cooldown 12 s | **Earth Pillar**: a 3.5 m pillar where you aim, for 12 s; aim at your feet to ride it up. 14 s |
| **Rogue** | **Shadow Step**: teleport up to 12 m where you look, not through walls. 9 s | **Vanish**: invisible for 4 s, or until you attack. 16 s |
| **Knight** | **Charge**: rush 11 m; everyone you plow through takes 35, is shoved aside and slowed for 1.2 s. 7 s | **Fortify**: heal 25, take 30% damage for 6 s, and nothing can slow or shove you. 13 s |

**More abilities unlock as you level**: each class keeps the two above, and
the rest of its list unlocks one at a time at levels 3, 5, 7, 9 and 11 (the
order in the table below). You pick which two go on E and R in the Esc
panel (under Class; saved per class in your loadout as `abil`); hover any
ability or class there for its numbers. The extra ones are deliberately over
the top, and bots never get them. Numbers in `shared/src/abilities.ts`, hover
text in `shared/src/abilityInfo.ts`.

| Class | Mastery abilities |
|---|---|
| **Wizard** | **Tornado** (rolls 30 m; catches enemies and monsters for 25, carries and spins them around the funnel for 1.6 s, then flings them), **Rock Disguise** (up to 20 s as a boulder: enemies see a rock with no name or health bar, bots and monsters ignore you; half speed; attacking, using an ability or getting hit turns you back), **Pit to Hell** (3.6 m, 5 s: drags in, slows, 36/s), **Inversion** (30 m curse: your screen upside down for 10 s), **Shockwave** (9 m blast: 18 damage; enemies, bots and monsters thrown back) |
| **Knight** | **Null Zone** (7 m, 7 s: no ranged attacks at all inside, arrows included, and no magic at all reaches anyone inside: no Wizard, Rogue, Cleric or Druid ability can hurt, heal, curse, pull or throw them, even from outside; walls and pillars can't be raised in it; a Tornado that reaches it breaks up; a Pit to Hell or Black Hole can be opened over it but doesn't touch anyone inside), **Giant Form** (8 s: double size, melee 1.6x and 1.5x reach, 35% less damage taken), **Chain Pull** (hook the first enemy in 20 m to you, 12 damage; they're dragged along the ground, through any lava or void in the way) |
| **Druid** | **Call Golem** (a stone golem fights for you), **Imp Swarm** (three fire imps that throw fire), **Barkskin** (half damage taken and healing 6/s) |
| **Monk** | **Wind Step** (50% faster for 4 s), **Palm Strike** (a cone up close: 26 and a big shove), **Evasion** (untouchable for a moment) |
| **Rogue** | **Mirror Images** (two copies run off for 7 s; players, bots and monsters fall for them; one hit breaks one), **Glide** (a high leap, then 9 s of very slow falling and 80% more speed), **Smoke Bomb** (5 m cloud, 8 s: anyone inside is hidden) |

**Legendary abilities (levels 15, 20 and 25).** Each class gets three more,
one at each of those levels (`HIGH_LEVEL` in `shared/src/abilities.ts`);
the level 25 one is the big one. Check script: `legend-check` (admin).

| Class | Level 15 | Level 20 | Level 25 |
|---|---|---|---|
| **Wizard** | **Meteor** (marks a spot up to 30 m; 1.2 s later 60 within 4.5 m, thrown) | **Frost Nova** (everyone within 9 m frozen solid 2.5 s: no moving or jumping, enforced by the server; frozen bots stand still; 20 damage) | **Black Hole** (8 m, 6 s: drags everyone into its middle, 25/s) |
| **Knight** | **Whirlwind** (32 within 4 m, thrown back) | **War Cry** (you and teammates within 12 m take 40% less for 6 s; enemies take 15 and are slowed) | **Null Aura** (a Null Zone that moves with you for 12 s: all the Null Zone's rules, around you wherever you go; it ends if you die or change class) |
| **Rogue** | **Fan of Knives** (14 knives all around, 14 each) | **Assassinate** (appear behind the enemy you aim at, 55) | **Phantom Strike** (flash between up to 4 enemies within 30 m, 45 each, untouchable for a moment) |
| **Cleric** | **Holy Nova** (heal 40 around you, 30 to enemies) | **Guardian Angel** (60 shield on you and teammates within 14 m) | **Wrath of Heaven** (a pillar of light on every enemy within 30 m, up to 6; heal 40) |
| **Druid** | **Thorn Storm** (24 thorns all around) | **Wild Hunt** (4 shadow wolves for 15 s, over the limit) | **Dragon Form** (15 s as a dragon: fly with Space/C, every attack is a 18-damage fireball, 80 shield, 30% less damage) |
| **Monk** | **Hundred Fists** (50 in a 5 m cone) | **Cyclone Kick** (35 within 5 m, sent flying) | **Transcendence** (10 s: 60% faster, double melee damage, half damage taken, can't be slowed or shoved) |

Dragon Form's flight is your own movement (`PlayerController.soar`, walls
still stop you); the server stops checking your moves while it lasts
(`MoveCheck.freeUntil`), and everyone else sees a dragon in your place
(`disguiseAvatar`).

Being thrown (Shockwave, Tornado, Chain Pull, the pit's drag) is a "knock"
message to that player's own client, which moves them; the server grants
the extra distance in their movement check. Check script: `mastery-check`
(needs an admin account, since admins have every unlock).

What the server does (all of it):
- **Walls and pillars** are placed where your aim meets something to stand
  on; one that would land on someone isn't placed (and costs nothing).
  While up, they're part of the level for everything: spells and arrows,
  line of sight, melee, and the bots' walking map (bots go around them).
- **Shadow Step** goes as far as your aim allows short of a wall, then comes
  back half a meter at a time until there's room to stand.
- **Vanish**: while hidden, the server doesn't send your position to anyone
  (so a modified client can't see you either); attacking ends it.
- **Charge** is your own movement, so the server allows the extra distance
  for that moment and checks your path for the first enemy.
- Bots use them too, when hurt: wizards wall off someone at range, rogues
  step away from someone close, knights fortify.

Numbers: `shared/src/abilities.ts`.

```sh
ROYALE_ARENA=arena ROYALE_STORM=off ROUND_TIME_SCALE=0.25 ... node server/src/index.ts
GAME_PIN=... node server/scripts/abilities-check.ts http://localhost:3000
```

`ROYALE_STORM=off` (testing only) turns the storm off for exact damage checks.

## Classes (battle royale)

Pick a class in the arena's pause panel (Esc). It's saved to your account;
picked mid-round, it applies from the next round. Classes only exist in the
battle royale.

| | Knight | Rogue | Wizard | Cleric | Druid | Monk |
|---|---|---|---|---|---|---|
| Health | 180 | 85 | 100 | 120 | 105 | 110 |
| Speed | 92% | 112% | 100% | 97% | 100% | 155% |
| Defense | takes 15% less damage | none | none | takes 10% less damage | takes 5% less damage | none |
| Main hand (1) | **Sword**: 28, hits everyone in a 110-degree arc, 2.8 m reach | **Longbow**: 34, arrows fly 90 m and drop with distance | your **Spellbook spell** | **Mace**: 24, 2.6 m reach | **Thorns**: two thorns at once, 9 each, slow a little | **Fists**: 18, very fast |
| Backup (2) | **Shield**: blocks 80% from the front (140 degrees), 75% speed while held; click to bash (10) | **Daggers**: 14, fast; double from behind (backstab) | **Staff**: 18, close range | **Holy Light**: 15, straight shots, 42 m | **Sickle**: 19 | **Guard Hand**: while held, 50% less damage from every side, no slowdown; click to jab (6) |

The **Cleric** hits softer than the others and makes up for it by healing:
**Healing Light** (E, 12 s) heals 35, and every teammate within 9 m in a team
round or the boss fight; **Divine Smite** (R, 11 s) marks a spot up to 25 m
away and a pillar of light lands 0.7 s later (40 within 3 m, and slowed).
Level 11 adds **Sanctuary** (a 6 m circle healing you and teammates 12/s for
6 s), **Aegis** (a 50 shield on the teammate you aim at, or yourself) and
**Judgment** (the enemy you aim at takes 35% more damage for 15 s). Bots
don't play Clerics.

The **Druid** fights with beasts: **Call Wolf** (E) brings a shadow wolf
that fights for you (tinted blue; it hunts your enemies and wild
monsters, never you or your team), and **Entangle** (R) roots a 4 m circle
up to 20 m away (slowed to 30%, 8 damage a second). At most three beasts at
once (an Imp Swarm can take you to five); they go back to the wild when you die or change class. The **Monk** is
the fastest class: **Flurry Dash** (E) dashes 10 m and hits the first enemy for
22, **Inner Peace** (R) heals 30 and shakes off slows, and Null Zones don't
stop a Monk. Bots don't pick either (you can give them the class in the Esc
panel). Check script: `druid-monk-check`.

- **1 / 2 / mouse wheel** switch hands. Switching takes 0.4 s (no attacking
  meanwhile), so it can't be used to skip a cooldown; both hands share one
  cooldown. **Hold left click** to attack again as soon as you can.
- **Right click** is still a Fireball, for every class (Fire Tome pickups).
- **Ready vote:** a battle royale round (and each attempt at the Tyrant)
  starts only when more than half of the real players have voted: press
  **Enter** between rounds, or the button at the top of the Esc panel's
  column. Bots don't count. `ready-check` tests it (the test server runs
  with `ROUND_READY=off` otherwise, so other checks start rounds on their own).
- **Teams or Free-for-all:** a switch in the Esc panel (anyone can flip
  it; it applies from the next round). In Teams, each player picks Red or
  Blue there (or leaves it to be balanced at the start), and each bot's team
  is set in the bot list. Teams show as colored rings at players' feet. You
  can't hurt teammates (your spells pass through them), and the last team
  standing wins: 50 XP each for the winners. `teams-check` and `ready-check`
  test it (`ROYALE_TEAMS=1` pins team rounds, testing only).
- **Bots' classes** are set per bot in the Esc panel's bot list (any class,
  Cleric included: bot Clerics fight up close and heal when hurt).
- **Bots** take turns: Knight, Rogue, Wizard (six bots = two of each).
  Knights charge in and raise the shield when hurt at range, Rogues keep
  their distance and pull daggers up close, Wizards cast and use the staff
  up close. Rogue bots aim their arrows with the arc in mind.

**What the server checks:** your class and the hand you hold live on the
server. A click sends only "attack, from here, this way"; the server picks
the weapon. Swings are judged like tags (who was within reach and in front
of you over the last 0.3 s, with no wall in between); the shield, defense
and backstabs are worked out from where the hit came from and where the
target is facing. Arrows fly like spells, with gravity, on the server.
Casting a spell directly is refused unless you're a Wizard holding your
spell; "arrow" can't be cast at all.

Class numbers: `shared/src/classes.ts`; the arrow: `shared/src/combat.ts`.

```sh
GAME_PIN=... node server/scripts/classes-check.ts http://localhost:3000   # health, hands, reach, walls, shield, backstab, arrows
```

## Trial VII: the Storm Tyrant (boss fight)

The seventh trial isn't a course: it's a boss fight, fought with your
**battle royale class** (Knight, Rogue or Wizard; change it in the Esc
panel). Its portal is on the Sanctum's east wall, behind a barrier until
Chapter VI is done.

- **The arena** (`shared/src/levels/trial7.ts`): an 80 x 80 m ruin with
  pillars to hide behind (they stop boulders and orbs), four raised
  platforms with ramps, lava pools, jump pads, and potions and wards.
- **The Tyrant** (`server/src/bosses/Boss.ts`, numbers in
  `shared/src/bosses.ts` `TYRANT`) walks after the nearest fighter on the
  bots' walking map. Phase 1: ground slam (a shockwave ring: jump it),
  boulders, and a leap at whoever is furthest away (a marked circle; it lands
  3 m short of you). Below 66%: lightning, rings of storm orbs, and storm
  wolves (two at a time, at most four). Below 33%: meteor rain and more speed.
  It has 2200 health alone, +60% for each extra fighter.
- **A round is an attempt** (`server/src/rooms/BossRoom.ts`, built on the
  battle royale room with the storm, the vote and friendly fire turned off).
  Everyone still standing when it falls clears the trial: a best time, 600 XP
  the first time (Chapter VII and the Tyrant's crown), less after. If
  everyone goes down, it heals and you try again. **Bots** added from the
  Esc panel fight on your side.

## Trials VIII and IX: the Frost Wyrm and the Lich Sovereign

Two more boss fights, built exactly like Trial VII (BossRoom, your class,
bots on your side), each unlocked by the chapter before it. Their portals
are in the Sanctum: VIII on the west wall, IX by the Sanctum's doors.

- **The Frost Wyrm** (`trial8.ts`, the Frozen Summit, 2600 health): circles
  high over the middle, out of a sword's reach, breathing fans of frost and
  sending lines of ice spikes at you. Now and then it swoops down at whoever
  is furthest away (a marked circle) and stays on the ground a few seconds:
  that's the melee classes' moment. Below 66% it calls lightning; below 33%,
  meteors. 800 XP the first time.
- **The Lich Sovereign** (`trial9.ts`, the Hollow Throne, 2400 health):
  floats in one spot, then blinks somewhere else every few seconds. Soul
  bolts, death rings to jump, lightning; below 66% it raises wolves; below
  33%, a soul storm of meteors. 1000 XP the first time, and the story's end.

Each also gives a robe (Wyrmfrost, Sovereign).

In every one of these fights a Druid's beasts attack the boss too, once it's awake
(`beastFoes()` in `BossRoom.ts`; `node server/scripts/beasts-boss-sim.ts` checks each
beast against each boss, `beasts-boss-check.ts <url>` a real fight).

## The Chamber of Secrets: the Basilisk

A boss fight that isn't a trial: no portal in the Sanctum leads to it. You find
the way in (a bathroom; see [The castle](#the-castle)), and its door stays
sealed until you've beaten [the Warden's Vault](#the-wardens-vault), the hard way
under the trapdoor
(`requires` in `rooms.ts`; the server refuses too, admins excepted). Same
rules as Trial VII otherwise (`chamber.ts`, 2800 health, 900 XP the first
time).

- It is **twenty meters of snake**. Its body goes where its head went, and all
  of it can be hit: the server keeps eight spots along it (`coils()` in
  `Boss.ts`), and one blast that catches several counts once.
- **Look away!** When its eyes light up, turn your back on it (or get a pillar
  between you) within 1.7 seconds. Whoever is looking at it then is hurt badly.
- It also bites, slams, and spits fans of venom.
- **Below 66%** it takes to the pipes: in at one mouth, out of another, and
  venom bursts up through the floor.
- **Below 33%** Fawkes has its eyes. It can't stare any more, and it's furious.

It gets fiercer the more of you there are, like the Magister below.

`node server/scripts/basilisk-sim.ts` plays the fight in a second or two,
without a server, and checks that it keeps moving and stays out of the walls.

## The Warden's Vault

Five rooms, one after the other, alone or together. It's the **hard way** under
the trapdoor in the Forbidden Corridor, past Fluffy. Beating it opens the Chamber of Secrets for you (700 XP the first
time). `vaultRules.ts` (rooms, doors, waves), `vault.ts` (the level),
`VaultRoom.ts` (the server runs all of it), `client/src/levels/Vault.ts`.

1. **The Briar Hall**: cut out the plant's three glowing hearts.
2. **The Clockwork Aviary**: one bird in the flock carries the key (copper, slow,
   a green glow). Get close and press E; a wrong one pecks.
3. **The Ivory Board**: four waves of ivory chessmen, down to the king.
4. **The Five Vials**: read the clues and drink the right one (E). The riddle is
   new every time and always has exactly one answer (`vials.ts`); venom hurts,
   and a new riddle is set.
5. **The Hollow Magister** (3000 health): a brass sun mask with only a cold green
   fire behind it. The mask is in five pieces, and one breaks off as his health
   goes below each of `MASK_BREAKS` (`bosses.ts`; `client/src/bosses/Mask.ts`),
   until only the fire is left. All his magic is that green, and he whispers to
   you (`Whispers.ts`; the lines are `WHISPERS` in `voices.ts`, recorded like
   everybody's). Hide from his green lance behind a pillar; he slips away when cornered,
   calls ivory knights below 66%, and brings the ceiling down below 33%.

**Bigger teams have it harder**, here and in the Chamber of Secrets (`teamUp` in
`bosses.ts`). For each extra wizard (bots count): +85% health, +8% damage (up to
+40%) and 7% quicker attacks (up to 35%). The boss aims at up to four of you in
one go, the Magister calls an extra knight, and every wave of chessmen brings an
extra pawn (up to four). Alone, nothing changes. The birds and the vials are the
same for everybody. `node server/scripts/team-sim.ts` measures it.

Fall in rooms 1 to 4 and you're back in a moment; fall to him, and you're back
at his door if everybody is down (he heals).

```bash
node client/scripts/walk-vault.ts      # every room can be walked, doors hold, the key can be caught, riddles have one answer
node server/scripts/magister-sim.ts    # his fight, without a server
BOSS_HP_SCALE=0.1 ...                  # then server/scripts/vault-check.ts <url>: a whole run, and the Chamber opening
```

## Monsters

Let in from the arena's Esc panel (up to 10: pick a kind, or Mix, then +;
each one comes back as the same kind when killed), or brought by Horde
waves and the bosses (`shared/src/monsters.ts`,
`server/src/monsters/Monsters.ts`). They hunt the nearest player, bot or
Druid beast.

| | Health | Attack |
|---|---|---|
| **Slime** | 60 | 10 up close, slow |
| **Shadow Wolf** | 45 | 8 up close, fast |
| **Fire Imp** | 40 | **ranged**: a fire bolt for 10 from up to 24 m (dodgeable, 20 m/s); it needs a clear shot, backs off if you get within 9 m, and winds up (its fireball flares) before each throw |
| **Skeleton** | 50 | 12 up close, quick, with a rusty sword |
| **Zombie** | 120 | 16 up close, slow and tough |
| **Witch** | 60 | **flies** (about 2.4 m up); **ranged**: hexes from her broom (8, and they slow you), from up to 22 m; keeps 10 m away |
| **Stone Golem** | 180 | 22 up close, slow and heavy |
| **Dragon** | 320 | **flies** (about 3.4 m up, out of a sword's reach); **ranged**: balls of fire (18) from up to 22 m; big and tough |

Each one draws back before it hits, for as long as its attack takes to come:
that's your moment to get out of the way or to interrupt it. Bosses do too,
and each of their attacks looks different (the server says which one is
coming, and when: `act` and `ms` in the `boss` message).

A Druid's beasts are tinted: **blue** if they're on your side (yours, a
teammate's, or anyone's in Horde and the boss fights), **red** if they're
another Druid's.

The Imp's bolts are ordinary projectiles in the room (`ember` in
`shared/src/combat.ts`, cast by the monster's id): walls and Null Zones
stop them, shields block them, and they only hit what monsters hunt.

## Horde mode

The **Horde** portal is on the plaza's west side, next to Battle Royale (`server/src/rooms/HordeRoom.ts`, on the arena). It's endless and
co-op: everyone (bots too) against waves of monsters. Slimes first, wolves
from wave 2, fire imps from wave 3, stone golems from wave 4, and every fifth wave is an elite
wave. Each wave has more monsters, 12% more health and 6% more damage than
the last, and more again for each extra player; they come in from away from
everyone, up to 22 at a time. After each wave, a 10 s breather: everyone
who went down comes back, and everyone gets XP (10 x the wave number, up to
120). When everyone is down at once, it's over, and your score is the waves
you survived. Check script: `horde-check`.

## Story, spells and unlocks

**The story** is told through the trials and the hub. Headmaster Orrin Vale
vanished into the storm (the battle royale's), leaving three trials for a
successor; three more, through the Sanctum, follow him into it; and in the
seventh, the storm comes back as the Storm Tyrant; the eighth (the Frost
Wyrm) and ninth (the Lich Sovereign, who was behind it all) finish the story. Each trial is a chapter: its opening text appears when you
arrive, and its ending (plus what it unlocked) the first time you clear it.
A chapter is complete once you have a time on its trial. The text is in
`shared/src/story.ts`.

**In the hub:**
- **Spellbook** (lectern, left of the arrival path): choose your left-click
  spell; see your perks.
- **Wardrobe** (right of the path, or "Customize your wizard" in the Esc
  panel): everything about how you look, with a picture of every choice.
  A boy's or a girl's body (`client/src/graphics/bodyShape.ts` bends the one
  body all clothes are made for, so everything fits both; it doesn't change how
  tall or fast you are, or how easy to hit), and a Buffness slider from skinny
  to buff.
  Clothes, hair, beards, makeup and marks, eye colors, 20 sliders for the face
  (`SCULPTS` in `shared/src/appearance.ts`, bent by
  `client/src/graphics/faceShape.ts`), and eight brooms (`models/brooms.py`;
  they all fly the same). Everyone sees the change right away.
- **The Chronicle** (board on the far side of the plaza): the chapters so far.
- **Hidden areas** behind magic barriers, opened by chapters: the **Triwizard
  Maze** (out of the court's west gate, next to the pumpkin patch), the
  **Observatory** (on top of the Divination tower), and the **Headmaster's
  Sanctum** (its doors, at the back of the Hall of Trials, open). Each has a
  lore tablet.
- **The academy** (see below). Inside its great doors, the **Hall of Trials**
  has Trials I to III on its inner wall; through the Sanctum's doors (Chapter
  III) are Trials IV to VI on the back wall, VII and VIII on the side walls
  and IX by the doors. The plaza's portals are the games: tag, infection and
  capture the flag on the east, the battle royale and Horde on the west.

Walk up to a station and press **E**; Esc or Close to leave it.

**Unlocks** (`shared/src/unlocks.ts`). They add options, not power: the new
spells are alternatives for the same slot, perks only move you, the rest is
looks.

| Unlock | How |
|---|---|
| Crimson robe | Level 2 |
| Rogue's leathers (outfit) | Level 3 |
| **Double Jump** (Space again in mid-air) | Level 3 |
| Emerald robe | Level 4 |
| Duelist's coat (outfit) | Level 4 |
| Druid's leaf mantle (outfit) | Level 5 |
| **Blink Dash** (Q: ~3.5 m burst, every 2 s) | Level 5 |
| Tall hat | Level 6 |
| Ranger's cowl (outfit) | Level 6 |
| Midnight robe | Level 7 |
| Monk's wraps (outfit: bare-chested, six-pack and all) | Level 7 |
| Gold robe | Level 10 |
| Stargazer's regalia (outfit) | Level 12 |
| Each class's extra E/R abilities, one at a time (pick them in the arena's Esc panel) | Levels 3, 5, 7, 9, 11 |
| **Frost Shard**, the Triwizard Maze | Chapter I (clear Trial I) |
| **Spark Volley**, the Observatory, Starry hat | Chapter II |
| The Sanctum (and Trial IV), Headmaster's crown, Ivory robe | Chapter III |
| Trial V, Storm robe | Chapter IV |
| Trial VI, Ember robe, Gravecaller's rags (outfit) | Chapter V |
| Stormcaller's hat, Trial VII | Chapter VI |
| Tyrant's crown, Trial VIII | Chapter VII |
| Wyrmfrost robe, Trial IX | Chapter VIII |
| Sovereign robe | Chapter IX |
| Nine more robes | [Errands](#talking-to-them-and-their-errands) for the castle's people |

**Perks are off in the trials**, so trial times stay comparable.

**What the server checks:** your saved loadout (spell, hat, robe) lives in
the `accounts.loadout` column (migration `002_loadout.sql`). Every time it's
read or changed, each choice is checked against your unlocks, worked out
fresh from your XP and best times; anything locked falls back to the
default. Loadouts can only be changed in the hub (at most every 0.4 s, since
each is a database write). In the arena, casting a spell you haven't
unlocked is ignored. The barriers are the exception: movement is
client-side, so each player's game just leaves out the barriers they've
opened, and a modified client could walk through one. Behind them is only
scenery and lore, so that's fine. Perks are the same: the server's movement
check already allows short bursts (built for lag spikes), and a dash fits
within it.

```sh
GAME_PIN=... node server/scripts/unlocks-check.ts http://localhost:3000   # clears Trial I for real, checks what unlocks
node client/scripts/walk-hub.ts   # also: areas blocked when locked, reachable when open
```

## The castle

About 130 x 115 m with its towers, inside 175 x 150 m of grounds, four floors
and a cellar. Nothing in it is needed to play; it's there to get lost in.

- **The Great Hall** (west, through the Hourglass Hall with the four houses'
  hourglasses): four long house tables, a few hundred floating candles, and a
  ceiling that shows a night sky. On the dais sits **the Sorting Hat**: it asks
  four questions out of ten and lets you whisper something, then shouts your
  house through the hall. The answers and what they count for are in
  `shared/src/sorting.ts`; the server decides (`HubRoom.ts`). The rolls in the
  common rooms still let you switch by hand.
- **The Grand Staircase** (east, in the clock tower): flights of stairs that
  swing round to another landing every so often, and walls full of portraits
  that watch you go by. Where a flight stands follows from the server's clock,
  so everybody sees the same (`shared/src/levels/movingStairs.ts`).
- **The Triwizard Maze** (`academyMaze.ts`): hedges 4.4 m high, 9 x 9 cells, worked
  out from one number (`SEED`), so it's the same for everybody. The Triwizard
  Cup in the middle is a Portkey: touch it and you're outside again.
- **The Forbidden Forest**, through the gate in the west wall: some 500 trees on
  hills of its own, paths, and mist between the trunks (`academyForest.ts`).
  Its animals are in `forestLife.ts`, and the server moves them (`Wilds.ts`):
  centaurs who read the stars and will talk to you, unicorns and deer that bolt
  if you run at them, thestrals, Buckbeak (bow before you come near), and Grawp,
  Hagrid's half-brother. In the hollow at the far end live Aragog's children: four
  bites and you wake up at the gate, wrapped in silk. They keep out of a
  Glimmer's light, and a charm sends one running.
- **The Bath Wing**, on the staircase's south side: a washroom on the ground
  floor, and over it the **Prefects' bathroom**, with a pool full of foam.
- **The Chamber of Secrets**: one of the taps in Myrtle's bathroom has a snake
  on it. Whisper to it, and the ring of sinks slides apart for 16 seconds. Jump
  into the pipe, and you land in the tunnels under the dungeons; past the shed
  skin, a door of iron serpents leads to the Basilisk, once you've been through the
  Warden's Vault (the hard way under the trapdoor). (Fawkes, by his perch,
  takes you back up.)
- **The East Range**: the infirmary, Charms, and a floor with nothing on it.
- **The Library**, upstairs behind the Portrait Gallery. Three arches at its far
  end lead into a hall that's open right up to its roof, with books round the
  walls and on a gallery above them. A turret in the hall's east side goes up to
  that gallery and down to the Restricted Section, a vault underneath
  (`academyLibrary.ts`; its models are `models/library.py`).
- **The Champions' Chamber**, next to the Hall of Champions, where the Headmaster's
  office used to be: the **Goblet of Fire** inside its Age Line, the judges' table, the
  four dragons of the First Task and a golden egg you shouldn't open.
- **The Schoolroom Wing**, along the east side of both, three rooms to a floor.
  Ground floor: Defence Against the Dark Arts, **the teachers' lounge** and
  Transfiguration. First: History of Magic, Music and Ancient Runes. Second:
  Arithmancy, Muggle Studies, and **Moaning Myrtle's bathroom**: out of order, with
  its ghost, and a mirror in the corner. On
  the roof: the astronomers' telescopes, and the **Divination tower**, three floors
  of it: the classroom, the **Prophecy Room** with its shelves of glass balls,
  and at the top the **Observatory**, under a dome of brass ribs (Chapter II).
  Come in from the Grand Staircase (any landing), the East Range or the lawn.
  The stair at its north end goes all the way up and, unlike the others, stays
  where it is.
- **The Professors' Quarters**, a tall house at the north end of that wing: in
  from the Steady Stair's first corner, or up the steps on its west side. Three
  floors of bedrooms, one each for the teachers (and Filch, Madam Pince and
  Madam Pomfrey), with their name by the door; at night they're in them. Who has
  which room is in `ROOMS` in `levels/academyQuarters.ts`.
- **The Cloister**, on the lawn above the lake, where the orchard was: four walks
  round a garden, and two floors of rooms. Downstairs: Mr. Filch's office, the
  **Trophy Room**, the **Duelling Club** and Professor Slughorn's rooms. Upstairs:
  Professor Umbridge's office, Professor Lockhart's, and the **Forbidden
  Corridor**. The **Covered Bridge** joins its upper floor to the Schoolroom Wing
  (`academyCloister.ts`, `academyCloisterRooms.ts`, models `models/cloister.py`).
- **The Headmaster's office** is a round tower on the Cloister's corner. A stone
  gargoyle guards its spiral stair and wants a **password**: it's a kind of sweet, and
  there's more than one it takes (`academyHead.ts`, `server/src/riddles.ts`).
- **Under the trapdoor**: in the Forbidden Corridor sleeps, or doesn't, a dog with
  three heads. Play it the harp, and jump. You land where two ways part. The hard
  one is [the Warden's Vault](#the-wardens-vault), and it opens the Chamber of
  Secrets. The easy one has no fighting: the **Devil's Snare** (hold
  still), the **winged keys** (catch the right one), a **chess game** with pieces
  taller than you, **seven flasks** and a riddle in logic, and the **Mirror of
  Erised** (`academyUnder.ts`).
- **Ravenclaw's tower**, across the High Bridge from the top of the stairs.
  Its door has no handle and no keyhole: a bronze eagle asks a **riddle**, one of
  several dozen (`server/src/riddles.ts`), gives a hint after a wrong answer
  and another riddle after the next.
- **Gryffindor's tower**, on the south-west corner: the tallest
  thing in the castle, with a rose window over the common room's balcony, a
  gable on every side of its battlements, and a lantern of glass under a
  crimson spire. Inside, the common room goes up 20 m to a fan vault with a
  round eye into that lantern (`levels/academyLion.ts`, `models/liondor.py`).
  Walk in through the fangs at its foot and you're on a ledge over a
  pit of fire, at the start of the **test of courage**: seven steps that only
  show themselves when you're nearly on them, three walls of flame that bow to
  whoever keeps walking (and blow back whoever stops), and a plank. Fall in and
  the fire throws you back to the start. *Leap* from the plank, and it carries
  you up through the common room's hearth, while fire bursts out over the
  balcony and the whole academy hears a lion roar. From then on (your browser remembers) the
  fires in the balcony and in the little door by the gate let you through.
- **The Potions Classroom is in the dungeons**, straight across from the foot of
  the long stair. Professor Snape's old room upstairs is the Study Hall now.
- **The house-elves sleep off the kitchens** (`levels/academyElves.ts`,
  `models/elves.py`): through the arch beside the ovens there are bunks their
  own size, a fire, and a great many socks. Dobby, Winky and Kreacher sit by
  the fire in the evening and are in bed by eleven.
- **Slytherins live in the dungeons**: down the long stair at the end of the
  larder corridor, past the cells, to a blank
  wall with a stone serpent over it. It wants no password, only patience: it
  comes down to look you in the eye, and if you **stand still** for 13 seconds
  while it does its best to make you flinch (half that if you're one of its
  own), the wall opens. Behind it: a common room and two dormitories under the
  lake, with fish at the windows, and now and then something longer.
- **Hufflepuff's tower** is open to all: up the steps to its front door, on the
  back lawn behind the East Range, and up the stair round the hall
  (`levels/academyBadger.ts`). So is **the Owlery**, in the tower Slytherins
  used to have; a pad takes you up.
- **Every house has two dormitories**, one for the boys and one for the girls,
  and anyone may look into either. Gryffindor's and Ravenclaw's are rooms hung
  on the sides of their towers, off the gallery over the common room
  (`levels/academyDorms.ts`, `models/dorms.py`). Hufflepuff's tower has a floor
  for each, one over the other. Slytherin's are off a passage under the lake.
- **Twelve secrets.** The Prowler's Map, on a stand by the fountain, has a
  hint for each and remembers the ones you've found (in your browser).
- **The grounds**: a groundskeeper's hut, a greenhouse, a wood with a ring of
  standing stones, a broom pitch, and on the west lawn the **Thumping Willow**.
  Come within ten meters and it swings at you: the branch rears up, comes down
  about a second later where you're heading, and throws you off its lawn (or
  off your broom). Keep changing direction, or run for the knot on its trunk:
  press that, and it holds still for eight seconds.
- **The Shrieking Shack** stands on a hill of its own beyond the cliffs, boarded
  up. The only way in is from the foot of the ladder inside the willow: a second
  tunnel, under the pumpkins and out along a ridge, up into its cellar. It
  creaks, and at night you can hear it from the lawn
  (`levels/academyShack.ts`, `models/shack.py`).
- **The Black Lake**: through the gate in the lawn's wall, south of the Cloister, and down the
  cliff's stair, to a quay, a pier and **the boathouse**. You can swim: look
  down and press W to dive, C sinks, Space comes up and climbs out at an edge,
  Shift is faster. A breath lasts half a minute; after that you're carried up,
  nobody drowns. There's an isle to swim to, and one of the secrets lies on
  the bed.

How it works:
- `academyPlan.ts` has the measurements everything else goes by; the
  `academy*.ts` files next to it each build one part. (`academySchool.ts` is
  the Schoolroom Wing's walls and stair, `academySchoolRooms.ts` what's in its
  rooms, `academyBaths.ts` the bathrooms and the tunnels, and
  `client/src/levels/blackboards.ts` what's on their blackboards.)
- **The test of courage**: its rules are in `shared/src/levels/courage.ts`,
  among them the path the fire carries you along. The client moves you
  (`client/src/levels/Courage.ts`, drawn by `courageLooks.ts`). The server
  (`server/src/rooms/Courage.ts`) watches where you last stood: that tells a
  leap from a fall, and for as long as the fire has you, its speed check lets
  you by.
- **Doors with a secret** (`Door` in `levels/types.ts`): the server knows
  which are open and tells everyone (`rooms/DoorKeeper.ts`); it checks that
  you're standing at the door, and it alone knows the answers to the riddles.
  A closed door is solid in each player's own game, like the magic barriers,
  so a modified client could walk through. Behind it is only scenery.
- **The trials under the trapdoor** are each player's own: nothing is sent. The
  rules and places are in `shared/src/levels/ordeal.ts`; what happens is
  `client/src/levels/Stone.ts`, which draws nothing, so a test can play it;
  `stoneLooks.ts` draws it.
- **The stone serpent**: the server decides who it's looking at and since when
  (`rooms/Vigil.ts`); what it does meanwhile follows from the clock
  (`client/src/levels/Serpent.ts`), so everyone watching sees the same. The
  lake outside the windows is a shallow bowl with shaders that make it look
  endless (`client/src/levels/Lake.ts`).
- **The lake**: `academyMere.ts` has the stair, the boathouse and where the
  land is dug away; the shores and the bed are one piece of land, worked out in
  `client/src/levels/landforms.ts` for the drawing (`outskirts.ts`), the
  physics and the tests alike. `Mere.ts` draws the water from above and below,
  the boats and the fish. Swimming is `PlayerController.ts`, and what it looks
  like `motion/avatarMotion.ts`. Nothing about it is sent: anyone out of their
  depth in the lake is swimming (`depthAt` in `levels/types.ts`).
- **The shack's hill** (`Knoll` in `levels/types.ts`) is a piece of land like the
  lake's shores, with a hole in it where the cellar's stairs come up.
- **The willow's blows** come from the server (`rooms/Willow.ts`): which
  branch, where and when, so everyone sees the same one. The branches move in
  each player's own game (`levels/Willow.ts`), which also decides if you were
  hit. It costs you nothing but your dignity.
- **It's drawn in blocks** (`graphics/staticBatch.ts`), and blocks behind a
  wall are left out (`graphics/occlusion.ts`), so it costs about as much to
  draw as the much smaller castle before it.

```sh
node client/scripts/signs-check.ts    # every name has a wall for its stone tablet
node client/scripts/walk-castle.ts   # a physics bot walks every room, stair and passage
GAME_PIN=... node server/scripts/doors-check.ts http://localhost:3000   # the riddles, the serpent and the secret doors
node client/scripts/walk-stone.ts    # past the dog and through every trial under the trapdoor, right and wrong
node client/scripts/swim-lake.ts     # down to the lake, into it, under it, across it and out again
node client/scripts/walk-lion.ts     # the test of courage, the right way and every wrong one
GAME_PIN=... node server/scripts/lion-check.ts http://localhost:3000    # who gets carried, who hears the lion
node client/scripts/willow-poses.ts  # the willow's branches: they land where they should, and hit who's there
GAME_PIN=... node server/scripts/willow-check.ts http://localhost:3000  # its temper, and the knot that calms it
```

### The people in it

144 people live in the castle, four of them guests. 74 students never leave the Great Hall: they sit
in twos and threes along all four tables (`shared/src/hallStudents.ts` has their
names, seats and faces), and about 20 more join them for meals. Three in each
common room never leave that; the other 54 go by names you may know, and each has a day of
their own: breakfast in the Great Hall, Potions with Professor Snape or Defence
with Professor Lupin, choir practice, practice on the broom pitch, the library, dinner, an
evening by the fire in their common room, and bed. The teachers have their
lounge, and Astronomy is after dark, up on the roof. At night Mr. Filch does his
rounds, and two Weasleys do theirs. A day takes 24 minutes (see [Day and
night](#day-and-night)), so an hour of it is a minute. Walk up and press **E**:
what they say depends on what they're doing.

- **What they wear**: each house has a uniform of its own cut (blazer, mantle,
  slipover, frock coat; `WEAR` in `shared/src/npcs.ts`), and everyone a face
  shape (`client/src/graphics/faceShape.ts`). You can pick all of it in the
  Wardrobe too.
- **Hagrid** is 3.5 m tall, with a build of his own ("giant" in
  `bodyShape.ts`). `client/scripts/tall-check.ts` checks that he fits through
  every door on his way.
- **The timetables** are in `client/src/npcs/castleLife.ts`: "from 8.6, to
  this seat in Potions, to learn". Names, looks and lines are in
  `shared/src/npcs.ts` (`at`: what they say in a certain place).
- **Where someone is follows from the server's clock alone**
  (`npcs/routines.ts`), so everyone sees the same castle, and the server
  doesn't know they exist. `npcs/Residents.ts` draws them: they stop when you
  talk to them or stand in their way, and walk faster afterwards to catch up.
- **The ways they walk** are found beforehand, by A* on a grid of everywhere
  there's room to stand, and kept in `npcs/castleWays.ts`. They go
  straight through their own house's door, and leave the secret doors and the
  moving stairs to you.

After changing a timetable, or anything solid in the castle:

```sh
node client/scripts/npc-ways.ts        # find the ways again (10 s)
node client/scripts/npc-check.ts       # everyone's day adds up, and a physics bot walks every way
```

### Talking to them, and their errands

After their first line you choose what to say: a number, or the wheel and **E**
(or a click). Everyone can be asked to tell you something; about twenty of them
have questions of their own (`shared/src/talk.ts`). While you choose, the
numbers and the wheel don't touch your charms.

Eight of them have an **errand** (`shared/src/quests.ts`): a golden **!** over
their head. Say yes, and it's on the list at the top left with how far off the
next thing is; things to find sparkle, and **E** picks them up. A green **?** is
over whoever is waiting for what you have. The Chronicle on the plaza lists all
of them. Each pays once:

| Errand | From | What to do | XP | Robe |
|---|---|---|---|---|
| Supper for a Bramblepup | Hagrid | three clumps of lanternmoss from the forest | 150 | Lanternmoss |
| The Great Bulb Escape | Professor Sprout | four popbulbs on the west lawns | 100 | Popbulb |
| In Tune with the Stars | Professor Flitwick | a chime for Professor Sinistra | 100 | Starlight |
| Three Books Overdue | Madam Pince | three library books | 100 | Parchment |
| A Present for the Herd | Luna | a grass braid for Firenze | 150 | Dawn |
| The Whispering Shell | Professor Slughorn | a shell from the isle in the lake | 150 | Lagoon |
| Blown Away | Madam Hooch | a whistle on top of the great roof | 120 | Flier's blue |
| Three Odd Buttons | Dobby | three buttons | 100 | Waistcoat |
| all eight | | | | Friend of the Castle |

The server keeps the score (`server/src/rooms/Quests.ts`, table `quests`): it
checks that you were where a thing lies, and pays once. It doesn't know where the
castle's people are, so it can't check that you handed something over in person.
`client/src/hub/Quests.ts` draws the things, the marks and the list.

```sh
node client/scripts/quest-spots.ts    # everything lies where you can get at it
GAME_PIN=... node server/scripts/quests-check.ts http://localhost:3000
```

### Sweethearts

Four guests are staying at the castle: Charlie Weasley, Kingsley Shacklebolt,
Hestia Jones and Madam Rosmerta. You can get to know them (a hollow heart is over
their head) and, if you like each other, go out together:

1. Say hello, and answer their question well.
2. Bring back something they've lost, or wished for. It sparkles where it lies.
3. After supper, meet them at their favorite place (100 XP, once each).
4. Ask. They greet you differently from then on, and there's more to say.

One at a time; you can part, and make up again. The Chronicle shows how far you
are, and nobody else can see it.

**Only grown-ups, on both sides.** The castle's students and teachers are not in
`shared/src/romance.ts` and must not be added: `romance-check.ts` fails for
anybody with a uniform, a house, a seat at the students' tables or a class to
teach. The first thing each guest asks is whether you're a student, and if you
say yes, that's the end of it. It stays at holding hands and a kiss on the cheek.

The server (`server/src/rooms/Hearts.ts`, table `hearts`) checks the order of the
steps, that you were where the gift lay, and that you have one partner.

```sh
node client/scripts/romance-check.ts
GAME_PIN=... node server/scripts/hearts-check.ts http://localhost:3000
```

### Names carved in stone

Every `Label` in a level is a stone tablet (`client/src/levels/Sign.ts`), not a
floating card, so it can't show through walls. `shared/src/levels/signSpots.ts`
looks for the nearest flat, empty piece of wall to the label's `pos` and hangs it
there; `yaw` picks a wall by the way it faces, and `stands: true` makes it a
stone on the ground between two piers instead. Portals carry theirs as a lintel
(`Portals.ts`). The lettering is Cinzel (`client/public/fonts`, SIL Open Font
License).

## Admin accounts

An admin **can't be hurt** (spells, the storm), **can fly** (F toggles it;
Space up, C down, Shift faster; flying passes through walls), and has
**everything unlocked**. Everyone sees an admin's gold name tag with a star.
Admins earn no XP and their trial times aren't recorded (they can fly, after
all). In a battle royale an admin is in the round but can't be eliminated,
so with an admin playing, a round ends when everyone else is out or time
runs out.

The flag is `accounts.is_admin` (migration `003_admin.sql`). Nothing in the
API or the game can set it; only the server's command line can:

```sh
# On game: make an account an admin, creating it with a random password if it
# doesn't exist. The new username and password go only into the file.
cd ~/wizard-academy
umask 077; docker compose exec -T server node server/src/tools/make-admin.ts Admin > ~/admin-credentials.txt
cat ~/admin-credentials.txt   # then store it somewhere safe and delete the file

# Take admin away again:
docker compose exec postgres psql -U wizard -d wizard -c "UPDATE accounts SET is_admin = false WHERE username_lower = 'admin'"
```

On the server, admins skip the movement speed check (that's what flying
is); everything else about them is checked as usual.

## Graphics

Settings are in the pause panel (Esc) and remembered per browser:

- **Quality:** Low, High (the default) or Ultra; phones start on Low. High
  adds grass, small ornament, sharper shadows and smooth edges. Ultra adds
  normal, roughness and ambient occlusion maps, reflections, glow, and sun
  shadows that soften with distance.
- **Resolution:** Auto lowers it a little when your computer can't keep up,
  and raises it again when it can (`graphics/Governor.ts`). 100%, 75% and
  50% pin it.
- **Frame rate:** shows a counter, handy for comparing settings.
- The panel also says when the browser draws without your graphics card
  (usually "hardware acceleration" is turned off in its settings), which is
  many times slower than any setting here can make up for.

**The castle, its furniture and the plants are models** made with Blender
scripts; see [models/README.md](models/README.md). Collisions are still the
plain boxes in `shared/src/levels/`. Colors and patterns (stone, wood, cloth)
are drawn by the graphics card (`graphics/surface.ts`), so there are almost no
picture files to download.

### Maps

The arenas, trials and chase maps are still lists of plain boxes, and those are
what you bump into, stand on and hide behind. Three things turn them into places:

- **Dressing** (`levels/dress.ts`) looks at each box's material (its color) and
  shape, and draws something fitting in its place. A stone block gets a
  footing, corner stones, a coping and maybe windows and ivy. A thin wooden one
  becomes a deck of boards on beams, a cube a stack of crates, a tall one a
  scaffold. The wall round a map gets battlements, buttresses, torches and
  banners. Rock is worn round, ice grows into crystals, water ripples in a
  basin, islands in the sky get earth and rock underneath, tilted boxes become
  ramps with cleats and posts. New maps get all of this without doing anything;
  a color that isn't recognized goes into `KNOWN` in `graphics/surface.ts` (or
  `MADE_OF` in `dress.ts`). Nothing may stick out more than a hand's width from its box, or
  it would look like cover that isn't there.
- **Features** (`levels/Features.ts`) draws what does something: ladders,
  teleporters, jump pads, and pits of lava or void with a rim of rocks. The rim
  stays low and right on the edge, because that's how you judge a jump.
- **Scenery** (`levels/outskirts.ts`) is the country past the walls: woods and
  mountains, desert mesas, a sea with islands, snow, lava fields, a floor of
  clouds, the lake below the academy. `WHERE` says which map gets which.

`levels/Decor.ts` plants the grass, pebbles and dry tufts near you. To look at
a map without playing it, run the dev server and open
`/dev/level.html?level=canyon`.

### Looks of the Call of Duty maps

Anyone in the room can pick one for everybody (Esc, Settings, Look;
`RoundRoom.setMapLook`). Nothing else changes: walls, players and what the
server decides are the same in all of them.

- **Storybook**: the game's own patterns. **Realistic**: photo textures in the
  game's own light (`graphics/realLook.ts`).
- **Old-school**, a shooter of the early 2000s: small blurry photos with the dirt
  painted in, light baked in and nothing casting a shadow but a round dark spot
  under everyone, an overcast sky, fog at 70 m, flat pictures for plants, smoke
  and fire, and 800 x 600 in 4:3 stretched over the window (`looks/RetroFX.ts`,
  `looks/oldSprites.ts`).
- **Modern**: scanned surfaces (`looks/modernTiles.ts` packs them for the graphics
  card while loading, `looks/modernLook.ts` lights them), puddles that mirror,
  rubble, stains and wires (`looks/dressing.ts`), plants from pictures
  (`looks/plantCards.ts`), and a camera's way of seeing (`looks/ModernFX.ts`:
  contact shadows, haze with light shafts, exposure, motion blur, grain). Bullets
  do to a wall what it's made of (`looks/impacts.ts`), steps sound like the
  ground, guns have weight. Rubble is only for the eye: you walk through it.
  It's the heaviest: "Lighter look" draws it as Realistic on your screen only.

`looks/CodLook.ts` switches between them.

### Day and night

On maps with a day sky (the academy, the pitch, the first trials, about half
the arenas) time passes: 24 hours take 24 minutes, with sunrise at 5:30 and
sunset at 20:30. Maps with a mood of their own (dusk, moonlight) keep it. The
hour comes from the server's clock (`client/src/dayCycle.ts`), so it's the
same for everyone in every room, and nothing extra is sent. It changes only
how things look, not the game. In tag, infection and the battle royale anyone
can hold it at day or night for the whole room (Esc, Settings, Time of day),
also on the dusk and moonlit maps; Auto lets it go again. The colors of each
hour are in `client/src/Sky.ts`.

```sh
node client/scripts/day-cycle.ts   # the light never jumps, and sun and moon take turns
GAME_PIN=... node server/scripts/sky-time-check.ts http://localhost:3000   # the room's day or night setting
```

- **One light is both sun and moon.** It changes over while both are at the
  horizon and it gives no light, so there's never a second shadow map.
- **It moves twice a second**, and the kept shadows are drawn again then.
- **The baked light follows** every 8 seconds (14 on Low). A background thread
  remembers what each ray hit, so only the sun's share is worked out again.

### Spell effects

Fire, smoke, sparks, ice and magic are drawn by code too:

- **Particles** (`graphics/Particles.ts`) are small pictures, painted once
  when you arrive (`graphics/effectAtlas.ts`). The game only says how each one
  starts: where, how fast, what pulls on it. The graphics card works out where
  it has got to since, so an explosion costs nothing after the moment it goes
  off, and thousands of particles are drawn in two calls.
- **Recipes** (`graphics/effects.ts`) stack them in layers. An explosion is a
  flash, a blast ring, rolling fire, smoke, sparks, stones and a scorch mark,
  each at its own speed.
- **Spells in flight** are all drawn in one call (`graphics/Comets.ts`);
  arrows, knives, thorns and ice are solid (`royale/darts.ts`).
- **Magic that stays a while** (`graphics/magic.ts`): rune circles, the
  Tornado, the Null Zone's dome, the storm's wall, barriers. The Black Hole
  follows each line of sight as gravity bends it, so you see the glowing disc
  behind it, too.
- **What bosses do to you** (`bosses/BossAttacks.ts`): boulders, orbs, waves
  along the ground, lightning, meteors, ice. Whatever comes down on you is
  announced by a circle, and strikes when the ring in it has closed.

With the dev server running, open `/dev/effects.html` and call, say,
`show({ play: ["hit fireball", "field tornado 4 5"] })` in the browser's
console to see effects frame by frame. (`boss golem rock`, `pickups` and
`flags carried` work, too; the whole list is in `dev/effects.ts`.)

### People

Everyone you meet, and your own body in third person, is put together from
models (`models/people.py`): a head with a face that moves, hair, a hat,
an outfit, and hands that are open or closed around something.

- `Avatar.ts` picks the parts for a look. Hair is pressed flat under a hat, and
  long hair goes inside a collar.
- `graphics/figure.ts` pours them into one mesh, so a whole person is one
  thing to draw. Every corner of it knows which joints move it, so sleeves and
  trousers bend instead of breaking. Colors go by role ("skin", "main", "hat"),
  which is why anyone's hat can turn red without a new model. From a few meters
  away a version with a quarter of the triangles takes over.
- Faces are painted by the graphics card: lips, freckles, stubble, scars, and
  irises that look around. The lids blink (`motion/eyes.ts`).
- **Faces move.** There's one head, and ten small movements of it: jaw, corners
  of the mouth, lips, cheeks, brows (`models/lib/head.py`). `motion/face.ts`
  mixes them, each side of the face by itself, and the graphics card bends the
  head and beard to match (`graphics/faceMoves.ts`). So people look hurt when hit,
  strain when they attack, grin when they win and droop when they lose.
- **Mouths follow the words.** `motion/speech.ts` turns a line into sounds, and
  each sound into a shape of the mouth, for as long as the recording takes and
  as far open as it is loud (see [Voices](#voices)).
- **Emotes** (`motion/emotes.ts`) are moves on the same joints as walking. Most
  are in `motion/takes.json`, made from recorded animations by
  `client/scripts/takes.ts`; the rest are written by hand. The server passes them
  on, at most two a second, and not from someone who's hidden or out of the round
  (`server/scripts/emotes-check.ts`). The nearest castle person waves, bows,
  cheers or laughs back.
- **Charms** (the bar in the academy; `shared/src/charms.ts`) shrink,
  grow, freeze, float, push, light, protect, undo, or make a toadstool of
  whoever you're looking at, or of yourself. Small or big, you take up that much
  room (`PlayerController.resize`): under the tables, or too big for a door, and
  you only grow as far as there's space. They hurt nobody and exist in no
  fight. The server decides (`rooms/Charms.ts`): range, one at a time, a ward
  stops them, and nobody can be frozen twice in a row. The looks are in
  `hub/Charms.ts`. Check: `server/scripts/charms-check.ts`.
- A robe or skirt hangs from 84 points that the legs push around
  (`motion/skirt.ts`); capes, sashes and hair swing from joints of their own.
- Whoever is "It", or cursed, has flames licking off them (`graphics/aura.ts`).
  That's their own body drawn a few times more, a little bigger each time, so
  the flames bend as they do.

With the dev server running, open `/dev/people.html` and call, say,
`people({ who: [{ look: { outfit: "robe", hat: "classic" }, weapon: "sword", speed: 4 }] })`
to see someone in any outfit, pose or light. `feel: ["hurt", 200]`,
`say: ["Good evening", 400]` and `emote: ["bow", 900]` go beside `look` (how far
into it, in ms).

Turning letters into sounds is `lipsync-en.mjs` from
[TalkingHead](https://github.com/met4citizen/TalkingHead) by Mika Suominen (MIT).
The recorded emotes are from Quaternius' Universal Animation Library
[1](https://quaternius.com/packs/universalanimationlibrary.html) and
[2](https://quaternius.com/packs/universalanimationlibrary2.html) (CC0).

### Monsters and bosses

These are models as well (`models/monsters.py`), made of digital clay: soft
shapes that melt into each other, with muscles, bones, wrinkles and scales
pressed into them.

- `graphics/beast.ts` draws each one in a single go: one skin over a skeleton,
  like the people. Fur, scales, leather and stone are fine patterns drawn on
  top (`graphics/hideTexture.ts`). The slime is see-through, with bubbles and a
  bone inside.
- The motion code turns their joints by name, so a new model with the same
  joints moves right away.
- The Ditchquid stadium (`levels/ditchfield.ts`, `models/quidditch.py`) is an
  oval 170 m long and 90 m wide between the stands. The thousand and more people
  watching are one shape, drawn many times (`client/src/levels/Crowd.ts`); the
  shader moves them. `node client/scripts/fly-pitch.ts` flies all over it.
- Pickups, boulders, the flags' poles and the Ditchquid ball are made the same
  way, but don't bend (`models/things.py`, `thing()` in `beast.ts`). A flag's
  cloth is a net of points blown about by the wind (`ctf/flagCloth.ts`).

With the dev server running, open `/dev/creatures.html` and call, say,
`creatures({ who: [{ kind: "wolf", speed: 5 }, { kind: "golem", boss: true, act: "slam" }] })`
to see any of them in any pose.

### Hands and weapons

The weapons, and the hands you see holding yours, are models too
(`models/weapons.py`). The hands start from a public domain model by Blender
Studio (see [models/README.md](models/README.md)).

- `royale/WeaponModels.ts` puts a weapon together for others to see,
  `royale/Viewmodel.ts` does it for your own view, with your skin, your robe's
  color and your outfit's sleeves. It also animates the attacks. A forearm is
  laid from the wrist to an elbow just out of sight, so it follows wherever
  the hand goes.
- `graphics/held.ts` draws them: fine leather, wood grain and brushed steel,
  and metal that mirrors a simple sky. Your own hands are drawn as if they were
  nearer than anything else, so they never poke into a wall.

With the dev server running, open `/dev/held.html` and call, say,
`held({ weapons: ["sword"], ms: [0, 80, 160, 240] })` to see an attack moment
by moment.

### What keeps it running smoothly

A browser game is held back by the number of separate things it asks the
graphics card to draw, and by the work done for every pixel:

- **Everything that stands still is merged** (`graphics/staticBatch.ts`): one
  mesh with one material per block of 16 by 16 m and one floor high, so
  whatever is behind you is skipped.
- **Far away, simpler models take over.** Every model has a second version
  with about a fifth of the triangles, and small ornament is left out.
- **Rooms and people behind walls aren't drawn** (`graphics/occlusion.ts`).
  The graphics card is asked, a few times a second, which blocks it can see
  any part of.
- **Near things are drawn first and the sky last** (`graphics/drawOrder.ts`),
  so the card can skip whatever they cover: each pixel is painted about 1.5
  times, down from 2.3.
- **Lamps are baked.** When a room opens, a background thread works out how
  much lamplight and sky reaches each spot and stores it in a small 3D grid
  (`graphics/bakeLight.ts`). Hundreds of candles then cost nothing. Only a
  few real lights are left, for spells (`graphics/lightPool.ts`).
- **Shadows of things that don't move are kept** between frames
  (`graphics/shadowCache.ts`): only people and spells are drawn into the
  shadow map again.
- **One canvas for the whole visit** (`graphics/screen.ts`), so walking through
  a portal doesn't compile every shader again.
- **You don't wait for what you don't see yet.** The academy and the people in
  it load first; the monsters and what else belongs in the arenas follow while
  you look around (`graphics/models.ts`).

None of this depends on the server: it only passes messages along, and uses
a few percent of one processor core. A slow game is the computer (or its
browser settings) that draws it.

## Access PIN

Every request needs a session cookie, except the PIN page itself. Without one,
any URL (including the game's JavaScript) returns only the small PIN page.

**See the current PIN:** `grep GAME_PIN ~/wizard-academy/.env` on `game`.

**Change the PIN:** edit `GAME_PIN` in `.env`, then run `docker compose up -d`.
Compose recreates the server with the new value. Everyone is logged out,
because the PIN is part of the cookie signature. Rotating `SESSION_SECRET`
does the same without changing the PIN.

How it works:

- Caddy asks the game server (`/auth/check`) about every request before
  serving it (`forward_auth`). The server checks the cookie again on the
  WebSocket upgrade, along with the `Origin` header, so other websites can't
  open a socket with a visitor's cookie.
- The cookie is `wa_session`, valid 30 days: `HttpOnly`, `SameSite=Lax`,
  `Secure` when `COOKIE_SECURE=true`. Its value is an expiry time plus an
  HMAC-SHA256 signature, so it can't be forged or extended.
- PINs are compared in constant time (both sides are hashed, then compared
  with `timingSafeEqual`).
- **Rate limit:** 5 *failed* attempts per IP per 15 minutes. IPv6 visitors are
  grouped by /64, since one person typically controls a whole /64. There is
  also a global cap of 100 failures per 15 minutes. If someone with many
  addresses trips it, new logins pause for a while, but people already
  logged in keep playing.
- **Which IP counts:** Caddy sends the server `X-Client-IP`, overwriting
  anything the client sent. On the tailnet listener (`:8080`) that is the real
  connecting address, and a `CF-Connecting-IP` header is ignored. On the
  tunnel listener (`127.0.0.1:8081`), where only cloudflared connects, it is
  `CF-Connecting-IP`, the visitor's address as seen by Cloudflare.

**`COOKIE_SECURE`:** `true` (the current setting). Secure cookies only travel
over HTTPS, so logging in at `http://game:8080` doesn't work; use the public
HTTPS address. Set it to `false` temporarily for plain-HTTP testing over the
tailnet, then back to `true`.

## What the server checks on the WebSocket

- Messages over 512 bytes are dropped before parsing; every message must be
  valid JSON of a known type, with finite numbers in range and a name matching
  `[A-Za-z0-9 _-]{1,16}`. Anything else disconnects the client.
- Each connection may send 30 messages/second (bursts up to 60). There are at
  most 16 connections per IP (friends in one house share a public IP) and 64
  in total.
- **Movement sanity check** (`server/src/MoveCheck.ts`): each player has a
  per-axis "distance budget" that refills at the fastest legal speed. Moves
  that overspend it (speed hacks, teleporting, flying) are rejected, and the
  player is snapped back to their last valid position. Five rejections in 30
  seconds is a kick. The budget absorbs normal lag bursts.
- **Respawning** after falling off the level is done by the server, and only
  when the player really is below the level.
- **Known limit:** movement is client-authoritative and the server has no
  collision geometry (by design), so it checks *speed* but not whether you're
  standing on something. A cheat client could "float" across gaps at running
  speed. It still has to pass through every checkpoint in order, and times
  are tied to the account that set them.

## Cloudflare Tunnel

The public address is **https://wizardgame.spencersmith.win**. No router ports
are forwarded: cloudflared on this VM makes outbound connections to Cloudflare,
and Cloudflare sends visitors down them.

| | |
|---|---|
| Tunnel | `wizardgame`, ID `ffb64c12-a7a4-4c29-9d92-7385cf130c0b` (separate from the website's `spencersmith-web`) |
| DNS | `wizardgame.spencersmith.win` CNAME to the tunnel, created by `cloudflared tunnel route dns` |
| Config | `/etc/cloudflared/config.yml` (not in git) |
| Credentials | `/etc/cloudflared/<tunnel-id>.json`, root-only. **Secret; never commit it.** Anyone with it can run the tunnel. |
| Service | systemd `cloudflared.service`, enabled at boot |

`config.yml` sends `wizardgame.spencersmith.win` to Caddy's tunnel listener,
`http://127.0.0.1:8081`, and everything else to the required catch-all,
`http_status:404`. TLS is terminated at Cloudflare; the hop from cloudflared to
Caddy is plain HTTP over loopback.

How it was set up (as root):

```sh
cloudflared tunnel login                      # authorize spencersmith.win in the browser
cloudflared tunnel create wizardgame
cloudflared tunnel route dns wizardgame wizardgame.spencersmith.win
# move the credentials JSON to /etc/cloudflared/, write config.yml
cloudflared tunnel --config /etc/cloudflared/config.yml ingress validate
cloudflared service install
rm /root/.cloudflared/cert.pem
```

`cert.pem` from `tunnel login` can create tunnels and DNS records for the whole
zone, so it was deleted after setup. Running the tunnel only needs the
credentials file. To manage tunnels again (new hostname, delete), run
`cloudflared tunnel login` again first, and delete `cert.pem` afterwards.

Useful commands:

```sh
systemctl status cloudflared
journalctl -u cloudflared -f
sudo systemctl restart cloudflared     # after editing config.yml
```

On the tunnel listener only, Caddy redirects `http://` to `https://` (based on
Cloudflare's `X-Forwarded-Proto`) and sends HSTS, so the PIN is never posted
unencrypted. HTML responses carry `Cache-Control: no-transform`, which stops
Cloudflare from injecting its analytics and bot-detection scripts. The CSP
would block those anyway, but this keeps the page free of third parties.

**To take the game offline** without touching anything else:
`sudo systemctl stop cloudflared` (tailnet access keeps working).

### Post-quantum encryption

Traffic recorded today could be decrypted by a future quantum computer. Both
internet hops can use **X25519MLKEM768** against that, a key exchange that
combines classical X25519 with post-quantum ML-KEM-768:

- **Cloudflare to this VM: always.** `post-quantum: true` in `config.yml` makes
  cloudflared refuse a classical key exchange, and check Cloudflare's end by an
  ML-DSA-44 certificate (a Cloudflare beta; needs cloudflared 2026.12.2+ and
  outbound HTTPS to `api.cftunnel.com` at startup). If the beta ever breaks the
  tunnel, remove that line and restart cloudflared.
- **Browser to Cloudflare: when the browser supports it** (Chrome and Edge
  131+, Firefox 132+, Safari 26+). Older ones still connect with a classical
  exchange. To block them, add a custom rule in the Cloudflare dashboard with
  the action Block:

  ```
  (http.host eq "wizardgame.spencersmith.win" and cf.tls_client_key_exchange_group ne "X25519MLKEM768")
  ```

Password hashes (argon2id) and cookie signatures (HMAC-SHA256 with a 256-bit
secret) don't depend on the math a quantum computer breaks.

To check:

```sh
# on game: each line should name X25519MLKEM768 and ML-DSA-44
sudo journalctl -u cloudflared | grep 'Registered tunnel connection' | tail -4
# anywhere with OpenSSL 3.5+: should print "Negotiated TLS1.3 group: X25519MLKEM768"
openssl s_client -connect wizardgame.spencersmith.win:443 -groups X25519MLKEM768 </dev/null 2>/dev/null | grep group
```

For one browser, open <https://wizardgame.spencersmith.win/cdn-cgi/trace> in it
and look for `kex=X25519MLKEM768`.

## Host firewall

The VM shares a layer-2 network with the rest of the apartment building, so it
is locked to the tailnet:

- `/etc/iptables/rules.v4` and `rules.v6` are **hand-written** and loaded at
  boot by `netfilter-persistent`. INPUT accepts loopback, established traffic,
  `tailscale0`, and Tailscale's UDP port; everything else from the LAN is
  dropped. **Do not run `netfilter-persistent save`**: it would bake
  Tailscale's and Docker's own chains into the files.
- Docker-published ports skip the INPUT chain, so a `DOCKER-USER` rule drops
  new connections that arrive on `eth0`. Caddy is only published on the
  Tailscale IP (`:8080`) and `127.0.0.1` (`:8081`).
- `net.ipv4.ip_nonlocal_bind=1` (`/etc/sysctl.d/90-game-bind.conf`) lets Docker
  bind the Tailscale IP at boot even if Tailscale hasn't come up yet.

Both containers run read-only, with all Linux capabilities dropped, as
non-root users, with memory and process limits.

## Repo layout

```
shared/src/      message types and constants used by both client and server
server/src/      HTTP + WebSocket server, PIN gate, rooms
  auth.ts          PIN check, session cookie, PIN page
  accounts.ts      accounts, argon2id, login cookie, XP, best times
  api.ts           /api/register, /login, /logout, /me
  db.ts            Postgres pool + migration runner
  xp.ts            XP amounts
  limits.ts        rate limiters
  MoveCheck.ts     movement sanity check
  validate.ts      WebSocket message validation
  rooms/Room.ts    base class every game mode extends
  rooms/ParkourRoom.ts  checkpoints, timer, leaderboard
  rooms/RoundRoom.ts    round cycle, bots, XP payout (tag, infection, royale)
  rooms/ChaseRoom.ts    shared tag/infection engine (tag checks, chasers)
  rooms/TagRoom.ts, rooms/InfectionRoom.ts  the two rule sets
  rooms/PlaygroundRoom.ts  free movement
  rooms/HubRoom.ts      the academy hub: arrival spots, portal player counts
  rooms/DoorKeeper.ts   the castle's secret doors and the eagle's riddles
  rooms/Vigil.ts        the stone serpent that waits for you to flinch
  rooms/RoyaleRoom.ts   battle royale: spells, damage, pickups, the storm
server/migrations/ numbered SQL schema files
shared/src/levels/  level data (boxes, zones, portals) for client and server
shared/src/rooms.ts room list: id, name, level, mode
shared/src/progression.ts  XP -> level curve
shared/src/combat.ts       spells, health, pickups, storm stages
shared/src/story.ts        chapters and lore text
shared/src/unlocks.ts      what unlocks when, loadouts, hats and robes
shared/src/levels/geometry.ts  line-vs-box and line-vs-player tests (spell hits)
server/src/bots/   server-side bots: NavGrid (walking map + A*), BotWalker
                   (path following), ChaseBot and RoyaleBot (brains)
server/scripts/  test bot, security-check, parkour-check, chase-check, bots-check, hub-check, doors-check, royale-check, unlocks-check, story-check
client/scripts/  simulate-course, walk-hub, walk-castle, walk-lion, fly-houses, walk-arena (physics bots)
client/src/royale/ battle royale client: spells, storm, pickups, HUD
client/src/motion/ how people, monsters and bosses move (skeletons, steps, attacks)
client/src/bosses/ the bosses: bodies, health bar, attacks
client/src/hub/    the Spellbook / Wardrobe / Chronicle window
client/src/StoryCard.ts  chapter text in the trials
client/src/graphics/  drawing: materials, light, shadows, particles (see Graphics)
client/src/levels/    turns level data into what you see
client/src/models/    model packs, built by models/
client/src/      game client (Game.ts is the main loop)
client/dev/      viewers for models and levels (dev server only)
models/          Blender scripts for people, monsters, the castle, furniture, plants, weapons and more
Caddyfile        static files, /ws proxy, security headers
```

## Development without Docker

```sh
npm install
# Needs a Postgres: e.g. PGlite (Postgres in WebAssembly, no install), one connection:
npx @electric-sql/pglite-socket --port=5433 &
DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres PG_POOL_MAX=1 \
GAME_PIN=123456 SESSION_SECRET=$(openssl rand -hex 32) COOKIE_SECURE=false \
  npm run dev:server   # game server on :3000, restarts on change
npm run dev:client   # Vite dev server on :5173, proxies /ws and /auth to :3000
npm run typecheck
```

The dev server doesn't gate the page, but the API and WebSocket still need a
session: open `http://localhost:5173/auth/check` once and enter the PIN, then
log in on the game page.

## Voices

Everybody you can talk to has a voice of their own, and so do the Sorting Hat,
Ravenclaw's eagle, the gargoyle, and whatever you pick to say to the hat. The
castle's people can be overheard, too: two at a time, close by, and nobody
repeats themselves for four minutes. "Voices" in the pause panel sets how loud.

Nothing is spoken by a service while you play. Each line is a small MP3 in
`client/public/audio/voice/`, named after who says it and the words
(`shared/src/voices.ts`), so the page finds it without a list. A line that has no
recording is only shown.

- `client/scripts/voiceLines.ts`: every line there is.
- `client/scripts/voiceCast.ts`: who sounds like what. Each voice is a mixture of
  the stock voices of [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (nobody
  imitates an actor), with a pace, a pitch and sometimes an effect: ghosts echo,
  the gargoyle is stone. Words the reader doesn't know are spelled out there.
- `client/src/audio/voice.ts` plays them; the music steps back meanwhile.

After changing or adding a line:

```sh
node client/scripts/voices.ts             # records what's missing, throws out what nobody says
node client/scripts/voices.ts --redo ron  # somebody again, after recasting them
node client/scripts/voice-check.ts        # is it all there?
```

Recording needs a folder (`VOICE_KIT`, default `~/wizard-dev/voice`) with
`model/kokoro-multi-lang-v1_0` (from sherpa-onnx's releases), `lame/` (the npm
package `@breezystack/lamejs`, unpacked), `node/node_modules/sherpa-onnx-node`,
and `ear/` (optional): a Parakeet speech recognizer. It listens to every line,
and what it can't make out is read again. `SHARD=1/4` to `4/4` share the work, and `MOST=50` stops after 50 (the engine
leaks memory, so do long jobs in several goes).

## Music

The background music (`client/public/audio/music/`) isn't included in the
public copy of this repo, only in the private one. Without it the game still
runs, just without music. Sound effects are CC0 and are included (see
`client/public/audio/CREDITS.md`).
