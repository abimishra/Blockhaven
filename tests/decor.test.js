import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { World, collides, intersectsPlayer, raycast } from '../src/world.js';
import { TABLE, CHAIR, BED, BOOKCASE, LANTERN, SIGN, LADDER, GATE, TORCH, FENCE, SLAB, STAIRS, BLOCKS, blockShapes, gateInfo, orientBlock, isOnLadder } from '../src/blocks.js';
import { EditHistory } from '../src/edit-history.js';
import { createTorchLighting } from '../src/lighting.js';
import { createSignLabels } from '../src/sign-labels.js';

const visitor = { x: 25.5, y: 30, z: 25.5, yaw: 0, pitch: 0 };
function emptyWorld(endless = false) {
  const world = new World(12345, { endless });
  if (!endless) world.blocks.fill(0);
  world.set(10, 29, 10, 3);
  return world;
}
function canvas(t) {
  const previous = globalThis.document;
  globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => ({ clearRect() {}, fillText() {} }) }) };
  t.after(() => { if (previous === undefined) delete globalThis.document; else globalThis.document = previous; });
}

test('furniture placement needs a full floor and free visible geometry without touching occupied cells', () => {
  for (const id of [TABLE, CHAIR, BED, BOOKCASE, LANTERN, SIGN, GATE]) {
    const world = emptyWorld();
    world.set(10, 29, 10, SLAB);
    assert.ok(world.placeObject(10, 30, 10, id, 0, visitor).error);
    world.set(10, 29, 10, 3);
    assert.ok(world.placeObject(10, 30, 10, id, 0, { ...visitor, x: 10.5, y: 30, z: 10.5 }).error);
    assert.ok(world.placeObject(10, 30, 10, id, 2, visitor).cells);
    const placed = world.get(10, 30, 10);
    assert.equal(placed, orientBlock(id, 2));
    assert.ok(world.placeObject(10, 30, 10, id, 0, visitor).error);
    assert.equal(world.get(10, 30, 10), placed);
  }
});

test('one-cell placement also supports generic blocks, stairs, torches and stackable structural objects', () => {
  for (const endless of [false, true]) {
    const world = emptyWorld(endless);
    for (const id of [3, STAIRS, SLAB, TORCH]) {
      assert.ok(world.placeObject(10, 30, 10, id, 3, visitor).cells);
      assert.equal(world.get(10, 30, 10), orientBlock(id, 3));
      world.mine(10, 30, 10);
    }
    world.mine(10, 29, 10);
    assert.ok(world.placeObject(10, 30, 10, TORCH, 0, visitor).error);
    const post = BLOCKS.findIndex(b => b?.name === 'Cedar Post');
    assert.ok(world.placeObject(10, 30, 10, post, 0, visitor).cells);
    assert.ok(world.placeObject(10, 31, 10, post, 0, visitor).cells);
    assert.ok(world.placeObject(11, 30, 10, '3', 0, visitor).error);
    assert.ok(world.placeObject(11, 30, 10, 3, 4, visitor).error);
  }
});

test('ray hits expose exact obstruction distance without changing legacy enumerable hit shapes', () => {
  const world = emptyWorld();
  world.set(10, 30, 10, 3);
  const full = raycast(world, [10.5, 30.75, 8], [0, 0, 1], 3);
  assert.deepEqual(full, { cell: [10, 30, 10], normal: [0, 0, -1] });
  assert.equal(full.distance, 2);
  world.set(10, 30, 10, SIGN);
  const panel = raycast(world, [10.5, 30.75, 8], [0, 0, 1], 3);
  assert.ok(Math.abs(panel.distance - 2.42) < 1e-10);
  assert.equal(raycast(world, [10.5, 30.75, 8], [0, 0, 1], 2.4), null);
  assert.equal(raycast(world, [10.5, 30.75, 10.5], [0, 0, 1], 1).distance, 0);
});

test('multipart furniture rays and collision use real gaps and the same rotated parts', () => {
  const world = emptyWorld();
  world.placeObject(10, 30, 10, TABLE, 0, visitor);
  assert.equal(raycast(world, [10.5, 30.3, 9], [0, 0, 1], 3), null, 'space beneath table is empty');
  assert.equal(intersectsPlayer(10, 30, 10, { x: 10.5, y: 30.85, z: 10.5 }, TABLE), false);
  assert.deepEqual(raycast(world, [10.5, 32, 10.5], [0, -1, 0], 2)?.cell, [10, 30, 10]);
  assert.equal(intersectsPlayer(10, 30, 10, { x: 10.5, y: 30.7, z: 10.5 }, TABLE), true);
  for (const id of [CHAIR, BOOKCASE, BED]) for (let orientation = 0; orientation < 4; orientation++) {
    const oriented = orientBlock(id, orientation);
    world.set(10, 30, 10, oriented);
    for (const part of blockShapes(oriented)) {
      const center = part.min.map((v, i) => 10 + (v + part.max[i]) / 2);
      center[1] += 20;
      assert.ok(intersectsPlayer(10, 30, 10, { x: center[0], y: center[1], z: center[2] }, oriented));
      assert.ok(raycast(world, center, [0, 1, 0], 0.01));
    }
  }
});

