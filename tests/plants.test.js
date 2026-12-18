import test from 'node:test';
import assert from 'node:assert/strict';
import { PLANT_INFO, appendPlant, caneHeight, createPlantMaterial, groundKind, hash3, lilyPadFor, plantFor, wind } from '../src/plants.js';
import { PLANT_KINDS, plantPixel } from '../src/plant-textures.js';
import { BLOCKS } from '../src/blocks.js';

const block = name => BLOCKS.find(entry => entry?.name === name);
const sample = (biome, ground, cells = 6000, nearWater = false) => {
  const counts = {};
  for (let i = 0; i < cells; i++) {
    const kind = plantFor({ biome, ground, seed: 99, x: i % 80 - 40, y: 12, z: Math.floor(i / 80) - 40, nearWater });
    counts[kind ?? 'none'] = (counts[kind ?? 'none'] ?? 0) + 1;
  }
  return counts;
};

test('plant hashing is deterministic and spread across 0..1', () => {
  assert.equal(hash3(5, 1, 2, 3), hash3(5, 1, 2, 3));
  assert.notEqual(hash3(5, 1, 2, 3), hash3(6, 1, 2, 3));
  const values = Array.from({ length: 4000 }, (_, i) => hash3(1, i, i * 3, -i));
  assert.ok(values.every(v => v >= 0 && v < 1));
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  assert.ok(mean > 0.46 && mean < 0.54);
});

test('only natural turf and sand support plants', () => {
  assert.equal(groundKind(block('Grass')), 'grass');
  assert.equal(groundKind(block('Flower Meadow')), 'grass');
  assert.equal(groundKind(block('Sand')), 'sand');
  assert.equal(groundKind(block('Stone')), null);
  assert.equal(groundKind(block('Snow')), null);
  assert.equal(groundKind(undefined), null);
  assert.equal(plantFor({ biome: 'Meadow', ground: null, x: 0, y: 0, z: 0 }), null);
});

test('each biome grows its own mix of plants', () => {
  const meadow = sample('Meadow', 'grass');
  assert.ok(meadow.none / 6000 > 0.35 && meadow.none / 6000 < 0.55);
  for (const kind of ['tallgrass', 'dandelion', 'poppy', 'cornflower', 'daisy', 'tulip']) assert.ok(meadow[kind] > 0, kind);
  assert.equal(meadow.fern, undefined);
  const forest = sample('Forest', 'grass');
  for (const kind of ['fern', 'mushroomRed', 'mushroomBrown']) assert.ok(forest[kind] > 0, kind);
  assert.ok(sample('Cherry grove', 'grass').tulip > 0);
  assert.ok(sample('Pine taiga', 'grass').fern > sample('Pine taiga', 'grass').tallgrass);
  assert.equal(sample('Desert', 'grass').none, 6000);
  assert.ok(sample('Desert', 'sand').deadbush > 0);
  assert.ok(sample('Redrock mesas', 'redsand').deadbush > 0);
  assert.equal(sample('Forest', 'sand').none, 6000);
  assert.ok(sample('Meadow', 'turf', 6000).none > meadow.none);
});

test('sugar cane hugs the water, and lily pads only float in wet biomes', () => {
  assert.ok(sample('Meadow', 'grass', 4000, true).cane > 600);
  assert.equal(sample('Meadow', 'grass', 4000, false).cane, undefined);
  assert.ok(sample('Desert', 'sand', 4000, true).cane > 600);
  for (let i = 0; i < 200; i++) assert.equal(lilyPadFor({ biome: 'Desert', seed: 1, x: i, y: 4, z: -i }), false);
  assert.ok(Array.from({ length: 2000 }, (_, i) => lilyPadFor({ biome: 'Reed wetlands', seed: 1, x: i, y: 4, z: 3 })).filter(Boolean).length > 100);
  assert.ok([1, 2, 3].includes(caneHeight(3, 4, 5, 6)));
});

test('every plant sprite is drawn inside the tile with visible, rooted pixels', () => {
  assert.deepEqual(Object.keys(PLANT_INFO).sort(), [...PLANT_KINDS].sort());
  for (const kind of PLANT_KINDS) {
    let visible = 0, bottomRows = 0;
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const color = plantPixel(kind, x, y);
      if (!color) continue;
      assert.match(color, /^#[0-9a-f]{6}$/i, kind);
      visible++;
      if (y >= 12) bottomRows++;
    }
    assert.ok(visible >= 14, `${kind} should be recognisable`);
    if (kind !== 'lilypad') assert.ok(bottomRows > 0, `${kind} should stand on the ground`);
    assert.equal(plantPixel(kind, -1, 0), null);
    assert.equal(plantPixel(kind, 16, 16), null);
  }
});

test('plants become crossed quads with consistent attributes; lily pads are flat', () => {
  const atlas = { plantTile: () => 4, uvFor: (tile, u, v) => [u, v] };
  const newPart = () => ({ positions: [], normals: [], uvs: [], colors: [], indices: [], sways: [] });
  const grass = newPart();
  appendPlant(grass, atlas, 'tallgrass', { lx: 3, y: 10, lz: 4, wx: 3, wz: 4, light: [1, 1, 1], tint: [0.5, 1, 0.5], seed: 9 });
  assert.equal(grass.positions.length / 3, 8);
  assert.equal(grass.indices.length, 12);
  assert.equal(grass.colors.length, 24);
  assert.equal(grass.sways.length, 8);
  assert.equal(grass.uvs.length, 16);
  assert.deepEqual([...new Set(grass.sways)].sort(), [0, 1]);
  assert.ok(grass.colors[0] < grass.colors[1], 'grass is tinted by the biome');
  const tops = grass.positions.filter((_, i) => i % 3 === 1);
  assert.ok(Math.max(...tops) <= 11 && Math.max(...tops) > 10.7);

  const flower = newPart();
  appendPlant(flower, atlas, 'poppy', { lx: 1, y: 2, lz: 1, wx: 1, wz: 1, light: [1, 1, 1], tint: [0.2, 0.2, 0.2], seed: 9 });
  assert.ok(flower.colors.every(c => c > 0.7), 'flowers keep their own colours');

  const mushroom = newPart();
  appendPlant(mushroom, atlas, 'mushroomRed', { lx: 1, y: 2, lz: 1, wx: 1, wz: 1, light: [1, 1, 1], seed: 9 });
  assert.deepEqual([...new Set(mushroom.sways)], [0]);

  const pad = newPart();
  appendPlant(pad, atlas, 'lilypad', { lx: 5, y: 6, lz: 5, wx: 5, wz: 5, light: [1, 1, 1], seed: 9, offsetY: 0.86 });
  assert.equal(pad.positions.length / 3, 4);
  assert.ok(pad.positions.filter((_, i) => i % 3 === 1).every(h => Math.abs(h - 6.88) < 1e-9));

  const none = newPart();
  appendPlant(none, { plantTile: () => undefined, uvFor: () => [0, 0] }, 'tallgrass', { lx: 0, y: 0, lz: 0, wx: 0, wz: 0, light: [1, 1, 1] });
  assert.equal(none.positions.length, 0);
});

test('the plant material shares one wind clock', () => {
  const material = createPlantMaterial(null);
  const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>' };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uWindTime, wind.time);
  assert.equal(shader.uniforms.uWindStrength, wind.strength);
  assert.match(shader.vertexShader, /attribute float sway/);
  assert.match(shader.vertexShader, /transformed\.x \+=/);
  assert.equal(material.alphaTest, 0.5);
});
