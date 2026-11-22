import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { World, spawn, collides, CHUNK_LIMIT } from '../src/world.js';
import { generateChunk, ruinSite, nearbyRuins } from '../src/terrain.js';
import { discoverRuin } from '../src/discoveries.js';

test('revision-one endless worlds keep byte-identical terrain and never acquire ruins on reload', () => {
  for (const [cx, cz, hash] of [
    [4, 4, 'e9959e7df6e549612233785d5b545da3a32316905342ff09a760cdbdbaf6c11a'],
    [-7, -6, '103ec5c12a92420be0a0c65379d9da749d6c95c8f741dc84889c18b15e9baaa7'],
    [78, -92, '9cdf64ddd39a45671b8388d39329d29208bb715db5b302ed75fa47cc35a7e83f'],
  ]) {
    const world = new World(12345, { endless: true, terrain: 1 });
    const restored = World.restore(world.serialize(spawn(world))).world;
    restored.get(cx * 16, 1, cz * 16);
    assert.equal(restored.terrain, 1);
    assert.equal(createHash('sha256').update(restored.chunks.get(`${cx},${cz}`)).digest('hex'), hash);
    assert.deepEqual(restored.chunks.get(`${cx},${cz}`), generateChunk(12345, cx, cz));
  }
});

test('new ruins have distinct biome styles, continuous floors at signed chunk edges, and a safe spawn', () => {
  const styles = new Map(), world = new World(12345, { endless: true, terrain: 2 });
  let crossesEdge = false;
  for (let rx = -5; rx <= 5 && styles.size < 4; rx++) for (let rz = -5; rz <= 5; rz++) {
    const site = ruinSite(world.seed, rx, rz);
    if (!styles.has(site.biome)) styles.set(site.biome, site);
  }
  assert.equal(styles.size, 4);
  assert.equal(new Set([...styles.values()].map(site => site.name)).size, 4);
  for (const site of styles.values()) {
    assert.deepEqual(ruinSite(world.seed, ...site.id.split(',').map(Number)), site);
    const heights = [];
    for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
      assert.equal(world.get(site.x + dx, site.y, site.z + dz), site.stone);
      if (Math.floor((site.x + dx) / 16) !== Math.floor(site.x / 16) ||
          Math.floor((site.z + dz) / 16) !== Math.floor(site.z / 16)) crossesEdge = true;
    }
    for (const [dx, dz] of [[-3, -3], [-3, 3], [3, -3], [3, 3]]) {
      let height = 0;
      while (world.get(site.x + dx, site.y + height + 1, site.z + dz) === site.stone) height++;
      heights.push(height);
      assert.equal(world.get(site.x + dx, site.y + height + 1, site.z + dz), site.gem);
    }
    assert.ok(heights.every(height => height >= 2 && height <= 5));
    assert.equal(world.get(site.x, site.y + 2, site.z), site.gem);
  }
  assert.ok(crossesEdge);
  assert.equal(collides(world, spawn(world)), false);
  assert.ok(nearbyRuins(world.seed, -999_999, 999_999).every(site => Math.abs(site.x) < 999_994 && Math.abs(site.z) < 999_994));
});

test('mined ruins and signed discoveries survive eviction, save and independent worlds', () => {
  const world = new World(12345, { endless: true, terrain: 2 }), site = ruinSite(world.seed, -2, -3);
  assert.equal(discoverRuin(world, { x: site.x, y: 44, z: site.z }), null);
  assert.equal(discoverRuin(world, { x: site.x + 100, y: site.y + 1, z: site.z }), null);
  assert.deepEqual(discoverRuin(world, { x: site.x + 0.5, y: site.y + 1, z: site.z + 0.5 }), site);
  assert.equal(discoverRuin(world, { x: site.x, y: site.y + 1, z: site.z }), null);
  world.mine(site.x, site.y + 2, site.z);
  for (let i = 0; i <= CHUNK_LIMIT; i++) world.get(i * 16, 1, 2000);
  assert.equal(world.get(site.x, site.y + 2, site.z), 0);
  const restored = World.restore(world.serialize(spawn(world))).world;
  assert.equal(restored.terrain, 2);
  assert.deepEqual(restored.playState.discoveries, [site.id]);
  assert.equal(restored.get(site.x, site.y + 2, site.z), 0);
  assert.deepEqual(new World(12345, { endless: true }).playState.discoveries, []);
  const old = new World(12345, { endless: true, terrain: 1 });
  assert.equal(discoverRuin(old, { x: site.x, y: site.y + 1, z: site.z }), null);
});

test('discovery imports reject malformed journals while older saves default to an empty journal', () => {
  const world = new World(12345, { endless: true }), data = JSON.parse(world.serialize(spawn(world)));
  delete data.play.discoveries;
  assert.deepEqual(World.restore(JSON.stringify(data)).world.playState.discoveries, []);
  for (const invalid of [null, {}, ['0,0', '0,0'], ['00,0'], ['-0,1'], ['6250,0'], ['-6251,0'], [5], ['0,0,0']]) {
    data.play.discoveries = invalid;
    assert.throws(() => World.restore(JSON.stringify(data)), /invalid discovery journal/);
  }
});
