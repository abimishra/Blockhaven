import * as THREE from 'three';

const POOL = 48;
const EMIT_PER_SECOND = 5;

/** Warm sparks that float up from nearby torches and lanterns. */
export function createEmbers(scene) {
  const geometry = new THREE.BoxGeometry(0.07, 0.07, 0.07);
  const material = new THREE.MeshBasicMaterial({ color: 0xffb347 });
  const mesh = new THREE.InstancedMesh(geometry, material, POOL);
  mesh.name = 'torch-embers';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  scene.add(mesh);
  const sparks = Array.from({ length: POOL }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 1 }));
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let cursor = 0, active = 0, emitBudget = 0, disposed = false;
  for (let i = 0; i < POOL; i++) { dummy.scale.setScalar(0); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); mesh.setColorAt(i, color.setHex(0xffb347)); }

  function spawn(source) {
    const spark = sparks[cursor];
    cursor = (cursor + 1) % POOL;
    spark.max = spark.life = 0.7 + Math.random() * 0.9;
    spark.x = source.x + (Math.random() - 0.5) * 0.12;
    spark.y = source.y + 0.12;
    spark.z = source.z + (Math.random() - 0.5) * 0.12;
    spark.vx = (Math.random() - 0.5) * 0.35;
    spark.vy = 0.5 + Math.random() * 0.8;
    spark.vz = (Math.random() - 0.5) * 0.35;
    spark.size = 0.7 + Math.random() * 0.6;
    mesh.setColorAt((cursor + POOL - 1) % POOL, color.setHex(Math.random() < 0.35 ? 0xffe27a : 0xff8a3d));
  }

  return {
    mesh,
    get active() { return active; },
    /** `sources` is a short list of {x, y, z} flame positions near the player. */
    update(dt, sources = []) {
      if (disposed) return;
      if (sources.length) {
        emitBudget += dt * EMIT_PER_SECOND * Math.min(sources.length, 4);
        while (emitBudget >= 1) { emitBudget -= 1; spawn(sources[Math.floor(Math.random() * Math.min(sources.length, 4))]); }
      } else emitBudget = 0;
      if (!active && !sources.length) return;
      let alive = 0;
      for (let i = 0; i < POOL; i++) {
        const spark = sparks[i];
        if (spark.life > 0) {
          spark.life -= dt;
          if (spark.life > 0) {
            alive++;
            spark.x += (spark.vx + Math.sin(spark.life * 9 + i) * 0.12) * dt;
            spark.y += spark.vy * dt;
            spark.z += spark.vz * dt;
            dummy.position.set(spark.x, spark.y, spark.z);
            dummy.scale.setScalar(spark.size * Math.min(1, spark.life / spark.max * 1.6));
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
            continue;
          }
          spark.life = 0;
        }
        dummy.scale.setScalar(0);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      active = alive;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    },
    dispose() {
      disposed = true;
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
