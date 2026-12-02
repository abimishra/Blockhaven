import { isWater } from './blocks.js';

export const SWIM = Object.freeze({ speed: 0.55, rise: 2.6, sink: 1.1, drag: 6, hop: 8.5 });
const approach = (value, target, amount) => value + Math.max(-amount, Math.min(amount, target - value));

/** Swimming when the water reaches the player's waist. There is no air meter or damage. */
export function inWater(world, player) {
  return isWater(world.get(Math.floor(player.x), Math.floor(player.y + 0.6), Math.floor(player.z)));
}
export function eyeInWater(world, x, y, z) {
  return isWater(world.get(Math.floor(x), Math.floor(y), Math.floor(z)));
}
/** Hold up to float upward; otherwise sink gently. Fast falls are cushioned quickly. */
export function swimVelocity(velocity, up, dt) {
  if (up) return approach(velocity, SWIM.rise, 14 * dt);
  return approach(velocity, -SWIM.sink, (velocity < -SWIM.sink ? 30 : SWIM.drag) * dt);
}
