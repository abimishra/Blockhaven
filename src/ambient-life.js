import * as THREE from 'three';

const COUNT = 64;

/**
 * Ambient living particles: glowing golden-green fireflies at dusk/night
 * and drifting pink blossom petals inside Cherry Groves during daytime.
 */
export function createAmbientLife(scene) {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshBasicMaterial({ color: 0xf7f59c, transparent: true, opacity: 0.9 });
  const mesh = new THREE.InstancedMesh(geometry, material, COUNT);
  mesh.name = 'ambient-life';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.visible = false;
  scene.add(mesh);

  const motes = Array.from({ length: COUNT }, (_, i) => ({
    ox: ((i * 59 % 100) / 100 - 0.5) * 26,
    oy: ((i * 37 % 100) / 100) * 8,
    oz: ((i * 83 % 100) / 100 - 0.5) * 26,
    phase: i * 1.13,
    speed: 0.5 + (i % 7) * 0.12,
  }));
  const dummy = new THREE.Object3D();
  let elapsed = 0;
  let disposed = false;

  return {
    update(dt, player, { biome = 'Meadow', starsOpacity = 0, underground = false, underwater = false } = {}) {
      if (disposed) return 'none';
      elapsed += dt;
      if (underground || underwater) {
        mesh.visible = false;
        return 'none';
      }
      const isNightFlies = starsOpacity > 0.12 && biome !== 'Snowy mountains' && biome !== 'Desert';
      const isPetals = !isNightFlies && biome === 'Cherry grove';
      if (!isNightFlies && !isPetals) {
        mesh.visible = false;
        return 'none';
      }
      mesh.visible = true;
      if (isNightFlies) {
        material.color.setHex(0xe8f78f);
        material.opacity = Math.min(0.92, starsOpacity * 1.1);
        for (let i = 0; i < COUNT; i++) {
          const m = motes[i];
          const x = player.x + m.ox + Math.sin(elapsed * m.speed + m.phase) * 1.6;
          const y = player.y + 0.5 + (m.oy % 5) + Math.sin(elapsed * 1.4 + m.phase) * 0.7;
          const z = player.z + m.oz + Math.cos(elapsed * m.speed * 0.9 + m.phase) * 1.6;
          const pulse = 0.06 + Math.max(0, Math.sin(elapsed * 3.1 + m.phase * 2)) * 0.07;
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, elapsed, 0);
          dummy.scale.setScalar(pulse);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        mesh.instanceMatrix.needsUpdate = true;
        return 'fireflies';
      }
      // Drifting Cherry Blossom petals
      material.color.setHex(0xf3b8c8);
      material.opacity = 0.85;
      for (let i = 0; i < COUNT; i++) {
        const m = motes[i];
        m.oy -= 0.95 * m.speed * dt;
        if (m.oy < -1) m.oy += 10;
        const x = player.x + m.ox + Math.sin(elapsed * 1.2 + m.phase) * 1.5;
        const y = player.y + m.oy;
        const z = player.z + m.oz + Math.cos(elapsed * 0.9 + m.phase) * 1.3;
        dummy.position.set(x, y, z);
        dummy.rotation.set(elapsed * 1.5 + m.phase, elapsed + m.phase, elapsed * 0.8);
        dummy.scale.set(0.11, 0.025, 0.09);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return 'petals';
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
