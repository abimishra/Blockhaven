import test from 'node:test';
import assert from 'node:assert/strict';
import { World, spawn, collides } from '../src/world.js';
import { WORLD_BLOCKS } from '../src/blocks.js';
import { LATEST_TERRAIN } from '../src/terrain.js';
import { addBackpackItem, getItemCount } from '../src/backpack-state.js';
import { craftRecipe } from '../src/crafting.js';
import {
  isChestBlock, depositToChest, withdrawFromChest, getChestItems,
  pruneMissingChests, restoreChests,
} from '../src/storage-state.js';
import {
  isWaystoneBlock, registerWaystone, pruneMissingWaystones,
  findWaystoneArrival, restoreWaystones,
} from '../src/waystones-state.js';
import { contextAction } from '../src/context-action.js';

test('storage chests deposit, withdraw, survive save round-trip, prune on mine and reject invalid imports', () => {
  const world = new World(515, { endless: true, terrain: LATEST_TERRAIN });
  const bp = world.playState.backpack;
  addBackpackItem(bp, 'b:9', 8);
  assert.equal(craftRecipe(bp, 'storage_chest').count, 1);
  assert.equal(getItemCount(bp, `b:${WORLD_BLOCKS.shippingCrate}`), 1);

  world.set(30, 13, 30, 3);
  world.set(30, 14, 30, WORLD_BLOCKS.shippingCrate);
  assert.equal(isChestBlock(world.get(30, 14, 30)), true);

  addBackpackItem(bp, 'i:iron_ingot', 10);
  assert.equal(depositToChest(world.playState.chests, bp, 30, 14, 30, 'i:iron_ingot', 6).stored, 6);
  assert.equal(getItemCount(bp, 'i:iron_ingot'), 4);
  assert.equal(getChestItems(world.playState.chests, 30, 14, 30)['i:iron_ingot'], 6);

  const restored = World.restore(world.serialize(spawn(world))).world;
  assert.equal(getChestItems(restored.playState.chests, 30, 14, 30)['i:iron_ingot'], 6);

  assert.equal(withdrawFromChest(restored.playState.chests, restored.playState.backpack, 30, 14, 30, 'i:iron_ingot', 6).taken, 6);
  assert.equal(getItemCount(restored.playState.backpack, 'i:iron_ingot'), 10);
  assert.deepEqual(getChestItems(restored.playState.chests, 30, 14, 30), {});

  depositToChest(restored.playState.chests, restored.playState.backpack, 30, 14, 30, 'i:iron_ingot', 2);
  restored.set(30, 14, 30, 0);
  pruneMissingChests(restored.playState.chests, restored);
  assert.deepEqual(getChestItems(restored.playState.chests, 30, 14, 30), {});

  assert.throws(() => restoreChests({ badkey: { 'i:coal': 1 } }));
  assert.throws(() => restoreChests({ '1,2,3': { 'i:unknown': 1 } }));
  assert.equal(contextAction({ chest: true }), 'Open storage chest');
});

test('waystones craft, register, rename, compute safe arrival, survive save and prune on mine', () => {
  const world = new World(818, { endless: true, terrain: LATEST_TERRAIN });
  const bp = world.playState.backpack;
  addBackpackItem(bp, 'b:3', 4);
  addBackpackItem(bp, 'i:crystal_shard', 2);
  addBackpackItem(bp, 'i:gold_ingot', 1);
  assert.equal(craftRecipe(bp, 'waystone').count, 1);

  const y = world.surface(32, 32) + 1;
  world.set(32, y, 34, WORLD_BLOCKS.displayPedestal);
  assert.equal(isWaystoneBlock(world.get(32, y, 34)), true);

  const created = registerWaystone(world.playState.waystones, world, 32, y, 34, 'Home Cottage');
  assert.equal(created.waystone.name, 'Home Cottage');
  const renamed = registerWaystone(world.playState.waystones, world, 32, y, 34, 'Meadow Camp');
  assert.equal(renamed.updated, true);
  assert.equal(world.playState.waystones.length, 1);

  const arrival = findWaystoneArrival(world, [32, y, 34], collides);
  assert.equal(collides(world, arrival), false);

  const restored = World.restore(world.serialize(spawn(world))).world;
  assert.equal(restored.playState.waystones.length, 1);
  assert.equal(restored.playState.waystones[0].name, 'Meadow Camp');

  restored.set(32, y, 34, 0);
  pruneMissingWaystones(restored.playState.waystones, restored);
  assert.equal(restored.playState.waystones.length, 0);

  assert.throws(() => restoreWaystones([{ cell: [1, 2, 3], name: '   ' }]));
  assert.equal(contextAction({ waystone: true }), 'Use Waystone');
});
