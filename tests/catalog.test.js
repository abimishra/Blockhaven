import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BLOCKS, ROVER_KIT, GENERATOR, EXTRACTOR, CONVEYOR, PROCESSOR, STORAGE_BIN, blockShapes, orientBlock, machineDirection, isFullBlock } from '../src/blocks.js';
import { World, indexOf } from '../src/world.js';
import { createBlockAtlas } from '../src/textures.js';

const choices = BLOCKS.flatMap((definition, id) => definition && definition.inventory !== false ? [{ ...definition, id }] : []);
const player = { x: 20.5, y: 34, z: 20.5, yaw: 0, pitch: 0 };

export function mockCanvas(t) {
  const previous = globalThis.document;
  const draws = [];
  globalThis.document = {
    createElement(tag) {
      assert.equal(tag, 'canvas');
      return { width: 0, height: 0, getContext: () => ({
        fillRect(...args) { draws.push(args); }, clearRect() {}, fillText() {},
      }) };
    },
  };
  t.after(() => { if (previous === undefined) delete globalThis.document; else globalThis.document = previous; });
  return draws;
}

test('500 distinct usable choices cover materials, structural shapes and city objects', () => {
  assert.equal(choices.filter(b => b.id <= 1150).length, 500);
  assert.equal(new Set(choices.map(b => b.name)).size, choices.length);
  assert.ok(new Set(choices.map(b => b.category)).size >= 20);
  assert.ok(choices.filter(b => b.parts).length >= 150);
  assert.ok(choices.filter(b => b.slab || b.stairs !== undefined || b.fence).length >= 50);
  assert.ok(new Set(choices.map(b => b.texture)).size >= 25);
  for (const { id, spawnVehicle } of choices) {
    const parts = blockShapes(id);
    if (spawnVehicle) { assert.equal(id, ROVER_KIT); assert.equal(parts.length, 0); continue; }
    assert.ok(parts.length > 0, BLOCKS[id].name);
    for (const { min, max } of parts) for (let axis = 0; axis < 3; axis++) {
      assert.ok(min[axis] >= 0 && max[axis] <= 1 && min[axis] < max[axis], `${BLOCKS[id].name} stays inside its cell`);
    }
    if (BLOCKS[id].parts) assert.equal(isFullBlock(id), false);
  }
  for (let id = 1; id < BLOCKS.length; id++) {
    for (const part of blockShapes(id)) for (let axis = 0; axis < 3; axis++) {
      assert.ok(part.min[axis] >= 0 && part.max[axis] <= 1, `${BLOCKS[id].name} oriented bounds`);
    }
  }
});

test('every visible choice can be built through the placement APIs, except the reserved vehicle kit', () => {
  const world = new World();
  world.set(10, 29, 10, 3);
  world.set(10, 30, 11, 3);
  for (const choice of choices) {
    world.set(10, 29, 10, choice.crop ? 2 : 3);
    const result = choice.door ? world.placeDoor(10, 30, 10, 0, player) : world.placeObject(10, 30, 10, choice.id, 0, player);
    if (choice.spawnVehicle) assert.ok(result.error);
    else {
      assert.ok(result.cells, `${choice.name}: ${result.error ?? ''}`);
      assert.equal(world.get(10, 30, 10), choice.id);
      world.mine(10, 30, 10);
    }
  }
});

test('finite and endless worlds preserve high IDs, hidden orientations, and high inventory slots', () => {
  const selected = choices.filter(b => b.id > 255).filter((_, i) => i % 53 === 0).slice(0, 8);
  assert.equal(selected.length, 8);
  for (const endless of [false, true]) {
    const world = new World(12345, { endless }), x = endless ? -1500 : 20;
    const ids = selected.map((b, i) => orientBlock(b.id, i % 4));
    ids.forEach((id, i) => assert.equal(world.set(x + i, 30, 20, id), true));
    const builder = { slots: selected.map(b => b.id), active: 3, flying: true };
    const restored = World.restore(world.serialize({ ...player, x: x + 0.5 }, builder));
    ids.forEach((id, i) => assert.equal(restored.world.get(x + i, 30, 20), id));
    assert.deepEqual(restored.builder, builder);
    if (!endless) assert.ok(restored.world.blocks instanceof Uint16Array);
  }
});

