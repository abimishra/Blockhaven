# Blockhaven

An original, small creative voxel sandbox for iPad and desktop. Explore a seeded
endless terrain, build with 42 materials, shapes and working doors, meet friendly wildlife,
befriend named companions, discover ruins, fly above your creations, and keep
building offline through peaceful days and starry nights.
No accounts, analytics, external assets, or paid services. Not affiliated with
Minecraft or Mojang; this is a standalone creative sandbox, not feature parity
with Minecraft (no survival, crafting, or multiplayer).

## First five minutes

1. Choose **Enter your world**. You start in a safe clearing with unlimited blocks.
2. Move with the left thumbstick and drag the right side to look around. The small
   crosshair in the middle shows where your tool is pointing.
3. Look down at the ground a little ahead of you. Tap **− Mine** to remove one
   block. Tap **Undo** to put it back.
4. Tap a material in the bottom quick bar. Aim at the top or side of an existing
   block and tap **+ Build** to place a new one against that face.
5. Tap **Blocks**, search for `glass`, and select a window material. Close the
   inventory to continue. The chosen material replaces your selected quick slot.
6. Tap **Fly: off** to turn flight on. Tap **↑** a few times to rise; steer around
   your build. Tap **↓** to lower yourself, or turn flight off to land safely.
7. Walk toward a creature to read its species and personality.
8. Tap **II** to pause. Wait for **Saved on this device** before closing the game.
   Export a backup from the menu when you finish an important build.

There is no losing, fall damage, combat, limited inventory or time pressure.
Opening the menu or inventory pauses movement and wildlife.

## What you can do

- Explore streamed forest, meadow, desert and snowy mountain regions, with hills,
  beaches, trees and connected caves.
- Build and mine freely with 42 inventory choices, eight quick slots, searchable
  categories, transparent windows, oriented doors, stairs, slabs, fences and torches.
- Walk, run on keyboard, jump or fly with collision; use a visible first-person tool.
- Undo and redo the latest 100 editing actions within the current session.
- Meet eight original friendly species and keep up to three named companions per
  world, with follow/stay commands.
- Watch a saved day/night cycle or choose a time of day; optionally enable gentle
  original sounds.
- Discover four biome-themed ruin styles in newly created worlds, keep a journal
  and turn the structures into your own builds.
- Create, name, rename and switch separate saved worlds; export/import JSON backups.
- Install the production game as a home-screen web app and play offline after
  the initial HTTPS download.

## Run locally

Requires Node.js 22+.

```sh
npm ci
npm run dev
```

Open the address printed by Vite. To test offline support, use a production build:

```sh
npm test
npm run build
npm run preview
```

The development server deliberately does not install a service worker.
HTTP on a Mac's LAN IP allows online play, but **does not enable offline
installation on iPad**. Use an HTTPS deployment for that.

## Install on iPad (no App Store)

1. Open your HTTPS deployment in Safari. Hosting has not been enabled yet.
   The source repository is private; see deployment options below.
2. Tap Share → Add to Home Screen, then Add. If prompted, keep Open as Web App on.
3. Launch from the home screen **while still online**. Wait for **Ready offline**.
4. Enter the world. You can now turn off Wi-Fi and play.

All game code and assets are cached by the service worker; there are no CDN
dependencies. After initial installation, the Mac does not need to be running.
Precached static assets work even when a server sends `Vary: Origin`, including
the cross-origin-mode script and stylesheet requests made by the browser.
If offline setup fails, stay online and reload. Updates download when online and
apply on a subsequent reload.

Safari controls storage and may evict it under storage pressure. Private browsing,
clearing website data, or removing the web app may erase the world or cache.
Home-screen and Safari storage may differ by iPadOS version; **install first,
then create your main world inside the home-screen app**. Export backups regularly.
Offline readiness refers to game assets; worlds are saved separately on this device.

## Controls

Touchscreen controls are the default, including in browsers that do not report
the iPad's touch capabilities correctly. **No keyboard is required.** In the
menu, use **Controls → Keyboard + mouse** for the desktop layout and mouse
capture. Switch back to **Touchscreen (iPad)** at any time from the menu.
Keyboard shortcuts remain available with either layout.

