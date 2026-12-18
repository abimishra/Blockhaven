import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { World } from '../src/world.js';
import { LATEST_TERRAIN, villageSite } from '../src/terrain.js';
import { defaultBackpack, addBackpackItem, getItemCount } from '../src/backpack-state.js';
import { createVillagers, tradeWithVillager } from '../src/villagers.js';
import { createAmbientLife } from '../src/ambient-life.js';
import { contextAction } from '../src/context-action.js';

test('villagers populate villages, greet nearby visitors, trade collected goods and dispose cleanly', () => {
  const world = new World(7777, { endless: true, terrain: LATEST_TERRAIN });
  const site = villageSite(world.seed, 0, 0, LATEST_TERRAIN);
  const villagers = createVillagers(world, { x: site.x, z: site.z });
  assert.equal(villagers.group.children.length, 3);

  const visitor = { x: site.x - 2.5, y: site.y + 1, z: site.z - 1.5 };
  villagers.update(0.1, 1, visitor);
  const nearby = villagers.getNearby(visitor);
  assert.ok(nearby && nearby.role === 'mason');
  assert.equal(contextAction({ villager: nearby }), 'Trade with Maren the Mason');

  const bp = defaultBackpack();
  assert.ok(tradeWithVillager(bp, 'mason', 'mason_copper').error);
  addBackpackItem(bp, 'b:3', 8);
  assert.ok(tradeWithVillager(bp, 'mason', 'mason_copper').traded);
  assert.equal(getItemCount(bp, 'b:3'), 0);
  assert.equal(getItemCount(bp, 'i:copper_ingot'), 2);

  addBackpackItem(bp, 'i:ancient_relic', 1);
  assert.ok(tradeWithVillager(bp, 'tinker', 'tink_relic').traded);
  assert.equal(getItemCount(bp, 'i:gold_ingot'), 3);

  villagers.dispose();
  villagers.dispose();
});

test('ambient life spawns fireflies at night, petals in cherry groves, hides underground and disposes cleanly', () => {
  const scene = new THREE.Scene();
  const life = createAmbientLife(scene);
  const player = { x: 10, y: 12, z: 10 };

  assert.equal(life.update(0.1, player, { biome: 'Meadow', starsOpacity: 0 }), 'none');
  assert.equal(life.update(0.1, player, { biome: 'Meadow', starsOpacity: 0.8 }), 'fireflies');
  assert.equal(life.update(0.1, player, { biome: 'Cherry grove', starsOpacity: 0 }), 'petals');
  assert.equal(life.update(0.1, player, { biome: 'Meadow', starsOpacity: 0.8, underground: true }), 'none');
  assert.equal(life.update(0.1, player, { biome: 'Cherry grove', starsOpacity: 0, underwater: true }), 'none');

  life.dispose();
  life.dispose();
  assert.equal(scene.children.length, 0);
});
