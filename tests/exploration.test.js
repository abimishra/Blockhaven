import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { World, spawn, collides, CHUNK_LIMIT } from '../src/world.js';
import { generateChunk, terrainColumn, villageSite, nearbyVillages } from '../src/terrain.js';
import { SHALLOW_WATER, REEDS, doorInfo } from '../src/blocks.js';
import { discoverVillage } from '../src/discoveries.js';

const digest = blocks => createHash('sha256').update(new Uint8Array(blocks.buffer)).digest('hex');
test('finite and both old terrain revisions keep pre-expansion natural values, including signed ruins', () => {
  assert.equal(digest(new World(12345).blocks), '819dc718972437f9ec80969c0f1502e742508f15ea65b52c6043256c0f39fa20');
  for (const [x, z, one, two] of [
    [3, 5, '7a72ce772100305ca9d2a6dccc8d03315b9d69eac904f492b4fe88cec29618fc', 'df29fa883ddd655ba8f416a3ea75de437051076e09f2a6b62844b959853432a7'],
    [-16, -25, '5a36b1f79c68c7221db85ae0c3b0c5bf9558c6952db45f5826751d7a5f7b4a6a', 'e104d619850621498151af29c4817a6856158a24b53350dbbc6c555eba9ad636'],
    [44, 34, '1ec25869c9258ba78d7b8b842b5679a39bf216cb56642a7a112faad6bb898afd', '4e91c2315ae8976920e0e807cbfd7a13353e4eed64fd62d0a5fb73123ab3ddb5'],
  ]) for (const revision of [1, 2]) {
    assert.equal(digest(generateChunk(12345, x, z, revision)), revision === 1 ? one : two);
    const world = new World(12345, { endless: true, terrain: revision });
    const restored = World.restore(world.serialize(spawn(world))).world;
    assert.equal(restored.terrain, revision);
    restored.get(x * 16, 1, z * 16);
    assert.equal(digest(restored.chunks.get(`${x},${z}`)), revision === 1 ? one : two);
  }
});
test('new wetland water/reeds and layered terraced mesas differ physically across signed coordinates', () => {
  const sites = new Map();
  for (let x = -1500; x <= 1500; x += 16) for (let z = -1500; z <= 1500; z += 16) {
    const column = terrainColumn(12345, x, z, 3);
    if (['Reed wetlands', 'Redrock mesas'].includes(column.biome) && !sites.has(column.biome)) sites.set(column.biome, [x, z]);
  }
  assert.equal(sites.size, 2);
  const world = new World(12345, { endless: true });
  for (const [biome, [x, z]] of sites) {
    let distinct = false, water = false, reeds = false;
    for (let dx = -24; dx <= 24; dx++) for (let dz = -24; dz <= 24; dz++) {
      const c = terrainColumn(12345, x + dx, z + dz, 3);
      if (c.biome !== biome) continue;
      assert.ok(c.height >= 7 && c.height <= 25);
      distinct ||= c.height !== terrainColumn(12345, x + dx, z + dz, 2).height;
      if (biome === 'Reed wetlands') {
        water ||= world.get(x + dx, 8, z + dz) === SHALLOW_WATER;
        reeds ||= world.get(x + dx, c.height + 1, z + dz) === REEDS;
      } else if (c.height > 10) assert.ok([16, 27].includes(world.get(x + dx, c.height - 1, z + dz)));
    }
    assert.ok(distinct);
    if (biome === 'Reed wetlands') assert.ok(water && reeds);
  }
  assert.equal(collides(world, spawn(world)), false);
  assert.ok(world.chunks.size <= CHUNK_LIMIT);
});
test('seeded villages contain recognizable paired-door cottages, crossroad paths and editable high-ID furniture', () => {
  const world = new World(12345, { endless: true });
  for (const [rx, rz] of [[0, 0], [-2, -3], [2, -4], [-4, 2]]) {
    const site = villageSite(world.seed, rx, rz);
    assert.deepEqual(villageSite(world.seed, rx, rz), site);
    assert.equal(world.get(site.x, site.y, site.z), 58);
    assert.equal(world.get(site.x, site.y + 1, site.z), 0, 'market crossroad is passable');
    for (const [dx, dz] of [[-7, -5], [6, -5], [-7, 7], [6, 7]]) {
      const lower = world.get(site.x + dx, site.y + 1, site.z + dz), upper = world.get(site.x + dx, site.y + 2, site.z + dz);
      assert.ok(doorInfo(lower) && !doorInfo(lower).upper);
      assert.equal(upper, lower + 1);
    }
    assert.equal(discoverVillage(world, { x: site.x, y: 43, z: site.z }), null);
    assert.equal(discoverVillage(world, { x: site.x, y: site.y + 1, z: site.z }).id, site.id);
    assert.equal(discoverVillage(world, { x: site.x, y: site.y + 1, z: site.z }), null);
    world.mine(site.x - 7, site.y + 1, site.z - 5);
    world.set(site.x + 1, site.y + 1, site.z, 31);
  }
  const site = villageSite(world.seed, -2, -3);
  for (let i = 0; i <= CHUNK_LIMIT; i++) world.get(i * 16, 1, 2000);
  const restored = World.restore(world.serialize(spawn(world))).world;
  assert.equal(restored.terrain, 3);
  assert.equal(restored.get(site.x - 7, site.y + 2, site.z - 5), 0);
  assert.equal(restored.get(site.x + 1, site.y + 1, site.z), 31);
  assert.deepEqual(restored.playState.discoveries, world.playState.discoveries);
  assert.ok(nearbyVillages(world.seed, -999999, 999999).every(s => Math.abs(s.x) < 999986 && Math.abs(s.z) < 999986));
  assert.equal(discoverVillage(new World(12345, { endless: true, terrain: 2 }), { x: site.x, y: site.y + 1, z: site.z }), null);
});