| Action | iPad | Desktop |
| --- | --- | --- |
| Move | Left thumbstick | WASD / arrow keys on foot; WASD in flight |
| Look | Drag the right side of the screen | Mouse (click Enter to capture) |
| Jump | ↑ | Space |
| Mine | Tap − once | Left click |
| Build | Tap + once | Right click |
| Select block | Tap hotbar | 1–8 / mouse wheel |
| All materials | Blocks button | B / Blocks button |
| Toggle flight | Fly button | F / Fly button |
| Rise / descend in flight | Tap ↑ / ↓ | Hold ↑ / ↓ smoothly; tap Space / Shift for one block |
| Open / close aimed door | Open / Close door button | E |
| Creature companions | Friends button | P / Friends button |
| Discovery journal | Journal button | J / Journal button |
| Undo / redo build | Undo / Redo buttons | Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z (or Ctrl+Y) |
| Pause | II | Escape / II |
| Run | — | Shift |

If pointer capture is unavailable, click and drag to look; a click without
dragging mines a block. Right click still builds.

Mining, building and jumping are single-press actions, not hold-to-repeat.
Touch buttons highlight while pressed. Movement, looking and action buttons
use independent fingers, so you can move and look or jump simultaneously.
Lifting/canceling a finger or opening the menu clears the active controls.
Your blocky hand and pickaxe are visible in first person, with a swing for
each mine/build tap or mouse click and a gentle movement bob. The held tool is
drawn separately from the world so nearby blocks do not hide it.

Aim the center crosshair at a block within six blocks. Building uses its aimed
face. Blocks cannot be placed inside the player, and the bottom foundation
cannot be mined. Inventory is unlimited.
Use Graphics → Battery saver on older iPads.

**Undo/redo:** use the top buttons to reverse or restore the last 100 building
actions, including mining, stairs, torches and whole door operations. A new edit
clears redo. Restoring blocks cannot trap you: step away and try again if blocked.
History belongs to the current play session and clears on reload or world switch;
your resulting builds still save normally.

### Builder pack

Tap **Blocks** to open the searchable inventory. Filter by category or search by
name, then tap a material to put it in your selected quick slot. There are always
eight quick slots; selecting a material already in a slot selects that slot.
Quick slots, selected slot and flight mode save with the world.

The complete 42-choice palette:

| Category | Materials |
| --- | --- |
| Nature | Grass, Leaves, Snow, Flower Meadow, Hedge |
| Terrain | Earth, Sand, Red Sand, Gravel |
| Stone | Stone, Marble, Cobblestone, Mossy Stone, Slate, Limestone, Basalt, Polished Marble |
| Wood | Timber, Oak Planks, Dark Planks, Birch Planks, Dark Timber |
| Masonry | Brick, Sandstone, Red Brick, White Brick, Roof Tiles, Terracotta |
| Windows | Ice, Glass, Amber Glass, Blue Glass |
| Metal & Gems | Copper, Iron, Gold, Amethyst |
| Doors | Timber Door |
| Shapes | Oak Stairs, Oak Slab, Stone Slab, Oak Fence |
| Lighting | Torch |

Glass and ice are transparent but remain solid building blocks.

**Shapes:** stairs face your looking direction and have real half-block treads.
Walk onto stairs and lower-half slabs with the thumbstick or WASD without jumping;
full-block walls and low ceilings still block movement. Slabs occupy the lower
half of a cell (upper slabs and combining slabs are not supported yet). Fences
connect to adjacent fences and full blocks and have one-block-high posts and rails.
Their visible parts are used for collision and aiming.

**Torches:** place on a full floor block; mine the torch or its supporting floor
to remove it. Torches have glowing tips and real warm local illumination, with
the four closest lights active to limit iPad GPU cost. Lights are shadowless.
Caves reduce ambient daylight so torchlight makes a visible difference. New
endless terrain does not yet include water simulation or oceans; the original
island keeps its decorative ocean.

**Flight:** turn Fly on and steer with the thumbstick or WASD. Hold the keyboard
up/down arrows to rise/descend smoothly at four blocks per second; release to hover.
Touchscreen up/down buttons and Space/Shift still move one block per tap.
Arrow keys move forward/backward when flight is off. Flight respects walls and the
legacy island boundary; it is not noclip. The ceiling is three blocks above the 40-block
build height. Turning flight off restores gravity, without fall damage.

**Doors:** select Timber Door, stand back and build on top of a floor with two
empty cells above it. Orientation follows your facing direction. Aim at the door
and tap Open/Close (or E). The visible thin panel is used for aiming and collision;
when open, you can walk through the doorway. A door will not swing through the
player. Mining either half, or its supporting floor, removes the whole door.

