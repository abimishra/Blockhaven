import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import * as THREE from 'three';
import { World, SIZE, indexOf, spawn, collides } from '../src/world.js';
import { SLAB } from '../src/blocks.js';
import { createAnimals, WILD_ANIMALS, animalClear, animalSupport } from '../src/animals.js';
import { restorePets, restoreRiding, cleanPetName, PET_LIMIT, HORSE, ANIMAL_SPECIES } from '../src/animal-state.js';
import { moveMount, mountCollides, findDismount } from '../src/riding.js';

function flatWorld() {
  const world = new World(12345);
  world.blocks.fill(0);
  world.edits.clear();
  for (let x = 0; x < SIZE; x++) for (let z = 0; z < SIZE; z++)
    for (let y = 0; y <= 5; y++) world.blocks[indexOf(x, y, z)] = y === 5 ? 1 : 2;
  return world;
}
const pet = (extra = {}) => ({ id: 'breezemane:6@0,0', species: 'breezemane', name: 'Clover', mode: 'follow', x: 32.5, y: 6, z: 32.5, yaw: 0, produce: 0, ...extra });

test('pet names are sanitized and bounded', () => {
  assert.equal(cleanPetName('  Sunny \u0007 Hoof\n '), 'Sunny Hoof');
  assert.equal(cleanPetName('x'.repeat(32)), 'x'.repeat(32));
  for (const bad of ['', '   ', 'x'.repeat(33), 42, null]) assert.equal(cleanPetName(bad), '');
});

test('saved pets and riding state validate, round trip defensively and default safely for old saves', () => {
  for (const endless of [false, true]) {
    const world = new World(12345, { endless });
    world.playState.pets.push(pet());
    world.playState.ridingId = pet().id;
    const data = JSON.parse(world.serialize(spawn(world)));
    const restored = World.restore(JSON.stringify(data)).world;
    assert.deepEqual(restored.playState.pets, [pet()]);
    assert.equal(restored.playState.ridingId, pet().id);
    delete data.play.pets; delete data.play.ridingId;
    const legacy = World.restore(JSON.stringify(data)).world.playState;
    assert.deepEqual([legacy.pets, legacy.ridingId], [[], null]);
  }
  const world = new World(12345);
  for (const bad of [null, [pet({ species: 'dragon' })], [pet({ name: 'a\u0000b' })], [pet({ mode: 'chase' })],
    [pet({ x: -5 })], [pet({ y: 0 })], [pet({ yaw: NaN })], [pet(), pet()], Array.from({ length: PET_LIMIT + 1 }, (_, i) => pet({ id: `p${i}` }))]) {
    assert.throws(() => restorePets(bad, world), /farm animal/);
  }
  assert.throws(() => restoreRiding('missing', [pet()]), /horse/);
  assert.throws(() => restoreRiding('p', [pet({ id: 'p', species: 'puffwool' })]), /horse/);
  const both = JSON.parse(world.serialize(spawn(world)));
  both.play.pets = [pet()]; both.play.ridingId = pet().id;
  both.play.vehicles = [{ id: 'car', x: 20, y: 6, z: 20, yaw: 0, color: '#d58050' }]; both.play.drivingId = 'car';
  assert.throws(() => World.restore(JSON.stringify(both)), /ride and drive/);
});

