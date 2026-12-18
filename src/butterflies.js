import * as THREE from 'three';

export const BUTTERFLY_COLORS = [0xf28c28, 0x4aa3ff, 0xffe03a, 0xffffff, 0xff7ab5, 0xa56bff];
// Backpack item keys for each colour, in the same order as BUTTERFLY_COLORS.
export const BUTTERFLY_ITEM_KEYS = ['i:butterfly_orange', 'i:butterfly_blue', 'i:butterfly_yellow', 'i:butterfly_white', 'i:butterfly_pink', 'i:butterfly_violet'];
export const CATCH_RANGE = 3.6;
const AWAY_SECONDS = 30;
const MAX_BUTTERFLIES = 16;
const RADIUS = 16;
const BIOME_COUNTS = { Meadow: 14, 'Cherry grove': 16, Forest: 8, 'Reed wetlands': 10, River: 6, Lake: 6, 'Pine taiga': 4 };

/** How many butterflies drift around the player in a biome (0 where none live). */
export const butterflyCount = biome => BIOME_COUNTS[biome] ?? 0;

/** Wing flap angle (0..~1.2 radians) for a butterfly at a point in time. */
export const flapAngle = (time, index) => 0.15 + Math.abs(Math.sin(time * 17 + index * 1.7)) * 1.05;

/**
 * A lazy, looping wander around a home point. Pure, so it is easy to test:
 * the offset never leaves a 10-block circle and the height gently bobs.
 */
export function wander(index, time) {
  const a = time * (0.21 + (index % 5) * 0.035) + index * 2.4;
  const b = time * (0.37 + (index % 3) * 0.05) + index * 1.1;
  return { x: Math.sin(a) * 4.5 + Math.sin(b * 1.7) * 2.5, z: Math.cos(a * 0.8) * 4.5 + Math.cos(b * 1.3) * 2.5, bob: Math.sin(time * 1.3 + index) * 0.35 };
}

/** Voxel butterflies that flutter over flowers by day and vanish at night, in rain or underground. */
export function createButterflies(scene) {
  const leftGeometry = new THREE.PlaneGeometry(0.3, 0.24).translate(-0.15, 0, 0);
  const rightGeometry = new THREE.PlaneGeometry(0.3, 0.24).translate(0.15, 0, 0);
  leftGeometry.rotateX(-Math.PI / 2);
  rightGeometry.rotateX(-Math.PI / 2);
  const material = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const left = new THREE.InstancedMesh(leftGeometry, material, MAX_BUTTERFLIES);
  const right = new THREE.InstancedMesh(rightGeometry, material, MAX_BUTTERFLIES);
  for (const mesh of [left, right]) {
    mesh.name = 'butterfly-wings';
    mesh.frustumCulled = false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
  }
  const color = new THREE.Color();
  for (let i = 0; i < MAX_BUTTERFLIES; i++) {
    color.setHex(BUTTERFLY_COLORS[i % BUTTERFLY_COLORS.length]);
    left.setColorAt(i, color);
    right.setColorAt(i, color);
  }
  const flies = Array.from({ length: MAX_BUTTERFLIES }, (_, i) => ({ homeX: 0, homeZ: 0, ground: 0, y: 0, heading: 0, x: 0, z: 0, seed: i, placed: false, ready: false, away: 0, refresh: i * 0.1 }));
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  let time = 0, active = 0, disposed = false;

  function place(fly, player, groundAt) {
    const angle = Math.random() * Math.PI * 2, distance = 3 + Math.random() * (RADIUS - 5);
    fly.homeX = player.x + Math.cos(angle) * distance;
    fly.homeZ = player.z + Math.sin(angle) * distance;
    fly.ground = groundAt(fly.homeX, fly.homeZ);
    fly.placed = true;
  }

  return {
    get active() { return active; },
    update(dt, player, { biome = 'Meadow', daylight = true, raining = false, hidden = false, groundAt = () => player.y } = {}) {
      if (disposed) return;
      time += dt;
      const target = daylight && !raining && !hidden ? Math.min(MAX_BUTTERFLIES, butterflyCount(biome)) : 0;
      active = target;
      left.visible = right.visible = target > 0;
      if (!target) return;
      for (let i = 0; i < MAX_BUTTERFLIES; i++) {
        const fly = flies[i];
        if (fly.away > 0) fly.away -= dt;
        if (i >= target || fly.away > 0) { dummy.scale.setScalar(0); dummy.updateMatrix(); left.setMatrixAt(i, dummy.matrix); right.setMatrixAt(i, dummy.matrix); continue; }
        if (!fly.placed || Math.hypot(fly.homeX - player.x, fly.homeZ - player.z) > RADIUS + 2) place(fly, player, groundAt);
        fly.refresh -= dt;
        if (fly.refresh <= 0) { fly.ground = groundAt(fly.homeX, fly.homeZ); fly.refresh = 1.2; }
        const drift = wander(i, time), ahead = wander(i, time + 0.2);
        fly.x = fly.homeX + drift.x; fly.z = fly.homeZ + drift.z;
        fly.heading = Math.atan2(-(ahead.x - drift.x), -(ahead.z - drift.z));
        const targetY = fly.ground + 0.9 + drift.bob + (i % 4) * 0.25;
        if (fly.ready) fly.y += (targetY - fly.y) * Math.min(1, dt * 3);
        else { fly.y = targetY; fly.ready = true; }
        const flap = flapAngle(time, i);
        dummy.scale.setScalar(1);
        dummy.position.set(fly.x, fly.y, fly.z);
        dummy.rotation.set(0, fly.heading, flap);
        dummy.updateMatrix();
        right.setMatrixAt(i, dummy.matrix);
        dummy.rotation.set(0, fly.heading, -flap);
        dummy.updateMatrix();
        left.setMatrixAt(i, dummy.matrix);
      }
      left.instanceMatrix.needsUpdate = right.instanceMatrix.needsUpdate = true;
      if (left.instanceColor) left.instanceColor.needsUpdate = right.instanceColor.needsUpdate = true;
    },
    /** The butterfly nearest to where the player is looking, if one is close enough to catch. */
    catchable(eye, direction) {
      if (disposed || !active) return null;
      let best = null;
      for (let i = 0; i < Math.min(active, MAX_BUTTERFLIES); i++) {
        const fly = flies[i];
        if (!fly.ready || fly.away > 0) continue;
        const dx = fly.x - eye.x, dy = fly.y - eye.y, dz = fly.z - eye.z;
        const distance = Math.hypot(dx, dy, dz);
        if (distance > CATCH_RANGE || distance < 1e-6) continue;
        const facing = (dx * direction.x + dy * direction.y + dz * direction.z) / distance;
        if (facing < 0.55) continue;
        const score = facing - distance * 0.08;
        if (!best || score > best.score) best = { index: i, score, distance, colorIndex: i % BUTTERFLY_COLORS.length, position: [fly.x, fly.y, fly.z] };
      }
      return best;
    },
    /** Catches a butterfly: it flutters away and returns after a little while. */
    catchButterfly(index) {
      const fly = flies[index];
      if (!fly || fly.away > 0) return false;
      fly.away = AWAY_SECONDS;
      return true;
    },
    dispose() {
      disposed = true;
      scene.remove(left, right);
      leftGeometry.dispose(); rightGeometry.dispose(); material.dispose();
    },
  };
}
