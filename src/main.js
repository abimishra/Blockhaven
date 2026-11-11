import * as THREE from 'three';
import './style.css';
import { World, SIZE, HEIGHT, CHUNK, BLOCKS, DOOR, doorInfo, blockBounds, collides, spawn, raycast, intersectsPlayer, inBounds, random } from './world.js';
import { createHeldTool } from './held-tool.js';
import { createCreatures } from './creatures.js';
import { createBlockAtlas } from './textures.js';
import { createInventory } from './inventory.js';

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
  const status = $('offline-status');
  if (!('serviceWorker' in navigator) || !isSecureContext) {
    status.textContent = 'Offline install requires HTTPS (or localhost)';
    return;
  }
  if (import.meta.env.DEV) {
    status.textContent = 'Development mode · offline available in production build';
    return;
  }
  try {
    const registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
    const watch = worker => {
      if (!worker) return;
      const update = () => {
        if (worker.state === 'activated') status.textContent = 'Ready offline · world saved on this device';
        if (worker.state === 'redundant') status.textContent = 'Offline download failed. Reconnect and reload.';
      };
      worker.addEventListener('statechange', update);
      update();
    };
    if (registration.active && !registration.installing) status.textContent = 'Ready offline · world saved on this device';
    watch(registration.installing);
    registration.addEventListener('updatefound', () => watch(registration.installing));
  } catch (error) {
    console.error('Offline setup failed', error);
    status.textContent = 'Offline setup failed. Reconnect and reload.';
  }
}

