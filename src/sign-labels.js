import * as THREE from 'three';
import { BLOCKS } from './blocks.js';

// Labels share the standing board's center and rotate about the cell center.
export function createSignLabels(scene) {
  const pool = [];
  let entries = [], disposed = false;
  function makeLabel() {
    const canvas = document.createElement('canvas');
    canvas.width = 512; canvas.height = 256;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create sign lettering.');
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.minFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false });
    const geometry = new THREE.PlaneGeometry(0.86, 0.46);
    const group = new THREE.Group();
    for (const front of [true, false]) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(0, 0.7, front ? -0.081 : 0.081);
      mesh.rotation.y = front ? Math.PI : 0;
      group.add(mesh);
    }
    group.visible = false;
    scene.add(group);
    return { canvas, context, texture, material, geometry, group, text: null };
  }
  function draw(label, text) {
    const { context: ctx, canvas } = label;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#292a25';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const lines = [];
    for (const line of text.split('\n')) {
      const chunks = line.match(/.{1,32}(?:\s|$)|.{1,32}/g) ?? [''];
      lines.push(...chunks.map(chunk => chunk.trim()));
    }
    const shown = lines.slice(0, 3);
    if (lines.length > 3) shown[2] = `${shown[2].slice(0, 29)}…`;
    ctx.font = 'bold 36px sans-serif';
    shown.forEach((line, i) => ctx.fillText(line, 256, 128 + (i - (shown.length - 1) / 2) * 64, 476));
    label.texture.needsUpdate = true;
    label.text = text;
  }
  return {
    refresh(world) {
      if (disposed) return;
      entries = [...world.signs].flatMap(([key, text]) => {
        const [x, y, z] = key.split(',').map(Number), definition = BLOCKS[world.get(x, y, z)];
        return definition?.sign && text ? [{ x, y, z, text, orientation: definition.orientation }] : [];
      });
      pool.forEach(label => { label.group.visible = false; });
    },
    update(cameraPosition) {
      if (disposed) return;
      const distance = p => (p.x + 0.5 - cameraPosition.x) ** 2 + (p.y + 0.7 - cameraPosition.y) ** 2 + (p.z + 0.5 - cameraPosition.z) ** 2;
      const nearest = entries.filter(p => distance(p) < 400).sort((a, b) => distance(a) - distance(b)).slice(0, 24);
      nearest.forEach((entry, i) => {
        const label = pool[i] ?? (pool[i] = makeLabel());
        if (label.text !== entry.text) draw(label, entry.text);
        label.group.position.set(entry.x + 0.5, entry.y, entry.z + 0.5);
        label.group.rotation.y = entry.orientation * Math.PI / 2;
        label.group.visible = true;
      });
      for (let i = nearest.length; i < pool.length; i++) pool[i].group.visible = false;
    },
    dispose() {
      pool.forEach(label => {
        scene.remove(label.group);
        label.texture.dispose(); label.geometry.dispose(); label.material.dispose();
      });
      pool.length = 0; entries = []; disposed = true;
    },
  };
}
