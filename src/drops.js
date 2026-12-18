import * as THREE from 'three';

const MAX_DROPS = 64;
const MAGNET_RADIUS = 2.8;
const PICKUP_RADIUS = 0.95;

/**
 * Spinning, bobbing 3D voxel block pickups spawned on mining.
 * Drops bounce gently onto solid surfaces and glide magnetically into nearby players.
 */
export function createBlockDrops(scene, world) {
  const geometry = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geometry, material, MAX_DROPS);
  mesh.name = 'block-drops';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);

  const slots = [];
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let disposed = false;

  function syncMesh() {
    for (let i = 0; i < MAX_DROPS; i++) {
      const drop = slots[i];
      if (!drop) {
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        continue;
      }
      const bob = Math.sin(drop.age * 3.8 + drop.phase) * 0.08;
      dummy.position.set(drop.x, drop.y + 0.22 + bob, drop.z);
      dummy.rotation.set(0.25, drop.age * 2.4 + drop.phase, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
      mesh.setColorAt(i, color.set(drop.color));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  syncMesh();

  return {
    spawn(cell, blockId, hexColor = '#98a3a2') {
      if (disposed || !cell || !blockId) return null;
      let evicted = null;
      if (slots.length >= MAX_DROPS) evicted = slots.shift();
      const angle = Math.random() * Math.PI * 2;
      const drop = {
        blockId,
        color: hexColor,
        x: cell[0] + 0.5 + Math.cos(angle) * 0.14,
        y: cell[1] + 0.35,
        z: cell[2] + 0.5 + Math.sin(angle) * 0.14,
        vx: Math.cos(angle) * 1.15,
        vy: 3.1 + Math.random() * 0.8,
        vz: Math.sin(angle) * 1.15,
        age: 0,
        phase: Math.random() * Math.PI * 2,
      };
      slots.push(drop);
      syncMesh();
      return evicted ? evicted.blockId : null;
    },
    update(dt, player) {
      if (disposed || !slots.length) return [];
      const collected = [];
      const px = player.x, py = player.y + 0.75, pz = player.z;
      for (let i = slots.length - 1; i >= 0; i--) {
        const drop = slots[i];
        drop.age += dt;
        const dx = px - drop.x, dy = py - drop.y, dz = pz - drop.z;
        const dist = Math.hypot(dx, dy, dz);
        if (drop.age > 0.22 && dist < PICKUP_RADIUS) {
          collected.push(drop.blockId);
          slots.splice(i, 1);
          continue;
        }
        if (drop.age > 0.22 && dist < MAGNET_RADIUS) {
          const pull = Math.min(14, (MAGNET_RADIUS - dist) * 7 + 4.5);
          drop.x += (dx / dist) * pull * dt;
          drop.y += (dy / dist) * pull * dt;
          drop.z += (dz / dist) * pull * dt;
          drop.vx = drop.vy = drop.vz = 0;
          continue;
        }
        drop.vy = Math.max(-14, drop.vy - 16 * dt);
        drop.vx *= Math.max(0, 1 - 5 * dt);
        drop.vz *= Math.max(0, 1 - 5 * dt);
        drop.x += drop.vx * dt;
        drop.z += drop.vz * dt;
        const nextY = drop.y + drop.vy * dt;
        const below = world.get(Math.floor(drop.x), Math.floor(nextY), Math.floor(drop.z));
        if (below && drop.vy < 0) {
          drop.y = Math.floor(nextY) + 1.02;
          drop.vy = Math.abs(drop.vy) > 1.8 ? -drop.vy * 0.28 : 0;
        } else {
          drop.y = Math.max(1, nextY);
        }
        if (drop.age > 180) {
          collected.push(drop.blockId);
          slots.splice(i, 1);
        }
      }
      syncMesh();
      return collected;
    },
    collectAll() {
      const all = slots.map(d => d.blockId);
      slots.length = 0;
      if (!disposed) syncMesh();
      return all;
    },
    get count() { return slots.length; },
    dispose() {
      if (disposed) return;
      disposed = true;
      slots.length = 0;
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
