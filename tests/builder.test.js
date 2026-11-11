import test from 'node:test';
import assert from 'node:assert/strict';
import { World, BLOCKS, DOOR, doorId, indexOf, collides, raycast } from '../src/world.js';

const visitor = { x: 25.5, y: 20, z: 25.5, yaw: 0, pitch: 0 };
function doorWorld() {
  const world = new World();
  world.blocks.fill(0);
  world.set(10, 9, 10, 3);
  return world;
}

test('original save files retain their materials and gain default builder controls', () => {
  const old = '{"version":1,"seed":271828,"edits":[[83871,7]],"player":{"x":32.5,"y":10.01,"z":32.5,"yaw":0,"pitch":0}}';
  const restored = World.restore(old);
  assert.equal(restored.world.blocks[83871], 7);
  assert.equal(BLOCKS[7].name, 'Brick');
  assert.deepEqual(restored.builder, { slots: [1, 2, 3, 4, 5, 6, 7, 8], active: 0, flying: false });
});

test('new materials, paired doors, quick slots and flight survive a save round trip', () => {
  const world = new World();
  world.set(10, 19, 10, 3);
  assert.ok(world.placeDoor(10, 20, 10, 2, visitor).cells);
  world.set(12, 20, 10, 21);
  const builder = { slots: [21, 22, 23, DOOR, 31, 9, 20, 36], active: 3, flying: true };
  const restored = World.restore(world.serialize(visitor, builder));
  assert.deepEqual(restored.builder, builder);
  assert.equal(restored.world.get(10, 20, 10), doorId(2));
  assert.equal(restored.world.get(10, 21, 10), doorId(2, false, true));
  assert.equal(restored.world.get(12, 20, 10), 21);
});

test('door placement is atomic and opening from either half allows passage in all orientations', () => {
  for (let orientation = 0; orientation < 4; orientation++) {
    const world = doorWorld();
    world.set(10, 11, 10, 3);
    const edits = world.edits.size;
    assert.ok(world.placeDoor(10, 10, 10, orientation, visitor).error);
    assert.equal(world.get(10, 10, 10), 0);
    assert.equal(world.edits.size, edits);
    world.set(10, 11, 10, 0);
    assert.ok(world.placeDoor(10, 10, 10, orientation, visitor).cells);
    const inside = { ...visitor, x: 10.5, y: 10, z: 10.5 };
    assert.equal(collides(world, inside), true);
    assert.ok(world.toggleDoor(10, 11, 10, visitor).cells);
    assert.equal(collides(world, inside), false);
    assert.ok(world.toggleDoor(10, 10, 10, inside).error);
    assert.equal(world.get(10, 10, 10), doorId(orientation, true));
  }
});

test('rays use the visible door panel, skip an open doorway and respect the actual panel reach', () => {
  const world = doorWorld();
  world.placeDoor(10, 10, 10, 0, visitor);
  world.set(10, 10, 12, 3);
  assert.deepEqual(raycast(world, [10.5, 10.5, 8], [0, 0, 1]), { cell: [10, 10, 10], normal: [0, 0, -1] });
  assert.equal(raycast(world, [10.5, 10.5, 8], [0, 0, 1], 2.2), null);
  world.toggleDoor(10, 10, 10, visitor);
  assert.deepEqual(raycast(world, [10.5, 10.5, 8], [0, 0, 1]), { cell: [10, 10, 12], normal: [0, 0, -1] });
  assert.deepEqual(raycast(world, [10.06, 10.5, 8], [0, 0, 1]).cell, [10, 10, 10]);
});

test('mining either door half or its floor removes the entire paired door', () => {
  for (const y of [9, 10, 11]) {
    const world = doorWorld();
    world.placeDoor(10, 10, 10, 0, visitor);
    world.mine(10, y, 10);
    assert.equal(world.get(10, 10, 10), 0);
    assert.equal(world.get(10, 11, 10), 0);
  }
});

test('imports reject orphan doors and malformed builder state without accepting hidden door variants as inventory', () => {
  const world = new World();
  const data = JSON.parse(world.serialize(visitor));
  for (const patch of [
    { edits: [[indexOf(10, 20, 10), DOOR]] },
    { builder: null },
    { builder: { slots: [1, 2, 3, 4, 5, 6, 7, DOOR + 1], active: 0, flying: false } },
    { builder: { slots: [1, 2, 3, 4, 5, 6, 7, 8], active: 8, flying: false } },
  ]) assert.throws(() => World.restore(JSON.stringify({ ...data, ...patch })));
});

test('transparent glass stays solid, can be targeted, and can be mined normally', () => {
  const world = doorWorld();
  world.set(10, 10, 10, 21);
  const player = { ...visitor, x: 10.5, y: 10, z: 10.5 };
  assert.equal(collides(world, player), true);
  assert.deepEqual(raycast(world, [10.5, 10.5, 8], [0, 0, 1]).cell, [10, 10, 10]);
  world.mine(10, 10, 10);
  assert.equal(collides(world, player), false);
  assert.equal(raycast(world, [10.5, 10.5, 8], [0, 0, 1]), null);
});
