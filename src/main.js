import * as THREE from 'three';
import './style.css';
import { World, SIZE, HEIGHT, CHUNK, BLOCKS, DOOR, doorInfo, blockBounds, collides, moveHorizontal, moveFlight, spawn, raycast, random } from './world.js';
import { blockShapes, isFullBlock, gateInfo, isOnLadder, orientBlock, FACTORY_RESOURCES, FACTORY_RECIPES, machineDirection, machinePorts, SHALLOW_WATER, isWater } from './blocks.js';
import { createSignLabels } from './sign-labels.js';
import { createVehicles, findVehicleExit, findBoatExit } from './vehicles.js';
import { createFactories } from './factories.js';
import { createHeldTool } from './held-tool.js';
import { createCreatures } from './creatures.js';
import { createAnimals } from './animals.js';
import { findDismount } from './riding.js';
import { contextAction } from './context-action.js';
import { HORSE, PET_LIMIT, ANIMAL_SPECIES, PRODUCE } from './animal-state.js';
import { createBlockAtlas } from './textures.js';
import { createChunkLighting } from './voxel-shading.js';
import { createBlockParticles } from './particles.js';
import { createBlockDrops } from './drops.js';
import { createWeatherSystem } from './weather.js';
import { createRainbow } from './rainbow.js';
import { BUTTERFLY_COLORS, BUTTERFLY_ITEM_KEYS, createButterflies } from './butterflies.js';
import { deliverPhoto, photoFileName } from './photo.js';
import { createEmbers } from './embers.js';
import { OUTFITS, createAvatar, thirdPersonCamera } from './avatar.js';
import { renderExplorerMap } from './world-map.js';
import { createVillagers, tradeWithVillager } from './villagers.js';
import { createAmbientLife } from './ambient-life.js';
import { createFishing } from './fishing.js';
import { createInventory } from './inventory.js';
import { openWorldLibrary } from './world-library.js';
import { createChunkTint, tintKind } from './biome-tint.js';
import { createWaterMaterial, updateWater } from './water.js';
import { appendPlant, caneHeight, createPlantMaterial, groundKind, hash3, lilyPadFor, plantFor, wind } from './plants.js';
import { terrainColumn, nearbyRuins, ruinSite, nearbyVillages, villageSite, nearbyOutposts, outpostSite, LATEST_TERRAIN } from './terrain.js';
import { createTorchLighting } from './lighting.js';
import { EditHistory } from './edit-history.js';
import { createAtmosphere, sampleDay, DAY_LENGTH } from './atmosphere.js';
import { createGameAudio } from './audio.js';
import { discoverRuin, discoverVillage, discoverOutpost } from './discoveries.js';
import { PICKAXE_TIERS, collectMinedBlock, consumeBackpackItem, addBackpackItem, getItemCount, itemInfo, normalizeBlockItemId, totalBackpackCount, awardDiscoveryLoot, awardHarvestLoot, grantStarterKit } from './backpack-state.js';
import { RECIPES, canCraft, craftRecipe, isGearOwned, missingIngredients, craftableRecipes } from './crafting.js';
import { isChestBlock, getChestItems, depositToChest, withdrawFromChest, pruneMissingChests } from './storage-state.js';
import { isWaystoneBlock, registerWaystone, pruneMissingWaystones, findWaystoneArrival } from './waystones-state.js';
import { setHome, homeCell, naturalSpawn } from './home-state.js';
import { createLocalId } from './local-id.js';
import { parseLibraryBackup } from './library-backup.js';
import { copyBlueprint, pasteBlueprint, selectionBounds, blueprintPlacement } from './blueprints.js';
import { createFarming } from './farming.js';
import { CROPS, CROP_STAGES, cropStage, WATER_RADIUS } from './farming-state.js';
import { VEHICLE_KINDS as VEHICLE_TYPES } from './vehicle-state.js';
import { inWater, eyeInWater, swimVelocity, SWIM } from './swimming.js';
import { createGameEvents } from './game-events.js';
import { QUESTS, recordQuestEvent, questProgress, stickerSvg, shapeSvg } from './quests.js';
import { LESSONS, FIRST_TIME } from './tutorial.js';
import { createTutorialUI } from './tutorial-ui.js';
import { planBlast, activateBlast } from './blast.js';
import { createBlastEffect } from './blast-effect.js';
import { checkForUpdate, UPDATE_MESSAGES } from './update-check.js';

const $ = id => document.getElementById(id);
const SAVE_KEY = 'blockhaven-world-v1';
let toastTimer;
function toast(message) {
  $('toast').textContent = message;
  $('toast').classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('visible'), 4000);
}
function fatal(error) {
  console.error(error);
  $('fatal-message').textContent = `${error.message} Try reloading, or check that WebGL is enabled in Safari.`;
  $('fatal').hidden = false;
}

async function offlineSetup() {
  const status = $('offline-status'), updateButton = $('check-update');
  $('build-label').textContent = `Version ${typeof __BUILD_LABEL__ === 'string' ? __BUILD_LABEL__ : 'dev'}`;
  if (!('serviceWorker' in navigator) || !isSecureContext) {
    status.textContent = 'Offline install requires HTTPS (or localhost)';
    updateButton.hidden = true;
    return;
  }
  if (import.meta.env.DEV) {
    status.textContent = 'Development mode · offline available in production build';
    updateButton.hidden = true;
    return;
  }
  try {
    // Only an *update* (a page that already had a worker) should trigger the refresh flow.
    const hadController = Boolean(navigator.serviceWorker.controller);
    let refreshing = false, updateReady = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController || refreshing) return;
      refreshing = true;
      // Safe to refresh from the menu; during play, never yank the world away from a child.
      if ($('hud').hidden) location.reload();
      else {
        // A home-screen app has no reload button, so the menu offers one.
        updateReady = true;
        updateButton.textContent = 'Update ready · tap to restart';
        toast('A newer Blockhaven is ready! Pause (II) and tap “Update ready” in the menu.');
      }
    });
    const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
    registration.update().catch(() => {});
    document.addEventListener('visibilitychange', () => { if (!document.hidden) registration.update().catch(() => {}); });
    updateButton.addEventListener('click', async () => {
      if (updateReady) { location.reload(); return; }
      updateButton.disabled = true;
      $('menu-message').textContent = 'Checking for a newer version…';
      $('menu-message').textContent = UPDATE_MESSAGES[await checkForUpdate(registration)];
      updateButton.disabled = false;
    });
    const watch = worker => {
      if (!worker) return;
      const update = () => {
        if (worker.state === 'activated') status.textContent = 'Ready offline · game cached on this device';
        if (worker.state === 'redundant') status.textContent = 'Offline download failed. Reconnect and reload.';
      };
      worker.addEventListener('statechange', update);
      update();
    };
    if (registration.active && !registration.installing) status.textContent = 'Ready offline · game cached on this device';
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
  } catch (error) {
    console.error('Offline setup failed', error);
    status.textContent = 'Offline setup failed. Reconnect and reload.';
  }
}