test('the horse gallops at a bounded speed, climbs one-block steps, stops at two-block walls and lands safely', () => {
  const world = flatWorld();
  const horse = { x: 32.5, y: 6, z: 40.5, yaw: 0 };
  for (let i = 0; i < 240; i++) moveMount(world, horse, { forward: 1, turn: 0 }, 1 / 60);
  assert.ok(horse.speed <= HORSE.gallop + 1e-9 && horse.speed > HORSE.gallop - 0.01);
  assert.equal(mountCollides(world, horse), false);
  // One-block ledge then a two-block wall.
  const climb = { x: 20.5, y: 6, z: 40.5, yaw: 0 };
  for (let x = 18; x <= 23; x++) { for (let z = 20; z <= 33; z++) world.set(x, 6, z, 3); for (let y = 7; y <= 8; y++) world.set(x, y, 26, 3); }
  for (let i = 0; i < 300; i++) moveMount(world, climb, { forward: 1, turn: 0 }, 1 / 60);
  assert.ok(climb.y >= 6.99 && climb.y < 7.1, `stands on the ledge (${climb.y})`);
  assert.ok(climb.z > 26 && climb.z < 29, `stopped at the wall (${climb.z})`);
  assert.equal(mountCollides(world, climb), false);
  // Turning in place and braking.
  const turner = { x: 40.5, y: 6, z: 50.5, yaw: 0 };
  for (let i = 0; i < 60; i++) moveMount(world, turner, { forward: 0, turn: 1 }, 1 / 60);
  assert.ok(turner.yaw < -1);
  for (let i = 0; i < 60; i++) moveMount(world, turner, { forward: 1, turn: 0, brake: true }, 1 / 60);
  assert.equal(turner.speed, 0);
  const falling = { x: 10.5, y: 20, z: 10.5, yaw: 0 };
  for (let i = 0; i < 240; i++) moveMount(world, falling, { forward: 0, turn: 0 }, 1 / 60);
  assert.ok(Math.abs(falling.y - 6) < 1e-3 && falling.grounded);
});

test('dismounting finds a clear standing spot and refuses when enclosed', () => {
  const world = flatWorld(), horse = { x: 32.5, y: 6, z: 32.5, yaw: 0.7 };
  const exit = findDismount(world, horse, { yaw: 0, pitch: 0 });
  assert.ok(exit && !collides(world, exit) && Math.hypot(exit.x - horse.x, exit.z - horse.z) > 1);
  assert.equal(findDismount(world, horse, {}, () => true), null);
  horse.yaw = 0;
  for (let x = 28; x <= 37; x++) for (let z = 28; z <= 37; z++) for (let y = 6; y <= 9; y++) if (x !== 32 || Math.abs(z - 32) > 1) world.set(x, y, z, 3);
  assert.equal(mountCollides(world, horse), false);
  assert.equal(findDismount(world, horse, {}), null);
});

test('wild farm animals spawn deterministically near the anchor without changing terrain', () => {
  for (const [world, center] of [[new World(271828), { x: 32.5, z: 32.5 }], [new World(271828, { endless: true }), { x: -9000.5, z: 4000.5 }]]) {
    const before = world.endless ? null : createHash('sha256').update(world.blocks).digest('hex');
    const a = createAnimals(world, center), b = createAnimals(world, center);
    assert.equal(a.group.children.length, WILD_ANIMALS.length);
    assert.deepEqual(a.wild().map(w => [w.x, w.z]), b.wild().map(w => [w.x, w.z]));
    assert.ok(a.wild().some(w => w.rideable && Math.hypot(w.x - center.x, w.z - center.z) < 10), 'a horse waits near spawn');
    for (let frame = 0; frame < 100; frame++) a.update(0.1, frame / 10, null);
    for (const w of a.wild()) assert.ok(Math.abs(w.x - center.x) < 40 && Math.abs(w.z - center.z) < 40);
    assert.equal(world.edits.size, 0);
    if (before) assert.equal(createHash('sha256').update(world.blocks).digest('hex'), before);
    a.dispose(); b.dispose();
  }
});