test('all gate orientations open a passage, remain targetable, refuse unsafe closing, and connect fences', () => {
  for (let orientation = 0; orientation < 4; orientation++) {
    const world = emptyWorld(), inside = { ...visitor, x: 10.5, y: 30, z: 10.5 };
    world.placeObject(10, 30, 10, GATE, orientation, visitor);
    assert.equal(collides(world, inside), true);
    const fenceCell = orientation % 2 ? [10, 30, 9] : [9, 30, 10];
    world.set(...fenceCell, FENCE);
    assert.equal(blockShapes(FENCE, world, ...fenceCell).length, 3);
    const crossCell = orientation % 2 ? [9, 30, 10] : [10, 30, 9];
    world.set(...crossCell, FENCE);
    assert.equal(blockShapes(FENCE, world, ...crossCell).length, 1, 'rails join gate posts, not the swinging face');
    assert.ok(world.toggleGate(10, 30, 10, visitor).cells);
    assert.equal(collides(world, inside), false);
    assert.ok(world.toggleGate(10, 30, 10, inside).error);
    assert.equal(gateInfo(world.get(10, 30, 10)).open, true);
    const post = blockShapes(world.get(10, 30, 10))[0];
    const origin = post.min.map((v, a) => [10, 30, 10][a] + (v + post.max[a]) / 2);
    assert.deepEqual(raycast(world, origin, [0, 1, 0], 0.01)?.cell, [10, 30, 10]);
    world.set(10, 30, 10, TABLE);
    assert.equal(blockShapes(FENCE, world, ...fenceCell).length, 1, 'fences do not attach to furniture');
  }
});

test('ladders attach to the oriented wall, detect player body contact, and disappear with their wall', () => {
  for (let orientation = 0; orientation < 4; orientation++) {
    const world = emptyWorld();
    assert.ok(world.placeObject(10, 30, 10, LADDER, orientation, visitor).error);
    const [dx, dz] = [[0, 1], [1, 0], [0, -1], [-1, 0]][orientation];
    world.set(10 + dx, 30, 10 + dz, 3);
    assert.ok(world.placeObject(10, 30, 10, LADDER, orientation, visitor).cells);
    const contact = { x: 10.5 + dx * 0.24, y: 29, z: 10.5 + dz * 0.24 };
    assert.equal(isOnLadder(world, contact), true, 'upper body contact counts');
    assert.equal(isOnLadder(world, { ...contact, y: 31.01 }), false);
    assert.equal(isOnLadder(world, { x: 10.5 - dx * 0.3, y: 30, z: 10.5 - dz * 0.3 }), false);
    assert.equal(intersectsPlayer(10, 30, 10, contact, world.get(10, 30, 10)), false);
    assert.ok(world.mine(10 + dx, 30, 10 + dz).cells.some(c => c.join(',') === '10,30,10'));
    assert.equal(world.get(10, 30, 10), 0);
  }
});

test('sign labels roundtrip in both formats; invalid, orphan, duplicate and oversized imports fail', () => {
  for (const endless of [false, true]) {
    const world = emptyWorld(endless);
    world.placeObject(10, 30, 10, SIGN, 3, visitor);
    assert.ok(world.setSignText(10, 30, 10, '  Town Hall\\nOriginal city  '.replace('\\n', '\n')).cells);
    assert.equal(world.getSignText(10, 30, 10), 'Town Hall\nOriginal city');
    assert.equal(World.restore(world.serialize(visitor)).world.getSignText(10, 30, 10), 'Town Hall\nOriginal city');
    world.setSignText(10, 30, 10, 'x'.repeat(200));
    assert.equal(world.getSignText(10, 30, 10).length, 96);
    world.setSignText(10, 30, 10, 'a\nb\nc\nd');
    assert.equal(world.getSignText(10, 30, 10), 'a\nb\nc');
    assert.ok(world.setSignText(9, 30, 10, 'No sign').error);
    assert.ok(world.setSignText(10, 30, 10, null).error);
    const save = JSON.parse(world.serialize(visitor));
    for (const signs of [null, [[9, 30, 10, 'Orphan']], [[10.5, 30, 10, 'Invalid']], [[10, 30, 10, 'x'.repeat(97)]], [[10, 30, 10, 'one'], [10, 30, 10, 'two']]]) {
      assert.throws(() => World.restore(JSON.stringify({ ...save, signs })), /sign labels/);
    }
    const { signs, ...oldSave } = save;
    assert.equal(World.restore(JSON.stringify(oldSave)).world.signs.size, 0);
    world.set(10, 30, 10, 3);
    assert.equal(world.signs.size, 0);
  }
});