function start() {
  let world = new World();
  let player = spawn(world);
  let builder = { slots: [1, 2, 3, 4, 5, 6, 7, 8], active: 0, flying: false };
  let saveBlocked = false;
  try {
    const saved = localStorage.getItem(SAVE_KEY);
    if (saved) {
      ({ world, player, builder } = World.restore(saved));
      if (collides(world, player)) player = spawn(world);
      $('play').firstChild.textContent = 'Return to your world ';
    }
  } catch (error) {
    console.error('Could not load saved world', error);
    saveBlocked = true;
    $('menu-message').textContent = 'Your saved world could not be loaded. It will not be overwritten. Export it for recovery, or choose New world to start again.';
  }
  const renderer = new THREE.WebGLRenderer({ canvas: $('world'), antialias: false, powerPreference: 'low-power' });
  renderer.setClearColor(0xa6cbd0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xa6cbd0, 38, 100);
  const camera = new THREE.PerspectiveCamera(70, 1, 0.08, 125);
  camera.rotation.order = 'YXZ';
  const heldTool = createHeldTool();
  scene.add(new THREE.HemisphereLight(0xe4f0e2, 0x7d8264, 2.4));
  const sun = new THREE.DirectionalLight(0xffefd0, 2.1);
  sun.position.set(45, 70, 20);
  scene.add(sun);

  const atlas = createBlockAtlas();
  const material = new THREE.MeshLambertMaterial({ map: atlas.texture, vertexColors: true });
  const glassMaterial = new THREE.MeshLambertMaterial({ map: atlas.texture, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const faces = [
    { n: [1, 0, 0], v: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]] },
    { n: [-1, 0, 0], v: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]] },
    { n: [0, 1, 0], v: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]] },
    { n: [0, -1, 0], v: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]] },
    { n: [0, 0, 1], v: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]] },
    { n: [0, 0, -1], v: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]] },
  ];
  const chunks = new Map();
  function rebuildChunk(cx, cz) {
    if (cx < 0 || cz < 0 || cx >= SIZE / CHUNK || cz >= SIZE / CHUNK) return;
    const key = `${cx},${cz}`;
    const old = chunks.get(key);
    if (old) {
      scene.remove(old);
      old.traverse(child => { if (child.isMesh) child.geometry.dispose(); });
    }
    const parts = Array.from({ length: 2 }, () => ({ positions: [], normals: [], uvs: [], colors: [], indices: [] }));
    for (let x = cx * CHUNK; x < (cx + 1) * CHUNK; x++) for (let z = cz * CHUNK; z < (cz + 1) * CHUNK; z++) for (let y = 0; y < HEIGHT; y++) {
      const block = world.get(x, y, z);
      if (!block) continue;
      const definition = BLOCKS[block], bounds = blockBounds(block);
      const { positions, normals, uvs, colors, indices } = parts[Number(Boolean(definition.transparent))];
      for (const { n, v } of faces) {
        const neighbor = world.get(x + n[0], y + n[1], z + n[2]);
        const neighborDoor = doorInfo(neighbor);
        if (definition.door) {
          if (n[1] && neighborDoor && neighborDoor.orientation === definition.door.orientation && neighborDoor.open === definition.door.open) continue;
        } else if (neighbor && !neighborDoor && (!BLOCKS[neighbor].transparent || definition.transparent && BLOCKS[neighbor].transparent)) continue;
        const tile = atlas.tileFor(block, n[1]);
        const base = positions.length / 3;
        const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
        const shade = 0.91 + ((x * 13 + y * 3 + z * 7) % 11) * 0.008;
        for (let i = 0; i < 4; i++) {
          positions.push(x - cx * CHUNK + bounds.min[0] + v[i][0] * (bounds.max[0] - bounds.min[0]), y + bounds.min[1] + v[i][1] * (bounds.max[1] - bounds.min[1]), z - cz * CHUNK + bounds.min[2] + v[i][2] * (bounds.max[2] - bounds.min[2]));
          normals.push(...n);
          uvs.push((tile + 0.015 + uv[i][0] * 0.97) / atlas.count, 0.015 + uv[i][1] * 0.97);
          colors.push(shade, shade, shade);
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    const group = new THREE.Group();
    parts.forEach(({ positions, normals, uvs, colors, indices }, part) => {
      if (!indices.length) return;
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setIndex(indices);
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, part ? glassMaterial : material);
      mesh.position.set(cx * CHUNK, 0, cz * CHUNK);
      group.add(mesh);
    });
    scene.add(group); chunks.set(key, group);
  }
  function rebuildWorld() {
    for (let x = 0; x < SIZE / CHUNK; x++) for (let z = 0; z < SIZE / CHUNK; z++) rebuildChunk(x, z);
  }
  rebuildWorld();
  function editBlock(x, y, z, block) {
    if (!world.set(x, y, z, block)) return false;
    rebuildCells([[x, y, z]]);
    return true;
  }
  function rebuildCells(cells) {
    const affected = new Set();
    for (const [x, y, z] of cells) for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (inBounds(x + dx, y, z + dz)) affected.add(`${Math.floor((x + dx) / CHUNK)},${Math.floor((z + dz) / CHUNK)}`);
    }
    for (const key of affected) rebuildChunk(...key.split(',').map(Number));
    dirty = true;
  }
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(230, 230), new THREE.MeshPhongMaterial({ color: 0x68aeb3, shininess: 65, transparent: true, opacity: 0.82 }));
  sea.rotation.x = -Math.PI / 2;
  sea.position.set(32, 4.65, 32);
  scene.add(sea);
  const cloudMaterial = new THREE.MeshLambertMaterial({ color: 0xf6f1dc, transparent: true, opacity: 0.82 });
  const cloudGeometry = new THREE.BoxGeometry(1, 1, 1);
  const clouds = new THREE.Group();
  const cloudRng = random(91);
  for (let i = 0; i < 16; i++) {
    const cloud = new THREE.Mesh(cloudGeometry, cloudMaterial);
    cloud.position.set(cloudRng() * 140 - 40, 31 + cloudRng() * 10, cloudRng() * 140 - 40);
    cloud.scale.set(6 + cloudRng() * 10, 0.8 + cloudRng(), 3 + cloudRng() * 4);
    clouds.add(cloud);
  }
  scene.add(clouds);
  const selection = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.005, 1.005, 1.005)), new THREE.LineBasicMaterial({ color: 0xf6f4ce }));
  selection.visible = false;
  scene.add(selection);
  let creatures = createCreatures(world);
  scene.add(creatures.group);
  let creatureTime = 0;
  function resetCreatures() {
    scene.remove(creatures.group);
    creatures.dispose();
    creatures = createCreatures(world);
    creatureTime = 0;
    scene.add(creatures.group);
  }

  let playing = false, started = false, grounded = false, velocity = 0, dirty = false;
  let selected = builder.slots[builder.active], flightY = player.y;
  let resumeAfterInventory = false;
  let sensitivity = 1, target = null, jumpQueued = false;
  const keys = new Set();
  const joystick = { x: 0, y: 0 };
  const actionPointers = new Map();
  let touch = true;
  const canvas = $('world');
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2) * Number($('quality').value));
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
    $('controls-note').textContent = touch
      ? 'Made for touch. No keyboard needed. Tap once to mine or build.'
      : 'WASD to move, Space to jump. Mouse to look, click to mine, right click to build.';
  });
  function pause() {
    resumeAfterInventory = false;
    inventory.close();
    playing = false;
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
  $('play').addEventListener('click', () => {
    playing = true; started = true;
    $('menu').hidden = true; $('hud').hidden = false;
    captureMouse();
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
    dirty = true;
  }
  function renderHotbar() {
    $('hotbar').replaceChildren();
    builder.slots.forEach((id, slot) => {
      const button = document.createElement('button');
      button.className = `slot${slot === builder.active ? ' selected' : ''}`;
      button.dataset.slot = slot;
      button.dataset.block = id;
      button.setAttribute('aria-label', `Select ${BLOCKS[id].name}`);
      button.innerHTML = `<kbd>${slot + 1}</kbd><span class="block-icon" style="background:${BLOCKS[id].color}"></span><small>${BLOCKS[id].name}</small>`;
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
      dirty = true;
    },
    onOpenChange(open) {
      if (open) {
        resumeAfterInventory = playing;
        playing = false;
        releaseInput();
        if (document.pointerLockElement) document.exitPointerLock();
        save();
      } else {
        playing = resumeAfterInventory;
        resumeAfterInventory = false;
        if (playing) captureMouse();
      }
    },
  });
  renderHotbar();
  inventory.select(selected);
  $('inventory-toggle').addEventListener('click', () => { if (playing) inventory.open(); });
  function updateFlightUI() {
    $('flight-toggle').setAttribute('aria-pressed', String(builder.flying));
    $('flight-toggle').textContent = builder.flying ? 'Fly: on' : 'Fly: off';
    $('jump').setAttribute('aria-label', builder.flying ? 'Rise one block' : 'Jump');
    $('jump').querySelector('small').textContent = builder.flying ? 'UP' : 'JUMP';
    $('descend').hidden = !builder.flying;
  }
  function toggleFlight() {
    if (!playing) return;
    builder.flying = !builder.flying;
    velocity = 0; grounded = false; jumpQueued = false;
    flightY = player.y;
    dirty = true;
    updateFlightUI();
    toast(builder.flying ? 'Flight on. Tap ↑ / ↓ to change height.' : 'Flight off. Gravity is back.');
  }
  function changeHeight(direction) {
    if (!playing || !builder.flying) return;
    flightY = THREE.MathUtils.clamp(flightY + direction, 1, HEIGHT + 3);
  }
  function jumpOrRise() {
    if (builder.flying) changeHeight(1);
    else jumpQueued = true;
  }
  updateFlightUI();
  $('flight-toggle').addEventListener('click', toggleFlight);
  $('use-door').addEventListener('click', useDoor);
  addEventListener('keydown', event => {
    if (inventory.isOpen()) return;
    if (event.code === 'Escape' && playing) { pause(); return; }
    if (!playing) return;
    if (['KeyB', 'KeyF', 'KeyE'].includes(event.code)) {
      event.preventDefault();
      if (!event.repeat) {
        if (event.code === 'KeyB') inventory.open();
        if (event.code === 'KeyF') toggleFlight();
        if (event.code === 'KeyE') useDoor();
      }
      return;
    }
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
    keys.add(event.code);
    if (event.code === 'Space' && !event.repeat) jumpOrRise();
    if (builder.flying && ['ShiftLeft', 'ShiftRight'].includes(event.code) && !event.repeat) changeHeight(-1);
    if (/^Digit[1-8]$/.test(event.code)) selectSlot(Number(event.code.slice(-1)) - 1);
  });
  addEventListener('keyup', event => keys.delete(event.code));
  addEventListener('blur', () => { if (playing || inventory.isOpen()) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && (playing || inventory.isOpen())) pause(); });
  function look(dx, dy) {
    player.yaw = (player.yaw - dx * 0.003 * sensitivity) % (Math.PI * 2);
    player.pitch = THREE.MathUtils.clamp(player.pitch - dy * 0.003 * sensitivity, -1.5, 1.5);
    dirty = true;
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
    return raycast(world, [player.x, player.y + 1.58, player.z], direction.toArray());
  }
  function interact(build) {
    if (!playing) return;
    heldTool.swing();
    const hit = findTarget();
    if (!hit) { toast('Aim at a nearby block first.'); return; }
    if (build) {
      const cell = hit.cell.map((v, i) => v + hit.normal[i]);
      if (!inBounds(...cell)) { toast('You reached the edge of this little world.'); return; }
      if (selected === DOOR) {
        const orientation = ((Math.round(player.yaw / (Math.PI / 2)) % 4) + 4) % 4;
        const result = world.placeDoor(...cell, orientation, player);
        if (result.error) { toast(result.error); return; }
        rebuildCells(result.cells);
        return;
      }
      if (world.get(...cell) || intersectsPlayer(...cell, player, selected)) { toast('Step back to leave room for that block.'); return; }
      editBlock(...cell, selected);
    } else {
      const result = world.mine(...hit.cell);
      if (result.error) { toast(result.error); return; }
      rebuildCells(result.cells);
    }
  }
  function useDoor() {
    if (!playing) return;
    const hit = findTarget();
    if (!hit) { toast('Aim at a nearby door first.'); return; }
    const result = world.toggleDoor(...hit.cell, player);
    if (result.error) { toast(result.error); return; }
    heldTool.swing();
    rebuildCells(result.cells);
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

  function save() {
    if (saveBlocked || !dirty) return;
    try {
      localStorage.setItem(SAVE_KEY, world.serialize(player, builder));
      dirty = false;
      $('save-status').textContent = 'Saved on this device';
    } catch (error) {
      console.error('Could not save world', error);
      $('save-status').textContent = 'Save failed · export your world';
      $('menu-message').textContent = 'Device storage is unavailable or full. Export your world to keep a backup.';
      toast('Saving failed. Open the menu and export a backup.');
    }
  }
  setInterval(save, 3000);
  addEventListener('pagehide', save);
  $('export').addEventListener('click', () => {
    try {
      const data = saveBlocked ? localStorage.getItem(SAVE_KEY) : world.serialize(player, builder);
      if (!data) throw new Error('No saved world is available to export.');
      const url = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
      const anchor = document.createElement('a');
      anchor.href = url; anchor.download = 'blockhaven-world.json'; anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      $('menu-message').textContent = 'World exported. Keep the downloaded file as a backup.';
    } catch (error) { console.error('Export failed', error); $('menu-message').textContent = `Export failed: ${error.message}`; }
  });
  $('import').addEventListener('click', () => $('import-file').click());
  $('import-file').addEventListener('change', async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      if (file.size > 5_000_000) throw new Error('World files must be smaller than 5 MB.');
      const restored = World.restore(await file.text());
      if (!confirm('Replace your current world with this imported world? Export a backup first if you want to keep it.')) return;
      world = restored.world; player = restored.player; builder = restored.builder;
      if (collides(world, player)) player = spawn(world);
      selected = builder.slots[builder.active]; flightY = player.y;
      renderHotbar(); inventory.select(selected); updateFlightUI();
      velocity = 0; saveBlocked = false; dirty = true;
      rebuildWorld(); resetCreatures(); save();
      $('menu-message').textContent = 'World imported.';
    } catch (error) { console.error('Import failed', error); $('menu-message').textContent = `Import failed: ${error.message}`; }
    finally { event.target.value = ''; }
  });
  $('reset').addEventListener('click', () => {
    if (!confirm('Start a new island? This replaces your saved world. Export a backup first if you want to keep it.')) return;
    world = new World(crypto.getRandomValues(new Uint32Array(1))[0]);
    player = spawn(world); velocity = 0; saveBlocked = false; dirty = true;
    builder = { slots: [1, 2, 3, 4, 5, 6, 7, 8], active: 0, flying: false };
    selected = builder.slots[0]; flightY = player.y;
    renderHotbar(); inventory.select(selected); updateFlightUI();
    rebuildWorld(); resetCreatures(); save();
    $('menu-message').textContent = 'A fresh island is waiting.';
  });
  function physics(dt) {
    let forward = Number(keys.has('KeyW') || keys.has('ArrowUp')) - Number(keys.has('KeyS') || keys.has('ArrowDown')) + joystick.y;
    let right = Number(keys.has('KeyD') || keys.has('ArrowRight')) - Number(keys.has('KeyA') || keys.has('ArrowLeft')) + joystick.x;
    const length = Math.hypot(forward, right);
    if (length > 1) { forward /= length; right /= length; }
    const speed = builder.flying ? 6 : keys.has('ShiftLeft') || keys.has('ShiftRight') ? 6 : 4.3;
    const dx = (Math.cos(player.yaw) * right - Math.sin(player.yaw) * forward) * speed * dt;
    const dz = (-Math.sin(player.yaw) * right - Math.cos(player.yaw) * forward) * speed * dt;
    player.x += dx; if (collides(world, player)) player.x -= dx;
    player.z += dz; if (collides(world, player)) player.z -= dz;
    if (builder.flying) {
      jumpQueued = false;
      const dy = THREE.MathUtils.clamp(flightY - player.y, -4 * dt, 4 * dt);
      player.y += dy;
      if (collides(world, player)) { player.y -= dy; flightY = player.y; }
      if (dx || dz || dy) dirty = true;
      return;
    }
    if (jumpQueued && grounded) { velocity = 8.5; grounded = false; }
    jumpQueued = false;
    velocity -= 23 * dt;
    const dy = velocity * dt;
    player.y += dy;
    if (collides(world, player)) {
      player.y -= dy;
      grounded = dy < 0;
      velocity = 0;
    } else grounded = false;
    if (dx || dz || Math.abs(dy) > 0.001) dirty = true;
  }
  let last = performance.now(), accumulator = 0, hudTick = 0;
  const previousPosition = new THREE.Vector2(player.x, player.z);
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.1); last = now;
    if (playing) {
      accumulator += dt;
      while (accumulator >= 1 / 120) { physics(1 / 120); accumulator -= 1 / 120; }
      creatureTime += dt;
      creatures.update(dt, creatureTime, player);
      const moving = Math.hypot(player.x - previousPosition.x, player.z - previousPosition.y) > 0.001;
      heldTool.update(dt, moving);
      camera.position.set(player.x, player.y + 1.58, player.z);
      camera.rotation.set(player.pitch, player.yaw, 0, 'YXZ');
      target = findTarget();
      selection.visible = Boolean(target);
      if (target) {
        const bounds = blockBounds(world.get(...target.cell));
        selection.position.set(...target.cell.map((v, axis) => v + (bounds.min[axis] + bounds.max[axis]) / 2));
        selection.scale.set(...bounds.max.map((v, axis) => v - bounds.min[axis]));
      }
      if (now - hudTick > 150) {
        $('coordinates').textContent = `${Math.floor(player.x)} / ${Math.floor(player.y)} / ${Math.floor(player.z)}`;
        $('target-label').textContent = target ? BLOCKS[world.get(...target.cell)].name : '';
        const door = target && doorInfo(world.get(...target.cell));
        $('use-door').hidden = !door;
        if (door) $('use-door').textContent = door.open ? 'Close door' : 'Open door';
        const nearby = creatures.getNearby(player);
        $('creature-label').textContent = nearby ? `${nearby.name} · ${nearby.trait}` : '';
        hudTick = now;
      }
    } else {
      accumulator = 0; selection.visible = false;
      if (!started) {
        camera.position.set(49 + Math.sin(now * 0.000035) * 3, 26, 51);
        camera.lookAt(29, 8, 25);
      }
    }
    clouds.position.x = Math.sin(now * 0.00002) * 4;
    previousPosition.set(player.x, player.z);
    renderer.render(scene, camera);
    if (playing) {
      renderer.autoClear = false;
      renderer.clearDepth();
      renderer.render(heldTool.scene, heldTool.camera);
      renderer.autoClear = true;
    }
  }
  renderer.domElement.addEventListener('webglcontextlost', event => {
    event.preventDefault(); pause();
    fatal(new Error('The graphics context was interrupted. Your last saved world is safe.'));
  });
  requestAnimationFrame(frame);
  dirty = !saveBlocked;
  save();
}

try { start(); } catch (error) { fatal(error); }
offlineSetup();
