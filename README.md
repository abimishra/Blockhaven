# Blockhaven

An original, small creative voxel sandbox for iPad and desktop. Explore a seeded
64 × 64 island, mine and place eight kinds of blocks, and keep building offline.
No accounts, analytics, external assets, or paid services. Not affiliated with
Minecraft or Mojang; this is a standalone creative sandbox, not feature parity
with Minecraft (no survival, crafting, mobs, or multiplayer).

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
If offline setup fails, stay online and reload. Updates download when online and
apply on a subsequent reload.

Safari controls storage and may evict it under storage pressure. Private browsing,
clearing website data, or removing the web app may erase the world or cache.
Home-screen and Safari storage may differ by iPadOS version; **install first,
then create your main world inside the home-screen app**. Export backups regularly.
Offline readiness refers to game assets; worlds are saved separately on this device.

## Controls

| Action | iPad | Desktop |
| --- | --- | --- |
| Move | Left thumbstick | WASD / arrow keys |
| Look | Drag the right side of the screen | Mouse (click Enter to capture) |
| Jump | ↑ | Space |
| Mine | − | Left click |
| Build | + | Right click |
| Select block | Tap hotbar | 1–8 / mouse wheel |
| Pause | II | Escape / II |
| Run | — | Shift |

If pointer capture is unavailable, click and drag to look; a click without
dragging mines a block. Right click still builds.

Aim the center crosshair at a block within six blocks. Building uses its aimed
face. Blocks cannot be placed inside the player, and the bottom foundation
cannot be mined. The island has finite edges. Inventory is unlimited.
Use Graphics → Battery saver on older iPads.

World changes and player position save every three seconds, when pausing, and
when leaving the page. The menu provides JSON export/import and a confirmed
New world action. Saves are local, not synced to GitHub or another device.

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
- `src/main.js`: Three.js chunk meshes, fixed-step physics, controls, saving and offline status.
- `vite.config.js`: generates the versioned, precached production service worker.
- `scripts/icons.mjs`: generates original PNG home-screen icons without extra dependencies.
- `tests/world.test.js`: world round trips, validation, ray traversal and collision.

Run `npm test` and `npm run build` before publishing. Browser/WebGL performance
depends on the iPad; real-device Safari testing remains recommended.
