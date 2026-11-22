import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { World, CHUNK, HEIGHT, COORD_LIMIT, CHUNK_LIMIT, spawn, collides, raycast, doorId } from '../src/world.js';
import { generateChunk, terrainColumn, TERRAIN_VERSION } from '../src/terrain.js';

test('legacy generation and v1 restore remain byte-identical to the original islands', () => {
  const hashes = [
    [0, '59f818140472db4a1a44343053c97bd54eb1b294ced425d6486817e90892dbc3'],
    [271828, '26fd434387f9fbed7c69686e32379f481266b4bbc83b85e926d5be4e4cbb54fa'],
    [0xffffffff, '319a23ce9f7328be8ff5784988f9d51223c17a0c633700536845e0ab9893ec40'],
  ];
  for (const [seed, hash] of hashes) {
    const world = new World(seed);
    const data = world.serialize(spawn(world));
    const restored = World.restore(data).world;
    assert.equal(restored.endless, false);
    assert.equal(JSON.parse(data).version, 1);
    assert.deepEqual(restored.blocks, world.blocks);
    assert.ok(restored.blocks.every(block => block >= 0 && block <= 8), 'legacy natural block values stay unchanged');
    assert.equal(createHash('sha256').update(Uint8Array.from(restored.blocks)).digest('hex'), hash);
  }
});

test('endless terrain crosses signed chunk boundaries and supports remote building and rays', () => {
  const world = new World(12345, { endless: true });
  assert.equal(world.endless, true);
  assert.equal(collides(world, spawn(world)), false);
  for (const [x, z] of [[-17, -16], [-1, 0], [0, -1], [15, 16], [64, 64], [12000, -50000]]) {
    assert.ok(world.inBounds(x, 0, z));
    assert.equal(world.get(x, 0, z), 3);
    assert.equal(world.set(x, 0, z, 0), false);
    assert.equal(world.set(x, 36, z, 7), true);
    assert.equal(world.get(x, 36, z), 7);
    assert.equal(world.isEdited(x, 36, z), true);
    assert.equal(world.surface(x, z), 36);
    assert.deepEqual(raycast(world, [x + 0.5, 38.5, z + 0.5], [0, -1, 0]),
      { cell: [x, 36, z], normal: [0, 1, 0] });
    assert.equal(collides(world, { x: x + 0.5, y: 37, z: z + 0.5 }), false);
    assert.equal(collides(world, { x: x + 0.5, y: 36, z: z + 0.5 }), true);
  }
  for (const cell of [[0.5, 1, 0], [0, -1, 0], [0, HEIGHT, 0], [COORD_LIMIT, 1, 0], [-COORD_LIMIT - 1, 1, 0], [NaN, 1, 0]]) {
    assert.equal(world.inBounds(...cell), false);
    assert.equal(world.get(...cell), 0);
    assert.equal(world.set(...cell, 1), false);
  }
  assert.equal(new World().inBounds(-1, 1, 0), false);
  assert.equal(world.inBounds(-COORD_LIMIT, 1, -COORD_LIMIT), true);
});

test('bounded natural LRU regenerates identically and preserves sparse edits after eviction', () => {
  const world = new World(444, { endless: true });
  const natural = generateChunk(444, -1, -1, world.terrain);
  for (let x = -16; x < 0; x++) for (let z = -16; z < 0; z++)
    for (let y = 0; y < HEIGHT; y++)
      assert.equal(world.get(x, y, z), natural[x + 16 + CHUNK * (z + 16 + CHUNK * y)]);
  world.set(-1, 35, -1, 8);
  world.set(-2, 1, -1, 0);
  for (let i = 0; i <= CHUNK_LIMIT; i++) world.get(i * CHUNK, 3, 500);
  assert.equal(world.chunks.size, CHUNK_LIMIT);
  assert.equal(world.chunks.has('-1,-1'), false);
  assert.equal(world.get(-1, 35, -1), 8);
  assert.equal(world.get(-2, 1, -1), 0);
  world.get(-3, 3, -1);
  assert.deepEqual(world.chunks.get('-1,-1'), natural);
  assert.equal(world.edits.size, 2);
  world.trimChunks(-1, -1, 0);
  assert.equal(world.chunks.size, 1);
  assert.deepEqual(world.chunks.get('-1,-1'), natural);
});

test('coherent biomes include beaches, hills, forest trees and snowy mountains', () => {
  const found = new Set(), tops = new Set(), heights = [];
  let forest, beach = false;
  for (let x = -1000; x <= 1000; x += 32) for (let z = -1000; z <= 1000; z += 32) {
    const column = terrainColumn(271828, x, z);
    found.add(column.biome); tops.add(column.top); heights.push(column.height);
    if (column.biome === 'Forest' && column.top === 1) forest = { x, z };
    if (column.height <= 7 && column.biome !== 'Desert') beach = true;
    assert.deepEqual(column, terrainColumn(271828, x, z));
    assert.ok(Math.abs(column.height - terrainColumn(271828, x + 1, z).height) <= 1);
  }
  assert.deepEqual(found, new Set(['Forest', 'Meadow', 'Desert', 'Snowy mountains']));
  assert.ok(tops.has(4) && tops.has(19));
  assert.ok(beach);
  assert.ok(Math.max(...heights) - Math.min(...heights) > 15);
  const world = new World(271828, { endless: true });
  let trees = 0;
  for (let dx = -2; dx <= 2; dx++) {
    const chunk = generateChunk(world.seed, Math.floor(forest.x / CHUNK) + dx, Math.floor(forest.z / CHUNK));
    trees += chunk.filter(id => id === 5).length;
  }
  assert.ok(trees > 0);
});

