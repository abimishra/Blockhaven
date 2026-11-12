# Blockhaven

An original, small creative voxel sandbox for iPad and desktop. Explore a seeded
endless terrain, build with 42 materials, shapes and working doors, meet friendly wildlife,
fly above your creations, and keep building offline.
No accounts, analytics, external assets, or paid services. Not affiliated with
Minecraft or Mojang; this is a standalone creative sandbox, not feature parity
with Minecraft (no survival, crafting, or multiplayer).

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
| Move | Left thumbstick | WASD / arrow keys |
| Look | Drag the right side of the screen | Mouse (click Enter to capture) |
| Jump | ↑ | Space |
| Mine | Tap − once | Left click |
| Build | Tap + once | Right click |
| Select block | Tap hotbar | 1–8 / mouse wheel |
| All materials | Blocks button | B / Blocks button |
| Toggle flight | Fly button | F / Fly button |
| Rise / descend in flight | Tap ↑ / ↓ | Tap Space / Shift |
| Open / close aimed door | Open / Close door button | E |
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

The 42 choices include the original materials plus three kinds of planks,
cobblestone, mossy stone, slate, limestone, sandstone, red sand, gravel, snow, ice,
clear/amber/blue glass, red/white brick, roof tiles, terracotta, copper, iron, gold,
amethyst, basalt, flower meadow, hedge, dark timber, polished marble and a timber
door, oak stairs, oak/stone slabs, connecting oak fences and torches.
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

**Flight:** turn Fly on, steer with the thumbstick or WASD, and tap the up/down
controls to move one block vertically per tap. Flight respects walls and the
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

Creatures roam while you play and pause when the menu is open. Their procedural
starting positions are seeded; their roaming positions are not saved and reset
when reloading, importing or creating a world. Your terrain edits still save.
They ease into turns and movement, settle smoothly over terrain steps, and return
home without repeatedly reversing direction at the edge of their roaming area.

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
- `src/blocks.js`: persistent material IDs, categories and door panel bounds.
- `src/terrain.js`: seeded endless biome/cave generation and chunk limits.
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
