import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';
import { LATEST_TERRAIN } from '../src/terrain.js';
import {
  defaultBackpack, restoreBackpack, grantStarterKit, getItemCount, STARTER_KIT,
} from '../src/backpack-state.js';
import { RECIPES, canCraft, craftRecipe, craftableRecipes, missingIngredients, ITEM_HINTS } from '../src/crafting.js';

test('a brand-new player gets a starter bundle once, so the Crafting Bench works the first time it opens', () => {
  const bp = defaultBackpack();
  assert.equal(craftableRecipes(bp).length, 0, 'an empty backpack can craft nothing');

  const granted = grantStarterKit(bp);
  assert.equal(granted.length, STARTER_KIT.length);
  assert.equal(getItemCount(bp, 'b:5'), 8);
  assert.equal(bp.starterGiven, true);
  assert.deepEqual(grantStarterKit(bp), [], 'the bundle is only given once');
  assert.equal(getItemCount(bp, 'b:5'), 8);

  const ids = craftableRecipes(bp).map(recipe => recipe.id);
  for (const id of ['oak_planks', 'sticks', 'torches', 'glass', 'brick', 'stone_pickaxe']) {
    if (id === 'sticks' || id === 'stone_pickaxe') continue; // need planks first / more sticks
    assert.ok(ids.includes(id), `${id} should be craftable straight from the starter bundle`);
  }
  assert.equal(craftRecipe(bp, 'oak_planks').count, 4);
  assert.equal(craftRecipe(bp, 'stone_pickaxe').gear.pickaxe, 'stone');
  assert.equal(bp.pickaxe, 'stone');
});

test('missing ingredients explain how much is short and where to find it', () => {
  const bp = defaultBackpack();
  const torch = RECIPES.find(recipe => recipe.id === 'torches');
  const missing = missingIngredients(bp, torch);
  assert.deepEqual(missing.map(m => [m.key, m.short]), [['i:stick', 1], ['i:coal', 1]]);
  assert.ok(missing.every(m => typeof m.hint === 'string' && m.hint.length > 5));
  assert.equal(canCraft(bp, 'torches'), false);

  // Every ingredient a recipe can ask for has a human-readable hint.
  const keys = new Set(RECIPES.flatMap(recipe => recipe.inputs.map(([key]) => key)));
  for (const key of keys) assert.ok(ITEM_HINTS[key], `missing hint for ${key}`);
});

test('the starter flag survives saves, older saves default to not-yet-given and bad values are rejected', () => {
  const world = new World(99, { endless: true, terrain: LATEST_TERRAIN });
  grantStarterKit(world.playState.backpack);
  const restored = World.restore(world.serialize({ x: 32.5, y: 14, z: 32.5, yaw: 0, pitch: 0 })).world;
  assert.equal(restored.playState.backpack.starterGiven, true);
  assert.equal(getItemCount(restored.playState.backpack, 'b:5'), 8);

  assert.equal(restoreBackpack({ items: {} }).starterGiven, false);
  assert.throws(() => restoreBackpack({ starterGiven: 'yes' }));
});
