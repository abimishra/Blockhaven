import * as THREE from 'three';
import { HEIGHT, SIZE, random } from './world.js';
import { BLOCKS, blockBounds, blockShapes } from './blocks.js';
import { mergedBoxes } from './creatures.js';
import { ANIMAL_SPECIES, PET_LIMIT, HORSE, PRODUCE, produceFor, cleanPetName, restorePets } from './animal-state.js';
import { moveMount, mountCollides, horseInDeepWater } from './riding.js';

export const WILD_ANIMALS = ['puffwool', 'puffwool', 'clucklet', 'clucklet', 'dapplemoo', 'snufflet', 'breezemane'];
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const facing = (vx, vz) => Math.atan2(-vx, -vz);

export const TROUGH_REACH = 6;
export const PEN_RADIUS = 3;
// Natural trees are obstacles, not ground; explicitly placed timber/leaves still count.
// Fences, gates and troughs are pen obstacles: animals never step on top of them.
const penPiece = block => Boolean(BLOCKS[block].fence || BLOCKS[block].gate || BLOCKS[block].trough);
function ground(world, x, z) {
  x = Math.floor(x); z = Math.floor(z);
  for (let y = HEIGHT - 1; y >= 0; y--) {
    const block = world.get(x, y, z);
    if (BLOCKS[block]?.water) return null; // Farm animals stay on dry land.
    if (block && BLOCKS[block].solid !== false && !penPiece(block) && (!(block === 5 || block === 6) || world.isEdited(x, y, z))) return y + blockBounds(block).max[1];
  }
  return null;
}
export function animalSupport(world, x, z, radius) {
  let top = ground(world, x, z);
  if (top === null) return null;
  for (const dx of [-radius, radius]) for (const dz of [-radius, radius]) {
    const height = ground(world, x + dx, z + dz);
    if (height === null) return null;
    top = Math.max(top, height);
  }
  return top;
}
export function animalClear(world, x, y, z, spec) {
  const r = spec.radius;
  const outside = world.endless
    ? !world.inBounds(Math.floor(x - r), 1, Math.floor(z - r)) || !world.inBounds(Math.floor(x + r), 1, Math.floor(z + r))
    : x < r || z < r || x > SIZE - r || z > SIZE - r;
  if (outside || y < 1 || y + spec.height >= HEIGHT) return false;
  for (let ix = Math.floor(x - r); ix <= Math.floor(x + r); ix++)
    for (let iz = Math.floor(z - r); iz <= Math.floor(z + r); iz++)
      for (let iy = Math.floor(y + 0.02); iy <= Math.floor(y + spec.height); iy++) {
        const block = world.get(ix, iy, iz);
        if (!block || BLOCKS[block].solid === false) continue;
        if (blockShapes(block, world, ix, iy, iz).some(b =>
          ix + b.min[0] < x + r && ix + b.max[0] > x - r && iz + b.min[2] < z + r && iz + b.max[2] > z - r &&
          iy + b.min[1] < y + spec.height && iy + b.max[1] > y + 0.02)) return false;
      }
  return true;
}