test('surface cave entrances lead along walkable galleries into connected underground passages', () => {
  for (const seed of [0, 271828, 0xffffffff]) {
    const world = new World(seed, { endless: true });
    let underground = 0, open = 0, previous = null;
    // This gallery intersects a perpendicular passage at x=0 and has ramp
    // entrances at x=+/-64; feet always have a solid floor and two clear cells.
    for (let x = -120; x <= 120; x++) {
      const z = -48;
      const h = terrainColumn(seed, x, z, world.terrain).height;
      const phase = ((x % 128) + 128) % 128;
      const floor = Math.min(phase, 128 - phase) <= 2 ? 4 :
        4 + Math.floor(Math.max(0, 1 - Math.abs(phase - 64) / 40) * 36);
      const y = Math.min(floor, h + 1);
      assert.ok(world.get(x, y - 1, z), `missing floor ${seed}/${x}/${y}`);
      assert.equal(world.get(x, y, z), 0);
      assert.equal(world.get(x, y + 1, z), 0);
      assert.equal(collides(world, { x: x + 0.5, y, z: z + 0.5 }), false);
      if (previous !== null) assert.ok(Math.abs(previous - y) <= 1);
      previous = y;
      if (y + 3 <= h) underground++;
      if (y > h) open++;
    }
    assert.ok(underground > 50 && open > 10);
    for (let z = -96; z < 0; z++) {
      assert.equal(world.get(0, 4, z), 0);
      assert.equal(world.get(0, 5, z), 0);
      assert.ok(world.get(0, 3, z));
      assert.equal(world.get(0, 0, z), 3);
    }
  }
});

test('v2 endless saves round trip edits, negative player positions, builder state and paired doors', () => {
  const world = new World(42, { endless: true });
  const player = { ...spawn(world), x: -12000.5, z: 18000.5 };
  const builder = { slots: [1, 2, 3, 4, 5, 6, 7, doorId(0)], active: 7, flying: true };
  world.set(-12001, 35, 18000, 7);
  world.set(-12000, 34, 18000, doorId(3, true));
  world.set(-12000, 35, 18000, doorId(3, true, true));
  world.set(2000, 1, -3000, 0);
  const text = world.serialize(player, builder), data = JSON.parse(text);
  assert.equal(data.version, 2);
  assert.equal(data.format, 'blockhaven-endless');
  assert.equal(data.terrain, TERRAIN_VERSION);
  const restored = World.restore(text);
  assert.equal(restored.world.endless, true);
  assert.deepEqual(restored.player, player);
  assert.deepEqual(restored.builder, builder);
  assert.deepEqual([...restored.world.edits], [...world.edits]);
  assert.equal(restored.world.get(-12000, 35, 18000), doorId(3, true, true));
  assert.equal(restored.world.get(2000, 1, -3000), 0);
});

test('doors can be placed, toggled and mined at negative chunk edges', () => {
  const world = new World(42, { endless: true });
  const player = spawn(world);
  world.set(-16, 34, -17, 7);
  world.set(-16, 35, -17, 0);
  world.set(-16, 36, -17, 0);
  assert.ok(world.placeDoor(-16, 35, -17, 2, player).cells);
  assert.ok(world.toggleDoor(-16, 36, -17, player).cells);
  assert.equal(world.get(-16, 35, -17), doorId(2, true));
  assert.ok(world.mine(-16, 34, -17).cells);
  for (const y of [34, 35, 36]) assert.equal(world.get(-16, y, -17), 0);
});

test('malformed endless imports reject invalid revisions, coordinates, doors, players and controls', () => {
  const world = new World(42, { endless: true });
  const data = JSON.parse(world.serialize(spawn(world)));
  for (const patch of [
    { format: 'other' }, { terrain: 99 }, { terrain: 0 }, { version: 3 }, { seed: -1 }, { edits: null },
    { edits: [[0, 0, 0, 0]] }, { edits: [[0, HEIGHT, 0, 1]] },
    { edits: [[0.1, 1, 0, 1]] }, { edits: [[COORD_LIMIT, 1, 0, 1]] },
    { edits: [[-COORD_LIMIT - 1, 1, 0, 1]] }, { edits: [[0, 1, 0, 65536]] },
    { edits: [[0, 1, 0]] }, { edits: [[0, 1, 0, 1], [0, 1, 0, 2]] },
    { edits: [[0, 39, 0, doorId(0)]] }, { edits: [[0, 1, 0, doorId(0, false, true)]] },
    { edits: [[0, 20, 0, doorId(0)], [0, 21, 0, doorId(1, false, true)]] },
    { player: null }, { player: { ...data.player, x: -COORD_LIMIT } },
    { player: { ...data.player, y: 0 } }, { player: { ...data.player, z: '0' } },
    { player: { ...data.player, yaw: 1e7 } }, { player: { ...data.player, pitch: 2 } },
    { builder: {} }, { builder: { slots: Array(8).fill(1), active: 0, flying: 'yes' } },
  ]) assert.throws(() => World.restore(JSON.stringify({ ...data, ...patch })), JSON.stringify(patch));
});