Old saved islands remain compatible: the original eight block IDs and terrain
generation are unchanged. Expanded saves require this version or newer.
The inventory uses native dialogs, supported by Safari/iPadOS 15.4 and newer.

World changes and player position save every three seconds and when pausing.
Background/close saves are best effort; pause and wait for "Saved on this device"
before closing Safari. Named worlds live separately in IndexedDB on this device.
Choose a world under **Saved worlds**, then **Load** to switch. **New world** and
**Import as new** keep all existing worlds; **Rename current world** changes its
label. A failed save blocks switching rather than discarding unsaved changes.
The original single-island save migrates once and remains untouched as a recovery
copy. Export individual JSON backups: browser storage can be cleared or evicted,
and worlds are not synced to GitHub or another device.

### Endless exploration

New worlds stream nearby 16-block chunks as you explore in any horizontal
direction, including negative coordinates. Forest, meadow, desert and snowy
mountain regions include beaches and connected caves with surface entrances.
Nearby wildlife follows the explored area. Existing 64 x 64 islands keep their
original terrain, boundaries and builds; create a new world for endless terrain.

Only a 7 x 7 neighborhood is rendered, with nearer chunks loaded first and distant
meshes disposed. The procedural chunk cache is capped at 128; visited natural
terrain regenerates from the seed instead of accumulating in memory. Building
edits remain saved separately. Practical horizontal limits are -1,000,000 through
999,999 blocks, not mathematical infinity; build height remains 40 blocks.
Very large edited worlds still consume device storage and take longer to save.
Endless JSON exports use a new version and cannot load in older game versions.

### Find ruins and keep an exploration journal

**Create a new world for ruins.** Existing endless worlds keep terrain revision 1,
and original finite islands keep their old generator. They still get day/night,
sound, undo and companions; upgrading never inserts a ruin into an existing build.
New endless worlds use terrain revision 2.

1. Pause and choose **New world**. Name it, enter, then tap **Journal** (or **J**).
2. Read the nearby landmark hint. It gives X and Z coordinates; the HUD shows
   your current X / height / Z. Negative coordinates are normal.
3. Walk or fly toward those coordinates. Descend near the ground when you arrive:
   flying high over a ruin does not count as discovering it.
4. Approach the structure to add it to your journal. A brief discovery message
   appears. Open Journal to see its name, biome and location.
5. Repair it into a home, connect several sites with paths, mine its blocks, or
   build something entirely new around it. Ruins are ordinary editable terrain;
   they are not protected and do not reset your modifications.

Forest has **Mosswatch courtyards**, desert has **Sunstone sanctuaries**, snowy
regions have **Frostlight lookouts**, and meadow has **Crystal circles**.
One seeded site lies in each 160-block region, so distant exploration keeps
revealing new landmarks. They contain decorative materials, not loot chests,
enemies or quests. The journal saves per world, travels in exports and shows the
latest 50 entries; it retains the latest 10,000 discoveries. Menu/dialog time does
not advance the game. Existing-world journals explain how to start a ruin world.

## Friendly wildlife

The island has eight original creature species with distinct blocky silhouettes,
movement patterns and personalities, including curious floaters, shy hoppers,
slow grazers and glowing fliers. Walk nearby to see a creature's name and trait.
They are part of creative play: no attacks, player damage, explosions or damage
to your buildings. Survival systems are not included.

| Creature | Personality |
| --- | --- |
| Wispuff | A curious floating spirit that approaches you |
| Mosskip | A shy hopper that bounds away |
| Pebblefold | A slow grazer that stops for a rest |
| Glimmerloom | A glowing flier that orbits its home |
| Drowsprig | A sleepy, nodding wanderer |
| Cinderibbon | A circling sky creature |
| Bramblebit | A timid critter that scurries away |
| Tidejelly | A bouncing shoreline dweller |

Wild creatures roam while you play and pause when the menu is open. Their
procedural starting positions are seeded; wild roaming positions are not saved
and reset when reloading or exploring a distant area. Named companions do save.
They ease into turns and movement, settle smoothly over terrain steps, and return
home without repeatedly reversing direction at the edge of their roaming area.

### Make a creature companion

1. Walk within six blocks of a wild creature. Wispuffs and Pebblefolds are easier
   first friends; shy species may move away as you approach.
