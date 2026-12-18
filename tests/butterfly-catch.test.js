import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BUTTERFLY_COLORS, BUTTERFLY_ITEM_KEYS, CATCH_RANGE, createButterflies } from '../src/butterflies.js';
import { SPECIAL_ITEMS, isValidItemKey, itemInfo, restoreBackpack } from '../src/backpack-state.js';
import { contextAction } from '../src/context-action.js';

test('every butterfly colour has a valid, named collectible in the backpack', () => {
  assert.equal(BUTTERFLY_ITEM_KEYS.length, BUTTERFLY_COLORS.length);
  const colours = new Set();
  BUTTERFLY_ITEM_KEYS.forEach((key, index) => {
    assert.ok(Object.hasOwn(SPECIAL_ITEMS, key), key);
    assert.equal(isValidItemKey(key), true);
    assert.equal(SPECIAL_ITEMS[key].category, 'Critter');
    assert.match(itemInfo(key).name, /Butterfly$/);
    assert.equal(parseInt(SPECIAL_ITEMS[key].color.slice(1), 16), BUTTERFLY_COLORS[index], 'the item colour matches the wings');
    colours.add(SPECIAL_ITEMS[key].color);
  });
  assert.equal(colours.size, 6);
  const restored = restoreBackpack({ items: { 'i:butterfly_blue': 3, 'i:butterfly_pink': 1 } });
  assert.equal(restored.items['i:butterfly_blue'], 3);
});

test('the context button offers to catch a butterfly, after people but before fishing', () => {
  assert.equal(contextAction({ butterfly: true }), 'Catch butterfly');
  assert.equal(contextAction({ butterfly: true, fishWater: true }), 'Catch butterfly');
  assert.equal(contextAction({ butterfly: true, villager: { name: 'Maren' } }), 'Trade with Maren');
  assert.equal(contextAction({ fishWater: true }), 'Cast fishing line');
  assert.equal(contextAction({}), null);
});

test('only a close butterfly in front of you can be caught, and it comes back later', () => {
  const scene = new THREE.Scene();
  const butterflies = createButterflies(scene);
  const player = { x: 0, y: 20, z: 0 };
  const options = { biome: 'Meadow', daylight: true, groundAt: () => 18 };
  butterflies.update(0.1, player, options);
  const [left] = scene.children.filter(child => child.name === 'butterfly-wings');
  const matrix = new THREE.Matrix4(), spot = new THREE.Vector3();
  left.getMatrixAt(0, matrix);
  spot.setFromMatrixPosition(matrix);
  const eye = new THREE.Vector3(spot.x, spot.y, spot.z - 2), ahead = new THREE.Vector3(0, 0, 1);
  const found = butterflies.catchable(eye, ahead);
  assert.ok(found, 'a butterfly two blocks straight ahead can be caught');
  assert.ok(found.distance <= CATCH_RANGE);
  assert.ok(found.colorIndex >= 0 && found.colorIndex < 6);
  assert.equal(found.position.length, 3);
  const behind = butterflies.catchable(eye, new THREE.Vector3(0, 0, -1));
  assert.ok(!behind || behind.index !== found.index, 'the butterfly you were facing is not catchable when you look away');
  assert.equal(butterflies.catchable(new THREE.Vector3(500, 20, 500), ahead), null, 'not far away');

  assert.equal(butterflies.catchButterfly(found.index), true);
  assert.equal(butterflies.catchButterfly(found.index), false, 'already gone');
  butterflies.update(0.1, player, options);
  left.getMatrixAt(found.index, matrix);
  assert.equal(matrix.getMaxScaleOnAxis(), 0, 'the caught butterfly is hidden');
  const again = butterflies.catchable(eye, ahead);
  assert.ok(!again || again.index !== found.index);
  for (let t = 0; t < 31; t += 1) butterflies.update(1, player, options);
  left.getMatrixAt(found.index, matrix);
  assert.ok(matrix.getMaxScaleOnAxis() > 0, 'after a while it flutters back');
  butterflies.dispose();
});

test('no butterflies means nothing to catch', () => {
  const butterflies = createButterflies(new THREE.Scene());
  butterflies.update(0.1, { x: 0, y: 5, z: 0 }, { biome: 'Desert', daylight: true });
  assert.equal(butterflies.catchable(new THREE.Vector3(0, 5, 0), new THREE.Vector3(0, 0, 1)), null);
  butterflies.dispose();
});
