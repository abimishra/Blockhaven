import * as THREE from 'three';
import { BLOCKS } from './blocks.js';
import { SIZE } from './world.js';

export function createTorchLighting(scene) {
  const lights = Array.from({ length: 4 }, () => {
    const light = new THREE.PointLight(0xffb85c, 0, 12, 2);
    scene.add(light);
    return light;
  });
  let positions = [];
  return {
    refresh(world) {
      positions = [];
      for (const [key, block] of world.edits) {
        if (!BLOCKS[block]?.light) continue;
        const [x, y, z] = world.endless ? key.split(',').map(Number)
          : [key % SIZE, Math.floor(key / (SIZE * SIZE)), Math.floor(key / SIZE) % SIZE];
        positions.push(new THREE.Vector3(x + 0.5, y + 0.8, z + 0.5));
      }
    },
    update(player, time = 0) {
      const nearest = positions.filter(p => Math.hypot(p.x - player.x, p.y - player.y, p.z - player.z) < 20)
        .sort((a, b) => a.distanceToSquared(player) - b.distanceToSquared(player)).slice(0, lights.length);
      lights.forEach((light, index) => {
        if (nearest[index]) {
          const flicker = time ? 1 + Math.sin(time * 7.5 + index * 2.1) * 0.06 + Math.sin(time * 13.2 + index) * 0.03 : 1;
          light.intensity = 8 * flicker;
          light.position.copy(nearest[index]);
        } else {
          light.intensity = 0;
        }
      });
    },
    /** The closest few flame positions within `radius` blocks, for spark effects. */
    near(player, radius = 16, limit = 4) {
      return positions.filter(p => Math.hypot(p.x - player.x, p.y - player.y, p.z - player.z) < radius)
        .sort((a, b) => a.distanceToSquared(player) - b.distanceToSquared(player)).slice(0, limit);
    },
    dispose() {
      lights.forEach(light => { scene.remove(light); light.dispose(); });
      positions = [];
    },
  };
}
