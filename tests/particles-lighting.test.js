import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createChunkLighting } from '../src/voxel-shading.js';
import { createBlockParticles } from '../src/particles.js';
import { TORCH } from '../src/blocks.js';

test('chunk lighting darkens deep overhangs and warms faces near torches', () => {
  const cells = new Map();
  const world = { height: 40, get: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0 };
  // Floor at y=5, roof overhead at y=12
  for (let x = 0; x < 6; x++) for (let z = 0; z < 6; z++) {
    cells.set(`${x},5,${z}`, 3);
    cells.set(`${x},12,${z}`, 3);
  }
  const openFloor = createChunkLighting({ height: 40, get: (x, y, z) => (y === 5 ? 3 : 0) }, 0, 0)(3, 5, 3, [0, 1, 0], [0, 1, 0]);
  const shadedFloor = createChunkLighting(world, 0, 0)(3, 5, 3, [0, 1, 0], [0, 1, 0]);
  assert.ok(shadedFloor[0] < openFloor[0], 'roof overhead darkens skylight');

  // Place a torch nearby and verify warm glow raises red/green channels.
  cells.set('3,6,3', TORCH);
  const litFloor = createChunkLighting(world, 0, 0)(3, 5, 3, [0, 1, 0], [0, 1, 0]);
  assert.ok(litFloor[0] > shadedFloor[0] + 0.15, 'torch warms nearby vertex red channel');
  assert.ok(litFloor[0] > litFloor[2], 'torch light has warm golden hue');
});

test('block particle burst spawns, animates to completion, and disposes cleanly', () => {
  const scene = new THREE.Scene();
  const particles = createBlockParticles(scene);
  assert.equal(particles.active, 0);
  particles.burst([4, 8, 4], '#91b85c', 12);
  assert.equal(particles.active, 12);
  particles.update(0.1);
  assert.ok(particles.active > 0);
  for (let i = 0; i < 20; i++) particles.update(0.1);
  assert.equal(particles.active, 0);
  particles.dispose();
  particles.dispose();
  assert.equal(scene.children.length, 0);
});