2. Tap **Friends** (or **P**). Play pauses while the dialog is open.
3. Enter a nickname and choose **Offer treat and befriend**. Treats are free in
   creative mode: no crafting or food inventory is required.
4. Choose **Back to world**. Your new friend follows at a little distance without
   attacking, breaking blocks or losing its distinctive appearance.
5. Open Friends to rename it, choose **Stay here** at your base, or **Follow me**
   to invite it along again. The list includes its last known coordinates.

Each world can have up to three companions. Their names, species, follow/stay
settings and positions save and travel in JSON exports. A distant staying friend
remains at home; it is not simulated while outside the nearby region. Following
friends relocate to a safe spot near you when exploration streams a new region.
They avoid solid blocks but are not sophisticated maze-solving pathfinders;
leave wide doors and paths. There is no riding, breeding or release command yet.

## Day, night and sound

A 20-minute cycle brings a moving sun, warm sunsets, moonlight and stars.
Night is deliberately readable and peaceful; it does not spawn enemies or damage
your builds. Your world's clock saves with it and pauses in menus and dialogs.
Use **II → Set time of day** to jump to Day, Sunset, Night or Sunrise. Time then
continues normally when you return to play. Underground lighting remains dim
regardless of the time outside, so torches are useful in caves and at night.

Sound starts **Off** each time the game opens. In the pause menu choose
**Sound → On** to enable quiet original synthesized footsteps, building/mining
tones, doors, undo and nearby creature calls. Sound requires a tap to activate
on Safari; check the device's volume if nothing is audible. There is no downloaded
music, voice chat or microphone use. All sounds work offline and pause with play.

## Building tutorials

### A first house

1. Find a reasonably flat clearing. Use Grass or Earth to fill holes.
2. Select Oak Planks and build a rectangle about seven blocks wide and seven
   blocks long for your floor. Build from the edges so you do not enclose yourself.
3. Make the walls three blocks tall. Leave a one-block-wide, two-block-high
   opening for a door and gaps for windows.
4. Fill the window gaps with Glass. Select Timber Door, aim at the top of the
   floor in the doorway, stand back and build once.
5. Aim at the door and use **Open door** (or **E**). Both halves are one object.
6. Fly above the walls and build a roof with Roof Tiles or planks. Oak stairs
   can make a stepped roof edge; turn before placing each side to orient them.
7. Add torches on solid floor blocks. Use Undo if a block lands in the wrong spot.

### Paths, bridges and gardens

- Mix Cobblestone, Gravel and Mossy Stone for a village path.
- Use lower-half slabs for a shallow step and stairs to climb a hillside without
  jumping. Turn your view before placing a stair to choose its orientation.
- Make a bridge deck from planks, then place fences along the sides. Adjacent
  fences connect automatically; there are no gates yet, so leave a gap at the ends.
- Flower Meadow, Hedge and Leaves make gardens. These are decorative blocks,
  not growing plants or crops.
- Glass can make greenhouses and towers. Glass and Ice are solid: neither melts
  nor behaves as a fluid.

### A cave base

1. Explore outside the starting clearing and look for hillside cave entrances.
   Fly around the hills if an entrance is hard to spot.
2. Choose Torches from Blocks. Place them on full floor blocks as you go.
3. Mine a room, leaving the bottom foundation in place. Add stairs or slabs for
   an easy route back outside.
4. Build a floor, walls and an entrance door. Only the four nearest torches light
   nearby surfaces at once, so space them along the route rather than clustering
   many in one corner.
5. Pause and export a backup before a large excavation.

### Towers and bigger projects

Flight makes castles, treehouses, floating sculptures, glass domes and long
bridges possible. Structures do not collapse: unsupported blocks stay in place.
Materials are visual choices, not crafting ingredients, ores to smelt or machines.
Build one floor or section at a time; the latest 100 edits can be undone during
the current session. There is no area-fill or structure-copy tool yet.

## World care and troubleshooting

- **Save another project:** pause, select **New world**, give it a name and confirm.
  Your current world is kept. Use **Saved worlds → Load** to return.
- **Move a build to another device:** export that world as JSON, transfer the file,
  then choose **Import as new** on the other device. There is no automatic sync.
- **Recover an accidental edit:** use Undo before switching worlds or reloading.
  For older changes, import a previous JSON backup as a separate world.
- **Saving failed:** keep the game open, export a backup and free some device
  storage. Do not clear this site's data to make room. Switching is blocked if
  the current world cannot be saved.