test('feeding befriends up to the pet limit; pets rename, follow, stay, ride and dispose cleanly', () => {
  const world = flatWorld(), scene = new THREE.Scene();
  let animals = createAnimals(world, { x: 32.5, z: 32.5 });
  scene.add(animals.group);
  const wild = animals.wild();
  const horse = wild.find(w => w.rideable);
  assert.ok(animals.befriend({ x: horse.x, y: horse.y, z: horse.z }, 'Bad\u0001'.repeat(10)).error);
  const named = animals.befriend({ x: horse.x, y: horse.y, z: horse.z }, '  Clover  ').pet;
  assert.equal(named.name, 'Clover');
  assert.ok(animals.befriend({ x: horse.x + 500, y: 6, z: 0 }, 'Far').error);
  for (const w of wild.filter(w => !w.rideable)) animals.befriend({ x: w.x, y: w.y, z: w.z }, w.species);
  assert.equal(animals.snapshot().length, PET_LIMIT);
  assert.match(animals.befriend({ x: horse.x, y: horse.y, z: horse.z }, 'Seven').error, /at most/);
  const snapshot = animals.snapshot(); snapshot[0].name = 'Changed';
  assert.equal(animals.get(named.id).name, 'Clover');
  assert.equal(animals.rename(named.id, ' Star\tlight ').pet.name, 'Star light');
  assert.ok(animals.setMode(named.id, 'stay').pet);
  assert.ok(animals.setMode(named.id, 'gallop').error);
  // Riding moves only the horse; releasing it while riding is refused.
  const before = animals.get(named.id);
  assert.ok(animals.mount(named.id).horse);
  assert.ok(animals.release(named.id).error);
  for (let i = 0; i < 120; i++) animals.ride(1 / 60, { forward: 1, turn: 0 }, () => false);
  const after = animals.get(named.id);
  assert.ok(Math.hypot(after.x - before.x, after.z - before.z) > 2);
  assert.equal(mountCollides(world, after), false);
  animals.dismount();
  assert.equal(animals.ridingId(), null);
  const other = animals.snapshot().find(p => p.id !== named.id);
  assert.ok(animals.release(other.id).released);
  assert.equal(animals.snapshot().length, PET_LIMIT - 1);
  // A fresh manager at the same anchor restores pets without duplicating their wild selves.
  const pets = animals.snapshot();
  animals.dispose();
  assert.equal(scene.children.length, 0);
  animals = createAnimals(world, { x: 32.5, z: 32.5 }, { pets, ridingId: named.id });
  assert.equal(animals.ridingId(), named.id);
  assert.equal(animals.group.children.length, pets.length + 2, 'the released and the never-fed animal are wild');
  animals.dispose();
});

test('animals step over half blocks and recover when a build encloses them', () => {
  const world = flatWorld();
  const animals = createAnimals(world, { x: 32.5, z: 32.5 });
  const target = animals.wild()[0];
  const id = animals.befriend({ x: target.x, y: target.y, z: target.z }, 'Puff').pet.id;
  for (let x = 20; x < 45; x++) world.set(x, 6, 36, SLAB);
  for (let frame = 0; frame < 200; frame++) animals.update(1 / 20, frame / 20, { x: 32.5, y: 6, z: 42.5 });
  const followed = animals.get(id);
  assert.ok(Math.hypot(followed.x - 32.5, followed.z - 42.5) < 4, 'followed over the slab row');
  for (let y = 6; y <= 8; y++) world.set(Math.floor(followed.x), y, Math.floor(followed.z), 3);
  animals.update(0.05, 20, { x: 32.5, y: 6, z: 42.5 });
  const moved = animals.get(id);
  assert.ok(animalClear(world, moved.x, moved.y, moved.z, ANIMAL_SPECIES.puffwool));
  assert.ok(Math.abs(animalSupport(world, moved.x, moved.z, ANIMAL_SPECIES.puffwool.radius) - moved.y) < 1e-9);
  animals.dispose();
});