async function start() {
  let world = new World(271828, { endless: true, terrain: LATEST_TERRAIN });
  let player = spawn(world);
  let builder = { slots: [1, 2, 3, 4, 5, 6, 7, 8], active: 0, flying: false };
  let saveBlocked = false;
  let library, activeWorldId = null, activeWorldName = 'Temporary island', recoverySave = null, previewing = false;
  try {
    library = await openWorldLibrary();
    let record = await library.active();
    if (!record) {
      recoverySave = localStorage.getItem(SAVE_KEY);
      if (recoverySave) {
        World.restore(recoverySave);
        await library.migrateLegacy(recoverySave);
        record = await library.active();
      } else {
        previewing = true;
        activeWorldName = 'Unsaved preview';
      }
    }
    if (record) {
      activeWorldId = record.id; activeWorldName = record.name; recoverySave = record.snapshot;
      ({ world, player, builder } = World.restore(record.snapshot));
    }
    if (collides(world, player)) player = spawn(world);
    $('play').firstChild.textContent = previewing ? 'Play this world ' : 'Return to your world ';
    if (previewing) {
      $('save-status').textContent = 'Unsaved preview';
      $('menu-message').textContent = 'Randomize as often as you like. Only Play adds this world to your saves.';
    }
  } catch (error) {
    console.error('Could not load saved world', error);
    saveBlocked = true;
    $('save-status').textContent = 'Save unavailable · export a backup';
    $('menu-message').textContent = `Your saved worlds will not be overwritten. ${error.message} Export a backup before continuing.`;
  }
  $('world-name').textContent = activeWorldName;
  // Real play events feed the sticker book (and anything else that listens).
  const gameEvents = createGameEvents();
  const stickerQueue = [];
  let stickerTimer = null;
  function showNextSticker() {
    const quest = stickerQueue.shift();
    if (!quest) { $('sticker-pop').hidden = true; stickerTimer = null; return; }
    $('sticker-pop-art').innerHTML = stickerSvg(quest);
    $('sticker-pop-title').textContent = `Hooray! ${quest.title}`;
    $('sticker-pop').hidden = false;
    $('sticker-pop').classList.remove('pop'); void $('sticker-pop').offsetWidth; $('sticker-pop').classList.add('pop');
    audio.play('cheer');
    stickerTimer = setTimeout(showNextSticker, 2600);
  }
  function updateStickerButton() {
    $('stickers-toggle').textContent = `Stickers (${world.playState.quests.done.length}/${QUESTS.length})`;
  }
  const questEvents = new Set(QUESTS.map(quest => quest.event));
  gameEvents.on((name, detail) => {
    if (previewing && !started || !questEvents.has(name)) return;
    const before = JSON.stringify(world.playState.quests.counts);
    const unlocked = recordQuestEvent(world.playState.quests, name, detail.amount ?? 1);
    if (!unlocked.length && JSON.stringify(world.playState.quests.counts) === before) return;
    markDirty();
    if (!unlocked.length) return;
    updateStickerButton();
    stickerQueue.push(...unlocked);
    gameEvents.emit('sticker');
    if (!stickerTimer) showNextSticker();
    save();
  });
  let history = new EditHistory(world);
  const renderer = new THREE.WebGLRenderer({ canvas: $('world'), antialias: false, powerPreference: 'high-performance' });
  renderer.setClearColor(0xa6cbd0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  const blastEffect = createBlastEffect(scene);
  const particles = createBlockParticles(scene);
  const weather = createWeatherSystem(scene);
  const rainbow = createRainbow(scene);
  const butterflies = createButterflies(scene);
  const embers = createEmbers(scene);
  const sunBearing = new THREE.Vector3();
  const ambientLife = createAmbientLife(scene);
  const fishing = createFishing(scene);
  let drops = createBlockDrops(scene, world);
  let blastSoundPending = false;
  scene.fog = new THREE.Fog(0xa6cbd0, 62, 152);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.08, 185);
  camera.rotation.order = 'YXZ';
  const heldTool = createHeldTool();
  const avatar = createAvatar(scene);
  const viewPrefs = (() => { try { return JSON.parse(localStorage.getItem('blockhaven-view') || '{}'); } catch { return {}; } })();
  let thirdPerson = viewPrefs.third === true, outfitIndex = Number.isInteger(viewPrefs.outfit) ? viewPrefs.outfit : 0;
  avatar.setOutfit(outfitIndex);
  const baseSwing = heldTool.swing.bind(heldTool), baseTier = heldTool.setTier.bind(heldTool);
  heldTool.swing = () => { baseSwing(); avatar.swing(); };
  heldTool.setTier = tier => { baseTier(tier); avatar.setPickaxe((PICKAXE_TIERS[tier] ?? PICKAXE_TIERS.wood).color); };
  const saveViewPrefs = () => { try { localStorage.setItem('blockhaven-view', JSON.stringify({ third: thirdPerson, outfit: outfitIndex })); } catch { /* private mode */ } };
  function syncViewUI() {
    $('view-toggle').setAttribute('aria-pressed', String(thirdPerson));
    $('view-toggle').textContent = thirdPerson ? 'View: 3rd' : 'View: 1st';
    $('outfit-toggle').hidden = !thirdPerson;
  }
  syncViewUI();
  function toggleView() {
    thirdPerson = !thirdPerson;
    syncViewUI(); saveViewPrefs();
    toast(thirdPerson ? 'Third-person view: you can see your explorer! Tap 👕 Outfit to change clothes.' : 'First-person view.');
    audio.play('friend');
  }
  let photoRequested = false;
  function takePhoto() {
    if (!playing) return;
    photoRequested = true;
  }
  function capturePhoto() {
    renderer.domElement.toBlob(async blob => {
      if (!blob) { toast('Sorry, the photo did not work. Try again!'); return; }
      const flash = $('photo-flash');
      flash.className = 'on';
      audio.play('shutter');
      requestAnimationFrame(() => requestAnimationFrame(() => { flash.className = 'fade'; }));
      gameEvents.emit('photo');
      const result = await deliverPhoto(blob, photoFileName($('world-name').textContent));
      if (result === 'shared') toast('📸 Photo shared! Choose Save Image to keep it.');
      else if (result === 'downloaded') toast('📸 Photo saved to your downloads!');
    }, 'image/png');
  }
  function nextOutfit() {
    outfitIndex = (outfitIndex + 1) % OUTFITS.length;
    const outfit = avatar.setOutfit(outfitIndex);
    saveViewPrefs();
    toast(`New look: ${outfit.name} outfit!`);
    audio.play('craft');
  }
  heldTool.setTier(world.playState.backpack.pickaxe);
  const daylight = new THREE.HemisphereLight(0xe4f0ff, 0xb4ab92, 1.75);
  scene.add(daylight);
  const sun = new THREE.DirectionalLight(0xfff1d6, 1.45);
  sun.position.set(45, 70, 20);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -44; sun.shadow.camera.right = 44;
  sun.shadow.camera.top = 44; sun.shadow.camera.bottom = -44;
  sun.shadow.camera.near = 10; sun.shadow.camera.far = 165;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);
  const lanternLight = new THREE.PointLight(0xffcb78, 0, 14, 1.8);
  scene.add(lanternLight);

  const atlas = createBlockAtlas();
  const material = new THREE.MeshLambertMaterial({ map: atlas.texture, vertexColors: true });
  const glassMaterial = new THREE.MeshLambertMaterial({ map: atlas.texture, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const plantMaterial = createPlantMaterial(atlas.texture);
  const waterMaterial = createWaterMaterial();
  const flameMaterial = new THREE.MeshBasicMaterial({ color: 0xffc36c });
  const torchLighting = createTorchLighting(scene);
  torchLighting.refresh(world);
  const signLabels = createSignLabels(scene);
  signLabels.refresh(world);
  let vehicles = createVehicles(scene, world, world.playState.vehicles);
  let drivingId = world.playState.drivingId ?? null;
  let factories = createFactories(scene, world, world.playState.factories);
  let farming = createFarming(scene, world);
  history.blocksCell = (...args) => vehicles.blocksCell(...args);
  let blueprintActive = false, blueprintCorners = [], blueprintClipboard = null, blueprintTurns = 0, blueprintPreviewMode = 'select';
  const blueprintPreview = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), new THREE.LineBasicMaterial({ color: 0x65e5ec, depthTest: false }));
  blueprintPreview.visible = false;
  scene.add(blueprintPreview);
  function blueprintOrigin() {
    const hit = findTarget();
    return hit && hit.cell.map((v, i) => v + hit.normal[i]);
  }
  function selectBlueprintCorner() {
    if (!playing || !blueprintActive) return;
    const hit = findTarget();
    if (!hit) { toast('Aim at a nearby block corner.'); return; }
    if (blueprintCorners.length === 2) blueprintCorners = [];
    blueprintCorners.push([...hit.cell]);
    blueprintPreviewMode = 'select';
    const bounds = blueprintCorners.length === 2 && selectionBounds(...blueprintCorners);
    if (bounds && !bounds.error) gameEvents.emit('blueprint-corners');
    $('blueprint-status').textContent = bounds?.error || `Corners: ${blueprintCorners.map(c => c.join('/')).join(' → ')}${bounds?.size ? ` · ${bounds.size.join(' × ')} cells` : ' · Select the second corner'}.`;
  }
  $('blueprint-toggle').addEventListener('click', () => {
    if (!playing || drivingId || ridingId) { toast('Exit the vehicle or hop off your horse to use blueprints.'); return; }
    blueprintActive = !blueprintActive;
    $('blueprint-panel').hidden = !blueprintActive;
    if (blueprintActive) gameEvents.emit('blueprint-mode');
    toast(blueprintActive ? 'Blueprint mode: mining/building selects corners instead. Copy, then aim at the paste origin. Clipboard is session-local.' : 'Normal building restored.');
  });
  $('blueprint-close').addEventListener('click', () => { blueprintActive = false; $('blueprint-panel').hidden = true; blueprintPreview.visible = false; });
  $('blueprint-corner').addEventListener('click', selectBlueprintCorner);
  $('blueprint-copy').addEventListener('click', () => {
    const result = copyBlueprint(world, ...blueprintCorners);
    if (result.error) { $('blueprint-status').textContent = result.error; return; }
    blueprintClipboard = result; blueprintTurns = 0;
    gameEvents.emit('blueprint-copy');
    blueprintPreviewMode = 'paste';
    $('blueprint-status').textContent = `Copied ${result.cells.length} blocks. Aim at a clear destination; cyan box previews placement. Clipboard lasts this session.`;
  });
  $('blueprint-rotate').addEventListener('click', () => {
    blueprintTurns = (blueprintTurns + 1) % 4;
    if (blueprintClipboard) blueprintPreviewMode = 'paste';
    $('blueprint-status').textContent = `Rotation ${blueprintTurns * 90}°. Supports, signs and door pairs rotate with the blocks.`;
  });
  $('blueprint-paste').addEventListener('click', () => {
    if (!playing || !blueprintActive) return;
    const result = history.run(() => pasteBlueprint(world, blueprintClipboard, blueprintOrigin(), blueprintTurns, player, {
      blocksCell: (...args) => vehicles.blocksCell(...args), machineCount: factories.snapshot().machines.length,
    }));
    $('blueprint-status').textContent = result.error || `Pasted ${result.cells.length} blocks as one undo action.`;
    if (result.cells) { rebuildCells(result.cells); audio.play('build'); gameEvents.emit('blueprint-paste'); }
  });
  const faces = [
    { n: [1, 0, 0], v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
    { n: [-1, 0, 0], v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
    { n: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
    { n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    { n: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
    { n: [0, 0, -1], v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  ];
  const chunks = new Map();
  let streamCenter = null, streamQueue = [];
  function rebuildChunk(cx, cz) {
    if (!world.endless && (cx < 0 || cz < 0 || cx >= SIZE / CHUNK || cz >= SIZE / CHUNK)) return;
    const key = `${cx},${cz}`;
    const old = chunks.get(key);
    if (old) {
      scene.remove(old);
      old.traverse(child => { if (child.isMesh) child.geometry.dispose(); });
    }
    const parts = Array.from({ length: 5 }, () => ({ positions: [], normals: [], uvs: [], colors: [], indices: [], sways: [] }));
    const chunkLight = createChunkLighting(world, cx, cz, CHUNK);
    const chunkTint = createChunkTint(world, cx, cz, CHUNK);
    const tintOf = new Map();
    const plantSeed = world.seed ?? 0;
    const sparsePlants = Number($('quality').value) < 1;
    const plantOffset = (wx, wz) => [wx - cx * CHUNK, wz - cz * CHUNK];
    const addDecor = (x, y, z, block, definition, waterBlock) => {
      const ground = waterBlock ? null : groundKind(definition);
      if (!waterBlock && !ground) return;
      if (world.get(x, y + 1, z) !== 0 || world.isEdited(x, y, z)) return;
      const [lx, lz] = plantOffset(x, z);
      const biome = chunkTint.biomeAt(x, z);
      if (waterBlock) {
        if (lilyPadFor({ biome, seed: plantSeed, x, y, z })) {
          appendPlant(parts[3], atlas, 'lilypad', { lx, y, lz, wx: x, wz: z, light: chunkLight(x, y, z, [0, 1, 0], [0, 1, 0], false), seed: plantSeed, offsetY: 0.86 });
        }
        return;
      }
      if (y + 1 >= (world.height ?? HEIGHT)) return;
      const nearWater = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => isWater(world.get(x + dx, y, z + dz)) || isWater(world.get(x + dx, y - 1, z + dz)));
      const kind = plantFor({ biome, ground, seed: plantSeed, x, y, z, nearWater });
      if (!kind || (sparsePlants && kind !== 'cane' && hash3(plantSeed ^ 0x11, x, z, y) < 0.5)) return;
      const light = chunkLight(x, y + 1, z, [0, 1, 0], [0, 1, 0], false);
      const tint = chunkTint(x, z, 'grass');
      if (kind === 'cane') {
        const count = caneHeight(plantSeed, x, y, z);
        for (let i = 0; i < count; i++) {
          appendPlant(parts[3], atlas, kind, { lx, y: y + 1, lz, wx: x, wz: z, light, tint, seed: plantSeed, offsetY: i, swayFrom: i / count, swayTo: (i + 1) / count });
        }
        return;
      }
      appendPlant(parts[3], atlas, kind, { lx, y: y + 1, lz, wx: x, wz: z, light, tint, seed: plantSeed });
    };
    const maxY = world.height ?? HEIGHT;
    for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) for (let y = 0; y < maxY; y++) {
      const block = world.get(x, y, z);
      if (!block) continue;
      const definition = BLOCKS[block], shapes = blockShapes(block, world, x, y, z);
      const waterBlock = isWater(block);
      const waterTop = waterBlock && !isWater(world.get(x, y + 1, z)) ? 0.86 : 1;
      addDecor(x, y, z, block, definition, waterBlock);
      for (const rawBounds of shapes) {
        const bounds = waterBlock ? { min: rawBounds.min, max: [rawBounds.max[0], waterTop, rawBounds.max[2]] } : rawBounds;
        const { positions, normals, uvs, colors, indices } = parts[bounds.emissive ? 2 : waterBlock ? 4 : Number(Boolean(definition.transparent))];
        for (const { n, v } of faces) {
          const neighbor = world.get(x + n[0], y + n[1], z + n[2]);
          const neighborDoor = doorInfo(neighbor);
          if (definition.door) {
            if (n[1] && neighborDoor && neighborDoor.orientation === definition.door.orientation && neighborDoor.open === definition.door.open) continue;
          } else if (waterBlock && isWater(neighbor)) continue;
          else if (isFullBlock(block) && isFullBlock(neighbor) && (!BLOCKS[neighbor].transparent || definition.transparent && BLOCKS[neighbor].transparent)) continue;
          const axis = n.findIndex(value => value !== 0), plane = n[axis] > 0 ? bounds.max[axis] : bounds.min[axis];
          if (shapes.some(other => other !== rawBounds &&
            (n[axis] > 0 ? other.min[axis] === plane : other.max[axis] === plane) &&
            [0, 1, 2].every(a => a === axis || other.min[a] <= rawBounds.min[a] && other.max[a] >= rawBounds.max[a]))) continue;
          const tile = atlas.tileFor(block, n[1]);
          const base = positions.length / 3;
          const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
          const shade = 0.96 + (((x * 13 + y * 3 + z * 7) % 11 + 11) % 11) * 0.004;
          const shades = [];
          const fullOpaque = isFullBlock(block) && !definition.transparent;
          for (let i = 0; i < 4; i++) {
            positions.push(x - cx * CHUNK + bounds.min[0] + v[i][0] * (bounds.max[0] - bounds.min[0]), y + bounds.min[1] + v[i][1] * (bounds.max[1] - bounds.min[1]), z - cz * CHUNK + bounds.min[2] + v[i][2] * (bounds.max[2] - bounds.min[2]));
            normals.push(...n);
            uvs.push(...atlas.uvFor(tile, ...uv[i]));
            if (bounds.emissive) {
              shades.push(1);
              colors.push(1, 1, 1);
            } else {
              const [r, g, b] = chunkLight(x, y, z, n, v[i], fullOpaque);
              shades.push((r + g + b) / 3);
              let tr = 1, tg = 1, tb = 1;
              const kind = tintOf.get(block) ?? tintOf.set(block, tintKind(definition) ?? '').get(block);
              if (kind && n[1] >= 0) {
                [tr, tg, tb] = chunkTint(x + v[i][0], z + v[i][2], kind);
                if (kind === 'grass' && !n[1]) { tr = 1 + (tr - 1) * 0.5; tg = 1 + (tg - 1) * 0.5; tb = 1 + (tb - 1) * 0.5; }
              }
              colors.push(r * shade * tr, g * shade * tg, b * shade * tb);
            }
          }
          if (shades[0] + shades[2] > shades[1] + shades[3]) indices.push(base, base + 1, base + 3, base + 1, base + 2, base + 3);
          else indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
        }
      }
    }
    const group = new THREE.Group();
    parts.forEach(({ positions, normals, uvs, colors, indices, sways }, part) => {
      if (!indices.length) return;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      if (part === 3) geometry.setAttribute('sway', new THREE.Float32BufferAttribute(sways, 1));
      geometry.setIndex(indices);
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, part === 4 ? waterMaterial : part === 3 ? plantMaterial : part === 2 ? flameMaterial : part ? glassMaterial : material);
      mesh.castShadow = part === 0;
      mesh.receiveShadow = part < 2;
      mesh.position.set(cx * CHUNK, 0, cz * CHUNK);
      group.add(mesh);
    });
    scene.add(group); chunks.set(key, group);
  }
  function removeChunk(key) {
    const chunk = chunks.get(key);
    scene.remove(chunk);
    chunk.traverse(child => { if (child.isMesh) child.geometry.dispose(); });
    chunks.delete(key);
  }
  function streamTerrain(initial = false) {
    if (!world.endless) return;
    const radius = Number($('quality').value) < 1 ? 4 : 5;
    const cx = Math.floor(player.x / CHUNK), cz = Math.floor(player.z / CHUNK);
    const center = `${cx},${cz},${radius}`;
    if (center !== streamCenter) {
      streamCenter = center;
      const desired = [];
      for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
        desired.push({ x: cx + dx, z: cz + dz, distance: Math.max(Math.abs(dx), Math.abs(dz)) });
      }
      for (const key of chunks.keys()) {
        const [x, z] = key.split(',').map(Number);
        if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) > radius) removeChunk(key);
      }
      streamQueue = desired.filter(({ x, z }) => !chunks.has(`${x},${z}`)).sort((a, b) => a.distance - b.distance);
      world.trimChunks(player.x, player.z, radius + 1);
    }
    const deadline = performance.now() + (initial ? 1200 : 7);
    do {
      const next = streamQueue.shift();
      if (!next) break;
      rebuildChunk(next.x, next.z);
    } while (streamQueue.length && (initial ? streamQueue[0].distance <= 2 : performance.now() < deadline));
    if (!initial) {
      const ready = chunks.has(`${cx},${cz}`);
      $('coordinates').dataset.loading = String(!ready);
      $('coordinates').dataset.renderedChunks = String(chunks.size);
      $('coordinates').dataset.cachedChunks = String(world.chunks.size);
    }
  }
  function rebuildWorld() {
    for (const key of [...chunks.keys()]) removeChunk(key);
    streamCenter = null; streamQueue = [];
    if (world.endless) streamTerrain(true);
    else for (let x = 0; x < SIZE / CHUNK; x++) for (let z = 0; z < SIZE / CHUNK; z++) rebuildChunk(x, z);
  }
  rebuildWorld();
  function rebuildCells(cells) {
    torchLighting.refresh(world);
    signLabels.refresh(world);
    factories.refresh();
    farming.refresh();
    pruneMissingChests(world.playState.chests, world);
    pruneMissingWaystones(world.playState.waystones, world);
    const affected = new Set();
    for (const [x, y, z] of cells) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (world.inBounds(x + dx, y, z + dz)) affected.add(`${Math.floor((x + dx) / CHUNK)},${Math.floor((z + dz) / CHUNK)}`);
    }
    for (const key of affected) if (!world.endless || chunks.has(key)) rebuildChunk(...key.split(',').map(Number));
    markDirty();
    updateHistoryUI();
  }
  function updateHistoryUI() {
    $('undo').disabled = history.undoStack.length === 0;
    $('redo').disabled = history.redoStack.length === 0;
  }
  function restoreEdit(redo = false) {
    if (!playing) return;
    if (drivingId) { toast('Exit the rover before undoing a build.'); return; }
    if (ridingId) { toast('Hop off your horse before undoing a build.'); return; }
    const result = redo ? history.redo(player) : history.undo(player);
    if (result.error) { toast(result.error); return; }
    rebuildCells(result.cells);
    audio.play('undo');
    toast(redo ? 'Build redone.' : 'Build undone.');
  }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(230, 230), new THREE.MeshPhongMaterial({ color: 0x68aeb3, shininess: 65, transparent: true, opacity: 0.82 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(32, 4.65, 32);
  sea.visible = !world.endless;
  scene.add(sea);
  const cloudMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true });
  const atmosphere = createAtmosphere({ scene, renderer, daylight, sun, cloudMaterial });
  function syncTimePicker() {
    $('time-of-day').value = { day: '0', sunset: '300', night: '600', sunrise: '900' }[sampleDay(world.playState.time).phase];
  }
  syncTimePicker();
  let soundEnabled = $('sound').value === 'on';
  const audio = createGameAudio({ onError(error) {
    console.error('Game audio failed', error);
    toast(`Sound unavailable: ${error.message}`);
    soundEnabled = false; $('sound').value = 'off';
    audio.setMuted(true);
  } });
  audio.setMusicEnabled($('music').value === 'on');
  function materialForBlock(id) {
    const def = BLOCKS[id];
    if (!def) return 'grass';
    if (isWater(id) || def.texture === 'water') return 'water';
    if (def.texture === 'gem' || def.texture === 'glass' || def.texture === 'ice') return 'crystal';
    if (def.name === 'Snow') return 'snow';
    if (def.texture === 'sand') return 'sand';
    if (['log', 'planks', 'door', 'books', 'crate'].includes(def.texture)) return 'wood';
    if (['noise', 'cobble', 'moss', 'brick', 'tiles', 'marble', 'metal', 'ore', 'concrete', 'machine'].includes(def.texture)) return 'stone';
    return 'grass';
  }
  async function resumeAudio() {
    if (soundEnabled && !await audio.enable()) {
      soundEnabled = false; $('sound').value = 'off';
      audio.setMuted(true);
    }
  }
  $('sound').addEventListener('change', async event => {
    soundEnabled = event.target.value === 'on';
    if (soundEnabled) { await resumeAudio(); audio.play('friend'); }
    else { audio.setMuted(true); await audio.suspend(); }
  });
  $('music').addEventListener('change', event => {
    audio.setMusicEnabled(event.target.value === 'on');
  });
  $('time-of-day').addEventListener('change', event => {
    world.playState.time = Number(event.target.value);
    markDirty(); save();
  });
  $('weather-mode').value = world.playState.weather.mode;
  $('weather-mode').addEventListener('change', event => {
    world.playState.weather.mode = event.target.value;
    world.playState.weather.raining = event.target.value === 'rain';
    markDirty(); save();
  });
  const selection = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.006, 1.006, 1.006)), new THREE.LineBasicMaterial({ color: 0x18231e }));
  selection.visible = false;
  scene.add(selection);
  let creatureAnchor = { x: player.x, z: player.z };
  let creatures = createCreatures(world, creatureAnchor, { companions: world.playState.companions });
  scene.add(creatures.group);
  let ridingId = world.playState.ridingId ?? null;
  let animals = createAnimals(world, creatureAnchor, { pets: world.playState.pets, ridingId });
  ridingId = animals.ridingId();
  let villagers = createVillagers(world, creatureAnchor);
  scene.add(animals.group, villagers.group);
  let creatureTime = 0;
  function resetCreatures(preserveCompanions = true) {
    if (preserveCompanions) {
      world.playState.companions = creatures.snapshot();
      world.playState.pets = animals.snapshot();
    }
    scene.remove(creatures.group);
    scene.remove(villagers.group);
    creatures.dispose();
    animals.dispose();
    villagers.dispose();
    creatureAnchor = { x: player.x, z: player.z };
    creatures = createCreatures(world, creatureAnchor, { companions: world.playState.companions });
    animals = createAnimals(world, creatureAnchor, { pets: world.playState.pets, ridingId });
    villagers = createVillagers(world, creatureAnchor);
    ridingId = animals.ridingId();
    creatureTime = 0;
    scene.add(creatures.group, animals.group, villagers.group);
  }
  function snapshotAnimals() {
    world.playState.pets = animals.snapshot();
    world.playState.ridingId = ridingId;
  }

  let playing = false, started = false, grounded = false, velocity = 0, dirty = false, wasSwimming = false, walkTravel = 0, driveTravel = 0;
  let revision = 0, saveInFlight = null, libraryBusy = false;
  function markDirty() {
    if (!dirty && !saveBlocked) $('save-status').textContent = previewing ? 'Unsaved preview' : 'Unsaved changes';
    dirty = true; revision++;
  }
  let selected = builder.slots[builder.active], flightY = player.y;
  let resumeAfterInventory = false, resumeAfterUtility = false;
  let sensitivity = 1, target = null, jumpQueued = false;
  const keys = new Set();
  const joystick = { x: 0, y: 0 };
  const actionPointers = new Map();
  let touch = true;
  let pendingLesson = null, lessonsFromMenu = false;
  const tutorial = createTutorialUI({
    storage: (() => { try { return localStorage; } catch { return null; } })(),
    isTouch: () => touch,
    onCheer: () => audio.play('cheer'),
  });
  gameEvents.on(name => tutorial.handle(name));
  function renderLessons() {
    $('lesson-list').replaceChildren(...LESSONS.map(lesson => {
      const item = document.createElement('li'), button = document.createElement('button');
      const done = tutorial.progress.done.includes(lesson.id);
      button.innerHTML = shapeSvg(lesson.icon);
      button.append(lesson.title);
      if (done) { const check = document.createElement('span'); check.className = 'check'; check.textContent = '✓'; check.setAttribute('aria-label', 'finished'); button.append(check); }
      button.addEventListener('click', () => {
        // Start inside this tap so iPad Safari allows the guide to speak.
        tutorial.primeSpeech();
        $('lessons-dialog').close();
        if (lessonsFromMenu) { pendingLesson = lesson.id; $('play').click(); }
        else tutorial.start([lesson.id]);
      });
      item.append(button); return item;
    }));
    const voice = tutorial.speechAvailable() && tutorial.progress.voice;
    $('lessons-voice').textContent = tutorial.speechAvailable() ? `Voice: ${voice ? 'on' : 'off'}` : 'Voice: not available';
    $('lessons-voice').disabled = !tutorial.speechAvailable();
    $('lessons-voice').setAttribute('aria-pressed', String(voice));
  }
  $('lessons-voice').addEventListener('click', () => { tutorial.setVoice(!tutorial.progress.voice); renderLessons(); });
  function openLessons() {
    pendingLesson = null;
    lessonsFromMenu = !playing;
    if (lessonsFromMenu) { renderLessons(); $('lessons-dialog').showModal(); }
    else openUtilityDialog('lessons-dialog', renderLessons);
  }
  $('lessons-open').addEventListener('click', openLessons);
  $('learn-toggle').addEventListener('click', openLessons);
  $('lessons-close').addEventListener('click', () => $('lessons-dialog').close());
  $('lessons-dialog').addEventListener('close', () => {
    if (lessonsFromMenu) return;
    playing = resumeAfterUtility; resumeAfterUtility = false;
    if (playing) { captureMouse(); resumeAudio(); }
  });
  const canvas = $('world');
  function resize() {
    const q = Number($('quality').value);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * q);
    renderer.shadowMap.enabled = q >= 1;
    sun.castShadow = q >= 1;
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    heldTool.resize(camera.aspect);
  }
  addEventListener('resize', resize); resize();
  $('quality').addEventListener('change', resize);
  $('sensitivity').addEventListener('input', event => { sensitivity = Number(event.target.value); });
  function releaseInput() {
    keys.clear(); joystick.x = joystick.y = 0; jumpQueued = false;
    drag = null; joystickPointer = null;
    actionPointers.clear();
    $('stick').style.transform = '';
    document.querySelectorAll('.touch-actions .pressed').forEach(button => button.classList.remove('pressed'));
  }
  $('controls').addEventListener('change', event => {
    releaseInput();
    touch = event.target.value === 'touch';
    document.body.classList.toggle('touch', touch);
    tutorial.rerender();
    $('controls-note').textContent = touch
      ? 'Made for touch. No keyboard needed. Tap once to mine or build.'
      : 'WASD to move, Space to jump. Mouse to look, click to mine, right click to build.';
  });
  function pause() {
    resumeAfterInventory = false;
    resumeAfterUtility = false;
    for (const id of ['friends-dialog', 'journal-dialog', 'sign-dialog', 'garage-dialog', 'factory-dialog', 'farm-dialog', 'blast-dialog', 'animals-dialog', 'stickers-dialog', 'lessons-dialog', 'backpack-dialog', 'craft-dialog', 'map-dialog', 'chest-dialog', 'waystone-dialog', 'trade-dialog']) if ($(id).open) $(id).close();
    fishing.cancel();
    sweepDrops();
    inventory.close();
    playing = false;
    tutorial.setPaused(true);
    audio.suspend();
    syncTimePicker();
    heldTool.reset();
    releaseInput();
    $('menu').hidden = false; $('hud').hidden = true;
    $('play').firstChild.textContent = 'Return to your world ';
    if (document.pointerLockElement) document.exitPointerLock();
    save();
  }
  function captureMouse() {
    if (!touch && canvas.requestPointerLock) {
      const request = canvas.requestPointerLock();
      request?.catch(error => { console.warn('Pointer lock unavailable', error); toast('Click and drag the world to look around.'); });
    }
  }
  $('play').addEventListener('click', async () => {
    if (libraryBusy) return;
    if (pendingLesson || !tutorial.progress.seen) tutorial.primeSpeech();
    if (previewing) {
      await changeWorld(async () => {
        const records = await library.list();
        let name = 'New world', suffix = 2;
        while (records.some(record => record.name === name)) name = `New world ${suffix++}`;
        const record = await library.create(name, world.serialize(player, builder));
        activeWorldId = record.id; activeWorldName = record.name; recoverySave = record.snapshot;
        previewing = false; dirty = false;
        $('world-name').textContent = activeWorldName;
        $('save-status').textContent = 'Saved on this device';
        $('play').firstChild.textContent = 'Return to your world ';
        $('menu-message').textContent = 'This world is now saved. Rename it whenever you like.';
      });
      if (previewing) return;
    }
    playing = true; started = true;
    resumeAudio();
    $('menu').hidden = true; $('hud').hidden = false;
    captureMouse();
    const lesson = pendingLesson; pendingLesson = null;
    if (lesson) tutorial.start([lesson]);
    else if (!tutorial.progress.seen) tutorial.start(FIRST_TIME, true);
    else tutorial.setPaused(false);
  });
  $('pause').addEventListener('click', pause);
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && playing && !touch) pause();
  });
  function selectSlot(slot) {
    builder.active = slot;
    selected = builder.slots[slot];
    document.querySelectorAll('.slot').forEach(button => button.classList.toggle('selected', Number(button.dataset.slot) === slot));
    $('active-block').textContent = BLOCKS[selected].name;
    inventory.select(selected);
    markDirty();
  }
  function renderHotbar() {
    $('hotbar').replaceChildren();
    const bp = world.playState.backpack;
    const showCounts = bp?.mode === 'adventure';
    builder.slots.forEach((id, slot) => {
      const button = document.createElement('button');
      button.className = `slot${slot === builder.active ? ' selected' : ''}`;
      button.dataset.slot = slot;
      button.dataset.block = id;
      button.setAttribute('aria-label', `Select ${BLOCKS[id].name}`);
      const count = showCounts ? getItemCount(bp, `b:${normalizeBlockItemId(id) ?? id}`) : null;
      const badge = showCounts ? `<span class="slot-count">${count}</span>` : '';
      button.innerHTML = `<kbd>${slot + 1}</kbd>${badge}<span class="block-icon" style="background:${BLOCKS[id].color}"></span><small>${BLOCKS[id].name}</small>`;
      button.addEventListener('click', () => selectSlot(slot));
      $('hotbar').append(button);
    });
    $('active-block').textContent = BLOCKS[selected].name;
  }
  const inventory = createInventory({
    blocks: BLOCKS,
    onSelect(id) {
      const existing = builder.slots.indexOf(id);
      if (existing >= 0) builder.active = existing;
      else builder.slots[builder.active] = id;
      selected = id;
      renderHotbar();
      inventory.select(id);
      markDirty();
      gameEvents.emit('block-choose');
    },
    onOpenChange(open) {
      if (open) {
        resumeAfterInventory = playing;
        playing = false;
        audio.suspend();
        releaseInput();
        if (document.pointerLockElement) document.exitPointerLock();
        save();
        gameEvents.emit('blocks-open');
      } else {
        playing = resumeAfterInventory;
        resumeAfterInventory = false;
        if (playing) { captureMouse(); resumeAudio(); }
      }
    },
  });
  renderHotbar();
  inventory.select(selected);
  $('inventory-toggle').addEventListener('click', () => { if (playing) inventory.open(); });
  function companionAction(result) {
    if (result.error) { $('friends-message').textContent = result.error; return; }
    world.playState.companions = creatures.snapshot();
    markDirty(); audio.play('friend'); renderFriends();
    $('friends-message').textContent = `${result.companion.name}: ${result.companion.mode === 'follow' ? 'following you' : 'staying here'}.`;
    save();
  }
  function renderFriends() {
    const records = creatures.snapshot(), nearby = creatures.getNearby(player);
    $('nearby-friend').textContent = nearby
      ? `${nearby.isCompanion ? 'Your companion' : 'Nearby creature'}: ${nearby.name} (${nearby.species})`
      : 'Walk within six blocks of a creature to offer a treat.';
    $('befriend').disabled = !nearby || nearby.isCompanion || records.length >= 3;
    $('friend-name').value = nearby && !nearby.isCompanion ? nearby.species : '';
    $('friend-list').replaceChildren(...records.map(record => {
      const card = document.createElement('li'), title = document.createElement('h3');
      title.textContent = `${record.name} - ${record.species}`;
      const detail = document.createElement('p');
      detail.textContent = `${record.mode === 'follow' ? 'Following' : 'Staying'} at ${Math.floor(record.x)} / ${Math.floor(record.y)} / ${Math.floor(record.z)}`;
      const rename = document.createElement('input');
      rename.value = record.name; rename.maxLength = 32;
      rename.setAttribute('aria-label', `Rename ${record.name}`);
      const buttons = document.createElement('div'), renameButton = document.createElement('button'), modeButton = document.createElement('button');
      renameButton.textContent = 'Save name';
      renameButton.addEventListener('click', () => companionAction(creatures.rename(record.id, rename.value)));
      modeButton.textContent = record.mode === 'follow' ? 'Stay here' : 'Follow me';
      modeButton.addEventListener('click', () => companionAction(creatures.setMode(record.id, record.mode === 'follow' ? 'stay' : 'follow')));
      buttons.append(renameButton, modeButton); card.append(title, detail, rename, buttons);
      return card;
    }));
    $('friends-count').textContent = `${records.length} / 3 companions`;
  }
  function openUtilityDialog(id, render, { allowPaused = false } = {}) {
    if (!playing && !allowPaused) return;
    resumeAfterUtility = true; playing = false;
    tutorial.setPaused(true);
    releaseInput(); audio.suspend();
    if (document.pointerLockElement) document.exitPointerLock();
    render();
    $(id).showModal(); save();
  }
  function openFriends() { openUtilityDialog('friends-dialog', () => { renderFriends(); $('friends-message').textContent = ''; }); }
  $('friends-toggle').addEventListener('click', openFriends);
  function petAction(result, message) {
    if (result.error) { $('animals-message').textContent = result.error; return; }
    snapshotAnimals(); markDirty(); audio.play('friend'); renderAnimals();
    $('animals-message').textContent = message(result.pet);
    save();
  }
  function renderAnimals() {
    const records = animals.snapshot(), nearby = animals.getNearby(player);
    $('nearby-animal').textContent = nearby
      ? `${nearby.isPet ? 'Your farm friend' : 'Nearby farm animal'}: ${nearby.name} (${nearby.species}) · ${nearby.trait}`
      : 'Walk within five blocks of a farm animal to offer a free treat.';
    $('feed-animal').disabled = !nearby || nearby.isPet || records.length >= PET_LIMIT;
    $('animal-name').value = nearby && !nearby.isPet ? nearby.species : '';
    $('animals-count').textContent = `${records.length} / ${PET_LIMIT} farm friends · creature companions are counted separately`;
    $('animal-list').replaceChildren(...records.map(record => {
      const card = document.createElement('li'), title = document.createElement('h3'), detail = document.createElement('p');
      const species = ANIMAL_SPECIES[record.species];
      title.textContent = `${record.name} - ${species.name}`;
      detail.textContent = `${record.id === ridingId ? 'Riding together' : record.mode === 'follow' ? 'Following' : 'Staying'} at ${Math.floor(record.x)} / ${Math.floor(record.y)} / ${Math.floor(record.z)}${species.rideable ? ' · stand beside it and tap Ride horse (E)' : ''}`;
      const rename = document.createElement('input');
      rename.value = record.name; rename.maxLength = 32;
      rename.setAttribute('aria-label', `Rename ${record.name}`);
      const buttons = document.createElement('div'), renameButton = document.createElement('button'), modeButton = document.createElement('button'), releaseButton = document.createElement('button');
      renameButton.textContent = 'Save name';
      renameButton.addEventListener('click', () => petAction(animals.rename(record.id, rename.value), pet => `Renamed to ${pet.name}.`));
      modeButton.textContent = record.mode === 'follow' ? 'Stay here' : 'Follow me';
      modeButton.addEventListener('click', () => petAction(animals.setMode(record.id, record.mode === 'follow' ? 'stay' : 'follow'), pet => `${pet.name}: ${pet.mode === 'follow' ? 'following you' : 'staying here'}.`));
      releaseButton.textContent = 'Let roam free';
      releaseButton.disabled = record.id === ridingId;
      releaseButton.addEventListener('click', () => {
        const result = animals.release(record.id);
        if (result.error) { $('animals-message').textContent = result.error; return; }
        snapshotAnimals(); markDirty(); renderAnimals(); save();
        $('animals-message').textContent = `${record.name} trots off happily. It may wander nearby as a wild animal again.`;
      });
      buttons.append(renameButton, modeButton, releaseButton); card.append(title, detail, rename, buttons);
      return card;
    }));
  }
  function openAnimals() { openUtilityDialog('animals-dialog', () => { renderAnimals(); $('animals-message').textContent = ''; }); }
  $('animals-toggle').addEventListener('click', openAnimals);
  function renderStickers() {
    const state = world.playState.quests;
    $('stickers-count').textContent = `${state.done.length} of ${QUESTS.length} stickers. Every goal is optional. Take your time!`;
    $('sticker-grid').replaceChildren(...QUESTS.map(quest => {
      const item = document.createElement('li'), art = document.createElement('div'), title = document.createElement('h3'), hint = document.createElement('p');
      const earned = state.done.includes(quest.id);
      item.className = earned ? 'earned' : '';
      art.className = 'sticker-art'; art.innerHTML = stickerSvg(quest, earned);
      title.textContent = quest.title;
      hint.textContent = quest.target && !earned ? `${quest.hint} (${questProgress(state, quest)}/${quest.target})` : quest.hint;
      item.append(art, title, hint);
      return item;
    }));
  }
  function openStickers() { openUtilityDialog('stickers-dialog', renderStickers); if ($('stickers-dialog').open) gameEvents.emit('stickers-open'); }
  $('stickers-dialog').addEventListener('close', () => gameEvents.emit('stickers-close'));
  $('stickers-toggle').addEventListener('click', openStickers);
  $('feed-form').addEventListener('submit', event => {
    event.preventDefault();
    const result = animals.befriend(player, $('animal-name').value);
    petAction(result, pet => `${pet.name} munched the treat and is now your friend!${ANIMAL_SPECIES[pet.species].rideable ? ' Stand beside it and tap Ride horse (E).' : ''}`);
    if (!result.error) gameEvents.emit('befriend-animal');
  });
  function collectProduce() {
    const result = animals.collectProduce(player);
    if (result.error) { toast(result.error); return; }
    const added = farming.addProduce(result.kind, result.amount);
    if (added.error) { toast(added.error); return; }
    heldTool.swing(); audio.play('friend'); snapshotAnimals(); markDirty();
    toast(`${result.name} shared ${result.amount} ${PRODUCE[result.kind].name}! See them at a Farm Stand.`);
    gameEvents.emit(`collect-${result.kind}`);
  }
  function mountHorse(horse) {
    const result = animals.mount(horse.id);
    if (result.error) { toast(result.error); return; }
    ridingId = horse.id; builder.flying = false;
    velocity = 0; grounded = false; releaseInput(); updateFlightUI(); snapshotAnimals(); markDirty();
    audio.play('friend');
    gameEvents.emit('ride');
    toast(touch ? `Riding ${horse.name}! Joystick up to gallop, left/right to turn. Hold STOP to halt. Tap Dismount to hop off.` : `Riding ${horse.name}! W/S to go, A/D to turn, Space to stop. E hops off.`);
  }
  function dismountHorse() {
    const horse = animals.get(ridingId);
    if (!horse) { ridingId = null; updateFlightUI(); return; }
    const exit = findDismount(world, horse, player, candidate => vehicles.playerCollides(candidate));
    if (!exit) { toast('There is no clear spot to hop off. Ride somewhere more open first.'); return; }
    animals.dismount();
    player = exit; ridingId = null; velocity = 0; grounded = false;
    releaseInput(); updateFlightUI(); snapshotAnimals(); markDirty();
    toast(`You hopped off ${horse.name}.`);
  }
  for (const name of ['friends', 'journal', 'sign', 'garage', 'factory', 'farm', 'blast', 'animals', 'stickers', 'backpack', 'craft', 'map', 'chest', 'waystone', 'trade']) {
    $(`${name}-close`).addEventListener('click', () => $(`${name}-dialog`).close());
    $(`${name}-dialog`).addEventListener('close', () => {
      if (document.querySelector('dialog[open]')) return;
      playing = resumeAfterUtility; resumeAfterUtility = false;
      if (playing) { tutorial.setPaused(false); captureMouse(); resumeAudio(); }
    });
  }
  let activeVillager = null;
  function renderTrade() {
    if (!activeVillager) return;
    const bp = world.playState.backpack;
    $('trade-title').textContent = activeVillager.name;
    $('trade-subtitle').textContent = `${activeVillager.title} of ${activeVillager.village} · Exchange collected materials and relics.`;
    $('trade-list').replaceChildren(...activeVillager.trades.map(trade => {
      const [giveKey, giveAmt] = trade.give, [getKey, getAmt] = trade.get;
      const have = getItemCount(bp, giveKey), ready = have >= giveAmt;
      const giveInfo = itemInfo(giveKey), getInfo = itemInfo(getKey);
      const card = document.createElement('div');
      card.className = `craft-card${ready ? ' craft-ready' : ''}`;
      card.innerHTML = `<div class="craft-head"><strong>${getInfo?.name || getKey} ×${getAmt}</strong><span class="craft-ing ${ready ? 'ok' : 'missing'}">Give ${giveInfo?.name || giveKey} ${have}/${giveAmt}</span></div>`;
      const btn = document.createElement('button');
      btn.type = 'button'; btn.textContent = 'Trade';
      btn.disabled = !ready;
      btn.addEventListener('click', () => {
        const res = tradeWithVillager(bp, activeVillager.role, trade.id);
        $('trade-message').textContent = res.error || `Traded for ${res.traded}!`;
        if (!res.error) { audio.play('friend'); syncBackpackUI(); markDirty(); save(); }
        renderTrade();
      });
      card.append(btn);
      return card;
    }));
  }
  let chestCell = null, waystoneCell = null;
  function renderChest() {
    if (!chestCell) return;
    const [cx, cy, cz] = chestCell;
    const stored = getChestItems(world.playState.chests, cx, cy, cz);
    const storedEntries = Object.entries(stored).sort((a, b) => b[1] - a[1]);
    $('chest-coords').textContent = `Chest at X ${cx}, Y ${cy}, Z ${cz} · Tap stored items to take, or backpack items to store.`;
    $('chest-empty').hidden = storedEntries.length > 0;
    $('chest-stored').replaceChildren(...storedEntries.map(([key, count]) => {
      const info = itemInfo(key);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'bp-slot';
      btn.innerHTML = `<span class="bp-swatch" style="background:${info?.color || '#888'}"></span><span class="bp-name">${info?.name || key}</span><span class="bp-count">×${count}</span>`;
      btn.addEventListener('click', () => {
        const res = withdrawFromChest(world.playState.chests, world.playState.backpack, cx, cy, cz, key, Math.min(count, 8));
        $('chest-message').textContent = res.error || `Took ${info?.name || key} ×${res.taken}.`;
        if (!res.error) { audio.play('pickup'); syncBackpackUI(); markDirty(); save(); }
        renderChest();
      });
      return btn;
    }));
    const bpEntries = Object.entries(world.playState.backpack.items).sort((a, b) => b[1] - a[1]);
    $('chest-backpack').replaceChildren(...bpEntries.map(([key, count]) => {
      const info = itemInfo(key);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'bp-slot';
      btn.innerHTML = `<span class="bp-swatch" style="background:${info?.color || '#888'}"></span><span class="bp-name">${info?.name || key}</span><span class="bp-count">×${count}</span>`;
      btn.addEventListener('click', () => {
        const res = depositToChest(world.playState.chests, world.playState.backpack, cx, cy, cz, key, Math.min(count, 8));
        $('chest-message').textContent = res.error || `Stored ${info?.name || key} ×${res.stored}.`;
        if (!res.error) { audio.play('build', 'wood'); syncBackpackUI(); markDirty(); save(); }
        renderChest();
      });
      return btn;
    }));
  }
  function renderWaystones() {
    pruneMissingWaystones(world.playState.waystones, world);
    const list = world.playState.waystones;
    const current = waystoneCell && list.find(w => w.cell[0] === waystoneCell[0] && w.cell[1] === waystoneCell[1] && w.cell[2] === waystoneCell[2]);
    $('waystone-coords').textContent = waystoneCell
      ? `Waystone at X ${waystoneCell[0]}, Y ${waystoneCell[1]}, Z ${waystoneCell[2]}${current ? ` · Named “${current.name}”` : ' · Not yet named'}`
      : 'Manage your Waystones.';
    $('waystone-name').value = current ? current.name : '';
    $('waystone-empty').hidden = list.length > 0;
    $('waystone-list').replaceChildren(...list.map(stone => {
      const li = document.createElement('li');
      const isHere = waystoneCell && stone.cell.every((v, i) => v === waystoneCell[i]);
      const span = document.createElement('span');
      const dist = Math.round(Math.hypot(stone.cell[0] - player.x, stone.cell[2] - player.z));
      span.textContent = `${stone.name} (${stone.cell.join(' / ')} · ${dist}m)`;
      const btn = document.createElement('button');
      btn.type = 'button'; btn.textContent = isHere ? 'Here' : 'Travel';
      btn.disabled = Boolean(isHere);
      btn.addEventListener('click', () => {
        $('waystone-dialog').close();
        teleportTo(stone.cell, `Traveled to ${stone.name}!`);
      });
      li.append(span, btn);
      return li;
    }));
  }
  function teleportTo(cell, message) {
    if (drivingId) { toast('Hop out of the vehicle first, then try again.'); return false; }
    if (ridingId) { toast('Hop off your horse first, then try again.'); return false; }
    fishing.cancel();
    particles.burst([Math.floor(player.x), Math.floor(player.y), Math.floor(player.z)], '#ffd56b', 14);
    const arrival = findWaystoneArrival(world, cell, collides);
    player.x = arrival.x; player.y = arrival.y; player.z = arrival.z;
    velocity = 0; grounded = false; flightY = player.y;
    streamTerrain(true); resetCreatures(); markDirty(); save();
    particles.burst([Math.floor(player.x), Math.floor(player.y), Math.floor(player.z)], '#ffd56b', 14);
    audio.play('craft');
    toast(message);
    return true;
  }
  $('home-toggle').addEventListener('click', () => {
    if (!playing) return;
    const home = homeCell(world, naturalSpawn(world));
    teleportTo(home.cell, home.isBed ? 'Welcome home! Your bed is right here.' : 'Welcome home to the starting meadow! Sleep in a bed to make it your new home.');
  });
  $('waystone-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!waystoneCell) return;
    const res = registerWaystone(world.playState.waystones, world, ...waystoneCell, $('waystone-name').value);
    $('waystone-message').textContent = res.error || `Waystone “${res.waystone.name}” is ready for fast travel!`;
    if (!res.error) { audio.play('friend'); markDirty(); save(); renderWaystones(); }
  });
  let mapScale = 2;
  function renderMap() {
    const biome = world.endless ? terrainColumn(world.seed, Math.floor(player.x), Math.floor(player.z), world.terrain).biome : 'Original island';
    $('map-coords').textContent = `Position: X ${Math.floor(player.x)}, Y ${Math.floor(player.y)}, Z ${Math.floor(player.z)} · ${biome}`;
    const { landmarks } = renderExplorerMap($('explorer-map'), world, player, mapScale);
    $('map-zoom').querySelectorAll('button').forEach(btn => btn.setAttribute('aria-pressed', String(Number(btn.dataset.zoom) === mapScale)));
    $('map-landmarks').replaceChildren(...landmarks.map(site => {
      const li = document.createElement('li');
      li.innerHTML = `<span>${site.discovered ? '✓ ' : ''}${site.name} (${site.biome})</span><span>${site.dist}m · X ${site.x}, Z ${site.z}</span>`;
      return li;
    }));
  }
  $('map-zoom').querySelectorAll('button').forEach(btn => btn.addEventListener('click', () => {
    mapScale = Number(btn.dataset.zoom);
    renderMap();
  }));
  function openMap() { openUtilityDialog('map-dialog', renderMap); }
  $('map-toggle').addEventListener('click', openMap);
  function collectDropIds(blockIds, silent = false) {
    if (!blockIds.length) return;
    const summary = [];
    for (const id of blockIds) {
      const awarded = collectMinedBlock(world.playState.backpack, id);
      summary.push(...awarded);
    }
    if (summary.length) {
      syncBackpackUI(); markDirty();
      if (!silent) {
        audio.play('pickup');
        const notable = summary.filter(item => item.key.startsWith('i:') || item.count > 1);
        if (notable.length) toast(`Collected ${notable.map(i => `${i.name} ×${i.count}`).join(' + ')}`);
      }
    }
  }
  function sweepDrops() {
    collectDropIds(drops.collectAll(), true);
  }
  let craftCategory = 'All';
  const searchedCrates = new Set();
  function syncBackpackUI() {
    const bp = world.playState.backpack;
    $('backpack-toggle').textContent = `Backpack (${totalBackpackCount(bp)})`;
    $('mode-badge').textContent = bp.mode === 'adventure' ? 'ADVENTURE' : 'CREATIVE';
    heldTool.setTier(bp.pickaxe);
    renderHotbar();
  }
  function renderBackpack() {
    const bp = world.playState.backpack;
    const entries = Object.entries(bp.items).sort((a, b) => b[1] - a[1]);
    $('backpack-summary').textContent = `${totalBackpackCount(bp)} items across ${entries.length} slots. Tap any block to equip it to your active quick slot.`;
    $('play-mode').value = bp.mode;
    const tier = PICKAXE_TIERS[bp.pickaxe] || PICKAXE_TIERS.wood;
    const pills = [
      `${tier.name} (reach ${tier.reach}, ${tier.oreYield}× ores)`,
      bp.compass ? "Explorer's Compass: active" : 'Compass: craftable',
      bp.lanternCharm ? 'Lantern Charm: glowing' : 'Lantern Charm: craftable',
      bp.fishingRod ? 'Fishing Rod: ready' : 'Fishing Rod: craftable',
      `Butterflies: ${BUTTERFLY_ITEM_KEYS.filter(item => getItemCount(bp, item) > 0).length}/${BUTTERFLY_ITEM_KEYS.length} colors`,
    ];
    $('backpack-gear').replaceChildren(...pills.map(text => {
      const span = document.createElement('span');
      span.className = 'gear-pill'; span.textContent = text; return span;
    }));
    $('backpack-empty').hidden = entries.length > 0;
    $('backpack-grid').replaceChildren(...entries.map(([key, count]) => {
      const info = itemInfo(key);
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'bp-slot';
      btn.innerHTML = `<span class="bp-swatch" style="background:${info?.color || '#888'}"></span><span class="bp-name">${info?.name || key}</span><span class="bp-count">×${count}</span>`;
      btn.addEventListener('click', () => {
        if (info?.blockId) {
          const existing = builder.slots.indexOf(info.blockId);
          if (existing >= 0) builder.active = existing;
          else builder.slots[builder.active] = info.blockId;
          selected = info.blockId;
          renderHotbar(); inventory.select(selected); markDirty();
          $('backpack-message').textContent = `Equipped ${info.name} to slot ${builder.active + 1}.`;
        } else {
          $('backpack-message').textContent = info?.category === 'Critter'
            ? `${info.name} — part of your butterfly collection! Can you catch all six colors?`
            : `${info?.name || key} (${info?.category || 'Material'}) — use it at the Crafting Bench!`;
        }
      });
      return btn;
    }));
  }
  function recipeIcon(recipe) {
    if (recipe.gear?.pickaxe) return PICKAXE_TIERS[recipe.gear.pickaxe]?.color || '#d6ea9e';
    if (recipe.gear) return '#f3d38a';
    return itemInfo(recipe.output[0])?.color || '#d6ea9e';
  }
  function renderCraft() {
    const bp = world.playState.backpack;
    const readyCount = craftableRecipes(bp).length;
    const tabs = [['now', `✨ Can make now (${readyCount})`], ['All', 'All'], ['Basics', 'Basics'], ['Smelting', 'Smelting'], ['Tools & Gear', 'Tools & Gear'], ['Building & Kits', 'Building & Kits']];
    $('craft-tabs').replaceChildren(...tabs.map(([key, label]) => {
      const btn = document.createElement('button');
      btn.type = 'button'; btn.textContent = label;
      btn.setAttribute('aria-pressed', String(key === craftCategory));
      btn.addEventListener('click', () => { craftCategory = key; renderCraft(); });
      return btn;
    }));
    $('craft-summary').textContent = readyCount
      ? `You can make ${readyCount} thing${readyCount === 1 ? '' : 's'} right now! Tap a green Craft button.`
      : 'Nothing is ready yet. Gather the materials shown in orange (the hints tell you where), then come back!';
    let visible = craftCategory === 'now' ? RECIPES.filter(r => canCraft(bp, r.id, 1)) : RECIPES.filter(r => craftCategory === 'All' || r.category === craftCategory);
    visible = [...visible].sort((a, b) => Number(canCraft(bp, b.id, 1)) - Number(canCraft(bp, a.id, 1)));
    if (!visible.length) {
      const empty = document.createElement('div');
      empty.className = 'craft-card';
      empty.innerHTML = '<p class="craft-desc">Nothing to craft here yet. Look at the <b>All</b> tab to see what each recipe needs.</p>';
      const all = document.createElement('button');
      all.type = 'button'; all.textContent = 'Show all recipes';
      all.addEventListener('click', () => { craftCategory = 'All'; renderCraft(); });
      empty.append(all);
      $('craft-list').replaceChildren(empty);
      return;
    }
    $('craft-list').replaceChildren(...visible.map(recipe => {
      const ready = canCraft(bp, recipe.id, 1);
      const owned = isGearOwned(bp, recipe);
      const card = document.createElement('div');
      card.className = `craft-card${ready ? ' craft-ready' : ''}`;
      const outLabel = recipe.gear ? 'Upgrade' : `×${recipe.output[1]}`;
      card.innerHTML = `<div class="craft-head"><span class="craft-icon" style="background:${recipeIcon(recipe)}"></span><strong>${recipe.name}</strong><span>${owned ? '✓ Owned' : outLabel}</span></div><p class="craft-desc">${recipe.description}</p>`;
      const ingRow = document.createElement('div');
      ingRow.className = 'craft-ingredients';
      for (const [key, need] of recipe.inputs) {
        const have = getItemCount(bp, key), info = itemInfo(key);
        const pill = document.createElement('span');
        pill.className = `craft-ing ${have >= need ? 'ok' : 'missing'}`;
        pill.innerHTML = `<i class="bp-swatch mini" style="background:${info?.color || '#888'}"></i>${info?.name || key} ${have}/${need}`;
        ingRow.append(pill);
      }
      card.append(ingRow);
      if (!ready && !owned) {
        for (const miss of missingIngredients(bp, recipe, 1)) {
          const hint = document.createElement('p');
          hint.className = 'craft-hint';
          hint.textContent = `Need ${miss.short} more ${itemInfo(miss.key)?.name || miss.key}${miss.hint ? ` — ${miss.hint}` : ''}`;
          card.append(hint);
        }
      }
      const actions = document.createElement('div');
      actions.className = 'craft-actions';
      const craftOne = document.createElement('button');
      craftOne.type = 'button';
      craftOne.textContent = owned ? '✓ Equipped' : ready ? 'Craft!' : 'Need more';
      craftOne.disabled = !ready;
      const celebrate = res => {
        $('craft-message').textContent = res.error || `🎉 You made ${res.crafted}${res.count > 1 ? ` ×${res.count}` : ''}! It is in your Backpack.`;
        if (!res.error) {
          audio.play('craft'); syncBackpackUI(); markDirty(); save();
          particles.burst([Math.floor(player.x), Math.floor(player.y + 1), Math.floor(player.z)], recipeIcon(recipe), 14);
          gameEvents.emit('craft');
        }
        renderCraft();
      };
      craftOne.addEventListener('click', () => celebrate(craftRecipe(bp, recipe.id, 1)));
      actions.append(craftOne);
      if (!recipe.gear) {
        const craftFive = document.createElement('button');
        craftFive.type = 'button'; craftFive.textContent = 'Craft ×5';
        craftFive.disabled = !canCraft(bp, recipe.id, 5);
        craftFive.addEventListener('click', () => celebrate(craftRecipe(bp, recipe.id, 5)));
        actions.append(craftFive);
      }
      card.append(actions);
      return card;
    }));
  }
  function openBackpack(options) { openUtilityDialog('backpack-dialog', () => { renderBackpack(); $('backpack-message').textContent = ''; }, options); }
  function openCraft(options) {
    openUtilityDialog('craft-dialog', () => {
      const bp = world.playState.backpack;
      const granted = grantStarterKit(bp);
      if (granted.length) { syncBackpackUI(); markDirty(); }
      craftCategory = craftableRecipes(bp).length ? 'now' : 'All';
      renderCraft();
      $('craft-message').textContent = granted.length
        ? `🎁 A starter bundle was added to your Backpack: ${granted.map(g => `${g.name} ×${g.count}`).join(', ')}.` : '';
    }, options);
  }
  $('backpack-toggle').addEventListener('click', () => openBackpack());
  $('craft-toggle').addEventListener('click', () => openCraft());
  $('backpack-to-craft').addEventListener('click', () => {
    $('backpack-dialog').close();
    openCraft({ allowPaused: true });
  });
  $('craft-to-backpack').addEventListener('click', () => {
    $('craft-dialog').close();
    openBackpack({ allowPaused: true });
  });
  $('play-mode').addEventListener('change', event => {
    world.playState.backpack.mode = event.target.value === 'adventure' ? 'adventure' : 'creative';
    syncBackpackUI(); markDirty(); save();
    $('backpack-message').textContent = world.playState.backpack.mode === 'adventure'
      ? 'Adventure mode: placing blocks uses items from your backpack.'
      : 'Creative mode: unlimited building while still collecting everything you mine.';
  });
  syncBackpackUI();
  function openJournal() {
    openUtilityDialog('journal-dialog', () => {
      const discoveries = world.playState.discoveries;
      $('discovery-count').textContent = `${discoveries.length} landmark${discoveries.length === 1 ? '' : 's'} discovered`;
      const next = (world.terrain >= 5 && nearbyOutposts(world.seed, player.x, player.z).find(site => !discoveries.includes(site.id)))
        || (world.terrain >= 3 && nearbyVillages(world.seed, player.x, player.z, world.terrain).find(site => !discoveries.includes(site.id)))
        || (world.terrain >= 2 && nearbyRuins(world.seed, player.x, player.z).find(site => !discoveries.includes(site.id)));
      $('journal-hint').textContent = world.terrain < 2
        ? 'This world keeps its original terrain. Choose Randomize world in the menu to find ruins.'
        : next ? `Exploration hint: ${next.name} near X ${next.x}, Z ${next.z}. Approach the structure to discover it.`
          : 'You found all the nearby landmarks. Explore farther for more.';
      $('journal-list').replaceChildren(...discoveries.slice(-50).reverse().map(id => {
        const [rx, rz] = id.replace(/^[vo]:/, '').split(',').map(Number);
        const site = id.startsWith('o:') ? outpostSite(world.seed, rx, rz) : id.startsWith('v:') ? villageSite(world.seed, rx, rz, world.terrain) : ruinSite(world.seed, rx, rz);
        const item = document.createElement('li');
        item.textContent = `${site.name} - ${site.biome} - ${site.x} / ${site.y} / ${site.z}`;
        return item;
      }));
    });
  }
  $('journal-toggle').addEventListener('click', openJournal);
  $('befriend-form').addEventListener('submit', event => {
    event.preventDefault();
    const result = creatures.befriend(player, $('friend-name').value);
    companionAction(result);
    if (!result.error) gameEvents.emit('befriend-creature');
  });
  let signCell = null;
  $('sign-form').addEventListener('submit', event => {
    event.preventDefault();
    if (!signCell) return;
    const result = history.run(() => world.setSignText(...signCell, $('sign-text').value));
    if (result?.error) { $('sign-message').textContent = result.error; return; }
    if (result?.cells) rebuildCells(result.cells);
    if ($('sign-text').value.trim()) gameEvents.emit('sign');
    $('sign-dialog').close();
  });
  function snapshotVehicles() {
    world.playState.vehicles = vehicles.snapshot();
    world.playState.drivingId = drivingId;
  }
  function exitRover() {
    const car = vehicles.get(drivingId);
    if (!car) return;
    const boat = VEHICLE_TYPES[car.type].boat;
    // Boats prefer a dry bank within reach; only without one do you hop into the water.
    const boatExit = boat && findBoatExit(world, car, player, vehicles.playerCollides);
    const exit = boat ? boatExit?.exit : findVehicleExit(world, car, player, vehicles.playerCollides);
    if (!exit) { toast('There is no clear exit. Drive away from the obstruction first.'); return; }
    player = exit; drivingId = null; velocity = 0; grounded = false;
    releaseInput(); updateFlightUI(); snapshotVehicles(); markDirty();
    gameEvents.emit('vehicle-exit');
    toast(boat ? (boatExit.dry ? 'You stepped onto the shore.' : 'Splash! You are swimming. Hold ↑ or Space to float up.') : 'Out of the rover. Walk or fly normally.');
  }
  function renderGarage() {
    const records = vehicles.snapshot();
    $('garage-count').textContent = `${records.length} / 4 vehicles in this world`;
    $('garage-list').replaceChildren(...records.map((record, index) => {
      const card = document.createElement('li'), label = document.createElement('p');
      const spec = VEHICLE_TYPES[record.type];
      label.textContent = `${spec.name} ${index + 1} · ${spec.speed} blocks/s · ${(spec.halfWidth * 2).toFixed(2)} × ${(spec.halfLength * 2).toFixed(2)} footprint · ${Math.floor(record.x)} / ${Math.floor(record.y)} / ${Math.floor(record.z)}`;
      const remove = document.createElement('button');
      remove.textContent = 'Remove parked rover';
      remove.disabled = record.id === drivingId || Math.hypot(record.x - player.x, record.y - player.y, record.z - player.z) > 5;
      remove.addEventListener('click', () => {
        const result = vehicles.remove(record.id);
        if (result.error) { $('garage-message').textContent = result.error; return; }
        snapshotVehicles(); markDirty(); renderGarage(); save();
      });
      card.append(label, remove); return card;
    }));
    $('garage-message').textContent = 'W/S or joystick up/down drives; A/D or joystick left/right steers. Hold Space/BRAKE; E or context button enters/exits. Half-block curbs are climbable; full-block walls are not. Wide roads suit trucks; buggy is narrow and quick. No fuel, damage or passengers. Stand within five blocks to remove a parked vehicle. Fleet actions do not use block Undo.';
  }
  $('garage-toggle').addEventListener('click', () => openUtilityDialog('garage-dialog', renderGarage));
  let factoryCell = null;
  function renderFactory() {
    const machine = factoryCell && factories.inspect(...factoryCell);
    $('factory-title').textContent = machine ? BLOCKS[machine.id].name : 'Your creative factories';
    $('factory-status').textContent = machine ? machine.status : 'Aim at a machine and tap Inspect machine (or E) to see power, cargo and storage.';
    $('factory-settings').hidden = machine?.kind !== 'extractor';
    if (machine?.kind === 'extractor') {
      $('factory-resource').replaceChildren(...FACTORY_RECIPES.map(([id]) => {
        const option = document.createElement('option');
        option.value = id; option.textContent = BLOCKS[id].name; return option;
      }));
      $('factory-resource').value = String(machine.resource);
    }
    const [dx, dz] = machine ? machineDirection(machine.id) : [0, 0];
    const directions = vector => vector[0] < 0 ? 'west (-X)' : vector[0] > 0 ? 'east (+X)' : vector[1] < 0 ? 'north (-Z)' : 'south (+Z)';
    $('factory-detail').textContent = !machine ? 'Production pauses in menus and while the game is closed. Building remains unlimited. Corners receive at their side port; splitters alternate front/right output, skipping blocked bins.'
      : machine.kind === 'generator' ? 'Free creative power. No fuel, cables, explosions or damage.'
        : machine.kind === 'storage' ? 'Collect the contents to keep a per-world production tally.'
          : `Input ${machinePorts(machine.id).inputs.map(directions).join(' / ')}; output ${machinePorts(machine.id).outputs.map(directions).join(' / ')}. ${machine.kind === 'splitter' ? 'Alternates outputs fairly; skips blocked destinations.' : ''} Cargo: ${machine.cargo ? BLOCKS[machine.cargo.id].name : 'none'}.`;
    $('factory-recipes').textContent = `Processor recipes: ${FACTORY_RECIPES.map(([a, b]) => `${BLOCKS[a].name} → ${BLOCKS[b].name}`).join(' / ')}.`;
    $('factory-stock').textContent = machine?.stock.length ? machine.stock.map(([id, count]) => `${BLOCKS[id].name}: ${count}`).join(' / ') : '';
    $('factory-collect').hidden = machine?.kind !== 'storage';
    $('factory-collect').disabled = !machine?.stock.length;
    const collected = factories.collection();
    $('factory-collection').textContent = `Collected in this world: ${collected.length ? collected.map(([id, count]) => `${BLOCKS[id].name} ${count}`).join(' / ') : 'nothing yet'}.`;
  }
  $('factory-toggle').addEventListener('click', () => { factoryCell = null; openUtilityDialog('factory-dialog', renderFactory); gameEvents.emit('factories-open'); });
  let farmCell = null;
  let blastCell = null, blastPreviewCells = null;
  $('blast-dialog').addEventListener('close', () => { blastEffect.hidePreview(); blastCell = blastPreviewCells = null; });
  $('blast-confirm').addEventListener('change', () => { $('blast-activate').disabled = !$('blast-confirm').checked || !blastPreviewCells; });
  $('blast-activate').addEventListener('click', () => {
    if (!$('blast-dialog').open || !$('blast-confirm').checked || !blastCell || !blastPreviewCells) return;
    const plan = planBlast(world, blastCell);
    if (plan.error || JSON.stringify(plan.cells) !== JSON.stringify(blastPreviewCells)) {
      $('blast-message').textContent = plan.error || 'The area has changed. Cancel and preview the blast again.';
      $('blast-activate').disabled = true; return;
    }
    const result = history.run(() => activateBlast(world, blastCell));
    if (result.error) { $('blast-message').textContent = result.error; return; }
    rebuildCells(result.cells);
    blastEffect.trigger(blastCell); blastSoundPending = true;
    $('blast-dialog').close(); save();
    toast(`Small terrain blast removed ${result.cells.length} cells. One Undo restores blocks and signs, not crop growth or factory cargo.`);
  });
  function renderFarm() {
    const crop = farmCell && farming.inspect(...farmCell);
    $('farm-status').textContent = crop ? `${BLOCKS[world.get(...farmCell)].name}: ${CROP_STAGES[cropStage(crop)]} (stage ${cropStage(crop) + 1}/3, ${Math.floor(crop.growth / CROPS[crop.kind].seconds * 100)}% grown) · ${crop.watered ? 'watered' : 'needs water'}.`
      : farmStand ? 'Farm Stand: everything this world has grown and gathered.' : 'Aim at a planted crop and tap Tend crop (or E).';
    $('farm-water').hidden = $('farm-harvest').hidden = !crop;
    $('farm-produce').textContent = `Saved farm produce: ${world.playState.farming.produce.map(([kind, count]) => `${PRODUCE[kind].name} ${count}`).join(' / ') || 'none yet'}.`;
    $('farm-can').textContent = `Watering Can: water all crops within ${WATER_RADIUS} blocks${crop ? ' of this one' : ' of you'}`;
    $('farm-water').disabled = !crop || crop.watered;
    $('farm-harvest').disabled = !crop || crop.growth < CROPS[crop.kind].seconds;
    $('farm-collection').textContent = `Saved harvests: ${world.playState.farming.collected.map(([kind, count]) => `${CROPS[kind].harvest} ${count}`).join(' / ') || 'none yet'}.`;
  }
  let farmStand = false;
  $('farm-toggle').addEventListener('click', () => { farmCell = null; farmStand = false; openUtilityDialog('farm-dialog', () => { renderFarm(); $('farm-message').textContent = ''; }); });
  $('farm-can').addEventListener('click', () => {
    const result = farmCell ? farming.waterArea(...farmCell) : farming.waterArea(player.x, player.y, player.z);
    $('farm-message').textContent = result.error || result.message;
    if (!result.error) { farming.refresh(); markDirty(); save(); gameEvents.emit('watering-can'); gameEvents.emit('water'); }
    renderFarm();
  });
  for (const action of ['water', 'harvest']) $(`farm-${action}`).addEventListener('click', () => {
    if (!farmCell) return;
    const cropBefore = farming.inspect(...farmCell);
    const result = farming[action](...farmCell);
    $('farm-message').textContent = result.error || result.message;
    if (!result.error) {
      if (action === 'harvest' && cropBefore) { awardHarvestLoot(world.playState.backpack, cropBefore.kind); syncBackpackUI(); audio.play('pickup'); }
      farming.refresh(); markDirty(); save(); gameEvents.emit(action === 'harvest' ? 'harvest' : 'water');
    }
    renderFarm();
  });
  $('factory-resource').addEventListener('change', event => {
    const result = factories.setResource(...factoryCell, Number(event.target.value));
    if (result.error) { $('factory-message').textContent = result.error; return; }
    world.playState.factories = factories.snapshot(); markDirty(); renderFactory(); save();
  });
  $('factory-collect').addEventListener('click', () => {
    const result = factories.collect(...factoryCell);
    if (result.error) { $('factory-message').textContent = result.error; return; }
    world.playState.factories = factories.snapshot(); markDirty(); renderFactory(); save();
    $('factory-message').textContent = `Collected ${result.collected} resources. Creative building is still unlimited.`;
    if (result.collected) gameEvents.emit('factory-collect');
  });
  function updateFlightUI() {
    $('flight-toggle').setAttribute('aria-pressed', String(builder.flying));
    $('flight-toggle').textContent = builder.flying ? 'Fly: on' : 'Fly: off';
    $('flight-toggle').disabled = Boolean(drivingId || ridingId);
    $('jump').setAttribute('aria-label', drivingId ? 'Hold to brake' : ridingId ? 'Hold to stop the horse' : builder.flying ? 'Rise one block' : 'Jump');
    $('jump').querySelector('small').textContent = drivingId ? 'BRAKE' : ridingId ? 'STOP' : builder.flying ? 'UP' : 'JUMP';
    $('descend').hidden = !builder.flying;
  }
  function toggleFlight() {
    if (!playing) return;
    if (drivingId) { toast('Exit the rover before turning flight on.'); return; }
    if (ridingId) { toast('Horses stay on the ground. Hop off before flying.'); return; }
    builder.flying = !builder.flying;
    velocity = 0; grounded = false; jumpQueued = false;
    flightY = player.y;
    markDirty();
    updateFlightUI();
    audio.play('fly');
    if (builder.flying) gameEvents.emit('fly');
    toast(builder.flying ? (touch ? 'Flight on. Tap ↑ / ↓, or hold keyboard arrows, to change height.' : 'Flight on. Hold ↑ / ↓ to change height. WASD to move.') : 'Flight off. Gravity is back.');
  }
  function changeHeight(direction) {
    if (!playing || !builder.flying) return;
    flightY = THREE.MathUtils.clamp(flightY + direction, 1, (world.height ?? HEIGHT) + 3);
    gameEvents.emit(direction > 0 ? 'fly-up' : 'fly-down');
  }
  function jumpOrRise() {
    if (drivingId || ridingId) return;
    if (builder.flying) changeHeight(1);
    else jumpQueued = true;
  }
  updateFlightUI(); updateStickerButton();
  $('flight-toggle').addEventListener('click', toggleFlight);
  $('view-toggle').addEventListener('click', toggleView);
  $('photo-toggle').addEventListener('click', takePhoto);
  $('outfit-toggle').addEventListener('click', nextOutfit);
  $('use-door').addEventListener('click', useDoor);
  $('undo').addEventListener('click', () => restoreEdit());
  $('redo').addEventListener('click', () => restoreEdit(true));
  updateHistoryUI();
  addEventListener('keydown', event => {
    if (inventory.isOpen()) return;
    if (event.code === 'Escape' && playing) { pause(); return; }
    if (event.code === 'F2') { event.preventDefault(); if (!event.repeat) takePhoto(); return; }
    if (!playing) return;
    if (event.code === 'KeyG') { event.preventDefault(); if (!event.repeat) $('blueprint-toggle').click(); return; }
    if (blueprintActive && ['KeyC', 'KeyR', 'KeyV', 'KeyX'].includes(event.code)) {
      event.preventDefault();
      if (!event.repeat) $({ KeyC: 'blueprint-copy', KeyR: 'blueprint-rotate', KeyV: 'blueprint-paste', KeyX: 'blueprint-corner' }[event.code]).click();
      return;
    }
    if ((event.ctrlKey || event.metaKey) && ['KeyZ', 'KeyY'].includes(event.code)) {
      event.preventDefault();
      if (!event.repeat) restoreEdit(event.code === 'KeyY' || event.shiftKey);
      return;
    }
    if (['KeyB', 'KeyF', 'KeyE', 'KeyP', 'KeyJ', 'KeyH', 'KeyQ', 'KeyI', 'KeyC', 'KeyM', 'KeyV'].includes(event.code)) {
      event.preventDefault();
      if (!event.repeat) {
        if (event.code === 'KeyB') inventory.open();
        if (event.code === 'KeyF') toggleFlight();
        if (event.code === 'KeyE') useDoor();
        if (event.code === 'KeyP') openFriends();
        if (event.code === 'KeyJ') openJournal();
        if (event.code === 'KeyH') openAnimals();
        if (event.code === 'KeyQ') openStickers();
        if (event.code === 'KeyI') openBackpack();
        if (event.code === 'KeyC') openCraft();
        if (event.code === 'KeyM') openMap();
        if (event.code === 'KeyV') toggleView();
      }
      return;
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    keys.add(event.code);
    if (event.code === 'Space' && !event.repeat) jumpOrRise();
    if (builder.flying && ['ShiftLeft', 'ShiftRight'].includes(event.code) && !event.repeat) changeHeight(-1);
    if (builder.flying && ['ArrowUp', 'ArrowDown'].includes(event.code) && !event.repeat) gameEvents.emit(event.code === 'ArrowUp' ? 'fly-up' : 'fly-down');
    if (/^Digit[1-8]$/.test(event.code)) selectSlot(Number(event.code.slice(-1)) - 1);
  });
  addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => { if (playing || inventory.isOpen()) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (playing || inventory.isOpen())) pause(); });
  let lookTravel = 0;
  function look(dx, dy) {
    lookTravel += Math.hypot(dx, dy);
    if (lookTravel > 120) { lookTravel = 0; gameEvents.emit('look'); }
    player.yaw = (player.yaw - dx * 0.003 * sensitivity) % (Math.PI * 2);
    player.pitch = THREE.MathUtils.clamp(player.pitch - dy * 0.003 * sensitivity, -1.5, 1.5);
    markDirty();
  }
  document.addEventListener('mousemove', event => {
    if (playing && document.pointerLockElement === canvas) look(event.movementX, event.movementY);
  });
  let drag = null;
  function bindLook(element) {
    element.addEventListener('pointerdown', event => {
      if (!playing || document.pointerLockElement || event.button !== 0 || drag) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, distance: 0 };
      element.setPointerCapture(event.pointerId);
    });
    element.addEventListener('pointermove', event => {
      if (!playing || !drag || drag.id !== event.pointerId) return;
      drag.distance += Math.hypot(event.clientX - drag.x, event.clientY - drag.y);
      look(event.clientX - drag.x, event.clientY - drag.y);
      drag.x = event.clientX; drag.y = event.clientY;
    });
    element.addEventListener('pointerup', event => {
      if (element === canvas && !touch && drag?.id === event.pointerId && drag.distance < 5) interact(false);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, event => {
      if (drag?.id === event.pointerId) drag = null;
    });
  }
  bindLook(canvas); bindLook($('look-zone'));
  let joystickPointer = null;
  function moveStick(event) {
    const rect = $('joystick').getBoundingClientRect();
    let x = event.clientX - rect.left - rect.width / 2;
    let y = event.clientY - rect.top - rect.height / 2;
    const radius = rect.width * 0.33;
    const length = Math.hypot(x, y);
    if (length > radius) { x *= radius / length; y *= radius / length; }
    joystick.x = x / radius; joystick.y = -y / radius;
    $('stick').style.transform = `translate(${x}px,${y}px)`;
  }
  $('joystick').addEventListener('pointerdown', event => {
    if (!playing || event.button !== 0 || joystickPointer !== null) return;
    joystickPointer = event.pointerId;
    $('joystick').setPointerCapture(event.pointerId); moveStick(event);
  });
  for (const [button, action] of [
    [$('jump'), jumpOrRise],
    [$('descend'), () => changeHeight(-1)],
    [$('mine'), () => interact(false)],
    [$('place'), () => interact(true)],
  ]) {
    button.addEventListener('pointerdown', event => {
      if (!playing || event.button !== 0 || actionPointers.has(button)) return;
      event.preventDefault();
      actionPointers.set(button, event.pointerId);
      button.setPointerCapture(event.pointerId);
      button.classList.add('pressed');
      action();
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) button.addEventListener(type, event => {
      if (event.pointerId !== actionPointers.get(button)) return;
      actionPointers.delete(button);
      button.classList.remove('pressed');
    });
  }
  $('joystick').addEventListener('pointermove', event => { if (event.pointerId === joystickPointer) moveStick(event); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('joystick').addEventListener(type, event => {
    if (event.pointerId !== joystickPointer) return;
    joystickPointer = null; joystick.x = joystick.y = 0; $('stick').style.transform = '';
  });
  function findTarget() {
    const direction = new THREE.Vector3(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
    const reach = PICKAXE_TIERS[world.playState.backpack?.pickaxe]?.reach ?? 6;
    return raycast(world, [player.x, player.y + 1.58, player.z], direction.toArray(), reach);
  }
  function interact(build) {
    if (!playing) return;
    if (blueprintActive) { selectBlueprintCorner(); return; }
    if (drivingId) { toast('Exit the rover to build or mine.'); return; }
    if (ridingId) { toast('Hop off your horse to build or mine.'); return; }
    heldTool.swing();
    const hit = findTarget();
    if (!hit) { toast('Aim at a nearby block first.'); return; }
    if (build) {
      const cell = hit.cell.map((v, i) => v + hit.normal[i]);
      if (!world.inBounds(...cell)) { toast('You reached the build-height or coordinate limit.'); return; }
      const orientation = ((Math.round(player.yaw / (Math.PI / 2)) % 4) + 4) % 4;
      const bp = world.playState.backpack;
      const adventureKey = bp.mode === 'adventure' ? `b:${normalizeBlockItemId(selected) ?? selected}` : null;
      if (adventureKey && getItemCount(bp, adventureKey) < 1) {
        toast(`No ${BLOCKS[selected].name} in your backpack. Mine or craft some, or switch to Creative mode.`);
        return;
      }
      if (BLOCKS[selected].spawnVehicle) {
        const type = BLOCKS[selected].spawnVehicle === true ? 'rover' : BLOCKS[selected].spawnVehicle;
        const result = vehicles.spawn(cell[0] + 0.5, cell[1] + 0.01, cell[2] + 0.5, player.yaw, createLocalId(), player, type);
        if (result.error) { toast(result.error); return; }
        if (adventureKey) { consumeBackpackItem(bp, adventureKey, 1); syncBackpackUI(); }
        snapshotVehicles(); markDirty(); audio.play('build', 'wood'); gameEvents.emit(VEHICLE_TYPES[type].boat ? 'boat-placed' : 'vehicle-placed');
        toast(`${VEHICLE_TYPES[type].name} ready! Walk near it, then tap ${VEHICLE_TYPES[type].boat ? 'Row boat' : 'Drive vehicle'} or press E.`);
        return;
      }
      if (vehicles.blocksCell(...cell, orientBlock(selected, orientation)) || selected === DOOR && vehicles.blocksCell(cell[0], cell[1] + 1, cell[2], selected)) {
        toast('Move the rover before building in that space.'); return;
      }
      if (BLOCKS[selected].machine && !factories.canAdd()) { toast('This world has reached the 256-machine factory limit.'); return; }
      if (selected === DOOR) {
        const result = history.run(() => world.placeDoor(...cell, orientation, player));
        if (result.error) { toast(result.error); return; }
        if (adventureKey) { consumeBackpackItem(bp, adventureKey, 1); syncBackpackUI(); }
        rebuildCells(result.cells);
        particles.burst(cell, BLOCKS[selected].color, 10);
        audio.play('build', materialForBlock(selected));
        gameEvents.emit('build');
        return;
      }
      let facing = orientation;
      if (BLOCKS[selected].ladder) {
        if (hit.normal[1]) { toast('Aim at the side of a full wall to attach a ladder.'); return; }
        facing = hit.normal[0] === -1 ? 1 : hit.normal[0] === 1 ? 3 : hit.normal[2] === 1 ? 2 : 0;
      }
      const result = history.run(() => world.placeObject(...cell, selected, facing, player));
      if (result.error) { toast(result.error); return; }
      if (adventureKey) { consumeBackpackItem(bp, adventureKey, 1); syncBackpackUI(); }
      rebuildCells(result.cells);
      particles.burst(cell, BLOCKS[selected].color, 10);
      audio.play('build', materialForBlock(selected));
      gameEvents.emit('build');
      if (BLOCKS[selected].crop) gameEvents.emit('plant');
      if (BLOCKS[selected].machine) gameEvents.emit('build-machine');
    } else {
      const minedId = world.get(...hit.cell);
      const machine = factories.inspect(...hit.cell);
      const result = history.run(() => world.mine(...hit.cell));
      if (result.error) { toast(result.error); return; }
      rebuildCells(result.cells);
      particles.burst(hit.cell, BLOCKS[minedId]?.color || '#98a3a2', 16);
      audio.play('mine', materialForBlock(minedId));
      const evicted = drops.spawn(hit.cell, minedId, BLOCKS[minedId]?.color || '#98a3a2');
      if (evicted) collectDropIds([evicted], true);
      gameEvents.emit('mine');
      if (machine) toast('Machine removed. Its cargo, storage and progress were cleared; block Undo does not restore production.');
    }
  }
  const lookDirection = new THREE.Vector3();
  const lookEye = new THREE.Vector3();
  function butterflyInReach() {
    if (drivingId || ridingId) return null;
    lookDirection.set(0, 0, -1).applyEuler(new THREE.Euler(player.pitch, player.yaw, 0, 'YXZ'));
    lookEye.set(player.x, player.y + 1.58, player.z);
    return butterflies.catchable(lookEye, lookDirection);
  }
  function catchButterfly(found) {
    if (!butterflies.catchButterfly(found.index)) return;
    const bp = world.playState.backpack;
    const key = BUTTERFLY_ITEM_KEYS[found.colorIndex];
    const hadAll = BUTTERFLY_ITEM_KEYS.every(item => getItemCount(bp, item) > 0);
    addBackpackItem(bp, key, 1);
    syncBackpackUI(); markDirty(); save();
    heldTool.swing();
    audio.play('pickup');
    particles.burst(found.position.map(Math.floor), `#${BUTTERFLY_COLORS[found.colorIndex].toString(16).padStart(6, '0')}`, 12);
    const colors = BUTTERFLY_ITEM_KEYS.filter(item => getItemCount(bp, item) > 0).length;
    if (!hadAll && colors === BUTTERFLY_ITEM_KEYS.length) {
      audio.play('cheer');
      toast('🦋 You caught every color of butterfly! Amazing butterfly collector!');
    } else {
      toast(`Caught a ${itemInfo(key).name}! 🦋 ${colors} of ${BUTTERFLY_ITEM_KEYS.length} colors in your collection.`);
    }
  }
  function useDoor() {
    if (!playing) return;
    if (blueprintActive) { selectBlueprintCorner(); return; }
    if (drivingId) { exitRover(); return; }
    if (ridingId) { dismountHorse(); return; }
    if (fishing.active) {
      const { caught } = fishing.reel();
      heldTool.swing();
      if (caught) {
        addBackpackItem(world.playState.backpack, caught, 1);
        syncBackpackUI(); markDirty(); save();
        audio.play('cheer');
        particles.burst(fishing.position.map(Math.floor), itemInfo(caught)?.color || '#79c5c6', 12);
        toast(`Reeled in ${itemInfo(caught)?.name || caught}! Added to your Backpack.`);
      } else {
        audio.play('splash', 'water');
        toast('Reeled in the fishing line.');
      }
      return;
    }
    const hit = findTarget();
    const definition = hit && BLOCKS[world.get(...hit.cell)];
    if (definition?.furniture === 'workbench' || definition?.furniture === 'oven') {
      openCraft();
      return;
    }
    if (definition?.furniture === 'bed') {
      world.playState.time = 960; // Peaceful sunrise
      setHome(world.playState, hit.cell);
      syncTimePicker(); markDirty(); save();
      audio.play('friend');
      toast('Good morning! Your bed is now your home. Tap 🏠 Home any time to come back.');
      return;
    }
    if (hit && isWaystoneBlock(world.get(...hit.cell))) {
      waystoneCell = [...hit.cell];
      openUtilityDialog('waystone-dialog', () => { renderWaystones(); $('waystone-message').textContent = ''; });
      return;
    }
    if (definition?.furniture === 'crate' && !world.isEdited(...hit.cell) && !searchedCrates.has(hit.cell.join(','))) {
      const crateKey = hit.cell.join(',');
      searchedCrates.add(crateKey);
      const bp = world.playState.backpack;
      const hashSeed = Math.abs(hit.cell[0] * 31 + hit.cell[1] * 17 + hit.cell[2] * 13);
      const cache = [
        [['i:iron_ingot', 2], ['i:coal', 3]],
        [['i:copper_ingot', 2], ['i:crystal_shard', 2]],
        [['i:gold_ingot', 1], ['i:coal', 4]],
        [['i:stick', 4], ['i:iron_ingot', 2]],
      ][hashSeed % 4];
      const found = [];
      for (const [k, n] of cache) {
        if (addBackpackItem(bp, k, n) > 0) found.push(`${itemInfo(k).name} ×${n}`);
      }
      heldTool.swing(); syncBackpackUI(); markDirty(); save(); audio.play('pickup');
      toast(`Found supplies in crate: ${found.join(' + ')}! Press E again to use as a storage chest.`);
      return;
    }
    if (hit && isChestBlock(world.get(...hit.cell))) {
      chestCell = [...hit.cell];
      openUtilityDialog('chest-dialog', () => { renderChest(); $('chest-message').textContent = ''; });
      return;
    }
    if (definition?.blast) {
      blastCell = [...hit.cell];
      openUtilityDialog('blast-dialog', () => {
        const plan = planBlast(world, blastCell);
        blastPreviewCells = plan.error ? null : plan.cells;
        if (blastPreviewCells) blastEffect.showPreview(blastPreviewCells); else blastEffect.hidePreview();
        $('blast-preview').textContent = plan.error || `${plan.direct} occupied cells in the radius; ${plan.cells.length} total cells including dependent objects will be removed. This includes the crate.`;
        $('blast-message').textContent = '';
        $('blast-confirm').checked = false; $('blast-activate').disabled = true;
      });
      return;
    }
    if (definition?.farmStand) {
      farmCell = null; farmStand = true;
      openUtilityDialog('farm-dialog', () => { renderFarm(); $('farm-message').textContent = ''; });
      return;
    }
    if (definition?.trough) {
      const result = animals.feedAtTrough(...hit.cell);
      toast(result.error || result.message);
      if (!result.error) { heldTool.swing(); audio.play('friend'); snapshotAnimals(); markDirty(); }
      return;
    }
    if (definition?.crop) {
      farmCell = [...hit.cell]; farmStand = false;
      openUtilityDialog('farm-dialog', () => { renderFarm(); $('farm-message').textContent = ''; });
      return;
    }
    if (definition?.machine) {
      factoryCell = [...hit.cell];
      openUtilityDialog('factory-dialog', () => { renderFactory(); $('factory-message').textContent = ''; });
      return;
    }
    if (definition?.sign) {
      signCell = [...hit.cell];
      openUtilityDialog('sign-dialog', () => {
        $('sign-text').value = world.getSignText(...signCell);
        $('sign-message').textContent = '';
      });
      return;
    }
    const gate = hit && gateInfo(world.get(...hit.cell));
    if (!definition?.door && !gate) {
      const villager = villagers.getNearby(player);
      if (villager) {
        activeVillager = villager;
        openUtilityDialog('trade-dialog', () => { renderTrade(); $('trade-message').textContent = ''; });
        return;
      }
      const butterfly = butterflyInReach();
      if (butterfly) { catchButterfly(butterfly); return; }
      if (hit && isWater(world.get(...hit.cell))) {
        const bp = world.playState.backpack;
        if (bp.mode === 'adventure' && !bp.fishingRod) {
          toast('Craft a Fishing Rod at the Crafting Bench (3 Sticks + 1 Copper Ingot) to fish in Adventure mode!');
          return;
        }
        fishing.cast(hit.cell);
        heldTool.swing();
        audio.play('splash', 'water');
        particles.burst(hit.cell, '#b9ecfa', 8);
        toast('Cast fishing line! Wait for the bobber to dip and splash, then press E to reel in.');
        return;
      }
      if (animals.readyProduce(player)) { collectProduce(); return; }
      const horse = animals.nearbyHorse(player);
      if (horse) { mountHorse(horse); return; }
      const car = vehicles.nearby(player);
      if (!car && animals.getNearby(player)) { openAnimals(); return; }
      if (!car) { toast('Aim at a door, gate or sign, or walk near a rover or farm animal.'); return; }
      drivingId = car.id; builder.flying = false;
      velocity = 0; grounded = false; releaseInput(); updateFlightUI(); snapshotVehicles(); markDirty();
      gameEvents.emit(VEHICLE_TYPES[car.type].boat ? 'sail' : 'drive');
      toast(VEHICLE_TYPES[car.type].boat
        ? (touch ? 'Row with the joystick: up to go, left/right to turn. Hold BRAKE to stop. Tap Exit vehicle to leave.' : 'W/S rows, A/D turns, Space stops. E exits.')
        : touch ? 'Joystick up/down drives; left/right steers. Hold BRAKE to stop. Tap Exit rover to leave.' : 'W/S drives, A/D steers, Space brakes. E exits.');
      return;
    }
    const result = history.run(() => gate ? world.toggleGate(...hit.cell, player) : world.toggleDoor(...hit.cell, player));
    if (result.error) { toast(result.error); return; }
    heldTool.swing();
    rebuildCells(result.cells);
    audio.play('door');
  }
  canvas.addEventListener('contextmenu', event => event.preventDefault());
  canvas.addEventListener('pointerdown', event => {
    if (touch) return;
    if (document.pointerLockElement === canvas || event.button === 2) interact(event.button === 2);
  });
  canvas.addEventListener('wheel', event => {
    if (!playing) return;
    event.preventDefault();
    selectSlot((builder.active + Math.sign(event.deltaY) + 8) % 8);
  }, { passive: false });

  async function save() {
    if (previewing) return true;
    if (saveInFlight) {
      const saved = await saveInFlight;
      return saved && dirty ? save() : saved;
    }
    if (saveBlocked || !library || !activeWorldId) return false;
    if (!dirty) return true;
    const id = activeWorldId, savingRevision = revision;
    $('save-status').textContent = 'Saving...';
    saveInFlight = (async () => {
      try {
        world.playState.companions = creatures.snapshot();
        snapshotAnimals();
        snapshotVehicles();
        world.playState.factories = factories.snapshot();
        const snapshot = world.serialize(player, builder);
        await library.save(id, snapshot);
        if (activeWorldId === id && revision === savingRevision) dirty = false;
        $('save-status').textContent = dirty ? 'Unsaved changes' : 'Saved on this device';
        return true;
      } catch (error) {
        console.error('Could not save world', error);
        $('save-status').textContent = 'Save failed · export your world';
        $('menu-message').textContent = 'Device storage is unavailable or full. Export your world to keep a backup.';
        toast('Saving failed. Open the menu and export a backup.');
        return false;
      }
    })();
    const saved = await saveInFlight;
    saveInFlight = null;
    return saved;
  }
  setInterval(save, 3000);
  addEventListener('pagehide', save);
  $('export').addEventListener('click', () => {
    try {
      world.playState.companions = creatures.snapshot();
      snapshotAnimals();
      snapshotVehicles();
      world.playState.factories = factories.snapshot();
      const data = saveBlocked && recoverySave ? recoverySave : world.serialize(player, builder);
      if (!data) throw new Error('No saved world is available to export.');
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `blockhaven-${activeWorldName.replace(/[^a-z0-9_-]/gi, '-')}.json`; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      $('menu-message').textContent = 'World exported. Keep the downloaded file as a backup.';
    } catch (error) { console.error('Export failed', error); $('menu-message').textContent = `Export failed: ${error.message}`; }
  });
  $('export-all').addEventListener('click', async () => {
    try {
      if (saveBlocked || !library) throw new Error('World storage is unavailable. Export the current recovery world instead.');
      if (!await save()) throw new Error('Saving failed. Export the current world before closing.');
      const data = { format: 'blockhaven-library-backup', version: 1, ...await library.backup() };
      parseLibraryBackup(data);
      const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = `blockhaven-all-worlds-${new Date().toISOString().slice(0, 10)}.json`; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      $('menu-message').textContent = `Exported all ${data.worlds.length} worlds. Keep the file in Files or iCloud Drive.`;
    } catch (error) { console.error('World-library export failed', error); $('menu-message').textContent = `Backup failed: ${error.message}`; }
  });
  $('import').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 50_000_000) throw new Error('World files must be smaller than 50 MB.');
      const snapshot = await file.text(), data = JSON.parse(snapshot);
      if (data.format === 'blockhaven-library-backup') {
        const entries = parseLibraryBackup(data);
        await changeWorld(async () => {
          const records = await library.importMany(entries);
          adoptWorld(records[0], World.restore(records[0].snapshot));
          $('menu-message').textContent = `Imported ${records.length} worlds as new copies. Existing worlds were kept.`;
        });
        return;
      }
      const restored = World.restore(snapshot);
      const name = await askWorldName('Name the imported world', file.name.replace(/\.json$/i, ''));
      if (name === null) return;
      await changeWorld(async () => {
        const record = await library.create(name, snapshot);
        adoptWorld(record, restored);
        $('menu-message').textContent = 'Imported as a separate world. Your other worlds are safe.';
      });
    } catch (error) { console.error('Import failed', error); $('menu-message').textContent = `Import failed: ${error.message}`; }
    finally { event.target.value = ''; }
  });
  async function refreshWorlds() {
    const records = library ? await library.list() : [];
    const options = records.map(record => {
      const option = document.createElement('option');
      option.value = record.id; option.textContent = record.name;
      return option;
    });
    if (previewing) {
      const option = document.createElement('option');
      option.value = ''; option.textContent = 'Unsaved preview'; option.disabled = true;
      options.unshift(option);
    }
    $('world-select').replaceChildren(...options);
    $('world-select').value = activeWorldId || '';
    $('export-all').disabled = !records.length;
    updateWorldControls();
  }
  function updateWorldControls() {
    $('load-world').disabled = saveBlocked || !library || !$('world-select').value;
    $('rename-world').disabled = saveBlocked || !library || !activeWorldId;
  }
  $('world-select').addEventListener('change', updateWorldControls);
  function askWorldName(title, initial) {
    const dialog = $('world-name-dialog');
    $('world-name-title').textContent = title;
    $('world-name-input').value = initial;
    dialog.returnValue = 'cancel';
    return new Promise(resolve => {
      dialog.addEventListener('close', () => resolve(dialog.returnValue === 'save' ? $('world-name-input').value.trim() : null), { once: true });
      dialog.showModal();
    });
  }
  function adoptWorld(record, restored) {
    fishing.cancel();
    sweepDrops();
    drops.dispose();
    vehicles.dispose();
    factories.dispose();
    farming.dispose();
    blastEffect.reset(); blastSoundPending = false;
    world = restored.world; player = restored.player; builder = restored.builder;
    drops = createBlockDrops(scene, world);
    vehicles = createVehicles(scene, world, world.playState.vehicles);
    drivingId = world.playState.drivingId ?? null;
    ridingId = world.playState.ridingId ?? null;
    factories = createFactories(scene, world, world.playState.factories);
    farming = createFarming(scene, world);
    if (collides(world, player)) player = spawn(world);
    previewing = !record;
    activeWorldId = record?.id ?? null; activeWorldName = record?.name ?? 'Unsaved preview'; recoverySave = record?.snapshot ?? null;
    if (previewing) started = false;
    selected = builder.slots[builder.active]; flightY = player.y;
    velocity = 0; grounded = false; saveBlocked = false; dirty = false;
    history = new EditHistory(world, 100, (...args) => vehicles.blocksCell(...args)); updateHistoryUI();
    blueprintCorners = []; blueprintActive = false; $('blueprint-panel').hidden = true;
    syncTimePicker();
    $('weather-mode').value = world.playState.weather.mode;
    searchedCrates.clear();
    syncBackpackUI();
    renderHotbar(); inventory.select(selected); updateFlightUI(); updateStickerButton();
    stickerQueue.length = 0; clearTimeout(stickerTimer); stickerTimer = null; $('sticker-pop').hidden = true;
    $('world-name').textContent = activeWorldName;
    $('save-status').textContent = previewing ? 'Unsaved preview' : 'Saved on this device';
    $('play').firstChild.textContent = previewing ? 'Play this world ' : 'Return to your world ';
    torchLighting.refresh(world);
    signLabels.refresh(world);
    sea.visible = !world.endless;
    rebuildWorld(); resetCreatures(false);
    tutorial.setPaused(true);
  }
  async function changeWorld(action) {
    if (libraryBusy) return;
    libraryBusy = true;
    const controls = ['reset', 'import', 'load-world', 'rename-world', 'world-select', 'play'];
    controls.forEach(id => { $(id).disabled = true; });
    try {
      if (!library) throw new Error('World storage is unavailable. Export a backup and reload.');
      if (!saveBlocked && !await save()) throw new Error('The current world could not be saved. Export a backup before switching.');
      await action();
      await refreshWorlds();
    } catch (error) {
      console.error('World library action failed', error);
      $('menu-message').textContent = `World action failed: ${error.message}`;
    } finally {
      controls.forEach(id => { $(id).disabled = false; });
      libraryBusy = false;
      updateWorldControls();
    }
  }
  $('load-world').addEventListener('click', () => {
    const id = $('world-select').value;
    changeWorld(async () => {
      const record = await library.get(id), restored = World.restore(record.snapshot);
      await library.activate(id);
      adoptWorld(record, restored);
      $('menu-message').textContent = `Loaded ${record.name}.`;
    });
  });
  $('rename-world').addEventListener('click', async () => {
    const name = await askWorldName('Rename the current world', activeWorldName);
    if (name === null) return;
    changeWorld(async () => {
      const record = await library.rename(activeWorldId, name);
      activeWorldName = record.name; $('world-name').textContent = record.name;
      $('menu-message').textContent = 'World renamed.';
    });
  });
  $('reset').addEventListener('click', () => {
    changeWorld(async () => {
      const next = new World(crypto.getRandomValues(new Uint32Array(1))[0], { endless: true, terrain: LATEST_TERRAIN });
      const nextBuilder = { slots: [1, 2, 3, 4, 5, 6, 7, 8], active: 0, flying: false };
      const snapshot = next.serialize(spawn(next), nextBuilder);
      adoptWorld(null, World.restore(snapshot));
      $('menu-message').textContent = 'Unsaved preview. Randomize again to try another world, or Play to keep this one. Your saved worlds are safe.';
    });
  });
  try {
    await refreshWorlds();
  } catch (error) {
    console.error('Could not list saved worlds', error);
    saveBlocked = true;
    $('save-status').textContent = 'Save unavailable · export a backup';
    $('menu-message').textContent = `Saved worlds could not be listed: ${error.message} Existing data will not be overwritten. Export a backup.`;
    $('load-world').disabled = true;
    $('rename-world').disabled = true;
  }
  function physics(dt) {
    const startX = player.x, startY = player.y, startZ = player.z;
    let forward = Number(keys.has('KeyW') || !builder.flying && keys.has('ArrowUp')) - Number(keys.has('KeyS') || !builder.flying && keys.has('ArrowDown')) + joystick.y;
    let right = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')) + joystick.x;
    const length = Math.hypot(forward, right);
    if (length > 1) { forward /= length; right /= length; }
    vehicles.update(dt, drivingId, { forward, turn: right, brake: keys.has('Space') || actionPointers.has($('jump')) }, player);
    if (drivingId) {
      const car = vehicles.get(drivingId);
      driveTravel += Math.hypot(car.x - startX, car.z - startZ);
      if (driveTravel > 3) { driveTravel = 0; gameEvents.emit('drive-move'); }
      player.x = car.x; player.y = car.y + 0.35; player.z = car.z; player.yaw = car.yaw;
      jumpQueued = false; markDirty();
      return;
    }
    if (ridingId) {
      const horse = animals.ride(dt, { forward, turn: right, brake: keys.has('Space') || actionPointers.has($('jump')) },
        candidate => vehicles.playerCollides({ x: candidate.x, y: candidate.y, z: candidate.z }));
      if (!horse) { ridingId = null; updateFlightUI(); return; }
      player.x = horse.x; player.y = horse.y + HORSE.rider; player.z = horse.z; player.yaw = horse.yaw;
      jumpQueued = false; markDirty();
      return;
    }
    const swimming = !builder.flying && inWater(world, player);
    const speed = (builder.flying ? 6 : keys.has('ShiftLeft') || keys.has('ShiftRight') ? 6 : 4.3) * (swimming ? SWIM.speed : 1);
    const dx = (Math.cos(player.yaw) * right - Math.sin(player.yaw) * forward) * speed * dt;
    const dz = (-Math.sin(player.yaw) * right - Math.cos(player.yaw) * forward) * speed * dt;
    moveHorizontal(world, player, dx, dz, grounded && !builder.flying);
    if (vehicles.playerCollides(player)) { player.x = startX; player.z = startZ; }
    walkTravel += Math.hypot(player.x - startX, player.z - startZ);
    if (walkTravel > 2) { walkTravel = 0; gameEvents.emit('walk'); }
    if (builder.flying) {
      jumpQueued = false;
      flightY = moveFlight(world, player, flightY, Number(keys.has('ArrowUp')) - Number(keys.has('ArrowDown')), dt);
      if (vehicles.playerCollides(player)) { player.y = startY; flightY = startY; }
      if (player.x !== startX || player.y !== startY || player.z !== startZ) markDirty();
      return;
    }
    if (swimming && !wasSwimming) { audio.play('splash', 'water'); gameEvents.emit('swim'); }
    wasSwimming = swimming;
    if (swimming) {
      const up = keys.has('Space') || keys.has('ArrowUp') || actionPointers.has($('jump')) || jumpQueued;
      if (up) gameEvents.emit('swim-up');
      velocity = swimVelocity(velocity, up, dt);
      // Swimming into a bank with forward input hops out onto dry land.
      const pushed = Math.hypot(dx, dz) > 1e-6 && Math.hypot(player.x - startX - dx, player.z - startZ - dz) > 1e-6;
      if (pushed && forward > 0.1) velocity = SWIM.hop;
      jumpQueued = false;
    }
    if (jumpQueued && grounded) { velocity = 8.5; grounded = false; audio.play('jump'); gameEvents.emit('jump'); }
    jumpQueued = false;
    if (isOnLadder(world, player) && forward > 0.1) velocity = 3;
    else if (!swimming) velocity = Math.max(velocity - 23 * dt, isOnLadder(world, player) ? -2 : -Infinity);
    const dy = velocity * dt;
    const wasGrounded = grounded;
    const fallSpeed = velocity;
    player.y += dy;
    if (collides(world, player) || vehicles.playerCollides(player)) {
      player.y -= dy;
      grounded = dy < 0;
      if (grounded && !wasGrounded && fallSpeed < -3.2) {
        const below = world.get(Math.floor(player.x), Math.floor(player.y - 0.1), Math.floor(player.z));
        audio.play('land', materialForBlock(below));
        particles.burst([Math.floor(player.x), Math.floor(player.y), Math.floor(player.z)], BLOCKS[below]?.color || '#98a3a2', 4);
      }
      velocity = 0;
    } else grounded = false;
    if (player.x !== startX || player.y !== startY || player.z !== startZ) markDirty();
  }
  let last = performance.now(), accumulator = 0, hudTick = 0, headBob = 0;
  let thirdPersonHidden = false;
  let waterProbe = { x: NaN, z: NaN, near: false, at: 0 };
  // Is there water within a few blocks? Checked a couple of times a second, not every frame.
  function isNearWater(position) {
    const now = performance.now();
    if (now - waterProbe.at < 500 && Math.hypot(position.x - waterProbe.x, position.z - waterProbe.z) < 1) return waterProbe.near;
    let near = false;
    for (let dx = -5; dx <= 5 && !near; dx += 2) for (let dz = -5; dz <= 5 && !near; dz += 2) for (let dy = -2; dy <= 1; dy++) {
      if (isWater(world.get(Math.floor(position.x) + dx, Math.floor(position.y) + dy, Math.floor(position.z) + dz))) { near = true; break; }
    }
    waterProbe = { x: position.x, z: position.z, near, at: now };
    return near;
  }
  // Top solid block of a column near the player, for creatures that hover above the ground.
  function surfaceHeight(x, z) {
    const bx = Math.floor(x), bz = Math.floor(z);
    for (let y = Math.min((world.height ?? HEIGHT) - 1, Math.floor(player.y) + 8); y >= 0; y--) {
      const id = world.get(bx, y, bz);
      if (id && isFullBlock(id)) return y + 1;
    }
    return player.y;
  }
  const previousPosition = new THREE.Vector2(player.x, player.z);
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    streamTerrain();
    particles.update(dt);
    if (playing) {
      accumulator += dt;
      while (accumulator >= 1 / 120) { physics(1 / 120); accumulator -= 1 / 120; }
      if (world.endless && world.chunks.size > 256) world.trimChunks(player.x, player.z, 6);
      creatureTime += dt;
      factories.update(dt);
      if (farming.update(dt)) markDirty();
      for (const event of farming.drainEvents()) gameEvents.emit(event);
      blastEffect.update(dt);
      if (blastSoundPending) { audio.play('blast'); blastSoundPending = false; }
      world.playState.time = (world.playState.time + dt) % DAY_LENGTH;
      markDirty();
      if (world.endless && Math.hypot(player.x - creatureAnchor.x, player.z - creatureAnchor.z) > 40) resetCreatures();
      creatures.update(dt, creatureTime, player);
      animals.update(dt, creatureTime, player);
      villagers.update(dt, creatureTime, player);
      const walkSpeed = dt > 0 ? Math.hypot(player.x - previousPosition.x, player.z - previousPosition.y) / dt : 0;
      const moving = Math.hypot(player.x - previousPosition.x, player.z - previousPosition.y) > 0.001;
      const underBlock = world.get(Math.floor(player.x), Math.floor(player.y - 0.1), Math.floor(player.z));
      const inWaterFeet = inWater(world, player);
      audio.step(dt, moving, (grounded || inWaterFeet) && !builder.flying, inWaterFeet ? 'water' : materialForBlock(underBlock));
      if (creatures.getNearby(player) && Math.floor(creatureTime / 12) !== Math.floor((creatureTime - dt) / 12)) audio.play('call');
      heldTool.update(dt, moving);
      const bobActive = moving && grounded && !builder.flying && !drivingId && !ridingId && !inWaterFeet;
      headBob = bobActive ? headBob + dt * 9.5 : 0;
      const bobY = bobActive ? Math.sin(headBob * 2) * 0.032 : 0;
      camera.position.set(player.x, player.y + 1.58 + bobY, player.z);
      const fishEvent = fishing.update(dt, player);
      if (fishEvent.event === 'bite') {
        audio.play('splash', 'water');
        particles.burst(fishing.position.map(Math.floor), '#b9ecfa', 10);
        toast('Splash! A fish is biting — tap E or Reel in catch!');
      } else if (fishEvent.event === 'too-far') {
        toast('Walked too far from the bobber; line reeled in.');
      }
      const followed = drivingId ? vehicles.get(drivingId) : ridingId ? animals.get(ridingId) : null;
      if (followed) {
        const car = followed, lift = ridingId ? 1.9 : 1.1, focus = new THREE.Vector3(car.x, car.y + lift, car.z);
        const desired = new THREE.Vector3(car.x + Math.sin(car.yaw) * 5, car.y + lift + 2.1, car.z + Math.cos(car.yaw) * 5);
        const direction = desired.clone().sub(focus), distance = direction.length();
        direction.normalize();
        const wall = raycast(world, focus.toArray(), direction.toArray(), distance);
        const safeDistance = wall ? Math.max(0.25, wall.distance - 0.2) : distance;
        camera.position.copy(focus).addScaledVector(direction, safeDistance);
        camera.lookAt(focus);
      } else {
        camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
        if (thirdPerson) {
          const eye = [player.x, player.y + 1.58, player.z];
          const back = [Math.sin(player.yaw) * Math.cos(player.pitch), -Math.sin(player.pitch), Math.cos(player.yaw) * Math.cos(player.pitch)];
          const wall = raycast(world, eye, back, 4.2);
          const view = thirdPersonCamera(eye, player.pitch, player.yaw, wall ? wall.distance : null);
          camera.position.set(...view.position);
          thirdPersonHidden = view.hideAvatar;
        }
      }
      const showAvatar = thirdPerson && !followed && !thirdPersonHidden;
      avatar.setVisible(showAvatar);
      if (showAvatar) avatar.update(dt, player, { speed: walkSpeed, grounded, flying: builder.flying, swimming: inWaterFeet });
      const sprinting = !builder.flying && !drivingId && !ridingId && moving && (keys.has('ShiftLeft') || keys.has('ShiftRight'));
      const desiredFov = sprinting ? 75 : 70;
      if (Math.abs(camera.fov - desiredFov) > 0.05) {
        camera.fov = THREE.MathUtils.damp(camera.fov, desiredFov, 10, dt);
        camera.updateProjectionMatrix();
      }
      torchLighting.update(camera.position, creatureTime);
      signLabels.update(camera.position);
      tutorial.refresh();
      $('underwater').hidden = !eyeInWater(world, camera.position.x, camera.position.y, camera.position.z);
      target = drivingId || ridingId ? null : findTarget();
      blueprintPreview.visible = false;
      if (blueprintActive) {
        const origin = blueprintOrigin();
        const bounds = blueprintPreviewMode === 'paste' && blueprintClipboard && origin ? { min: origin, size: blueprintPlacement(blueprintClipboard, origin, blueprintTurns).size }
          : blueprintCorners.length === 2 ? selectionBounds(...blueprintCorners) : null;
        if (bounds && !bounds.error) {
          blueprintPreview.visible = true;
          blueprintPreview.position.set(...bounds.min.map((v, i) => v + bounds.size[i] / 2));
          blueprintPreview.scale.set(...bounds.size);
        }
      }
      selection.visible = Boolean(target);
      if (target) {
        const bounds = blockBounds(world.get(...target.cell));
        selection.position.set(...target.cell.map((v, axis) => v + (bounds.min[axis] + bounds.max[axis]) / 2));
        selection.scale.set(...bounds.max.map((v, axis) => v - bounds.min[axis]));
      }
      if (now - hudTick > 150) {
        $('coordinates').textContent = `${Math.floor(player.x)} / ${Math.floor(player.y)} / ${Math.floor(player.z)}`;
        $('biome-name').textContent = world.endless ? terrainColumn(world.seed, Math.floor(player.x), Math.floor(player.z), world.terrain).biome : 'Original island';
        if (world.endless) {
          sea.position.set(player.x, 4.65, player.z);
        }
        const targetId = target ? world.get(...target.cell) : 0;
        const targetDef = target ? BLOCKS[targetId] : null;
        $('target-label').textContent = targetDef ? targetDef.name : '';
        const door = target && doorInfo(targetId);
        const gate = target && gateInfo(targetId);
        const sign = targetDef?.sign;
        const machine = targetDef?.machine;
        const crop = targetDef?.crop;
        const blast = targetDef?.blast;
        const trough = targetDef?.trough;
        const stand = targetDef?.farmStand;
        const bench = targetDef?.furniture === 'workbench' || targetDef?.furniture === 'oven';
        const bed = targetDef?.furniture === 'bed';
        const waystone = target && isWaystoneBlock(targetId);
        const unsearchedCrate = target && targetDef?.furniture === 'crate' && !world.isEdited(...target.cell) && !searchedCrates.has(target.cell.join(','));
        const chest = target && !unsearchedCrate && isChestBlock(targetId);
        const crate = unsearchedCrate;
        const villager = !drivingId && !ridingId && !door && !gate && villagers.getNearby(player);
        const butterfly = !door && !gate && !villager && butterflyInReach();
        const fishWater = !drivingId && !ridingId && !fishing.active && target && isWater(targetId);
        const fishingState = fishing.active ? (fishing.biting ? 'biting' : 'casting') : null;
        const produce = !drivingId && !ridingId && !door && !gate && animals.readyProduce(player);
        const horse = !drivingId && !ridingId && animals.nearbyHorse(player);
        const car = !drivingId && !ridingId && vehicles.nearby(player);
        const farmAnimal = !drivingId && !ridingId && animals.getNearby(player);
        if (farmAnimal) gameEvents.emit('near-animal');
        const action = contextAction({ drivingId, ridingId, fishingState, blast, bench, bed, waystone, chest, crate, stand, trough, crop, machine, sign, gate, door, villager, butterfly, fishWater,
          produce: produce && PRODUCE[produce.produce].name, horse, car: car && { boat: Boolean(VEHICLE_TYPES[car.type].boat) }, farmAnimal });
        $('use-door').hidden = !action;
        if (action) $('use-door').textContent = action;
        const nearby = creatures.getNearby(player);
        $('creature-label').textContent = villager ? `${villager.name} (${villager.title}, ${villager.village}) · Press E to trade`
          : nearby ? `${nearby.name}${nearby.isCompanion ? ` (${nearby.species}, ${nearby.mode})` : ''} · ${nearby.trait}`
          : farmAnimal ? `${farmAnimal.name}${farmAnimal.isPet ? ` (${farmAnimal.species}, ${farmAnimal.mode})` : ''} · ${farmAnimal.trait}` : '';
        $('friends-toggle').textContent = `Friends (${creatures.snapshot().length}/3)`;
        $('animals-toggle').textContent = `Animals (${animals.snapshot().length}/${PET_LIMIT})`;
        const discovered = discoverRuin(world, player);
        if (discovered) {
          const loot = awardDiscoveryLoot(world.playState.backpack, 'ruin');
          syncBackpackUI(); markDirty();
          toast(`Discovered: ${discovered.name}! Found ${loot.map(l => `${l.name} ×${l.count}`).join(' + ')}.`);
          audio.play('friend'); gameEvents.emit('ruin');
        }
        const village = discoverVillage(world, player);
        if (village) {
          const loot = awardDiscoveryLoot(world.playState.backpack, 'village');
          syncBackpackUI(); markDirty();
          toast(`Discovered village: ${village.name}! Gifted ${loot.map(l => `${l.name} ×${l.count}`).join(' + ')}.`);
          audio.play('friend'); gameEvents.emit('village');
        }
        const outpost = discoverOutpost(world, player);
        if (outpost) {
          const loot = awardDiscoveryLoot(world.playState.backpack, 'outpost');
          syncBackpackUI(); markDirty();
          toast(`Discovered outpost: ${outpost.name}! Found ${loot.map(l => `${l.name} ×${l.count}`).join(' + ')}.`);
          audio.play('friend');
        }
        $('journal-toggle').textContent = `Journal (${world.playState.discoveries.length})`;
        if (world.playState.backpack.compass && world.endless && world.terrain >= 2) {
          const candidates = [
            ...(world.terrain >= 5 ? nearbyOutposts(world.seed, player.x, player.z) : []),
            ...(world.terrain >= 3 ? nearbyVillages(world.seed, player.x, player.z, world.terrain) : []),
            ...nearbyRuins(world.seed, player.x, player.z),
          ].filter(s => !world.playState.discoveries.includes(s.id));
          candidates.sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z));
          const nearest = candidates[0];
          if (nearest) {
            const dx = nearest.x - player.x, dz = nearest.z - player.z;
            const dist = Math.round(Math.hypot(dx, dz));
            const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
            const idx = (Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8;
            $('compass-hud').textContent = `✦ ${nearest.name} · ${dist}m ${dirs[idx]}`;
          } else {
            $('compass-hud').textContent = '✦ All nearby landmarks found';
          }
        } else {
          $('compass-hud').textContent = '';
        }
        hudTick = now;
      }
    } else {
      accumulator = 0; selection.visible = false; blueprintPreview.visible = false; $('underwater').hidden = true;
      avatar.setVisible(thirdPerson || !started);
      if (avatar.group.visible) avatar.update(dt, player, { speed: 0, grounded: true });
      tutorial.refresh();
      if (!started && !world.endless) {
        camera.position.set(49 + Math.sin(now * 0.000035) * 3, 26, 51);
        camera.lookAt(29, 8, 25);
      } else if (!started) {
        camera.position.set(player.x + 12, player.y + 12, player.z + 18);
        camera.lookAt(player.x, player.y, player.z);
      }
    }
    const picked = playing ? drops.update(dt, player) : [];
    if (picked.length) collectDropIds(picked);
    const underground = world.endless && player.y + 2 < terrainColumn(world.seed, Math.floor(player.x), Math.floor(player.z), world.terrain).height;
    const underwater = eyeInWater(world, camera.position.x, camera.position.y, camera.position.z);
    const day = atmosphere.update(world.playState.time, player, underground, underwater);
    const currentBiome = world.endless ? terrainColumn(world.seed, Math.floor(player.x), Math.floor(player.z), world.terrain).biome : 'Meadow';
    const wState = playing ? weather.update(dt, world.playState.weather, player, currentBiome, underground, underwater) : { kind: 'clear', intensity: 0 };
    if (wState.intensity > 0) {
      daylight.intensity *= (1 - wState.intensity * 0.22);
      sun.intensity *= (1 - wState.intensity * 0.45);
      if (wState.kind === 'rain' && farming.waterRain()) { farming.refresh(); markDirty(); }
    }
    sunBearing.set(sun.position.x - player.x, 0, sun.position.z - player.z);
    rainbow.update(dt, player, sunBearing, { raining: wState.kind === 'rain' && wState.intensity > 0.05, phase: day.phase, hidden: !playing || underground || underwater });
    audio.setRainAmbience(playing && wState.kind === 'rain' ? wState.intensity : 0);
    const breeze = 0.3 + Math.sin(now * 0.00023) * 0.2 + Math.sin(now * 0.00061 + 1.3) * 0.1 + (builder.flying ? 0.16 : 0) + (currentBiome === 'Forest' ? 0.06 : 0) + wState.intensity * 0.35;
    audio.setWindAmbience(playing && !underground && !underwater ? breeze : 0);
    if (scene.fog) {
      scene.fog.near = underwater ? 2 : 62 - wState.intensity * 18;
      scene.fog.far = underwater ? 18 : 152 - wState.intensity * 32;
    }
    lanternLight.position.set(player.x, player.y + 1.2, player.z);
    lanternLight.intensity = world.playState.backpack.lanternCharm && (underground || day.starsOpacity > 0.2) ? 6.5 : 0;
    if (playing) {
      ambientLife.update(dt, player, { biome: currentBiome, starsOpacity: day.starsOpacity, underground, underwater });
      butterflies.update(dt, player, { biome: currentBiome, daylight: day.starsOpacity < 0.1, raining: wState.kind === 'rain', hidden: underground || underwater, groundAt: surfaceHeight });
      embers.update(dt, torchLighting.near(player, 14));
      audio.updateMusic(dt, { phase: day.phase, underground });
      audio.updateNatureAmbience(dt, { phase: day.phase, underground, raining: wState.kind === 'rain' });
      audio.updateWaterAmbience(dt, !underwater && isNearWater(player));
    }
    $('day-phase').textContent = wState.kind !== 'clear' ? `${day.phase} · ${wState.kind}` : day.phase;
    $('day-phase').dataset.time = world.playState.time.toFixed(2);
    previousPosition.set(player.x, player.z);
    wind.time.value = now / 1000;
    updateWater(now / 1000, sun.intensity / 1.45, scene.fog?.color);
    wind.strength.value += ((wState.kind === 'rain' ? 1.9 : 1) - wind.strength.value) * Math.min(1, dt * 0.6);
    renderer.render(scene, camera);
    if (playing && !drivingId && !ridingId && !thirdPerson) {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(heldTool.scene, heldTool.camera);
      renderer.autoClear = true;
    }
    if (photoRequested) { photoRequested = false; capturePhoto(); }
  }
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault(); pause();
    fatal(new Error('The graphics context was interrupted. Your last saved world is safe.'));
  });
  requestAnimationFrame(frame);
  if (!saveBlocked) { markDirty(); await save(); }
}

start().catch(fatal);
offlineSetup();
