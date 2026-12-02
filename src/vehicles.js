import * as THREE from 'three';
import { BLOCKS, blockShapes, isWater } from './blocks.js';
import { collides } from './world.js';
import { restoreVehicles, VEHICLE_LIMIT, VEHICLE_COLORS, VEHICLE_KINDS as VEHICLE_TYPES } from './vehicle-state.js';

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const approach = (value, target, amount) => value + clamp(target - value, -amount, amount);
const specification = car => VEHICLE_TYPES[car.type ?? 'rover'];

export function vehicleBounds(car) {
  const c = Math.abs(Math.cos(car.yaw)), s = Math.abs(Math.sin(car.yaw));
  const { halfWidth: w, halfLength: l, height } = specification(car);
  return { x: w * c + l * s, z: w * s + l * c, height };
}
const bounds = vehicleBounds;

export function vehicleCollides(world, car) {
  const radius = bounds(car);
  if (car.y < 1 || !world.inBounds(Math.floor(car.x - radius.x), 1, Math.floor(car.z - radius.z)) ||
      !world.inBounds(Math.floor(car.x + radius.x), 1, Math.floor(car.z + radius.z))) return true;
  for (let x = Math.floor(car.x - radius.x); x <= Math.floor(car.x + radius.x); x++)
    for (let z = Math.floor(car.z - radius.z); z <= Math.floor(car.z + radius.z); z++)
      for (let y = Math.floor(car.y); y <= Math.floor(car.y + radius.height); y++) {
        const block = world.get(x, y, z);
        if (!block || BLOCKS[block].solid === false) continue;
        if (blockShapes(block, world, x, y, z).some(shape =>
          x + shape.min[0] < car.x + radius.x && x + shape.max[0] > car.x - radius.x &&
          z + shape.min[2] < car.z + radius.z && z + shape.max[2] > car.z - radius.z &&
          y + shape.min[1] < car.y + radius.height && y + shape.max[1] > car.y + 0.001)) return true;
      }
  return false;
}

/** A boat floats when water fills the cell just below its hull level under its center and corners. */
export function boatFloats(world, car) {
  const r = bounds(car), y = Math.floor(car.y);
  if (Math.abs(car.y - y) > 1e-6) return false;
  for (const [sx, sz] of [[0, 0], [-0.85, -0.85], [-0.85, 0.85], [0.85, -0.85], [0.85, 0.85]]) {
    const x = Math.floor(car.x + sx * r.x), z = Math.floor(car.z + sz * r.z);
    if (!isWater(world.get(x, y - 1, z)) || isWater(world.get(x, y, z))) return false;
  }
  return true;
}

function carsOverlap(a, b) {
  const first = bounds(a), second = bounds(b);
  return Math.abs(a.x - b.x) < first.x + second.x && Math.abs(a.z - b.z) < first.z + second.z &&
    a.y < b.y + second.height && a.y + first.height > b.y;
}

export function moveVehicle(world, car, input, dt, otherCars = []) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const steps = Math.ceil(Math.min(dt, 0.25) / (1 / 60));
  for (let i = 0; i < steps; i++) moveVehicleStep(world, car, input, Math.min(dt, 0.25) / steps, otherCars);
}
function moveVehicleStep(world, car, input, dt, otherCars) {
  const spec = specification(car);
  const blocked = () => vehicleCollides(world, car) || otherCars.some(other => other !== car && carsOverlap(car, other));
  if (spec.boat) { moveBoatStep(world, car, input, dt, spec, blocked); return; }
  const throttle = clamp(input.forward, -1, 1), steering = clamp(input.turn, -1, 1);
  const targetSpeed = input.brake ? 0 : throttle * (throttle >= 0 ? spec.speed : Math.min(3, spec.speed * 0.45));
  car.speed = approach(car.speed ?? 0, targetSpeed, (input.brake ? 15 : throttle ? spec.acceleration : 3.5) * dt);
  const previousYaw = car.yaw;
  car.yaw = (car.yaw - steering * Math.min(Math.abs(car.speed) / 2, 1) * Math.sign(car.speed) * spec.steering * (1 - 0.3 * Math.abs(car.speed) / spec.speed) * dt) % (Math.PI * 2);
  if (blocked()) car.yaw = previousYaw;
  const dx = -Math.sin(car.yaw) * car.speed * dt, dz = -Math.cos(car.yaw) * car.speed * dt;
  for (const [axis, delta] of [['x', dx], ['z', dz]]) {
    if (!delta) continue;
    const previous = car[axis], previousY = car.y;
    car[axis] += delta;
    if (!blocked()) continue;
    car.y += 0.501;
    if (!blocked()) {
      const destination = car[axis];
      car[axis] = previous;
      const headroom = !blocked();
      car[axis] = destination;
      if (headroom) continue;
    }
    car[axis] = previous; car.y = previousY; car.speed = 0;
  }
  car.velocity = Math.max(-18, (car.velocity ?? 0) - 23 * dt);
  const previousY = car.y;
  car.y += car.velocity * dt;
  if (blocked()) { car.y = previousY; car.velocity = 0; }
  if (car.y < 1) { car.y = 1; car.velocity = 0; }
}

