import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { createFishing, rollFishingCatch } from '../src/fishing.js';
import { defaultBackpack, addBackpackItem, getItemCount, isValidItemKey } from '../src/backpack-state.js';
import { craftRecipe } from '../src/crafting.js';
import { tradeWithVillager } from '../src/villagers.js';
import { contextAction } from '../src/context-action.js';

test('fishing rod crafts cleanly, casts bobber, bites, reels in valid collectible catches and disposes cleanly', () => {
  const bp = defaultBackpack();
  addBackpackItem(bp, 'i:stick', 3);
  addBackpackItem(bp, 'i:copper_ingot', 1);
  assert.equal(craftRecipe(bp, 'fishing_rod').gear.fishingRod, true);
  assert.equal(bp.fishingRod, true);

  const scene = new THREE.Scene();
  const fishing = createFishing(scene);
  assert.equal(fishing.active, false);
  assert.equal(fishing.cast([10, 7, 10]), true);
  assert.equal(fishing.active, true);
  assert.equal(contextAction({ fishingState: 'casting' }), 'Reel in line');

  // Advance until a bite occurs
  let bitten = false;
  for (let i = 0; i < 80; i++) {
    const res = fishing.update(0.1, { x: 10.5, y: 8, z: 12 });
    if (res.event === 'bite') { bitten = true; break; }
  }
  assert.equal(bitten, true);
  assert.equal(fishing.biting, true);
  assert.equal(contextAction({ fishingState: 'biting' }), 'Reel in catch!');

  const { caught } = fishing.reel(() => 0.78);
  assert.equal(isValidItemKey(caught), true);
  assert.equal(fishing.active, false);

  // Rare catches trade cleanly with villagers
  addBackpackItem(bp, 'i:golden_koi', 1);
  assert.ok(tradeWithVillager(bp, 'botanist', 'bot_koi').traded);
  assert.equal(getItemCount(bp, 'i:gold_ingot'), 3);

  // Walking too far cancels automatically
  fishing.cast([10, 7, 10]);
  assert.equal(fishing.update(0.1, { x: 35, y: 8, z: 35 }).event, 'too-far');
  assert.equal(fishing.active, false);

  // Deterministic roll covers catches
  assert.equal(rollFishingCatch(() => 0.01), 'i:river_trout');
  assert.equal(rollFishingCatch(() => 0.99), 'i:ancient_relic');

  fishing.dispose();
  fishing.dispose();
  assert.equal(scene.children.length, 0);
});
