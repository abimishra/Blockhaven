import test from 'node:test';
import assert from 'node:assert/strict';
import { World, DOOR } from '../src/world.js';
import { TORCH, CONVEYOR, CROP_SEEDS } from '../src/blocks.js';
import { EditHistory } from '../src/edit-history.js';

const away = { x: 30.5, y: 35, z: 30.5 };

test('undo/redo restores signed-coordinate edits and a new build clears redo', () => {
  const world = new World(12345, { endless: true }), history = new EditHistory(world, 2);
  const original = world.get(-17, 30, -16);
  history.run(() => world.set(-17, 30, -16, 7));
  assert.equal(history.undo(away).cells.length, 1);
  assert.equal(world.get(-17, 30, -16), original);
  assert.ok(history.redo(away).cells);
  assert.equal(world.get(-17, 30, -16), 7);
  history.undo(away);
  history.run(() => world.set(-18, 30, -16, 8));
  assert.ok(history.redo(away).error);
  history.run(() => world.set(-19, 30, -16, 8));
  history.run(() => world.set(-20, 30, -16, 8));
  assert.equal(history.undoStack.length, 2);
  history.undo(away); history.undo(away);
  assert.ok(history.undo(away).error);
});

test('door placement, toggling and mining its floor restore complete door pairs atomically', () => {
  const world = new World(), history = new EditHistory(world);
  world.blocks.fill(0);
  world.set(10, 9, 10, 3);
  history.run(() => world.placeDoor(10, 10, 10, 0, away));
  assert.equal(world.get(10, 10, 10), DOOR);
  history.run(() => world.toggleDoor(10, 11, 10, away));
  const opened = world.get(10, 10, 10);
  history.run(() => world.mine(10, 9, 10));
  assert.equal(world.get(10, 11, 10), 0);
  assert.equal(history.undo(away).cells.length, 3);
  assert.equal(world.get(10, 10, 10), opened);
  assert.equal(world.get(10, 11, 10), opened + 1);
  history.undo(away);
  assert.equal(world.get(10, 10, 10), DOOR);
  history.undo(away);
  assert.equal(world.get(10, 11, 10), 0);
  assert.equal(world.get(10, 9, 10), 3);
});

test('mined torch and support form one undo action; collisions block without consuming history', () => {
  const world = new World(), history = new EditHistory(world);
  world.blocks.fill(0);
  world.set(10, 9, 10, 3);
  world.set(10, 10, 10, TORCH);
  history.run(() => world.mine(10, 9, 10));
  const edits = [...world.edits];
  assert.ok(history.undo({ x: 10.5, y: 9, z: 10.5 }).error);
  assert.deepEqual([...world.edits], edits, 'failed undo restores exact sparse edits');
  assert.equal(history.undoStack.length, 1);
  assert.equal(history.undo(away).cells.length, 2);
  assert.equal(world.get(10, 10, 10), TORCH);
});

test('failed edits roll back sparse natural terrain and do not clear redo', () => {
  const world = new World(12, { endless: true }), history = new EditHistory(world);
  const previous = world.get(1, 25, 1);
  history.run(() => world.set(1, 25, 1, 8));
  history.undo(away);
  const edits = [...world.edits];
  const result = history.run(() => {
    world.set(2, 25, 1, 7);
    return { error: 'Cannot complete edit.' };
  });
  assert.ok(result.error);
  assert.deepEqual([...world.edits], edits);
  assert.equal(history.redoStack.length, 1);
  assert.throws(() => history.run(() => { world.set(2, 25, 1, 8); throw new Error('test failure'); }), /test failure/);
  assert.deepEqual([...world.edits], edits);
  assert.equal(world.get(1, 25, 1), previous);
  history.redo(away);
  assert.equal(world.get(1, 25, 1), 8);
});

test('undo refuses to restore machines past the 256-machine world limit', () => {
  const world = new World(9, { endless: true }), history = new EditHistory(world);
  for (let i = 0; i < 256; i++) world.set(100 + (i % 16), 30, 100 + Math.floor(i / 16), CONVEYOR);
  history.run(() => world.mine(100, 30, 100));
  world.set(100, 30, 130, CONVEYOR);
  assert.match(history.undo(away).error, /256-machine/);
  assert.equal(world.get(100, 30, 100), 0);
  world.set(100, 30, 130, 0);
  assert.ok(history.undo(away).cells);
  assert.equal(world.get(100, 30, 100), CONVEYOR);
});

test('undo refuses to restore crops past the 128-crop world limit', () => {
  const world = new World(9, { endless: true }), history = new EditHistory(world);
  for (let i = 0; i < 129; i++) world.set(100 + (i % 16), 29, 100 + Math.floor(i / 16), 2);
  for (let i = 0; i < 128; i++) world.set(100 + (i % 16), 30, 100 + Math.floor(i / 16), CROP_SEEDS.carrot);
  history.run(() => world.mine(100, 30, 100));
  world.set(100, 30, 108, CROP_SEEDS.carrot);
  assert.match(history.undo(away).error, /128-crop/);
  assert.equal(world.get(100, 30, 100), 0);
});