test('the context button handles nothing nearby and prefers explicit targets over animals', async () => {
  const { contextAction } = await import('../src/context-action.js');
  assert.equal(contextAction({}), null);
  assert.equal(contextAction({ drivingId: null, ridingId: null, door: null, gate: undefined, horse: false, car: null, farmAnimal: null }), null);
  assert.equal(contextAction({ farmAnimal: { isPet: false, name: 'Puffwool' } }), 'Feed animal');
  assert.equal(contextAction({ farmAnimal: { isPet: true, name: 'Puff' } }), 'Visit Puff');
  assert.equal(contextAction({ horse: { name: 'Clover' }, car: {}, farmAnimal: { isPet: true, name: 'Clover' } }), 'Ride Clover');
  assert.equal(contextAction({ door: { open: true }, horse: { name: 'Clover' } }), 'Close door');
  assert.equal(contextAction({ ridingId: 'h', door: { open: false } }), 'Dismount');
  assert.equal(contextAction({ produce: 'Speckled Eggs', horse: { name: 'Clover' } }), 'Collect Speckled Eggs');
  assert.equal(contextAction({ trough: true, crop: true }), 'Feed at trough');
  assert.equal(contextAction({ car: { boat: true }, farmAnimal: { isPet: false } }), 'Row boat');
});

test('befriended farm animals share produce during play and troughs speed it up', async () => {
  const { PRODUCE } = await import('../src/animal-state.js');
  const { FEEDING_TROUGH } = await import('../src/blocks.js');
  const world = flatWorld(), animals = createAnimals(world, { x: 32.5, z: 32.5 });
  const hen = animals.wild().find(w => w.key === 'clucklet');
  const id = animals.befriend(hen, 'Pip').pet.id;
  animals.setMode(id, 'stay');
  const near = animals.get(id);
  assert.ok(animals.collectProduce(near).error, 'nothing ready yet');
  world.set(Math.floor(near.x) + 2, 6, Math.floor(near.z), FEEDING_TROUGH);
  const fed = animals.feedAtTrough(Math.floor(near.x) + 2, 6, Math.floor(near.z));
  assert.deepEqual(fed.fed, ['Pip']);
  assert.equal(animals.get(id).produce, 30);
  for (let t = 0; t < 140; t++) animals.update(0.1, t / 10, null);
  assert.ok(!animals.readyProduce(animals.get(id)), "not ready after 44 seconds");
  for (let t = 140; t < 160; t++) animals.update(0.1, t / 10, null);
  assert.ok(animals.readyProduce(animals.get(id)));
  assert.deepEqual(animals.collectProduce(animals.get(id)), { kind: 'egg', amount: PRODUCE.egg.yield, name: 'Pip' });
  assert.equal(animals.get(id).produce, 0);
  assert.throws(() => restorePets([pet({ produce: 999 })]), /farm animal/);
  assert.equal(restorePets([pet({ produce: undefined })])[0].produce, 0);
  animals.dispose();
});

test('a staying animal near a trough stays inside its fenced pen with a closed gate', async () => {
  const { FENCE, GATE, FEEDING_TROUGH } = await import('../src/blocks.js');
  const world = flatWorld(), animals = createAnimals(world, { x: 32.5, z: 32.5 });
  const sheep = animals.wild().find(w => w.key === 'puffwool');
  const id = animals.befriend(sheep, 'Fluff').pet.id;
  const cx = Math.floor(sheep.x), cz = Math.floor(sheep.z);
  for (let d = -3; d <= 3; d++) for (const [x, z] of [[cx + d, cz - 3], [cx + d, cz + 3], [cx - 3, cz + d], [cx + 3, cz + d]]) world.set(x, 6, z, FENCE);
  world.set(cx + 3, 6, cz, GATE + 2);
  world.set(cx - 2, 6, cz - 2, FEEDING_TROUGH);
  animals.setMode(id, 'stay');
  for (let t = 0; t < 600; t++) {
    animals.update(0.1, t / 10, { x: cx + 20, y: 6, z: cz });
    const p = animals.get(id);
    assert.ok(Math.abs(p.x - cx - 0.5) < 3 && Math.abs(p.z - cz - 0.5) < 3, `inside the pen at ${p.x}, ${p.z}`);
    assert.ok(Math.abs(p.y - 6) < 1e-9, 'never stands on fences or the trough');
  }
  animals.dispose();
});
