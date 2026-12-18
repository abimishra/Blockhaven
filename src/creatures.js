import * as THREE from 'three';
import { HEIGHT, SIZE, random } from './world.js';
import { BLOCKS, blockBounds, blockShapes, WORLD_BLOCKS } from './blocks.js';
import { validateCompanions } from './companion-state.js';

const NATURAL_TREE_BLOCKS = new Set([5, 6, 35, WORLD_BLOCKS.pineNeedles, WORLD_BLOCKS.cherryBlossom, WORLD_BLOCKS.autumnCanopy]);

const SPECIES = [
  { name: 'Wispuff', trait: 'Curious cloud — drifts closer to say hello', behavior: 'curious', color: '#daeaf3', accent: '#a8bedf', flight: 2.6, speed: 0.9 },
  { name: 'Mosskip', trait: 'Shy moss hopper — bounds away gently', behavior: 'hop', color: '#76964a', accent: '#c4da78', speed: 1.8 },
  { name: 'Pebblefold', trait: 'Patient shell grazer — pauses beside visitors', behavior: 'graze', color: '#c39d75', accent: '#7b8886', speed: 0.25 },
  { name: 'Glimmerloom', trait: 'Lantern flier — circles its favorite spot', behavior: 'orbit', color: '#f5cb6a', accent: '#b5cbe6', flight: 2.1, speed: 0.9 },
  { name: 'Drowsprig', trait: 'Sleepy root walker — wakes with a little nod', behavior: 'sleep', color: '#aa7953', accent: '#98b76b', speed: 0.3 },
  { name: 'Cinderibbon', trait: 'Warm-colored ribbon bird — dances in widening circles', behavior: 'circle', color: '#e59163', accent: '#f4cf77', flight: 3.2, speed: 1.2 },
  { name: 'Bramblebit', trait: 'Timid bramble critter — scurries away from company', behavior: 'flee', color: '#936a91', accent: '#b8c17a', speed: 2.3 },
  { name: 'Tidejelly', trait: 'Shore-loving jelly — bounces higher to greet you', behavior: 'bounce', color: '#79c5c6', accent: '#c0eee0', speed: 0.55 },
];

const RADIUS = 1;
const BODY_HEIGHT = 2.05;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

// Natural trees are obstacles, not ground. Explicitly placed timber/leaves still count.
function ground(world, x, z) {
  x = Math.floor(x);
  z = Math.floor(z);
  const limit = world.height ?? HEIGHT;
  for (let y = limit - 1; y >= 0; y--) {
    const block = world.get(x, y, z);
    if (block && BLOCKS[block].solid !== false && (!NATURAL_TREE_BLOCKS.has(block) || world.isEdited(x, y, z))) return y + blockBounds(block).max[1];
  }
  return null;
}

function support(world, x, z) {
  const heights = [];
  for (const dx of [-RADIUS, RADIUS]) for (const dz of [-RADIUS, RADIUS]) {
    const height = ground(world, x + dx, z + dz);
    if (height === null) return null;
    heights.push(height);
  }
  const center = ground(world, x, z);
  return center === null ? null : Math.max(center, ...heights);
}

function clear(world, x, y, z) {
  const limit = world.height ?? HEIGHT;
  const outside = world.endless ?
    !world.inBounds(Math.floor(x - RADIUS), 1, Math.floor(z - RADIUS)) ||
      !world.inBounds(Math.floor(x + RADIUS), 1, Math.floor(z + RADIUS)) :
    x < RADIUS || z < RADIUS || x > SIZE - RADIUS || z > SIZE - RADIUS;
  if (outside ||
      y < 1 || y + BODY_HEIGHT >= limit) return false;
  for (let ix = Math.floor(x - RADIUS); ix <= Math.floor(x + RADIUS); ix++)
    for (let iz = Math.floor(z - RADIUS); iz <= Math.floor(z + RADIUS); iz++)
      for (let iy = Math.floor(y + 0.02); iy <= Math.floor(y + BODY_HEIGHT); iy++)
        if (BLOCKS[world.get(ix, iy, iz)]?.solid !== false && blockShapes(world.get(ix, iy, iz), world, ix, iy, iz).some(bounds =>
          ix + bounds.min[0] < x + RADIUS && ix + bounds.max[0] > x - RADIUS &&
          iz + bounds.min[2] < z + RADIUS && iz + bounds.max[2] > z - RADIUS &&
          iy + bounds.min[1] < y + BODY_HEIGHT && iy + bounds.max[1] > y + 0.02)) return false;
  return true;
}

