import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BUTTERFLY_COLORS, butterflyCount, createButterflies, flapAngle, wander } from '../src/butterflies.js';
import { createEmbers } from '../src/embers.js';
import { createTorchLighting } from '../src/lighting.js';

test('butterflies live in flowery biomes and nowhere dry or frozen', () => {
  assert.ok(butterflyCount('Meadow') > butterflyCount('Forest'));
  assert.ok(butterflyCount('Cherry grove') >= butterflyCount('Meadow'));
  for (const biome of ['Desert', 'Redrock mesas', 'Snowy mountains', 'Original island?']) assert.equal(butterflyCount(biome), 0);
});

test('a butterfly wander stays within a ten-block loop and its wings flap in range', () => {
  for (let i = 0; i < 16; i++) for (let t = 0; t < 600; t += 3.7) {
    const w = wander(i, t);
    assert.ok(Math.hypot(w.x, w.z) <= 9.9, 'offset stays within the loop');
    assert.ok(Math.abs(w.bob) <= 0.35 + 1e-9);
    const flap = flapAngle(t, i);
    assert.ok(flap >= 0.15 && flap <= 1.2 + 1e-9);
  }
  assert.notDeepEqual(wander(1, 5), wander(2, 5), 'each butterfly takes its own path');
  assert.equal(BUTTERFLY_COLORS.length, 6);
});

test('butterflies appear by day near the player, flap, and hide at night, in rain or underground', () => {
  const scene = new THREE.Scene();
  const butterflies = createButterflies(scene);
  const player = { x: 100, y: 20, z: -40 };
  const day = { biome: 'Meadow', daylight: true, groundAt: () => 18 };
  butterflies.update(0.1, player, day);
  assert.equal(butterflies.active, butterflyCount('Meadow'));
  const [left, right] = scene.children.filter(child => child.name === 'butterfly-wings');
  assert.equal(left.visible, true);
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3();
  for (let i = 0; i < butterflies.active; i++) {
    left.getMatrixAt(i, matrix);
    position.setFromMatrixPosition(matrix);
    assert.ok(Math.hypot(position.x - player.x, position.z - player.z) <= 25, 'close to the player');
    assert.ok(position.y > 18.3 && position.y < 21.5, 'hovering above the ground');
  }
  const before = right.instanceMatrix.array.slice(0, 16);
  butterflies.update(0.07, player, day);
  assert.notDeepEqual([...right.instanceMatrix.array.slice(0, 16)], [...before], 'wings flap between frames');
  for (const off of [{ daylight: false }, { raining: true }, { hidden: true }, { biome: 'Desert' }]) {
    butterflies.update(0.1, player, { ...day, ...off });
    assert.equal(butterflies.active, 0);
    assert.equal(left.visible, false);
  }
  butterflies.update(0.1, { x: 900, y: 20, z: 900 }, day);
  right.getMatrixAt(0, matrix);
  position.setFromMatrixPosition(matrix);
  assert.ok(Math.hypot(position.x - 900, position.z - 900) < 25, 'they follow the player to new places');
  butterflies.dispose();
  assert.equal(scene.children.filter(child => child.name === 'butterfly-wings').length, 0);
});

test('torch embers rise from nearby flames, stay bounded and fade away', () => {
  const scene = new THREE.Scene();
  const embers = createEmbers(scene);
  embers.update(1, []);
  assert.equal(embers.active, 0);
  const flame = new THREE.Vector3(5.5, 10.8, 5.5);
  for (let i = 0; i < 40; i++) embers.update(0.05, [flame, flame, flame, flame]);
  assert.ok(embers.active > 8 && embers.active <= 48);
  const matrix = new THREE.Matrix4(), position = new THREE.Vector3();
  let rising = 0;
  for (let i = 0; i < 48; i++) {
    embers.mesh.getMatrixAt(i, matrix);
    position.setFromMatrixPosition(matrix);
    if (matrix.getMaxScaleOnAxis() > 0) { rising++; assert.ok(position.y >= 10.8 && Math.abs(position.x - 5.5) < 1.5); }
  }
  assert.ok(rising > 0);
  for (let i = 0; i < 40; i++) embers.update(0.1, []);
  assert.equal(embers.active, 0, 'sparks burn out once the flame is far away');
  embers.dispose();
  assert.equal(scene.getObjectByName('torch-embers'), undefined);
});

test('the torch lighting reports the nearest flames within range', () => {
  const lighting = createTorchLighting(new THREE.Scene());
  assert.deepEqual(lighting.near({ x: 0, y: 0, z: 0 }), []);
  lighting.dispose();
});
