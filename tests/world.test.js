import test from 'node:test';
import assert from 'node:assert/strict';
import { World, SIZE, HEIGHT, spawn, collides, raycast, intersectsPlayer, indexOf } from '../src/world.js';

test('seeded islands are reproducible, have protected foundations and a clear spawn', () => {
  for (const seed of [0, 271828, 0xffffffff]) {
    const world = new World(seed);
    assert.deepEqual(world.blocks, new World(seed).blocks);
    assert.equal(collides(world, spawn(world)), false);
    assert.equal(world.set(32, 0, 32, 0), false);
    assert.equal(world.set(SIZE, 3, 0, 1), false);
    assert.equal(world.set(0, HEIGHT, 0, 1), false);
  }
});
test('save round trip retains mining, building, seed and player position', () => {
  const world = new World(1234);
  const player = spawn(world);
  world.set(31, 25, 30, 7);
  world.set(20, world.surface(20, 20), 20, 0);
  const restored = World.restore(world.serialize(player));
  assert.deepEqual(restored.world.blocks, world.blocks);
  assert.deepEqual(restored.player, player);
  assert.deepEqual([...restored.world.edits], [...world.edits]);
});
test('imports reject invalid blocks, foundations, positions and unsupported formats', () => {
  const world = new World();
  const data = JSON.parse(world.serialize(spawn(world)));
  for (const patch of [
    { version: 2 }, { seed: -1 }, { edits: [[-1, 3]] }, { edits: [[0, 0]] },
    { edits: [[indexOf(1, 2, 1), 100]] }, { player: { ...data.player, x: -1 } },
    { player: { ...data.player, pitch: 20 } }, { player: null },
  ]) assert.throws(() => World.restore(JSON.stringify({ ...data, ...patch })));
});
test('ray traversal selects nearest block, face normal, and respects reach and axis-aligned rays', () => {
  const world = new World();
  world.blocks.fill(0);
  world.set(10, 10, 10, 3);
  world.set(12, 10, 10, 4);
  assert.deepEqual(raycast(world, [8.5, 10.5, 10.5], [1, 0, 0]), { cell: [10, 10, 10], normal: [-1, 0, 0] });
  assert.deepEqual(raycast(world, [10.5, 12.5, 10.5], [0, -1, 0]), { cell: [10, 10, 10], normal: [0, 1, 0] });
  assert.equal(raycast(world, [1.5, 10.5, 10.5], [1, 0, 0]), null);
  assert.equal(raycast(world, [8.5, 10.5, 10.5], [0, 0, 0]), null);
});
test('collision covers feet, head and world edges; placement excludes player volume', () => {
  const world = new World();
  world.blocks.fill(0);
  const player = { x: 10.5, y: 10, z: 10.5 };
  assert.equal(collides(world, player), false);
  world.set(10, 11, 10, 3);
  assert.equal(collides(world, player), true);
  assert.equal(intersectsPlayer(10, 11, 10, player), true);
  assert.equal(intersectsPlayer(11, 11, 10, player), false);
  assert.equal(collides(world, { ...player, x: 0 }), true);
});