const eyes = (y, z, spread = 0.1) => [-spread, spread].flatMap(x => [
  [x, y, z, 0.09, 0.09, 0.03, '#fff5dd'], [x, y, z - 0.02, 0.045, 0.06, 0.02, '#293442'],
]);
// Original blocky farm animals. Front faces -Z; legs hang below a hip pivot.
const MODELS = {
  puffwool: { hip: 0.45, front: -0.3, back: 0.4, legs: [[-0.25, '#5a4a62'], [0.25, '#5a4a62']], legSize: [0.14, 0.45], body: [
    [0, 0.75, 0.05, 0.85, 0.6, 1.05, '#f1ead8'], [0, 1.1, 0.1, 0.6, 0.2, 0.7, '#fbf6ea'], [0.32, 0.85, 0.3, 0.3, 0.35, 0.35, '#fbf6ea'],
    [-0.32, 0.9, -0.15, 0.3, 0.32, 0.35, '#fbf6ea'], [0, 0.95, -0.6, 0.38, 0.38, 0.38, '#6f5d78'],
    [-0.24, 1.04, -0.55, 0.14, 0.08, 0.14, '#6f5d78'], [0.24, 1.04, -0.55, 0.14, 0.08, 0.14, '#6f5d78'], ...eyes(1, -0.8)] },
  clucklet: { hip: 0.24, front: 0, back: 0, legs: [[-0.09, '#e9a23b']], backLegs: [[0.09, '#e9a23b']], legSize: [0.05, 0.24], body: [
    [0, 0.42, 0.02, 0.4, 0.36, 0.48, '#f2c28b'], [0, 0.7, -0.2, 0.26, 0.26, 0.24, '#f7d6a6'], [0, 0.66, -0.36, 0.08, 0.06, 0.08, '#e9a23b'],
    [0, 0.87, -0.2, 0.06, 0.1, 0.18, '#5fb3a8'], [0, 0.62, 0.3, 0.28, 0.24, 0.1, '#5fb3a8'],
    [-0.22, 0.45, 0.02, 0.05, 0.22, 0.32, '#e3ad73'], [0.22, 0.45, 0.02, 0.05, 0.22, 0.32, '#e3ad73'], ...eyes(0.74, -0.33, 0.07)] },
  dapplemoo: { hip: 0.62, front: -0.45, back: 0.6, legs: [[-0.3, '#7e8f9c'], [0.3, '#7e8f9c']], legSize: [0.2, 0.62], body: [
    [0, 1, 0.1, 0.95, 0.75, 1.45, '#a9bccb'], [0.3, 1.18, 0.35, 0.4, 0.36, 0.5, '#eef0e6'], [-0.3, 0.95, -0.2, 0.38, 0.4, 0.45, '#eef0e6'],
    [0, 1.25, -0.8, 0.5, 0.45, 0.45, '#bfcfda'], [0, 1.12, -1.05, 0.4, 0.2, 0.1, '#e9c9c0'], [0, 1.5, -0.8, 0.3, 0.06, 0.2, '#e79ac0'],
    [-0.3, 1.4, -0.75, 0.16, 0.08, 0.1, '#bfcfda'], [0.3, 1.4, -0.75, 0.16, 0.08, 0.1, '#bfcfda'], ...eyes(1.32, -1.04, 0.13)] },
  snufflet: { hip: 0.24, front: -0.2, back: 0.3, legs: [[-0.16, '#c98463'], [0.16, '#c98463']], legSize: [0.12, 0.24], body: [
    [0, 0.45, 0.05, 0.55, 0.45, 0.75, '#e9a77f'], [0, 0.52, -0.42, 0.42, 0.38, 0.3, '#eeb48f'], [0, 0.46, -0.6, 0.2, 0.14, 0.08, '#d7826a'],
    [-0.14, 0.75, -0.42, 0.1, 0.1, 0.06, '#d7826a'], [0.14, 0.75, -0.42, 0.1, 0.1, 0.06, '#d7826a'], [0, 0.6, 0.45, 0.08, 0.08, 0.12, '#d7826a'],
    ...eyes(0.6, -0.58, 0.1)] },
  breezemane: { hip: 0.85, front: -0.45, back: 0.55, legs: [[-0.22, '#8a5c3a'], [0.22, '#8a5c3a']], legSize: [0.18, 0.85], body: [
    [0, 1.15, 0.05, 0.7, 0.65, 1.45, '#b07a4f'], [0, 1.6, -0.65, 0.36, 0.6, 0.38, '#b07a4f'], [0, 1.85, -0.95, 0.34, 0.36, 0.56, '#a06c44'],
    [0, 1.8, -0.55, 0.1, 0.75, 0.55, '#f0e2b8'], [0, 1.15, 0.85, 0.16, 0.6, 0.16, '#f0e2b8'], [0, 1.5, 0.05, 0.74, 0.08, 0.6, '#4f8f8a'],
    [-0.1, 2.08, -0.82, 0.08, 0.14, 0.08, '#a06c44'], [0.1, 2.08, -0.82, 0.08, 0.14, 0.08, '#a06c44'], ...eyes(1.92, -1.24, 0.1)] },
};
const RIDER = [
  [0, 1.95, 0.05, 0.42, 0.6, 0.26, '#5fa58f'], [0, 2.45, 0.05, 0.34, 0.34, 0.34, '#e2b48c'], [0, 2.64, 0.08, 0.36, 0.08, 0.36, '#5a3d2b'],
  [-0.42, 1.45, 0, 0.12, 0.45, 0.16, '#4b5f8a'], [0.42, 1.45, 0, 0.12, 0.45, 0.16, '#4b5f8a'],
  [-0.3, 1.75, -0.12, 0.12, 0.12, 0.3, '#5fa58f'], [0.3, 1.75, -0.12, 0.12, 0.12, 0.3, '#5fa58f'],
];
function buildModel(key) {
  const m = MODELS[key], [w, h] = m.legSize;
  const legs = list => list.flatMap(([x, color]) => [[x, -h / 2, 0, w, h, w, color]]);
  return {
    body: mergedBoxes(m.body),
    front: mergedBoxes(legs(m.legs)),
    back: mergedBoxes(legs(m.backLegs ?? m.legs)),
  };
}

