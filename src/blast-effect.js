import * as THREE from 'three';
import { BLAST_CELL_LIMIT } from './blast.js';

export const BLAST_PARTICLES = 24;
export const BLAST_EFFECT_SECONDS = 0.65;

export function createBlastEffect(scene) {
  const positions = new Float32Array(BLAST_PARTICLES * 3), directions = new Float32Array(BLAST_PARTICLES * 3);
  for (let i = 0; i < BLAST_PARTICLES; i++) {
    const angle = i * 2.399963;
    directions.set([Math.cos(angle), 0.2 + (i % 5) * 0.15, Math.sin(angle)], i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ color: 0xf1c98c, size: 0.16, transparent: true, depthWrite: false });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false; points.visible = false; scene.add(points);
  const previewGeometry = new THREE.BoxGeometry(1.02, 1.02, 1.02);
  const previewMaterial = new THREE.MeshBasicMaterial({ color: 0xf4a35c, transparent: true, opacity: 0.28, depthWrite: false });
  const preview = new THREE.InstancedMesh(previewGeometry, previewMaterial, BLAST_CELL_LIMIT);
  preview.frustumCulled = false; preview.visible = false; preview.count = 0; scene.add(preview);
  const matrix = new THREE.Matrix4();
  let age = BLAST_EFFECT_SECONDS;
  return {
    showPreview(cells) {
      preview.count = Math.min(cells.length, BLAST_CELL_LIMIT);
      for (let i = 0; i < preview.count; i++) preview.setMatrixAt(i, matrix.makeTranslation(...cells[i].map(v => v + 0.5)));
      preview.instanceMatrix.needsUpdate = true;
      preview.visible = preview.count > 0;
    },
    hidePreview() { preview.visible = false; preview.count = 0; },
    trigger(cell) { points.position.set(...cell.map(v => v + 0.5)); age = 0; points.visible = true; },
    update(dt) {
      if (!points.visible) return;
      age += dt;
      if (age >= BLAST_EFFECT_SECONDS) { points.visible = false; return; }
      for (let i = 0; i < positions.length; i++) positions[i] = directions[i] * age * 2;
      geometry.attributes.position.needsUpdate = true;
      material.opacity = (1 - age / BLAST_EFFECT_SECONDS) * 0.8;
    },
    reset() { age = BLAST_EFFECT_SECONDS; points.visible = false; this.hidePreview(); },
    get active() { return points.visible || preview.visible; },
    dispose() {
      scene.remove(points, preview);
      geometry.dispose(); material.dispose(); previewGeometry.dispose(); previewMaterial.dispose(); preview.dispose();
    },
  };
}