export function mergedBoxes(boxes) {
  const positions = [], normals = [], colors = [];
  for (const [x, y, z, width, height, depth, hex] of boxes) {
    const indexed = new THREE.BoxGeometry(width, height, depth);
    const box = indexed.toNonIndexed();
    box.translate(x, y, z);
    const color = new THREE.Color(hex);
    positions.push(...box.attributes.position.array);
    normals.push(...box.attributes.normal.array);
    for (let i = 0; i < box.attributes.position.count; i++) colors.push(color.r, color.g, color.b);
    indexed.dispose();
    box.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

function model(species) {
  const c = species.color, a = species.accent;
  const boxes = [], moving = [];
  const box = (x, y, z, w, h, d, color = c) => boxes.push([x, y, z, w, h, d, color]);
  const limb = (x, y, z, w, h, d, color = a) => moving.push([x, y, z, w, h, d, color]);
  let faceY = 0.8, faceZ = 0.46;
  switch (species.behavior) {
    case 'curious':
      box(0, 0.9, 0, 1, 0.65, 0.85);
      box(-0.5, 0.82, 0, 0.4, 0.4, 0.6);
      box(0.5, 0.98, 0, 0.4, 0.45, 0.6);
      for (const x of [-0.38, 0, 0.38]) limb(x, 0.28, -0.25, 0.15, 0.7, 0.15);
      faceY = 0.98;
      break;
    case 'hop':
      box(0, 0.65, 0, 0.8, 0.7, 0.8);
      box(-0.27, 1.25, 0, 0.2, 0.65, 0.22, a);
      box(0.27, 1.18, 0, 0.2, 0.5, 0.22, a);
      for (const x of [-0.4, 0.4]) limb(x, 0.18, 0.1, 0.35, 0.3, 0.65);
      break;
    case 'graze':
      box(0, 0.67, -0.12, 1.2, 0.8, 1.1, a);
      box(0, 1.1, -0.12, 0.7, 0.2, 0.65, c);
      box(0, 0.43, 0.57, 0.5, 0.4, 0.5);
      for (const x of [-0.4, 0.4]) for (const z of [-0.4, 0.35]) limb(x, 0.16, z, 0.23, 0.3, 0.25, c);
      faceY = 0.48; faceZ = 0.84;
      break;
    case 'orbit':
      box(0, 0.85, 0, 0.55, 1.05, 0.55);
      box(0, 1.43, 0, 0.8, 0.16, 0.8, a);
      box(0, 0.24, 0, 0.18, 0.25, 0.18, a);
      for (const x of [-0.53, 0.53]) limb(x, 1.03, 0, 0.5, 0.12, 0.45);
      faceZ = 0.3;
      break;
    case 'sleep':
      box(0, 0.82, 0, 0.65, 1.05, 0.65);
      box(0, 1.4, 0, 1.1, 0.3, 0.85, a);
      box(-0.28, 1.62, 0, 0.4, 0.15, 0.4, a);
      for (const x of [-0.4, 0.4]) limb(x, 0.2, 0, 0.45, 0.35, 0.6, c);
      faceY = 0.95; faceZ = 0.35;
      break;
    case 'circle':
      box(0, 0.85, 0, 0.5, 0.55, 0.85);
      box(0, 1.02, 0.53, 0.28, 0.2, 0.3, a);
      box(0, 0.66, -0.64, 0.18, 0.18, 0.6, a);
      for (const x of [-0.52, 0.52]) limb(x, 0.95, -0.05, 0.65, 0.13, 0.75);
      faceY = 1.08; faceZ = 0.45;
      break;
    case 'flee':
      box(0, 0.6, 0, 0.85, 0.65, 1);
      for (const x of [-0.3, 0, 0.3]) box(x, 1.02, -0.15, 0.17, 0.4, 0.45, a);
      for (const x of [-0.4, 0.4]) for (const z of [-0.3, 0.3]) limb(x, 0.17, z, 0.18, 0.3, 0.2);
      faceY = 0.67; faceZ = 0.53;
      break;
    case 'bounce':
      box(0, 0.55, 0, 1.1, 0.65, 1);
      box(0, 0.95, 0, 0.75, 0.2, 0.7, a);
      for (const x of [-0.35, 0, 0.35]) limb(x, 0.13, 0, 0.22, 0.22, 0.7);
      faceY = 0.65; faceZ = 0.53;
      break;
  }
  for (const x of [-0.15, 0.15]) {
    box(x, faceY, faceZ, 0.19, 0.19, 0.06, '#fff5dd');
    box(x, faceY, faceZ + 0.04, 0.085, 0.105, 0.035, '#293442');
  }
  return [mergedBoxes(boxes), mergedBoxes(moving)];
}

/**
 * Saved companions are validated copies; snapshot() is the persistence boundary.
 * Distant followers relocate near center, while distant stays remain unloaded.
 */
export function createCreatures(world, center = { x: 32.5, z: 32.5 }, options = { companions: [] }) {
  const records = new Map(validateCompanions(options.companions).map(record => [record.id, record]));
  const group = new THREE.Group();
  group.name = 'Friendly creatures';
  const rng = random((world.seed ^ 0x63d72af1) >>> 0);
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const glow = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#6f4a19', emissiveIntensity: 0.3 });
  const geometries = [], creatures = [];
  const models = new Map();
  const anchor = `${Math.floor(center.x / SIZE)},${Math.floor(center.z / SIZE)}`;
  let disposed = false;

  const local = position => Math.abs(position.x - center.x) <= 40 && Math.abs(position.z - center.z) <= 40;
  function safeSite(species, position, preserve = false) {
    if (preserve) {
      const floor = support(world, position.x, position.z);
      const supportedY = floor === null ? null : floor + (species.flight || 0);
      if (supportedY !== null && Math.abs(position.y - supportedY) <= (species.flight ? 0.15 : 0.02) &&
          clear(world, position.x, position.y, position.z)) return { x: position.x, y: position.y, z: position.z };
    }
    for (let attempt = 0; attempt < 49; attempt++) {
      const angle = attempt * 2.4, radius = attempt === 0 ? 0 : 2 + attempt * 0.13;
      const x = position.x + Math.cos(angle) * radius, z = position.z + Math.sin(angle) * radius;
      if (Math.abs(x) > 1e6 || Math.abs(z) > 1e6) continue;
      const floor = support(world, x, z);
      const y = floor === null ? null : floor + (species.flight || 0);
      if (y !== null && clear(world, x, y, z)) return { x, y, z };
    }
    return null;
  }

  function addCreature(species, site, id, phase, heading, record = null) {
    const root = new THREE.Group();
    root.name = record?.name ?? species.name;
    root.userData = {
      id, species: species.name, name: root.name, trait: species.trait,
      isCompanion: Boolean(record), mode: record?.mode ?? null,
    };
    root.position.set(site.x, site.y, site.z);
    const skin = species.flight && species.behavior !== 'curious' ? glow : material;
    const parts = models.get(species.name);
    const body = new THREE.Mesh(parts[0], skin);
    const appendages = new THREE.Mesh(parts[1], skin);
    root.add(body, appendages);
    group.add(root);
    root.rotation.y = heading;
    creatures.push({
      species, root, body, appendages, home: site, phase, heading, record,
      near: false, returningHome: false, moveSpeed: 0, visualY: site.y,
    });
  }

  for (const species of SPECIES) {
    const parts = model(species);
    models.set(species.name, parts);
    geometries.push(...parts);
    for (let individual = 0; individual < 2; individual++) {
      let site = null;
      const welcome = individual === 0 && (species.behavior === 'curious' || species.behavior === 'graze');
      for (let attempt = 0; attempt < 400; attempt++) {
        const nearSpawn = welcome && attempt < 300;
        const angle = rng() * Math.PI * 2;
        const radius = 4.25 + rng() * 0.5;
        const x = nearSpawn ? center.x + Math.cos(angle) * radius :
          world.endless ? center.x + (rng() - 0.5) * 60 : 2 + rng() * (SIZE - 4);
        const z = nearSpawn ? center.z + Math.sin(angle) * radius :
          world.endless ? center.z + (rng() - 0.5) * 60 : 2 + rng() * (SIZE - 4);
        const floor = support(world, x, z);
        if (floor === null) continue;
        const y = floor + (species.flight || 0);
        if (!clear(world, x, y, z)) continue;
        if (species.behavior === 'bounce' && attempt < 300 && world.get(Math.floor(x), floor - 1, Math.floor(z)) !== 4) continue;
        if (creatures.some(other => Math.hypot(x - other.root.position.x, z - other.root.position.z) < 3)) continue;
        site = { x, y, z };
        break;
      }
      if (!site) continue;
      const phase = rng() * Math.PI * 2, heading = rng() * Math.PI * 2;
      const id = `${species.name}:${individual}@${anchor}`;
      if (!records.has(id)) addCreature(species, site, id, phase, heading);
    }
  }

  // Distant stays remain data only: never query their terrain during a streamed reset.
  function loadCompanions() {
    for (const record of records.values()) {
      if (creatures.some(creature => creature.record === record)) continue;
      if (record.mode === 'stay' && !local(record)) continue;
      const species = SPECIES.find(species => species.name === record.species);
      const site = local(record) ? safeSite(species, record, true) :
        safeSite(species, { x: center.x + 3, z: center.z });
      if (site) {
        Object.assign(record, site);
        addCreature(species, site, record.id, 0, 0, record);
      }
    }
  }
  loadCompanions();

  function update(dt, elapsedSeconds, player) {
    if (disposed || !Number.isFinite(dt) || !Number.isFinite(elapsedSeconds)) return;
    dt = clamp(dt, 0, 0.1);
    loadCompanions();
    for (const creature of creatures) {
      const { species, root, body, appendages, phase, home } = creature;
      const p = root.position, time = elapsedSeconds + phase;
      const dx = (player?.x ?? -100) - p.x, dz = (player?.z ?? -100) - p.z;
      const distance = Math.hypot(dx, dz);
      const near = distance < (creature.near ? 6 : 5) && Math.abs((player?.y ?? -100) - p.y) < (creature.near ? 7 : 6);
      creature.near = near;
      const homeDistance = Math.hypot(p.x - home.x, p.z - home.z);
      // Separate arrival/departure thresholds prevent frame-by-frame direction reversals.
      if (homeDistance > 7) creature.returningHome = true;
      else if (homeDistance < 3) creature.returningHome = false;
      let vx = Math.sin(creature.heading + Math.sin(time * 0.35) * 0.65);
      let vz = Math.cos(creature.heading + Math.sin(time * 0.35) * 0.65);
      let speed = species.speed;
      const shy = species.behavior === 'hop' || species.behavior === 'flee';
      if (creature.record) {
        const following = creature.record.mode === 'follow' && Number.isFinite(player?.x) && Number.isFinite(player?.z);
        vx = following ? dx / (distance || 1) : 0;
        vz = following ? dz / (distance || 1) : 0;
        speed = following && distance > 2.15 ? Math.min(3, (distance - 2) * 2) : 0;
      } else if (near && (shy || species.behavior === 'curious')) {
        const sign = shy ? -1 : 1;
        vx = sign * dx / (distance || 1);
        vz = sign * dz / (distance || 1);
        if (!shy && distance < 2) speed = 0;
        if (shy) speed *= 1.5;
      } else if (species.behavior === 'orbit' || species.behavior === 'circle') {
        const angle = time * (species.behavior === 'circle' ? 0.7 : 0.45);
        const radius = species.behavior === 'circle' && near ? 4 : 2.5;
        vx = home.x + Math.sin(angle) * radius - p.x;
        vz = home.z + Math.cos(angle) * radius - p.z;
        const length = Math.hypot(vx, vz);
        if (length > 1) { vx /= length; vz /= length; }
      } else if (creature.returningHome) {
        vx = (home.x - p.x) / homeDistance;
        vz = (home.z - p.z) / homeDistance;
      }
      if (!creature.record) {
        if (species.behavior === 'graze' && near) speed = 0;
        if (species.behavior === 'sleep') speed *= near ? 1 : Math.max(0, Math.sin(time * 0.3) - 0.7);
        if (species.behavior === 'hop') speed *= Math.max(0, Math.sin(time * 5));
      }
      const desiredSpeed = speed * Math.hypot(vx, vz);
      creature.moveSpeed += (desiredSpeed - creature.moveSpeed) * (1 - Math.exp(-8 * dt));
      if (desiredSpeed > 0.01) {
        const turn = Math.atan2(vx, vz) - root.rotation.y;
        root.rotation.y += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -6 * dt, 6 * dt);
      }

      const floor = support(world, p.x, p.z);
      const restingY = floor === null ? p.y : floor + (species.flight || 0);
      const bob = species.flight ? Math.sin(time * 2) * 0.14 : 0;
      const staying = creature.record?.mode === 'stay';
      const currentY = staying ? restingY : restingY + bob;
      // Re-sample edited terrain every frame, and recover if a new block encloses us.
      if (floor === null || !clear(world, p.x, currentY, p.z)) {
        root.visible = false;
        if (creature.record) {
          const site = safeSite(species, p);
          if (site) {
            p.set(site.x, site.y, site.z);
            Object.assign(creature.record, site);
            creature.visualY = site.y;
            creature.moveSpeed = 0;
            body.position.y = appendages.position.y = 0;
            root.visible = true;
          }
          continue;
        }
        for (let attempt = 0; attempt < 32; attempt++) {
          const angle = attempt * 2.4, radius = 1 + attempt * 0.18;
          const x = world.endless ? p.x + Math.cos(angle) * radius : clamp(p.x + Math.cos(angle) * radius, RADIUS, SIZE - RADIUS);
          const z = world.endless ? p.z + Math.sin(angle) * radius : clamp(p.z + Math.sin(angle) * radius, RADIUS, SIZE - RADIUS);
          const nextFloor = support(world, x, z);
          if (nextFloor !== null && clear(world, x, nextFloor + (species.flight || 0), z)) {
            p.set(x, nextFloor + (species.flight || 0), z);
            creature.visualY = p.y;
            creature.moveSpeed = 0;
            root.visible = true;
            break;
          }
        }
        continue;
      }
      root.visible = true;
      p.y = currentY;
      const step = staying ? 0 : creature.moveSpeed * dt;
      const x = p.x + Math.sin(root.rotation.y) * step;
      const z = p.z + Math.cos(root.rotation.y) * step;
      const nextFloor = support(world, x, z);
      const nextY = staying ? p.y : nextFloor === null ? null : nextFloor + (species.flight || 0) + bob;
      if (nextY !== null && Math.abs(nextY - p.y) <= 1.01 && clear(world, x, nextY, z)) {
        p.set(x, nextY, z);
      } else {
        creature.moveSpeed = 0;
        creature.heading += dt * 3;
      }
      if (Math.abs(p.y - creature.visualY) > 2) creature.visualY = p.y;
      creature.visualY += (p.y - creature.visualY) * (1 - Math.exp(-12 * dt));
      if (creature.visualY > p.y && !clear(world, p.x, creature.visualY, p.z)) creature.visualY = p.y;
      const bounce = species.behavior === 'hop' ? Math.max(0, Math.sin(time * 5)) * 0.35 :
        species.behavior === 'bounce' ? Math.abs(Math.sin(time * 3)) * (near ? 0.45 : 0.22) : 0;
      // Smooth the model over steps while the logical position remains terrain-supported.
      body.position.y = appendages.position.y = creature.visualY - p.y + bounce;
      appendages.rotation.z = Math.sin(time * (species.flight ? 7 : 5)) * (species.flight ? 0.13 : 0.05);
      body.rotation.x = species.behavior === 'sleep' ? Math.sin(time * (near ? 3 : 0.6)) * 0.07 : 0;
      if (species.behavior === 'bounce') body.scale.set(1 + bounce * 0.15, 1 - bounce * 0.18, 1 + bounce * 0.15);
      if (creature.record) Object.assign(creature.record, { x: p.x, y: p.y, z: p.z });
    }
  }

  function getNearby(player) {
    if (disposed || !player) return null;
    let closest = null, distance = 6;
    for (const { root } of creatures) {
      if (!root.visible) continue;
      const next = Math.hypot(root.position.x - player.x, root.position.y + 0.7 - player.y, root.position.z - player.z);
      if (next < distance) {
        closest = { ...root.userData };
        distance = next;
      }
    }
    return closest;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const geometry of geometries) geometry.dispose();
    material.dispose();
    glow.dispose();
    group.clear();
  }

  function snapshot() {
    return validateCompanions([...records.values()]);
  }

  function befriend(player, name) {
    if (disposed) return { error: 'These creatures are no longer here.' };
    if (records.size >= 3) return { error: 'You can have at most three companions.' };
    if (typeof name !== 'string' || !name.trim() || name.trim().length > 32) return { error: 'Choose a name of 1–32 characters.' };
    let closest = null, distance = 6;
    for (const creature of creatures) {
      if (creature.record || !creature.root.visible) continue;
      const p = creature.root.position;
      const next = Math.hypot(p.x - player?.x, p.y + 0.7 - player?.y, p.z - player?.z);
      if (next < distance) { closest = creature; distance = next; }
    }
    if (!closest) return { error: 'Move within six blocks of a wild creature.' };
    const site = safeSite(closest.species, closest.root.position, true);
    if (!site) return { error: 'There is no safe place for this companion nearby.' };
    const record = {
      id: closest.root.userData.id, species: closest.species.name, name: name.trim(), mode: 'follow', ...site,
    };
    records.set(record.id, record);
    closest.record = record;
    closest.root.position.set(site.x, site.y, site.z);
    closest.moveSpeed = 0;
    closest.root.name = record.name;
    Object.assign(closest.root.userData, { name: record.name, isCompanion: true, mode: record.mode });
    return { companion: { ...record } };
  }

  function changeCompanion(id, field, value) {
    const record = records.get(id);
    if (disposed || !record) return { error: 'Companion not found.' };
    if (field === 'mode' ? !['follow', 'stay'].includes(value) :
      typeof value !== 'string' || !value.trim() || value.trim().length > 32) return { error: 'Invalid companion setting.' };
    record[field] = field === 'name' ? value.trim() : value;
    const creature = creatures.find(creature => creature.record === record);
    if (creature) {
      creature.root.userData[field] = record[field];
      creature.root.name = record.name;
      creature.moveSpeed = 0;
    }
    loadCompanions();
    return { companion: { ...record } };
  }

  return {
    group, update, getNearby, dispose, snapshot, befriend,
    setMode: (id, mode) => changeCompanion(id, 'mode', mode),
    rename: (id, name) => changeCompanion(id, 'name', name),
  };
}