/**
 * Peaceful farm animals near the explored area. Wild animals are seeded per anchor
 * and never saved; befriended pets (max PET_LIMIT) are validated copies.
 * Animals never edit terrain; they only read blocks for footing.
 */
export function createAnimals(world, center = { x: 32.5, z: 32.5 }, options = {}) {
  const records = new Map(restorePets(options.pets ?? [], world).map(record => [record.id, record]));
  let ridingId = options.ridingId ?? null;
  const group = new THREE.Group();
  group.name = 'Farm animals';
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const models = new Map(Object.keys(ANIMAL_SPECIES).map(key => [key, buildModel(key)]));
  const riderGeometry = mergedBoxes(RIDER);
  const rider = new THREE.Mesh(riderGeometry, material);
  rider.name = 'Rider'; rider.visible = false;
  const animals = [];
  const ax = Math.floor(center.x / SIZE), az = Math.floor(center.z / SIZE), anchor = `${ax},${az}`;
  const rng = random((world.seed ^ 0x5a17f00d ^ Math.imul(ax, 73856093) ^ Math.imul(az, 19349663)) >>> 0);
  let disposed = false;
  const local = p => Math.abs(p.x - center.x) <= 40 && Math.abs(p.z - center.z) <= 40;

  function safeSite(spec, position, preserve = false) {
    if (preserve) {
      const floor = animalSupport(world, position.x, position.z, spec.radius);
      if (floor !== null && Math.abs(position.y - floor) <= 0.02 && animalClear(world, position.x, position.y, position.z, spec)) return { x: position.x, y: position.y, z: position.z };
    }
    for (let attempt = 0; attempt < 49; attempt++) {
      const angle = attempt * 2.4, radius = attempt === 0 ? 0 : 1.5 + attempt * 0.13;
      const x = position.x + Math.cos(angle) * radius, z = position.z + Math.sin(angle) * radius;
      if (Math.abs(x) > 999990 || Math.abs(z) > 999990) continue;
      const y = animalSupport(world, x, z, spec.radius);
      if (y !== null && animalClear(world, x, y, z, spec)) return { x, y, z };
    }
    return null;
  }

  function addAnimal(key, site, id, phase, yaw, record = null) {
    const spec = ANIMAL_SPECIES[key], model = MODELS[key], parts = models.get(key);
    const root = new THREE.Group();
    const body = new THREE.Mesh(parts.body, material);
    const front = new THREE.Mesh(parts.front, material), back = new THREE.Mesh(parts.back, material);
    front.position.set(0, model.hip, model.front); back.position.set(0, model.hip, model.back);
    root.add(body, front, back);
    root.position.set(site.x, site.y, site.z);
    root.rotation.y = yaw;
    root.name = record?.name ?? spec.name;
    group.add(root);
    const animal = { id, key, spec, root, body, front, back, home: { ...site }, phase, record,
      moveSpeed: 0, visualY: site.y, wander: yaw, speed: 0, velocity: 0, grounded: true, happy: 0, penned: false, penCheck: 0 };
    animals.push(animal);
    return animal;
  }

  WILD_ANIMALS.forEach((key, index) => {
    const spec = ANIMAL_SPECIES[key];
    let site = null;
    for (let attempt = 0; attempt < 300; attempt++) {
      const angle = rng() * Math.PI * 2;
      const radius = spec.rideable ? 6 + rng() * 3 : 7 + rng() * 17;
      let x = center.x + Math.cos(angle) * radius, z = center.z + Math.sin(angle) * radius;
      if (!world.endless) { x = clamp(x, 2, SIZE - 2); z = clamp(z, 2, SIZE - 2); }
      const y = animalSupport(world, x, z, spec.radius);
      if (y === null || !animalClear(world, x, y, z, spec)) continue;
      // Prefer grassy meadows first; any clear footing is accepted later.
      if (attempt < 200 && ![1, 33].includes(world.get(Math.floor(x), Math.ceil(y) - 1, Math.floor(z)))) continue;
      if (animals.some(other => Math.hypot(other.root.position.x - x, other.root.position.z - z) < 2.5)) continue;
      site = { x, y, z };
      break;
    }
    const phase = rng() * Math.PI * 2, yaw = rng() * Math.PI * 2;
    const id = `${key}:${index}@${anchor}`;
    if (site && !records.has(id)) addAnimal(key, site, id, phase, yaw);
  });

  // Distant staying pets remain saved data only and are never simulated.
  function loadPets() {
    for (const record of records.values()) {
      if (animals.some(animal => animal.record === record)) continue;
      const spec = ANIMAL_SPECIES[record.species];
      let site;
      if (record.id === ridingId) site = mountCollides(world, record) ? safeSite(spec, record) : { x: record.x, y: record.y, z: record.z };
      else if (record.mode === 'stay' && !local(record)) continue;
      else site = local(record) ? safeSite(spec, record, true) : safeSite(spec, { x: center.x + 2.5, z: center.z + 1.5 });
      if (!site) { if (record.id === ridingId) ridingId = null; continue; }
      Object.assign(record, site);
      addAnimal(record.species, site, record.id, 0, record.yaw, record);
    }
  }
  loadPets();
  syncRider();

  function syncRider() {
    const horse = animals.find(animal => animal.id === ridingId);
    rider.removeFromParent();
    rider.visible = Boolean(horse);
    if (horse) horse.root.add(rider);
  }

  function info(animal) {
    return { id: animal.id, key: animal.key, species: animal.spec.name, name: animal.record?.name ?? animal.spec.name,
      trait: animal.spec.trait, isPet: Boolean(animal.record), mode: animal.record?.mode ?? null, rideable: Boolean(animal.spec.rideable),
      x: animal.root.position.x, y: animal.root.position.y, z: animal.root.position.z };
  }

  function update(dt, elapsed, player) {
    if (disposed || !Number.isFinite(dt) || !Number.isFinite(elapsed)) return;
    dt = clamp(dt, 0, 0.1);
    loadPets();
    for (const animal of animals) {
      const { spec, root, record } = animal, p = root.position, time = elapsed + animal.phase;
      animal.happy = Math.max(0, animal.happy - dt);
      const produce = record && produceFor(record.species);
      if (produce) record.produce = Math.min(PRODUCE[produce].seconds, (record.produce ?? 0) + dt);
      if (animal.id === ridingId) { animateLegs(animal, time, Math.abs(animal.speed)); continue; }
      if (record?.mode === 'stay' && (animal.penCheck -= dt) <= 0) { animal.penCheck = 2; animal.penned = troughNear(animal.home, TROUGH_REACH + 2); }
      const dx = (player?.x ?? 1e9) - p.x, dz = (player?.z ?? 1e9) - p.z, distance = Math.hypot(dx, dz);
      let vx = 0, vz = 0, speed = 0;
      if (record?.mode === 'stay' && animal.penned) {
        // Penned animals amble gently around the trough area; fences and closed gates hold them.
        const homeDistance = Math.hypot(p.x - animal.home.x, p.z - animal.home.z);
        if (homeDistance > PEN_RADIUS) { vx = (animal.home.x - p.x) / homeDistance; vz = (animal.home.z - p.z) / homeDistance; speed = spec.speed * 0.6; }
        else if (Math.sin(time * 0.4) <= 0.35) {
          const heading = animal.wander + Math.sin(time * 0.3) * 0.8;
          vx = -Math.sin(heading); vz = -Math.cos(heading); speed = spec.speed * 0.6;
        }
      } else if (record) {
        if (record.mode === 'follow' && distance > (spec.rideable ? 3 : 2.2) && distance < 1e8) {
          vx = dx / distance; vz = dz / distance;
          speed = Math.min(spec.rideable ? 5 : 4, (distance - 2) * 2);
        }
      } else {
        const homeDistance = Math.hypot(p.x - animal.home.x, p.z - animal.home.z);
        if (homeDistance > 7) animal.returning = true;
        else if (homeDistance < 2.5) animal.returning = false;
        const grazing = Math.sin(time * 0.4) > 0.35;
        if (animal.returning) { vx = (animal.home.x - p.x) / homeDistance; vz = (animal.home.z - p.z) / homeDistance; speed = spec.speed; }
        else if (!grazing) {
          const heading = animal.wander + Math.sin(time * 0.3) * 0.8;
          vx = -Math.sin(heading); vz = -Math.cos(heading); speed = spec.speed;
        }
      }
      animal.moveSpeed += (speed - animal.moveSpeed) * (1 - Math.exp(-6 * dt));
      if (speed > 0.01) {
        const turn = facing(vx, vz) - root.rotation.y;
        root.rotation.y += clamp(Math.atan2(Math.sin(turn), Math.cos(turn)), -5 * dt, 5 * dt);
      }
      const floor = animalSupport(world, p.x, p.z, spec.radius);
      if (floor === null || !animalClear(world, p.x, floor, p.z, spec)) {
        // Edited terrain can enclose an animal; move it to the nearest clear footing.
        const site = safeSite(spec, p);
        root.visible = Boolean(site);
        if (site) { p.set(site.x, site.y, site.z); animal.visualY = site.y; animal.moveSpeed = 0; }
        if (record && site) Object.assign(record, site);
        continue;
      }
      root.visible = true;
      p.y = floor;
      const step = animal.moveSpeed * dt;
      const x = p.x - Math.sin(root.rotation.y) * step, z = p.z - Math.cos(root.rotation.y) * step;
      const nextY = animalSupport(world, x, z, spec.radius);
      const climb = record?.mode === 'stay' && animal.penned ? 0.51 : 1.01;
      if (step > 0 && nextY !== null && Math.abs(nextY - p.y) <= climb && animalClear(world, x, nextY, z, spec)) p.set(x, nextY, z);
      else if (step > 0) { animal.moveSpeed = 0; animal.wander += 1.3; }
      if (Math.abs(p.y - animal.visualY) > 2) animal.visualY = p.y;
      animal.visualY += (p.y - animal.visualY) * (1 - Math.exp(-12 * dt));
      animal.body.position.y = animal.visualY - p.y + (animal.happy > 0 ? Math.abs(Math.sin(animal.happy * 9)) * 0.3 : 0);
      animal.front.position.y = animal.back.position.y = MODELS[animal.key].hip + animal.body.position.y;
      animateLegs(animal, time, animal.moveSpeed);
      if (record) Object.assign(record, { x: p.x, y: p.y, z: p.z, yaw: root.rotation.y % (Math.PI * 2) });
    }
  }
  function troughNear(position, reach) {
    const cx = Math.floor(position.x), cy = Math.floor(position.y), cz = Math.floor(position.z);
    for (let x = cx - reach; x <= cx + reach; x++) for (let z = cz - reach; z <= cz + reach; z++)
      for (let y = cy - 1; y <= cy + 1; y++) if (BLOCKS[world.get(x, y, z)]?.trough) return true;
    return false;
  }
  function animateLegs(animal, time, speed) {
    const swing = Math.min(1, speed / 2) * Math.sin(time * (4 + speed * 1.5)) * 0.6;
    animal.front.rotation.x = swing; animal.back.rotation.x = -swing;
    if (animal.key === 'clucklet' && speed < 0.05) animal.body.rotation.x = Math.max(0, Math.sin(time * 3)) * 0.25;
    else animal.body.rotation.x = 0;
  }

  function nearest(player, filter, reach) {
    if (disposed || !player) return null;
    let best = null, distance = reach;
    for (const animal of animals) {
      if (!animal.root.visible || animal.id === ridingId || !filter(animal)) continue;
      const p = animal.root.position, d = Math.hypot(p.x - player.x, p.y + 0.5 - player.y, p.z - player.z);
      if (d < distance) { best = animal; distance = d; }
    }
    return best;
  }

  function befriend(player, name) {
    if (disposed) return { error: 'These animals are no longer here.' };
    if (records.size >= PET_LIMIT) return { error: `You can befriend at most ${PET_LIMIT} farm animals per world. Let one roam free first.` };
    const cleaned = cleanPetName(name);
    if (!cleaned) return { error: 'Choose a name of 1–32 letters, numbers or spaces.' };
    const animal = nearest(player, a => !a.record, 5);
    if (!animal) return { error: 'Walk within five blocks of a wild farm animal to offer a treat.' };
    const p = animal.root.position;
    const record = { id: animal.id, species: animal.key, name: cleaned, mode: 'follow', x: p.x, y: p.y, z: p.z, yaw: animal.root.rotation.y % (Math.PI * 2), produce: 0 };
    records.set(record.id, record);
    animal.record = record; animal.root.name = cleaned; animal.happy = 1.2; animal.moveSpeed = 0;
    return { pet: { ...record } };
  }
  function change(id, field, value) {
    const record = records.get(id);
    if (disposed || !record) return { error: 'Farm animal not found.' };
    if (field === 'name') {
      value = cleanPetName(value);
      if (!value) return { error: 'Choose a name of 1–32 letters, numbers or spaces.' };
    } else if (!['follow', 'stay'].includes(value)) return { error: 'Invalid farm animal setting.' };
    record[field] = value;
    const animal = animals.find(a => a.record === record);
    if (animal) {
      animal.root.name = record.name; animal.moveSpeed = 0; animal.happy = 0.6;
      if (field === 'mode' && value === 'stay') { animal.home = { x: record.x, y: record.y, z: record.z }; animal.penCheck = 0; }
    }
    return { pet: { ...record } };
  }
  function release(id) {
    const record = records.get(id);
    if (disposed || !record) return { error: 'Farm animal not found.' };
    if (id === ridingId) return { error: 'Hop off before letting your horse roam free.' };
    records.delete(id);
    const index = animals.findIndex(a => a.record === record);
    if (index >= 0) {
      const [animal] = animals.splice(index, 1);
      group.remove(animal.root);
    }
    return { released: true };
  }

  function mount(id) {
    const animal = animals.find(a => a.id === id);
    if (disposed || !animal?.record || !animal.spec.rideable || !animal.root.visible) return { error: 'Befriend a Breezemane horse first, then stand beside it.' };
    if (mountCollides(world, animal.record)) return { error: 'There is not enough headroom to ride here. Lead your horse to open ground.' };
    ridingId = id; animal.speed = 0; animal.velocity = 0; animal.grounded = true; animal.moveSpeed = 0;
    syncRider();
    return { horse: animal.record };
  }
  function dismount() { ridingId = null; syncRider(); }
  function ride(dt, input, blocked) {
    const animal = animals.find(a => a.id === ridingId);
    if (disposed || !animal) return null;
    const horse = animal.record;
    Object.assign(horse, { speed: animal.speed, velocity: animal.velocity, grounded: animal.grounded });
    moveMount(world, horse, input, dt, candidate => blocked(candidate) || horseInDeepWater(world, candidate));
    animal.speed = horse.speed; animal.velocity = horse.velocity; animal.grounded = horse.grounded;
    delete horse.speed; delete horse.velocity; delete horse.grounded;
    animal.root.position.set(horse.x, horse.y, horse.z);
    animal.root.rotation.y = horse.yaw;
    animal.root.visible = true;
    animal.body.position.y = 0; animal.front.position.y = animal.back.position.y = MODELS.breezemane.hip;
    animal.visualY = horse.y;
    return { x: horse.x, y: horse.y, z: horse.z, yaw: horse.yaw, speed: animal.speed };
  }

  function readyProducer(player) {
    return nearest(player, a => {
      const kind = a.record && produceFor(a.record.species);
      return Boolean(kind && a.record.produce >= PRODUCE[kind].seconds);
    }, 4.5);
  }
  /** Take one ready bundle from the nearest befriended producer. The caller records the tally. */
  function collectProduce(player) {
    const animal = readyProducer(player);
    if (disposed || !animal) return { error: 'No farm friend nearby has anything to share yet.' };
    const kind = produceFor(animal.record.species);
    animal.record.produce = 0; animal.happy = 0.8;
    return { kind, amount: PRODUCE[kind].yield, name: animal.record.name };
  }
  /** Feeding at a trough cheers every loaded farm friend within TROUGH_REACH and speeds their next produce. */
  function feedAtTrough(x, y, z) {
    if (disposed || !BLOCKS[world.get(x, y, z)]?.trough) return { error: 'Aim at a Feeding Trough.' };
    const fed = [];
    for (const animal of animals) {
      const p = animal.root.position;
      if (!animal.root.visible || Math.hypot(p.x - x - 0.5, p.z - z - 0.5) > TROUGH_REACH || Math.abs(p.y - y) > 2) continue;
      animal.happy = 1.2;
      if (!animal.record) continue;
      const kind = produceFor(animal.record.species);
      if (kind) animal.record.produce = Math.min(PRODUCE[kind].seconds, animal.record.produce + 30);
      fed.push(animal.record.name);
    }
    if (!fed.length) return { error: `Bring farm friends within ${TROUGH_REACH} blocks of the trough, then feed them.` };
    return { fed, message: `Munch munch! ${fed.join(', ')} enjoyed the trough.` };
  }

  return {
    group, update, ride, mount, dismount, befriend, release, collectProduce, feedAtTrough,
    readyProduce: player => { const a = readyProducer(player); return a && { ...info(a), produce: produceFor(a.record.species) }; },
    rename: (id, name) => change(id, 'name', name),
    setMode: (id, mode) => change(id, 'mode', mode),
    getNearby: player => { const a = nearest(player, () => true, 4.5); return a && info(a); },
    nearbyHorse: player => { const a = nearest(player, a => a.record && a.spec.rideable, 3.2); return a && info(a); },
    get: id => { const r = records.get(id); return r ? { ...r } : null; },
    ridingId: () => ridingId,
    wild: () => animals.filter(a => !a.record).map(info),
    snapshot: () => restorePets([...records.values()]),
    dispose() {
      if (disposed) return;
      disposed = true;
      group.removeFromParent();
      group.clear();
      for (const parts of models.values()) for (const geometry of Object.values(parts)) geometry.dispose();
      riderGeometry.dispose();
      material.dispose();
      animals.length = 0;
    },
  };
}
