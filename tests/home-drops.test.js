import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { World, spawn, collides } from '../src/world.js';
import { BED } from '../src/blocks.js';
import { LATEST_TERRAIN } from '../src/terrain.js';
import { restoreHome, setHome, homeCell, naturalSpawn } from '../src/home-state.js';
import { findWaystoneArrival } from '../src/waystones-state.js';
import { createBlockDrops } from '../src/drops.js';

test('drops dug out of a deep hole fly up to a player standing at the edge', () => {
  const scene = new THREE.Scene();
  const world = { get: (x, y) => (y <= 3 ? 1 : 0) };
  const drops = createBlockDrops(scene, world);
  drops.spawn([10, 4, 10], 2, '#a77954');
  const player = { x: 10.5, y: 8, z: 10.5 };
  const picked = [];
  for (let i = 0; i < 80 && drops.count > 0; i++) picked.push(...drops.update(0.05, player));
  assert.deepEqual(picked, [2]);
  drops.dispose();
});

test('home defaults to the spawn clearing, follows a bed, survives saves and falls back when the bed is mined', () => {
  const world = new World(321, { endless: true, terrain: LATEST_TERRAIN });
  const start = spawn(world);
  assert.equal(homeCell(world, start).isBed, false);

  const y = world.surface(36, 36) + 1;
  world.set(36, y, 36, BED);
  setHome(world.playState, [36, y, 36]);
  const home = homeCell(world, start);
  assert.equal(home.isBed, true);
  const arrival = findWaystoneArrival(world, home.cell, collides);
  assert.equal(collides(world, arrival), false);

  const restored = World.restore(world.serialize(start)).world;
  assert.deepEqual(restored.playState.home, { cell: [36, y, 36] });
  assert.equal(homeCell(restored, start).isBed, true);

  restored.set(36, y, 36, 0);
  assert.equal(homeCell(restored, start).isBed, false);

  assert.throws(() => restoreHome({ cell: [1.5, 2, 3] }));
  assert.throws(() => restoreHome({ cell: [0, 9999, 0] }, world));
  assert.equal(restoreHome(undefined), null);
});

test('the default home stays on natural ground even when a hole is dug at the spawn point', () => {
  const world = new World(321, { endless: true, terrain: LATEST_TERRAIN });
  const natural = naturalSpawn(world);
  for (let y = world.surface(32, 32); y >= 3; y--) world.set(32, y, 32, 0);
  assert.ok(spawn(world).y < natural.y - 5, 'edited surface dropped into the hole');
  assert.equal(naturalSpawn(world).y, natural.y);
  const home = homeCell(world, naturalSpawn(world));
  const arrival = findWaystoneArrival(world, home.cell, collides);
  assert.ok(arrival.y >= natural.y - 1.5, 'arrival is at the surface, not the hole bottom');
  assert.equal(collides(world, arrival), false);
});
