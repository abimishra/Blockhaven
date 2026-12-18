import test from 'node:test';
import assert from 'node:assert/strict';
import { createChunkTint, tintKind, BIOME_TINTS } from '../src/biome-tint.js';
import { BLOCKS } from '../src/blocks.js';

test('only turf and foliage pick up biome tint', () => {
  const byName = name => tintKind(BLOCKS.find(block => block?.name === name));
  assert.equal(byName('Grass'), 'grass');
  assert.equal(byName('Leaves'), 'leaf');
  assert.equal(byName('Stone'), null);
  assert.equal(byName('Timber'), null);
});

test('chunk tints are deterministic, smooth across chunk borders, and neutral on the island', () => {
  const world = { endless: true, seed: 12345, terrain: 5 };
  const a = createChunkTint(world, 0, 0), b = createChunkTint(world, 1, 0);
  assert.deepEqual(a(16, 5, 'grass'), b(16, 5, 'grass'));
  assert.deepEqual(a(4, 4, 'leaf'), createChunkTint(world, 0, 0)(4, 4, 'leaf'));
  for (const channel of a(8, 8, 'grass')) assert.ok(channel > 0.4 && channel < 1.5);
  assert.deepEqual(createChunkTint({ endless: false }, 0, 0)(1, 1, 'grass'), [1, 1, 1]);
  assert.ok(Object.values(BIOME_TINTS).every(t => t.grass.length === 3 && t.leaf.length === 3));
});