test('clearing labels is undoable, conflicting label changes block history, and replacement clears text', () => {
  const world = emptyWorld(), history = new EditHistory(world);
  world.placeObject(10, 30, 10, SIGN, 0, visitor);
  world.setSignText(10, 30, 10, 'Saved');
  history.run(() => world.setSignText(10, 30, 10, '   '));
  assert.equal(world.signs.size, 0);
  assert.ok(history.undo(visitor).cells);
  assert.equal(world.getSignText(10, 30, 10), 'Saved');
  world.setSignText(10, 30, 10, 'External');
  assert.ok(history.redo(visitor).error);
  assert.equal(world.getSignText(10, 30, 10), 'External');
  world.set(10, 30, 10, SIGN);
  assert.equal(world.signs.size, 0);
});

test('sign text edits, floor removals, failed actions and failed undo restore metadata atomically', () => {
  for (const endless of [false, true]) {
    const world = emptyWorld(endless), history = new EditHistory(world);
    history.run(() => world.placeObject(10, 30, 10, SIGN, 0, visitor));
    history.run(() => world.setSignText(10, 30, 10, 'First'));
    history.run(() => world.setSignText(10, 30, 10, 'Second'));
    assert.ok(history.undo(visitor).cells);
    assert.equal(world.getSignText(10, 30, 10), 'First');
    assert.ok(history.redo(visitor).cells);
    assert.equal(world.getSignText(10, 30, 10), 'Second');
    const edits = [...world.edits];
    assert.ok(history.run(() => { world.setSignText(10, 30, 10, 'Lost'); world.mine(10, 30, 10); return { error: 'failed' }; }).error);
    assert.equal(world.getSignText(10, 30, 10), 'Second');
    assert.deepEqual([...world.edits], edits);
    assert.throws(() => history.run(() => { world.setSignText(10, 30, 10, 'Lost'); throw new Error('test'); }), /test/);
    assert.equal(world.getSignText(10, 30, 10), 'Second');
    const removal = history.run(() => world.mine(10, 29, 10));
    assert.equal(removal.cells.length, 2);
    assert.equal(world.signs.size, 0);
    assert.ok(history.undo({ x: 10.5, y: 30, z: 10.5 }).error);
    assert.equal(world.signs.size, 0);
    assert.equal(world.get(10, 30, 10), 0);
    assert.ok(history.undo(visitor).cells);
    assert.equal(world.getSignText(10, 30, 10), 'Second');
    assert.ok(history.redo(visitor).cells);
    assert.equal(world.signs.size, 0);
  }
});

test('floor-supported furniture, gates and shared-budget lanterns are removed atomically with supports', () => {
  const world = emptyWorld(), scene = new THREE.Scene(), lighting = createTorchLighting(scene);
  for (let i = 0; i < 8; i++) {
    world.set(10 + i, 29, 10, 3);
    world.placeObject(10 + i, 30, 10, i % 2 ? TORCH : LANTERN, i % 4, visitor);
  }
  lighting.refresh(world); lighting.update({ x: 12, y: 31, z: 10 });
  assert.equal(scene.children.length, 4);
  assert.equal(scene.children.filter(light => light.intensity > 0).length, 4);
  for (let i = 0; i < 8; i++) assert.equal(world.mine(10 + i, 29, 10).cells.length, 2);
  lighting.refresh(world); lighting.update({ x: 12, y: 31, z: 10 });
  assert.ok(scene.children.every(light => light.intensity === 0));
  lighting.dispose();
  assert.equal(scene.children.length, 0);
  for (const base of [TABLE, GATE]) {
    world.set(10, 29, 10, 3);
    world.placeObject(10, 30, 10, base, 0, visitor);
    assert.equal(world.mine(10, 29, 10).cells.length, 2);
    assert.equal(world.get(10, 30, 10), 0);
  }
});

test('sign label pool stays at 24, reuses resources, follows orientation and disposes owned GPU assets', t => {
  canvas(t);
  const world = emptyWorld(), scene = new THREE.Scene(), labels = createSignLabels(scene);
  for (let x = 1; x <= 30; x++) {
    world.set(x, 29, 10, 3);
    world.placeObject(x, 30, 10, SIGN, x % 4, visitor);
    world.setSignText(x, 30, 10, `Original ${x}`);
  }
  labels.refresh(world); labels.update({ x: 15, y: 30, z: 10 });
  assert.equal(scene.children.length, 24);
  assert.ok(scene.children.every(group => group.children.length === 2));
  const firstPool = [...scene.children], events = { texture: 0, geometry: 0, material: 0 };
  for (const group of scene.children) {
    const mesh = group.children[0];
    mesh.material.map.addEventListener('dispose', () => events.texture++);
    mesh.geometry.addEventListener('dispose', () => events.geometry++);
    mesh.material.addEventListener('dispose', () => events.material++);
    const id = world.get(Math.floor(group.position.x), 30, Math.floor(group.position.z));
    assert.equal(group.rotation.y, BLOCKS[id].orientation * Math.PI / 2);
  }
  labels.update({ x: 1, y: 30, z: 10 });
  assert.deepEqual(scene.children, firstPool);
  labels.update({ x: 1000, y: 30, z: 1000 });
  assert.ok(scene.children.every(group => !group.visible));
  labels.dispose();
  assert.equal(scene.children.length, 0);
  assert.deepEqual(events, { texture: 24, geometry: 24, material: 24 });
});