function moveBoatStep(world, car, input, dt, spec, blocked) {
  if (!boatFloats(world, car)) {
    // A stranded boat settles straight down onto ground or onto a water surface; it cannot row.
    car.speed = 0;
    car.velocity = Math.max(-18, (car.velocity ?? 0) - 23 * dt);
    const previousY = car.y;
    car.y += car.velocity * dt;
    const surface = { ...car, y: Math.floor(previousY) };
    if (car.y <= surface.y && surface.y < previousY && boatFloats(world, surface) && !vehicleCollides(world, surface)) { car.y = surface.y; car.velocity = 0; }
    else if (blocked() || car.y < 1) { car.y = previousY; car.velocity = 0; }
    return;
  }
  car.velocity = 0;
  const throttle = clamp(input.forward, -1, 1), steering = clamp(input.turn, -1, 1);
  const target = input.brake ? 0 : throttle * (throttle >= 0 ? spec.speed : spec.speed * 0.5);
  car.speed = approach(car.speed ?? 0, target, (input.brake ? 10 : throttle ? spec.acceleration : 2) * dt);
  const previousYaw = car.yaw;
  // Boats can turn in place with the oars.
  car.yaw = (car.yaw - steering * spec.steering * dt) % (Math.PI * 2);
  if (blocked() || !boatFloats(world, car)) car.yaw = previousYaw;
  for (const [axis, delta] of [['x', -Math.sin(car.yaw) * car.speed * dt], ['z', -Math.cos(car.yaw) * car.speed * dt]]) {
    if (!delta) continue;
    const previous = car[axis];
    car[axis] += delta;
    if (blocked() || !boatFloats(world, car)) { car[axis] = previous; car.speed *= 0.3; }
  }
}

export function findVehicleExit(world, car, player, blocked = () => false) {
  for (const [side, forward] of [[1, 0], [-1, 0], [0, -1], [0, 1]]) {
    const distance = Math.max(2.4, (side ? specification(car).halfWidth : specification(car).halfLength) + 1);
    const x = car.x + (Math.cos(car.yaw) * side - Math.sin(car.yaw) * forward) * distance;
    const z = car.z + (-Math.sin(car.yaw) * side - Math.cos(car.yaw) * forward) * distance;
    for (const dy of [0, 0.5, 1]) {
      const candidate = { ...player, x, y: car.y + dy, z };
      if (!collides(world, candidate) && !blocked(candidate)) return candidate;
    }
  }
  return null;
}

/** True when the first block below the feet (within three cells) is dry, solid ground. */
export function dryFooting(world, player) {
  const x = Math.floor(player.x), z = Math.floor(player.z);
  for (let y = Math.ceil(player.y) - 1; y >= Math.ceil(player.y) - 3; y--) {
    const block = world.get(x, y, z);
    if (!block) continue;
    return !isWater(block) && BLOCKS[block].solid !== false;
  }
  return false;
}
/**
 * Leaving a boat: the nearest clear spot on dry land around it (eight directions,
 * a few distances), or else a clear spot in the water. Reports which it chose.
 */
