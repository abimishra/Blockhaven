import test from 'node:test';
import assert from 'node:assert/strict';
import { createVoxelShading } from '../src/voxel-shading.js';
import { SLAB } from '../src/blocks.js';

test('exposed tops stay bright, sides differ, and overhang corners darken', () => {
  const cells = new Map();
  const world = { get: (x, y, z) => cells.get(`${x},${y},${z}`) ?? 0 };
  const shade = createVoxelShading(world);
  assert.equal(shade(0, 0, 0, [0, 1, 0], [1, 1, 1]), 1);
  assert.ok(shade(0, 0, 0, [1, 0, 0], [1, 1, 1]) < 1);
  assert.ok(shade(0, 0, 0, [0, -1, 0], [1, 0, 1]) < 0.7);
  cells.set('1,1,0', 3);
  cells.set('0,1,1', 3);
  const updated = createVoxelShading(world);
  assert.equal(updated(0, 0, 0, [0, 1, 0], [1, 1, 1]), 0.61);
  assert.equal(updated(0, 0, 0, [0, 1, 0], [0, 1, 0]), 1);
  cells.clear();
  assert.equal(createVoxelShading(world)(0, 0, 0, [0, 1, 0], [1, 1, 1]), 1);
});

test('glass and partial blocks do not cast full voxel occlusion; negative coordinates work', () => {
  for (const id of [21, SLAB, 3]) {
    let queries = 0;
    const shade = createVoxelShading({ get(x, y, z) {
      queries++;
      return x === -1 && y === 1 && z === -2 ? id : 0;
    } });
    const result = shade(-2, 0, -2, [0, 1, 0], [1, 1, 1]);
    assert.equal(result, id === 3 ? 0.87 : 1);
    const firstQueries = queries;
    assert.equal(shade(-2, 0, -2, [0, 1, 0], [1, 1, 1]), result);
    assert.equal(queries, firstQueries);
  }
});