- **Touch controls feel stuck:** lift all fingers, pause and return. Prefer
  landscape orientation; use separate fingers for movement, looking and jumping.
- **The game is slow:** choose **Graphics → Battery saver**, close other heavy
  tabs and reduce clusters of glass and torches. Device performance varies.
- **Mouse will not lock:** choose Keyboard + mouse again and enter the world;
  otherwise use click-and-drag looking.
- **It will not start offline:** first open the production/HTTPS version online
  and wait for **Ready offline**. The development server is online-only.
- **An update has not appeared:** reconnect, open the game, pause until Saved,
  then reload. Avoid reloading while an important change is still unsaved.

## GitHub deployment

Repository: <https://github.com/abimishra/Blockhaven>

The repository is **private**. Automated tests/builds run for pull requests and
pushes to `main`, but publishing is **disabled by default**. No game files are
sent to another host by this workflow.

To opt into GitHub Pages later:

1. Confirm your GitHub plan supports Pages from private repositories.
2. In **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**.
3. In **Settings → Secrets and variables → Actions → Variables**, add
   `ENABLE_PAGES` with value `true`.
4. Push to `main`, or use Actions → Deploy Blockhaven → Run workflow.

The resulting address is normally <https://abimishra.github.io/Blockhaven/>.
A private source repository does **not** make a Pages website private: on
ordinary personal plans the published site is accessible to anyone with its URL.
Leave `ENABLE_PAGES` unset until you are ready to publish. A different HTTPS
host or trusted local HTTPS server can also serve the `dist` folder; choose
that separately. No hosting credentials belong in the repository.

```sh
git add .
git commit -m "Describe your change"
git push origin main
```

Vite uses relative asset URLs, and the generated service worker caches only
this app's scope, so project paths such as `/Blockhaven/` work.

## Structure and checks

- `src/world.js`: deterministic terrain, validated save format, collision and ray traversal.
- `src/edit-history.js`: bounded atomic building undo/redo with collision safety.
- `src/blocks.js`: persistent material IDs, categories and door panel bounds.
- `src/terrain.js`: versioned endless biomes/caves/ruins and chunk limits.
- `src/discoveries.js`: nearby landmark discovery and bounded journal records.
- `src/play-state.js`: backward-compatible clock, companion and journal save validation.
- `src/atmosphere.js`: saved-time sky, sun, moon, stars and underground lighting.
- `src/audio.js`: opt-in, gesture-enabled procedural audio with bounded voices.
- `src/companion-state.js`: validated named companion snapshots.
- `src/world-library.js`: transactional IndexedDB world snapshots and migration.
- `src/lighting.js`: capped nearby torch lights.
- `src/textures.js`: original procedural block textures, including transparent windows.
- `src/inventory.js`: searchable, categorized touch inventory.
- `src/main.js`: Three.js chunk meshes, fixed-step physics, controls, saving and offline status.
- `src/creatures.js`: original friendly wildlife, local steering and nearby trait labels.
- `src/held-tool.js`: first-person pickaxe, action swing and responsive overlay framing.
- `vite.config.js`: generates the versioned, precached production service worker.
- `scripts/icons.mjs`: generates original PNG home-screen icons without extra dependencies.
- `tests/world.test.js`: world round trips, validation, ray traversal and collision.

Run `npm test` and `npm run build` before publishing. Browser/WebGL performance
depends on the iPad; real-device Safari testing remains recommended.

## What is not in the game yet

This is a peaceful creative sandbox, not a full Minecraft replacement. There is
no survival, health, hunger, combat, hostile spawning, explosions, crafting,
smelting, inventory scarcity, farming or breeding. There are no portals, alternate
realms, flowing water/oceans in endless worlds, swimming, boats, vehicles,
redstone-style circuits, machines, multiplayer, cloud sync, furniture, signs,
ladders, fence gates, upper slabs, slab combining, copy/paste or area-fill tools.
The original finite island's ocean is decorative and does not simulate water.
Blocks do not fall, grow, melt or catch fire. Gems/metals are building materials,
not resource progression. Creature companions cannot be ridden or released yet.

The world is much wider than the original island but still only 40 blocks high,
with practical horizontal coordinate limits and a bounded nearby render distance.
The browser can evict local storage, so exported backups remain essential.
Physical iPad Safari performance and sound should be checked on the target device.