export function findBoatExit(world, car, player, blocked = () => false) {
  const reach = Math.max(specification(car).halfWidth, specification(car).halfLength) + 0.5;
  for (const distance of [reach, reach + 0.8, reach + 1.6]) {
    for (let i = 0; i < 8; i++) {
      const angle = car.yaw + i * Math.PI / 4;
      const x = car.x + Math.cos(angle) * distance, z = car.z - Math.sin(angle) * distance;
      for (const dy of [0, 0.5, 1]) {
        const candidate = { ...player, x, y: car.y + dy, z };
        if (!collides(world, candidate) && !blocked(candidate) && dryFooting(world, candidate)) return { exit: candidate, dry: true };
      }
    }
  }
  const exit = findVehicleExit(world, car, player, blocked);
  return exit ? { exit, dry: false } : null;
}

function roverGeometry(color, type = 'rover') {
  let boxes = [
    [0, 0.55, 0, 1.1, 0.4, 1.9, color],
    [0, 1.05, 0.1, 0.95, 0.65, 1.0, color],
    [0, 1.08, -0.43, 0.8, 0.35, 0.04, '#24404a'],
    [0, 1.08, 0.63, 0.8, 0.35, 0.04, '#24404a'],
    [-0.49, 1.08, 0.1, 0.04, 0.35, 0.8, '#24404a'],
    [0.49, 1.08, 0.1, 0.04, 0.35, 0.8, '#24404a'],
    [0, 0.42, -1, 1.12, 0.15, 0.1, '#aeb8ac'],
    [0, 0.42, 1, 1.12, 0.15, 0.1, '#aeb8ac'],
  ];
  for (const x of [-0.56, 0.56]) for (const z of [-0.63, 0.63]) boxes.push([x, 0.28, z, 0.19, 0.48, 0.43, '#303632']);
  for (const x of [-0.36, 0.36]) boxes.push([x, 0.62, -0.97, 0.22, 0.14, 0.04, '#f2d89b']);
  if (type === 'buggy') {
    boxes = [[0, 0.42, 0, 0.85, 0.2, 1.5, color], [0, 0.72, 0.2, 0.55, 0.4, 0.4, '#554b43'],
      [-0.33, 1.06, 0.1, 0.05, 0.66, 0.8, color], [0.33, 1.06, 0.1, 0.05, 0.66, 0.8, color],
      [0, 1.38, 0.1, 0.7, 0.07, 0.8, color]];
    for (const x of [-0.41, 0.41]) for (const z of [-0.52, 0.52]) boxes.push([x, 0.25, z, 0.18, 0.48, 0.38, '#303632']);
  } else if (type === 'rowboat') {
    boxes = [[0, -0.05, 0, 1.1, 0.3, 2.1, color], [-0.52, 0.25, 0, 0.1, 0.35, 2.1, '#8a5c3a'], [0.52, 0.25, 0, 0.1, 0.35, 2.1, '#8a5c3a'],
      [0, 0.25, -1.03, 1.1, 0.35, 0.1, '#8a5c3a'], [0, 0.25, 1.03, 1.1, 0.35, 0.1, '#8a5c3a'], [0, 0.3, 0.3, 0.95, 0.08, 0.3, '#c9a46a'],
      [0, 0.3, -0.55, 0.95, 0.08, 0.25, '#c9a46a'], [-0.75, 0.35, 0.3, 0.6, 0.06, 0.12, '#e3c58e'], [0.75, 0.35, 0.3, 0.6, 0.06, 0.12, '#e3c58e']];
  } else if (type === 'truck') {
    boxes = [[0, 0.58, 0, 1.4, 0.35, 2.8, color], [0, 1.15, -0.8, 1.3, 1, 0.9, color],
      [0, 1.28, -1.27, 1.08, 0.5, 0.06, '#24404a'], [0, 1.55, 0.48, 1.42, 1.7, 1.6, '#d6c59b'],
      [0, 1.5, 1.31, 1.1, 1.2, 0.04, '#8c7659'], [0, 0.5, -1.43, 1.45, 0.18, 0.1, '#aeb8ac']];
    for (const x of [-0.68, 0.68]) for (const z of [-0.92, 0.92]) boxes.push([x, 0.3, z, 0.23, 0.58, 0.52, '#303632']);
  }
  const positions = [], normals = [], colors = [];
  for (const [x, y, z, w, h, d, hex] of boxes) {
    const indexed = new THREE.BoxGeometry(w, h, d), part = indexed.toNonIndexed();
    part.translate(x, y, z);
    positions.push(...part.attributes.position.array); normals.push(...part.attributes.normal.array);
    const tint = new THREE.Color(hex);
    for (let i = 0; i < part.attributes.position.count; i++) colors.push(tint.r, tint.g, tint.b);
    indexed.dispose(); part.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

export function createVehicles(scene, world, saved = []) {
  const cars = restoreVehicles(saved, world).map(car => ({ ...car, speed: 0, velocity: 0 }));
  const group = new THREE.Group(), material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const geometries = new Map(Object.keys(VEHICLE_TYPES).flatMap(type => VEHICLE_COLORS.map(color => [`${type}:${color}`, roverGeometry(color, type)]))), meshes = new Map();
  group.name = 'City rovers'; scene.add(group);
  function refreshMeshes() {
    for (const car of cars) if (!meshes.has(car.id)) {
      const mesh = new THREE.Mesh(geometries.get(`${car.type}:${car.color}`), material);
      mesh.name = `${VEHICLE_TYPES[car.type].name} ${car.id}`; group.add(mesh); meshes.set(car.id, mesh);
    }
    for (const [id, mesh] of meshes) if (!cars.some(car => car.id === id)) { group.remove(mesh); meshes.delete(id); }
  }
  refreshMeshes();
  function playerCollides(player) {
    return cars.some(car => {
      const radius = bounds(car);
      return Math.abs(car.x - player.x) < radius.x + 0.3 && Math.abs(car.z - player.z) < radius.z + 0.3 &&
        player.y < car.y + radius.height && player.y + 1.75 > car.y;
    });
  }
  return {
    spawn(x, y, z, yaw, id, player, type = 'rover') {
      if (!Object.hasOwn(VEHICLE_TYPES, type)) return { error: 'Choose a valid vehicle kit.' };
      if (cars.length >= VEHICLE_LIMIT) return { error: 'This world already has four rovers. Remove a parked rover before adding another.' };
      const car = { id, x, y: VEHICLE_TYPES[type].boat ? Math.floor(y) : y, z, yaw, type, color: VEHICLE_COLORS[cars.length % VEHICLE_COLORS.length], speed: 0, velocity: 0 };
      if (VEHICLE_TYPES[type].boat && !boatFloats(world, car)) return { error: 'Place the Rowboat Kit on open water, away from the shore.' };
      if (vehicleCollides(world, car) || cars.some(other => carsOverlap(car, other))) return { error: `${VEHICLE_TYPES[type].name} needs clear level space for its full footprint and height. Choose a wider road.` };
      cars.push(car);
      if (player && playerCollides(player)) {
        cars.pop();
        return { error: 'Step back to leave room for the rover.' };
      }
      refreshMeshes();
      return { car };
    },
    get(id) { return cars.find(car => car.id === id) ?? null; },
    nearby(player) {
      return cars.filter(car => Math.hypot(car.x - player.x, car.y - player.y, car.z - player.z) < 4)
        .sort((a, b) => Math.hypot(a.x - player.x, a.z - player.z) - Math.hypot(b.x - player.x, b.z - player.z))[0] ?? null;
    },
    playerCollides,
    blocksCell(x, y, z, block) {
      return cars.some(car => {
        const radius = bounds(car);
        return blockShapes(block, world, x, y, z).some(shape =>
          x + shape.min[0] < car.x + radius.x && x + shape.max[0] > car.x - radius.x &&
          z + shape.min[2] < car.z + radius.z && z + shape.max[2] > car.z - radius.z &&
          y + shape.min[1] < car.y + radius.height && y + shape.max[1] > car.y);
      });
    },
    remove(id) {
      const index = cars.findIndex(car => car.id === id);
      if (index < 0) return { error: 'Rover not found.' };
      cars.splice(index, 1); refreshMeshes();
      return { removed: true };
    },
    update(dt, drivingId, input, center) {
      for (const car of cars) {
        if (car.id === drivingId || !center || Math.hypot(car.x - center.x, car.z - center.z) <= 64)
          moveVehicle(world, car, car.id === drivingId ? input : { forward: 0, turn: 0, brake: true }, dt, cars);
        const mesh = meshes.get(car.id);
        mesh.position.set(car.x, car.y, car.z); mesh.rotation.y = car.yaw;
      }
    },
    snapshot() { return restoreVehicles(cars, world); },
    dispose() {
      scene.remove(group); group.clear();
      for (const geometry of geometries.values()) geometry.dispose();
      material.dispose(); meshes.clear();
    },
  };
}
