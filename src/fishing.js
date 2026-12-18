import * as THREE from 'three';

export const FISHING_CATCHES = [
  { key: 'i:river_trout', weight: 40 },
  { key: 'i:sun_perch', weight: 30 },
  { key: 'i:golden_koi', weight: 15 },
  { key: 'i:pearl_shell', weight: 10 },
  { key: 'i:ancient_relic', weight: 5 },
];

export function rollFishingCatch(rng = Math.random) {
  const total = FISHING_CATCHES.reduce((sum, entry) => sum + entry.weight, 0);
  let pick = rng() * total;
  for (const entry of FISHING_CATCHES) {
    pick -= entry.weight;
    if (pick <= 0) return entry.key;
  }
  return FISHING_CATCHES[0].key;
}

/**
 * Peaceful river & lake fishing with an animated 3D bobber, gentle nibble splashes,
 * and collectible catches.
 */
export function createFishing(scene) {
  const group = new THREE.Group();
  group.name = 'fishing-bobber';
  group.visible = false;
  const topGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
  const botGeo = new THREE.BoxGeometry(0.14, 0.12, 0.14);
  const redMat = new THREE.MeshLambertMaterial({ color: '#e25b4f' });
  const whiteMat = new THREE.MeshLambertMaterial({ color: '#f5f2e5' });
  const topMesh = new THREE.Mesh(topGeo, redMat);
  topMesh.position.y = 0.07;
  const botMesh = new THREE.Mesh(botGeo, whiteMat);
  botMesh.position.y = -0.05;
  group.add(topMesh, botMesh);
  scene.add(group);

  let active = false;
  let biting = false;
  let waitTimer = 0;
  let biteWindow = 0;
  let bobTime = 0;
  const target = new THREE.Vector3();
  let disposed = false;

  return {
    get active() { return active; },
    get biting() { return biting; },
    get position() { return [target.x, target.y, target.z]; },
    cast(cell) {
      if (disposed || !cell) return false;
      active = true;
      biting = false;
      bobTime = 0;
      waitTimer = 2.2 + Math.random() * 2.8;
      biteWindow = 0;
      target.set(cell[0] + 0.5, cell[1] + 0.85, cell[2] + 0.5);
      group.position.copy(target);
      group.visible = true;
      return true;
    },
    cancel() {
      active = false;
      biting = false;
      group.visible = false;
    },
    reel(rng = Math.random) {
      if (!active) return { caught: null };
      const caught = biting ? rollFishingCatch(rng) : null;
      active = false;
      biting = false;
      group.visible = false;
      return { caught };
    },
    update(dt, player) {
      if (disposed || !active) return { event: null };
      bobTime += dt;
      if (Math.hypot(player.x - target.x, player.z - target.z) > 12) {
        this.cancel();
        return { event: 'too-far' };
      }
      if (!biting) {
        waitTimer -= dt;
        group.position.set(target.x, target.y + Math.sin(bobTime * 3.5) * 0.04, target.z);
        if (waitTimer <= 0) {
          biting = true;
          biteWindow = 3.6;
          return { event: 'bite' };
        }
      } else {
        biteWindow -= dt;
        group.position.set(target.x, target.y - 0.16 + Math.sin(bobTime * 18) * 0.05, target.z);
        if (biteWindow <= 0) {
          biting = false;
          waitTimer = 2.0 + Math.random() * 2.4;
          return { event: 'missed' };
        }
      }
      return { event: null };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      active = false;
      biting = false;
      scene.remove(group);
      topGeo.dispose();
      botGeo.dispose();
      redMat.dispose();
      whiteMat.dispose();
    },
  };
}
