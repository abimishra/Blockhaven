import { BLOCKS, blockShapes, isWater } from './blocks.js';
import { collides } from './world.js';
import { HORSE } from './animal-state.js';

const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const approach = (value, target, amount) => value + clamp(target - value, -amount, amount);

export function mountBounds(horse) {
  const c = Math.abs(Math.cos(horse.yaw)), s = Math.abs(Math.sin(horse.yaw));
  return { x: HORSE.halfWidth * c + HORSE.halfLength * s, z: HORSE.halfWidth * s + HORSE.halfLength * c, height: HORSE.height };
}

/** The ridden horse plus rider: solid blocks only; non-solid plants, torches and ladders are passable. */
export function mountCollides(world, horse) {
  const r = mountBounds(horse);
  if (![horse.x, horse.y, horse.z].every(Number.isFinite) || horse.y < 1 ||
      !world.inBounds(Math.floor(horse.x - r.x), 1, Math.floor(horse.z - r.z)) ||
      !world.inBounds(Math.floor(horse.x + r.x), 1, Math.floor(horse.z + r.z))) return true;
  for (let x = Math.floor(horse.x - r.x); x <= Math.floor(horse.x + r.x); x++)
    for (let z = Math.floor(horse.z - r.z); z <= Math.floor(horse.z + r.z); z++)
      for (let y = Math.floor(horse.y); y <= Math.floor(horse.y + r.height); y++) {
        const block = world.get(x, y, z);
        if (!block || BLOCKS[block].solid === false) continue;
        if (blockShapes(block, world, x, y, z).some(shape =>
          x + shape.min[0] < horse.x + r.x && x + shape.max[0] > horse.x - r.x &&
          z + shape.min[2] < horse.z + r.z && z + shape.max[2] > horse.z - r.z &&
          y + shape.min[1] < horse.y + r.height && y + shape.max[1] > horse.y + 0.001)) return true;
      }
  return false;
}

/** Horses wade through puddles but refuse water two blocks deep at the hooves or head-high at the chest. */
export function horseInDeepWater(world, horse) {
  const x = Math.floor(horse.x), y = Math.floor(horse.y), z = Math.floor(horse.z);
  const water = dy => isWater(world.get(x, y + dy, z));
  return water(-1) && water(-2) || water(0) && water(1);
}

/**
 * Fixed-step riding: forward/back gallops (bounded by HORSE.gallop), turn steers even
 * while standing, brake stops. Steps of half or one block are climbed; taller walls stop.
 */
export function moveMount(world, horse, input, dt, blocked = () => false) {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const total = Math.min(dt, 0.25), steps = Math.ceil(total / (1 / 60));
  for (let i = 0; i < steps; i++) moveMountStep(world, horse, input, total / steps, blocked);
}
function moveMountStep(world, horse, input, dt, blocked) {
  const stuck = () => mountCollides(world, horse) || blocked(horse);
  const forward = clamp(Number(input.forward) || 0, -1, 1), turn = clamp(Number(input.turn) || 0, -1, 1);
  const target = input.brake ? 0 : forward >= 0 ? forward * HORSE.gallop : forward * HORSE.reverse;
  horse.speed = clamp(approach(horse.speed ?? 0, target, (input.brake ? 14 : HORSE.acceleration) * dt), -HORSE.reverse, HORSE.gallop);
  const previousYaw = horse.yaw;
  horse.yaw = (horse.yaw - turn * HORSE.steering * dt) % (Math.PI * 2);
  if (stuck()) horse.yaw = previousYaw;
  const dx = -Math.sin(horse.yaw) * horse.speed * dt, dz = -Math.cos(horse.yaw) * horse.speed * dt;
  for (const [axis, delta] of [['x', dx], ['z', dz]]) {
    if (!delta) continue;
    const previous = horse[axis], previousY = horse.y;
    horse[axis] += delta;
    if (!stuck()) continue;
    let climbed = false;
    if (horse.grounded) for (const lift of [0.501, 1.001]) {
      horse.y = previousY + lift;
      if (stuck()) continue;
      const destination = horse[axis];
      horse[axis] = previous;
      const headroom = !stuck();
      horse[axis] = destination;
      if (headroom) { climbed = true; break; }
    }
    if (climbed) continue;
    horse[axis] = previous; horse.y = previousY; horse.speed *= 0.5;
  }
  horse.velocity = Math.max(-18, (horse.velocity ?? 0) - 23 * dt);
  const previousY = horse.y;
  horse.y += horse.velocity * dt;
  horse.grounded = false;
  if (stuck()) {
    // Settle onto the surface between the blocked and free heights.
    let free = previousY, hit = horse.y;
    for (let i = 0; i < 10; i++) {
      horse.y = (free + hit) / 2;
      if (stuck()) hit = horse.y; else free = horse.y;
    }
    horse.y = free;
    horse.grounded = horse.velocity < 0;
    horse.velocity = 0;
  }
  if (horse.y < 1) { horse.y = 1; horse.velocity = 0; horse.grounded = true; }
}

/** A clear standing spot beside, behind or in front of the horse, or null. */
export function findDismount(world, horse, player, blocked = () => false) {
  for (const [side, forward] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const distance = side ? HORSE.halfWidth + 0.9 : HORSE.halfLength + 0.9;
    const x = horse.x + (Math.cos(horse.yaw) * side - Math.sin(horse.yaw) * forward) * distance;
    const z = horse.z + (-Math.sin(horse.yaw) * side - Math.cos(horse.yaw) * forward) * distance;
    for (const dy of [0, 0.5, 1]) {
      const candidate = { ...player, x, y: horse.y + dy, z };
      if (!collides(world, candidate) && !blocked(candidate)) return candidate;
    }
  }
  return null;
}
