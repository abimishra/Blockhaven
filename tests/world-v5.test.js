import test from 'node:test';
import assert from 'node:assert/strict';
import { World, spawn, collides, moveFlight } from '../src/world.js';
import { LATEST_TERRAIN, TALL_HEIGHT, WATER_LEVEL, terrainColumn, outpostSite, nearbyOutposts } from '../src/terrain.js';
import { WORLD_BLOCKS, SHALLOW_WATER } from '../src/blocks.js';
import { discoverOutpost } from '../src/discoveries.js';
import { contextAction } from '../src/context-action.js';

test('terrain v5 expands vertical height to 64 blocks with richer biomes, rivers/lakes and underground ores', () => {
  assert.equal(LATEST_TERRAIN, 5);
  const world = new World(4242, { endless: true, terrain: LATEST_TERRAIN });
  assert.equal(world.terrain, 5);
  assert.equal(world.height, TALL_HEIGHT);
  assert.equal(world.inBounds(0, 63, 0), true);
  assert.equal(world.inBounds(0, 64, 0), false);
  assert.equal(collides(world, spawn(world)), false);

  const biomes = new Set();
  let maxPeak = 0, waterColumns = 0;
  for (let x = -2400; x <= 2400; x += 32) for (let z = -2400; z <= 2400; z += 32) {
    const col = terrainColumn(4242, x, z, 5);
    biomes.add(col.biome);
    if (col.height > maxPeak) maxPeak = col.height;
    if (col.water === WATER_LEVEL) waterColumns++;
  }
  assert.ok(biomes.has('Cherry grove'), 'includes Cherry grove biome');
  assert.ok(biomes.has('Pine taiga'), 'includes Pine taiga biome');
  assert.ok(biomes.has('Snowy mountains'), 'includes Snowy mountains');
  assert.ok(maxPeak > 30, `mountains rise taller than old terrain (peak=${maxPeak})`);
  assert.ok(waterColumns > 10, 'includes rivers and lakes at WATER_LEVEL');

  const oreIds = new Set([
    WORLD_BLOCKS.coalOre, WORLD_BLOCKS.copperOre, WORLD_BLOCKS.ironOre,
    WORLD_BLOCKS.goldOre, WORLD_BLOCKS.roughCrystal, WORLD_BLOCKS.rubyMatrix,
    WORLD_BLOCKS.sapphireMatrix, WORLD_BLOCKS.roseQuartz,
  ]);
  let foundOres = 0;
  for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) {
    for (let y = 1; y <= 14; y++) {
      if (oreIds.has(world.get(x, y, z))) foundOres++;
    }
  }
  assert.ok(foundOres >= 20, `expected natural ore veins underground, found ${foundOres}`);

  const flyer = { ...spawn(world), y: 55 };
  const targetY = moveFlight(world, flyer, 999, 0, 10);
  assert.equal(targetY, TALL_HEIGHT + 3);
});

test('terrain v5 explorer outposts contain workbenches, crates, ores and survive save round-trip', () => {
  const world = new World(7777, { endless: true, terrain: LATEST_TERRAIN });
  const site = outpostSite(world.seed, 1, -1);
  assert.equal(world.get(site.x - 1, site.y + 1, site.z + 1), WORLD_BLOCKS.workshopBench);
  assert.equal(world.get(site.x + 1, site.y + 1, site.z + 1), WORLD_BLOCKS.shippingCrate);
  assert.equal(world.get(site.x + 2, site.y + 1, site.z), WORLD_BLOCKS.ironOre);
  assert.equal(discoverOutpost(world, { x: site.x, y: site.y + 1, z: site.z }).id, site.id);
  assert.equal(discoverOutpost(world, { x: site.x, y: site.y + 1, z: site.z }), null);

  world.set(site.x, 58, site.z, 31);
  const restored = World.restore(world.serialize(spawn(world))).world;
  assert.equal(restored.terrain, 5);
  assert.equal(restored.height, 64);
  assert.equal(restored.get(site.x, 58, site.z), 31);
  assert.ok(restored.playState.discoveries.includes(site.id));
  assert.ok(nearbyOutposts(world.seed, 0, 0).length >= 1);
  assert.equal(SHALLOW_WATER > 0, true);
  assert.equal(contextAction({ bench: true }), 'Open Crafting Bench');
  assert.equal(contextAction({ bed: true }), 'Rest until morning');
  assert.equal(contextAction({ crate: true }), 'Search supply crate');
});
