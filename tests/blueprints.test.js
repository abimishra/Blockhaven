import test from 'node:test';
import assert from 'node:assert/strict';
import { World } from '../src/world.js';
import { BLOCKS, doorId, STAIRS, ladderSupport } from '../src/blocks.js';
import { copyBlueprint, pasteBlueprint, blueprintPlacement } from '../src/blueprints.js';
import { EditHistory } from '../src/edit-history.js';

const away = { x: 50, y: 30, z: 50 };
function fixture() {
  const world = new World(); world.blocks.fill(0);
  const sign = BLOCKS.findIndex(d => d?.sign);
  const gate = BLOCKS.findIndex(d => d?.gate?.open);
  const ladder = BLOCKS.findIndex(d => d?.ladder);
  const machine = BLOCKS.findIndex(d => d?.machine);
  for (let x = 2; x < 6; x++) for (let z = 2; z < 6; z++) world.set(x, 9, z, 3);
  world.set(2, 10, 2, doorId(0, true)); world.set(2, 11, 2, doorId(0, true, true));
  world.set(3, 10, 2, sign); world.setSignText(3, 10, 2, 'Our house');
  world.set(4, 10, 2, STAIRS); world.set(5, 10, 2, gate);
  world.set(3, 10, 3, machine); world.set(4, 10, 4, ladder); world.set(4, 10, 5, 3);
  return world;
}
test('rotated multipart objects retain geometry, supports and sign metadata in one undo', () => {
  const world = fixture(), history = new EditHistory(world);
  const blueprint = copyBlueprint(world, [2, 9, 2], [5, 11, 5]);
  assert.ok(blueprint.cells);
  for (const turns of [1, 2, 3]) {
    const placed = blueprintPlacement(blueprint, [20, 9, 20], turns);
    assert.ok(history.run(() => pasteBlueprint(world, blueprint, [20, 9, 20], turns, away)).cells);
    for (const c of placed.cells) assert.equal(world.get(...c.cell), c.id);
    const sign = placed.cells.find(c => c.text);
    assert.equal(world.getSignText(...sign.cell), 'Our house');
    const ladder = placed.cells.find(c => BLOCKS[c.id].ladder), wall = ladderSupport(ladder.id);
    assert.equal(world.get(ladder.cell[0] + wall[0], ladder.cell[1], ladder.cell[2] + wall[1]), 3);
    assert.ok(history.undo(away).cells); assert.equal(world.getSignText(...sign.cell), '');
    assert.ok(history.redo(away).cells); history.undo(away);
  }
});
test('partial doors, limits, occupied destinations, cars and player collisions reject atomically', () => {
  const world = fixture(), history = new EditHistory(world);
  assert.match(copyBlueprint(world, [2, 10, 2], [2, 10, 2]).error, /halves/);
  assert.ok(copyBlueprint(world, [1, 1, 1], [33, 33, 33]).error);
  const bp = copyBlueprint(world, [2, 9, 2], [5, 11, 5]);
  const before = [...world.edits];
  for (const [origin, player, options] of [
    [[2, 9, 2], away, {}], [[63, 9, 63], away, {}], [[20, 9, 20], { x: 20.5, y: 9, z: 20.5 }, {}],
    [[20, 9, 20], away, { blocksCell: () => true }], [[20, 9, 20], away, { machineCount: 256 }],
  ]) {
    assert.ok(history.run(() => pasteBlueprint(world, bp, origin, 1, player, options)).error);
    assert.deepEqual([...world.edits], before);
  }
});
