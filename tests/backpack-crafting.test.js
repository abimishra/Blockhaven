import test from 'node:test';
import assert from 'node:assert/strict';
import { World, spawn } from '../src/world.js';
import { WORLD_BLOCKS, TORCH } from '../src/blocks.js';
import {
  defaultBackpack, restoreBackpack, collectMinedBlock, addBackpackItem,
  getItemCount, awardDiscoveryLoot, PICKAXE_TIERS,
} from '../src/backpack-state.js';
import { canCraft, craftRecipe } from '../src/crafting.js';

test('mining collects blocks and ores, and pickaxe upgrades boost reach and ore yields', () => {
  const bp = defaultBackpack();
  collectMinedBlock(bp, 5); // Timber
  collectMinedBlock(bp, 5);
  assert.equal(getItemCount(bp, 'b:5'), 2);

  // Craft planks -> sticks -> torches
  assert.equal(canCraft(bp, 'oak_planks', 1), true);
  assert.equal(craftRecipe(bp, 'oak_planks', 1).count, 4);
  assert.equal(getItemCount(bp, 'b:9'), 4);

  assert.equal(craftRecipe(bp, 'sticks', 1).count, 4);
  assert.equal(getItemCount(bp, 'i:stick'), 4);

  collectMinedBlock(bp, WORLD_BLOCKS.coalOre);
  assert.equal(getItemCount(bp, 'i:coal'), 1);
  assert.equal(craftRecipe(bp, 'torches', 1).count, 4);
  assert.equal(getItemCount(bp, `b:${TORCH}`), 4);

  // Upgrade to Stone Pickaxe, then Iron Pickaxe (2x ore drops)
  addBackpackItem(bp, 'b:3', 3);
  assert.equal(craftRecipe(bp, 'stone_pickaxe').gear.pickaxe, 'stone');
  assert.equal(bp.pickaxe, 'stone');
  assert.equal(PICKAXE_TIERS[bp.pickaxe].reach, 7);

  addBackpackItem(bp, `b:${WORLD_BLOCKS.ironOre}`, 2);
  addBackpackItem(bp, 'i:coal', 2);
  addBackpackItem(bp, 'i:stick', 2);
  assert.equal(craftRecipe(bp, 'iron_ingot', 2).count, 4);
  assert.equal(craftRecipe(bp, 'iron_pickaxe').gear.pickaxe, 'iron');
  assert.equal(bp.pickaxe, 'iron');

  // Iron Pickaxe doubles ore yield on Coal Seam
  const beforeCoal = getItemCount(bp, 'i:coal');
  collectMinedBlock(bp, WORLD_BLOCKS.coalOre);
  assert.equal(getItemCount(bp, 'i:coal'), beforeCoal + 2);
});

test('backpack, gear, compass, mode and discovery loot survive world save and reject malformed data', () => {
  const world = new World(909, { endless: true });
  const bp = world.playState.backpack;
  awardDiscoveryLoot(bp, 'outpost');
  addBackpackItem(bp, 'i:gold_ingot', 2);
  addBackpackItem(bp, 'i:crystal_shard', 2);
  assert.equal(craftRecipe(bp, 'explorer_compass').gear.compass, true);
  bp.mode = 'adventure';

  const restored = World.restore(world.serialize(spawn(world))).world;
  assert.equal(restored.playState.backpack.compass, true);
  assert.equal(restored.playState.backpack.mode, 'adventure');
  assert.equal(getItemCount(restored.playState.backpack, 'i:ancient_relic'), 1);

  for (const bad of [
    null,
    { items: { 'b:999999': 1 } },
    { items: { 'i:unknown': 1 } },
    { items: { 'i:coal': 0 } },
    { pickaxe: 'diamond_cheat' },
    { compass: 'yes' },
    { mode: 'godmode' },
  ]) {
    assert.throws(() => restoreBackpack(bad));
  }
});
