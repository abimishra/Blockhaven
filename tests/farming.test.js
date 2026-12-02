import test from 'node:test';
import assert from 'node:assert/strict';
import { World, spawn } from '../src/world.js';
import { CROP_SEEDS } from '../src/blocks.js';
import { createFarmingState, CROPS, restoreFarming, cropStage, CROP_STAGES } from '../src/farming-state.js';
import { EditHistory } from '../src/edit-history.js';

test('three crops water, grow only during play, harvest distinct saved yields and replant', () => {
  let world = new World(123, { endless: true });
  for (const [i, kind] of Object.keys(CROPS).entries()) {
    world.set(i, 29, -5, 2);
    assert.ok(world.placeObject(i, 30, -5, CROP_SEEDS[kind], 0).cells);
  }
  let farm = createFarmingState(world);
  farm.update(100); assert.equal(world.playState.farming.crops[0].growth, 0);
  for (let i = 0; i < 3; i++) assert.ok(farm.water(i, 30, -5).message);
  farm.update(100, false); assert.equal(farm.inspect(0, 30, -5).growth, 0);
  farm.update(20);
  world = World.restore(world.serialize(spawn(world))).world;
  farm = createFarmingState(world);
  assert.equal(farm.inspect(0, 30, -5).growth, 20);
  assert.ok(farm.harvest(0, 30, -5).error);
  farm.update(40);
  for (const [i, kind] of Object.keys(CROPS).entries()) {
    assert.ok(farm.harvest(i, 30, -5).message);
    assert.equal(farm.inspect(i, 30, -5).growth, 0);
    assert.equal(farm.inspect(i, 30, -5).watered, false);
    assert.ok(world.playState.farming.collected.some(e => e[0] === kind && e[1] === CROPS[kind].yield));
  }
  assert.deepEqual(World.restore(world.serialize(spawn(world))).world.playState.farming.collected, world.playState.farming.collected);
});
test('conditions, limits, support removal and invalid imported farming state are enforced', () => {
  const world = new World(); world.blocks.fill(0);
  world.set(1, 29, 1, 3);
  assert.match(world.placeObject(1, 30, 1, CROP_SEEDS.carrot, 0).error, /grass or dirt/);
  world.set(1, 29, 1, 2); world.set(1, 31, 1, 3);
  assert.match(world.placeObject(1, 30, 1, CROP_SEEDS.carrot, 0).error, /sky/);
  world.set(1, 31, 1, 0);
  world.placeObject(1, 30, 1, CROP_SEEDS.carrot, 0);
  const farm = createFarmingState(world), history = new EditHistory(world);
  farm.water(1, 30, 1); farm.update(15);
  world.set(1, 31, 1, 3); farm.update(100); assert.equal(farm.inspect(1, 30, 1).growth, 15);
  world.set(1, 31, 1, 0);
  history.run(() => world.mine(1, 29, 1)); farm.refresh();
  assert.equal(farm.inspect(1, 30, 1), undefined);
  history.undo({ x: 50, y: 35, z: 50 }); farm.refresh(); assert.equal(farm.inspect(1, 30, 1).growth, 0);
  assert.throws(() => restoreFarming({ crops: [{ cell: [2, 30, 2], kind: 'corn', watered: true, growth: 1 }], collected: [] }, world), /invalid crop/);
  for (let x = 2; x < 10; x++) for (let z = 2; z < 18; z++) { world.set(x, 29, z, 2); world.set(x, 30, z, CROP_SEEDS.berry); }
  world.set(11, 29, 20, 2);
  assert.match(world.placeObject(11, 30, 20, CROP_SEEDS.corn, 0).error, /128/);
});

test('each crop shows seedling, growing and ripe stages only as watered play time passes', () => {
  const world = new World(123, { endless: true });
  world.set(0, 29, -5, 2);
  assert.ok(world.placeObject(0, 30, -5, CROP_SEEDS.corn, 0).cells);
  const farm = createFarmingState(world), crop = () => farm.inspect(0, 30, -5);
  assert.deepEqual(CROP_STAGES, ['seedling', 'growing', 'ripe']);
  assert.equal(cropStage(crop()), 0);
  farm.water(0, 30, -5);
  farm.update(29.9); assert.equal(cropStage(crop()), 0);
  farm.update(0.1); assert.equal(cropStage(crop()), 1);
  farm.update(29.9); assert.equal(cropStage(crop()), 1);
  assert.ok(farm.harvest(0, 30, -5).error);
  farm.update(0.1); assert.equal(cropStage(crop()), 2);
  assert.ok(farm.harvest(0, 30, -5).message);
  assert.equal(cropStage(crop()), 0);
});
