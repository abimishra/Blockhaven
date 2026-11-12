import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { World, collides, intersectsPlayer, moveHorizontal, raycast } from '../src/world.js';
import { STAIRS, SLAB, STONE_SLAB, FENCE, TORCH, blockShapes } from '../src/blocks.js';
import { createTorchLighting } from '../src/lighting.js';

function emptyWorld() {
  const world = new World();
  world.blocks.fill(0);
  return world;
}

test('slabs and all stair orientations collide and raycast only their visible parts', () => {
  const world = emptyWorld();
  for (const slab of [SLAB, STONE_SLAB]) {
    world.set(10, 10, 10, slab);
    assert.equal(collides(world, { x: 10.5, y: 10.5, z: 10.5 }), false);
    assert.equal(collides(world, { x: 10.5, y: 10.4, z: 10.5 }), true);
    assert.equal(raycast(world, [9, 10.75, 10.5], [1, 0, 0]), null);
    assert.deepEqual(raycast(world, [10.5, 12, 10.5], [0, -1, 0]), { cell: [10, 10, 10], normal: [0, 1, 0] });
  }
  for (let orientation = 0; orientation < 4; orientation++) {
    const id = STAIRS + orientation;
    world.set(10, 10, 10, id);
    const upper = blockShapes(id)[1];
    const high = upper.min.map((value, axis) => 10 + (value + upper.max[axis]) / 2);
    const low = [21 - high[0], 10.75, 21 - high[2]];
    assert.equal(intersectsPlayer(10, 10, 10, { x: low[0], y: 10.5, z: low[2] }, id), true, 'player radius can overlap the upper tread');
    assert.equal(raycast(world, [low[0], 12, low[2]], [0, -1, 0], 1.3), null);
    assert.ok(raycast(world, [high[0], 12, high[2]], [0, -1, 0], 1.3));
    assert.equal(raycast(world, [low[0], 10.75, low[2]], [0, 1, 0]), null);
  }
});

test('half-step walking climbs slabs and stairs but not full walls or low ceilings', () => {
  for (const block of [SLAB, STAIRS + 3, 3]) {
    const world = emptyWorld();
    for (let x = 8; x <= 12; x++) world.set(x, 9, 10, 3);
    world.set(10, 10, 10, block);
    const player = { x: 9.5, y: 10.001, z: 10.5 };
    for (let frame = 0; frame < 60; frame++) moveHorizontal(world, player, 0.025, 0, true);
    if (block === 3) assert.ok(player.x < 9.71, 'full walls still block movement');
    else assert.ok(player.x > 10.9 && player.y >= 10.5, 'half-step geometry is walkable without jumping');
    player.x = 9.5; player.y = 10.001;
    world.set(9, 12, 10, 3);
    world.set(10, 12, 10, 3);
    for (let frame = 0; frame < 30; frame++) moveHorizontal(world, player, 0.025, 0, true);
    assert.ok(player.x < 9.71, 'headroom prevents stepping into the ceiling');
  }
});

test('fence rails connect to neighbors and target/collide consistently across a chunk boundary', () => {
  const world = new World(12345, { endless: true });
  world.set(-1, 30, 0, FENCE);
  const lone = blockShapes(FENCE, world, -1, 30, 0);
  assert.equal(lone.length, 1);
  assert.equal(raycast(world, [-0.8, 30.5, -2], [0, 0, 1], 3), null);
  world.set(0, 30, 0, FENCE);
  assert.equal(blockShapes(FENCE, world, -1, 30, 0).length, 3);
  assert.ok(collides(world, { x: -0.05, y: 30, z: 0.5 }));
  assert.deepEqual(raycast(world, [-0.2, 30.35, -2], [0, 0, 1], 3)?.cell, [-1, 30, 0]);
  world.mine(0, 30, 0);
  assert.equal(blockShapes(FENCE, world, -1, 30, 0).length, 1);
});

test('torch lighting follows nearby edits, stays capped and removes mined light sources', () => {
  for (const endless of [false, true]) {
    const world = endless ? new World(12345, { endless: true }) : emptyWorld();
    const x = endless ? -1000 : 20;
    for (let i = 0; i < 6; i++) {
      world.set(x + i, 29, 20, 3);
      world.set(x + i, 30, 20, TORCH);
    }
    const scene = new THREE.Scene(), lighting = createTorchLighting(scene);
    lighting.refresh(world);
    lighting.update(new THREE.Vector3(x, 31, 20));
    assert.equal(scene.children.length, 4);
    assert.equal(scene.children.filter(light => light.intensity > 0).length, 4);
    assert.ok(scene.children.every(light => light.color.r > light.color.b));
    assert.equal(intersectsPlayer(x, 30, 20, { x: x + 0.5, y: 30, z: 20.5 }, TORCH), false);
    for (let i = 0; i < 6; i++) world.mine(x + i, 29, 20);
    lighting.refresh(world); lighting.update(new THREE.Vector3(x, 31, 20));
    assert.ok(scene.children.every(light => light.intensity === 0));
    assert.equal(world.get(x, 30, 20), 0);
  }
});

test('new shapes and lights survive finite and endless save round trips', () => {
  for (const endless of [false, true]) {
    const world = new World(12345, { endless });
    const x = endless ? -500 : 20;
    const ids = [STAIRS, STAIRS + 1, STAIRS + 2, STAIRS + 3, SLAB, STONE_SLAB, FENCE, TORCH];
    ids.forEach((id, i) => world.set(x + i, 30, 20, id));
    const player = { x: x + 0.5, y: 33, z: 20.5, yaw: 0, pitch: 0 };
    const restored = World.restore(world.serialize(player));
    ids.forEach((id, i) => assert.equal(restored.world.get(x + i, 30, 20), id));
  }
});
