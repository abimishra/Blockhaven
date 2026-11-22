import * as THREE from 'three';
import { CROPS, CROP_LIMIT, createFarmingState } from './farming-state.js';

export function createFarming(scene, world) {
  const model = createFarmingState(world);
  const geometry = new THREE.BoxGeometry(1, 1, 1), material = new THREE.MeshLambertMaterial();
  const mesh = new THREE.InstancedMesh(geometry, material, CROP_LIMIT * 3);
  mesh.frustumCulled = false; mesh.name = 'Growing crops'; scene.add(mesh);
  const dummy = new THREE.Object3D();
  let elapsed = 0;
  function render() {
    let count = 0;
    for (const c of world.playState.farming.crops) {
      const ratio = c.growth / CROPS[c.kind].seconds;
      for (let part = 0; part < 3; part++) {
        const [x, y, z] = c.cell, height = c.kind === 'corn' ? 0.3 + ratio * 1.1 : c.kind === 'berry' ? 0.2 + ratio * 0.55 : 0.1 + ratio * 0.3;
        dummy.position.set(x + 0.3 + part * 0.2, y + height / 2, z + 0.5);
        dummy.scale.set(c.kind === 'berry' ? 0.26 : 0.12, height, c.kind === 'carrot' ? 0.3 : 0.16);
        dummy.updateMatrix(); mesh.setMatrixAt(count, dummy.matrix);
        mesh.setColorAt(count++, new THREE.Color(ratio === 1 ? CROPS[c.kind].color : '#76aa4e'));
      }
    }
    mesh.count = count; mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
  render();
  return { ...model,
    refresh() { model.refresh(); render(); },
    update(dt) {
      elapsed += dt;
      if (elapsed < 0.2) return false;
      const changed = model.update(elapsed); elapsed = 0;
      if (changed) render();
      return changed;
    },
    dispose() { scene.remove(mesh); geometry.dispose(); material.dispose(); },
  };
}
