import * as THREE from 'three';

const POOL_SIZE = 96;

/** Pooled voxel crumb particle burst for mining and building feedback. */
export function createBlockParticles(scene) {
  const geometry = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  const material = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const mesh = new THREE.InstancedMesh(geometry, material, POOL_SIZE);
  mesh.name = 'block-particles';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);

  const particles = Array.from({ length: POOL_SIZE }, () => ({
    life: 0, maxLife: 0.45,
    x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    rx: 0, ry: 0, spin: 0, scale: 1,
  }));
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let cursor = 0;
  let activeCount = 0;
  let disposed = false;

  for (let i = 0; i < POOL_SIZE; i++) {
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
    mesh.setColorAt(i, color.setHex(0xffffff));
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  return {
    burst(cell, hexColor = '#98a3a2', count = 14) {
      if (disposed || !cell) return;
      const [cx, cy, cz] = cell;
      const base = color.set(hexColor);
      for (let i = 0; i < count; i++) {
        const p = particles[cursor];
        cursor = (cursor + 1) % POOL_SIZE;
        p.life = 0.36 + Math.random() * 0.24;
        p.maxLife = p.life;
        p.x = cx + 0.18 + Math.random() * 0.64;
        p.y = cy + 0.18 + Math.random() * 0.64;
        p.z = cz + 0.18 + Math.random() * 0.64;
        p.vx = (Math.random() - 0.5) * 3.8;
        p.vy = 1.6 + Math.random() * 2.8;
        p.vz = (Math.random() - 0.5) * 3.8;
        p.rx = Math.random() * Math.PI;
        p.ry = Math.random() * Math.PI;
        p.spin = (Math.random() - 0.5) * 10;
        p.scale = 0.7 + Math.random() * 0.55;
        const tint = base.clone().multiplyScalar(0.84 + Math.random() * 0.28);
        mesh.setColorAt((cursor + POOL_SIZE - 1) % POOL_SIZE, tint);
      }
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      activeCount = Math.min(POOL_SIZE, activeCount + count);
    },
    update(dt) {
      if (disposed || activeCount === 0) return;
      let alive = 0;
      for (let i = 0; i < POOL_SIZE; i++) {
        const p = particles[i];
        if (p.life <= 0) {
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        p.life -= dt;
        if (p.life <= 0) {
          p.life = 0;
          dummy.scale.setScalar(0);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        alive++;
        p.vy -= 12 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.rx += p.spin * dt;
        p.ry += p.spin * 0.7 * dt;
        const shrink = Math.max(0, p.life / p.maxLife) * p.scale;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.rx, p.ry, 0);
        dummy.scale.setScalar(shrink);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      activeCount = alive;
      mesh.instanceMatrix.needsUpdate = true;
    },
    get active() { return activeCount; },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