test('rover kit is inventory-only and corrupt terrain imports reject it', () => {
  for (const endless of [false, true]) {
    const world = new World(12345, { endless });
    assert.equal(world.set(20, 30, 20, ROVER_KIT), false);
    assert.ok(world.placeObject(20, 30, 20, ROVER_KIT, 0, player).error);
    const save = JSON.parse(world.serialize(player));
    const invalid = structuredClone(save);
    invalid.edits.push(endless ? [20, 30, 20, 65536] : [indexOf(20, 30, 20), 65536]);
    assert.throws(() => World.restore(JSON.stringify(invalid)), /invalid blocks/);
    save.edits.push(endless ? [20, 30, 20, ROVER_KIT] : [indexOf(20, 30, 20), ROVER_KIT]);
    assert.throws(() => World.restore(JSON.stringify(save)), /invalid blocks/);
  }
});

test('all machine orientations expose front ports/arrows aligned with their direction', () => {
  for (const base of [GENERATOR, EXTRACTOR, CONVEYOR, PROCESSOR, STORAGE_BIN]) {
    const seen = new Set();
    for (let orientation = 0; orientation < 4; orientation++) {
      const id = orientBlock(base, orientation), direction = machineDirection(id);
      seen.add(direction.join(','));
      assert.equal(BLOCKS[id].orientation, orientation);
      const arrow = blockShapes(id).filter(part => part.emissive);
      assert.ok(arrow.length >= 3);
      const tip = arrow.at(-1), center = tip.min.map((v, i) => (v + tip.max[i]) / 2);
      assert.ok((center[0] - 0.5) * direction[0] + (center[2] - 0.5) * direction[1] > 0.2);
    }
    assert.equal(seen.size, 4);
  }
});

test('packed original atlas stays device-safe, shares orientation tiles, and maps every face within tile insets', t => {
  const draws = mockCanvas(t), atlas = createBlockAtlas();
  assert.ok(atlas.width <= 1024 && atlas.height <= 2048);
  assert.ok(atlas.height > 16);
  assert.ok(draws.every(([x, y]) => x >= 0 && x < atlas.width && y >= 0 && y < atlas.height));
  const unique = new Set();
  for (let id = 1; id < BLOCKS.length; id++) {
    for (const normalY of [-1, 0, 1]) {
      const tile = atlas.tileFor(id, normalY);
      assert.ok(Number.isInteger(tile) && tile >= 0 && tile < atlas.count);
      const [u0, v0] = atlas.uvFor(tile, 0, 0), [u1, v1] = atlas.uvFor(tile, 1, 1);
      assert.ok(u0 >= 0 && u1 <= 1 && v0 >= 0 && v1 <= 1 && u0 < u1 && v0 < v1);
      assert.ok(Math.abs((u1 - u0) * atlas.width - 15.52) < 1e-8);
      assert.ok(Math.abs((v1 - v0) * atlas.height - 15.52) < 1e-8);
      unique.add(tile);
    }
    if (BLOCKS[id].variants && BLOCKS[id].textureOrientation === undefined) assert.equal(atlas.tileFor(id, 0), atlas.tileFor(BLOCKS[id].baseId, 0));
  }
  const road = choices.find(b => b.name === 'Road Arrow');
  assert.equal(new Set([0, 1, 2, 3].map(orientation => atlas.tileFor(orientBlock(road.id, orientation), 1))).size, 4);
  assert.ok(unique.size >= 300, 'material colors and procedural patterns remain distinct');
  assert.equal(atlas.texture.colorSpace, THREE.SRGBColorSpace);
  atlas.texture.dispose();
});
