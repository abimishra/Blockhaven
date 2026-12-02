import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { World } from '../src/world.js';
import { GENERATOR, EXTRACTOR, CONVEYOR, CONVEYOR_CORNER, CONVEYOR_SPLITTER, PROCESSOR, STORAGE_BIN, FACTORY_RESOURCES, orientBlock } from '../src/blocks.js';
import { createFactories } from '../src/factories.js';
import { restoreFactories } from '../src/factory-state.js';

function setup(powered = true, reverse = false) {
  const world = new World();
  world.blocks.fill(0);
  for (let x = 28; x <= 36; x++) for (let z = 30; z <= 39; z++) world.set(x, 5, z, 3);
  const cells = [[32, 6, 36, EXTRACTOR], [32, 6, 35, CONVEYOR], [32, 6, 34, PROCESSOR], [32, 6, 33, CONVEYOR], [32, 6, 32, STORAGE_BIN]];
  if (powered) cells.push([30, 6, 34, GENERATOR]);
  for (const cell of reverse ? cells.reverse() : cells) world.set(...cell);
  const scene = new THREE.Scene(), factories = createFactories(scene, world);
  return { world, scene, factories };
}
function advance(factories, seconds) {
  for (let i = 0; i < seconds * 10; i++) factories.update(0.1);
}

test('powered extractors, conveyors and processors produce collectible resources without map-order shortcuts', () => {
  const first = setup(), reversed = setup(true, true);
  for (const { factories } of [first, reversed]) {
    advance(factories, 2);
    assert.deepEqual(factories.inspect(32, 6, 32).stock, []);
    advance(factories, 18);
    const stored = factories.inspect(32, 6, 32);
    assert.ok(stored.stock[0][1] > 0);
    assert.equal(stored.stock[0][0], FACTORY_RESOURCES.iron);
    const collected = factories.collect(32, 6, 32);
    assert.equal(collected.collected, stored.stock[0][1]);
    assert.deepEqual(factories.collection(), [[FACTORY_RESOURCES.iron, collected.collected]]);
    assert.deepEqual(factories.inspect(32, 6, 32).stock, []);
  }
  assert.deepEqual(first.factories.collection(), reversed.factories.collection());
  first.factories.dispose(); reversed.factories.dispose();
});

test('missing power pauses production and blocked outputs retain cargo instead of losing or duplicating it', () => {
  const { world, factories } = setup(false);
  advance(factories, 12);
  assert.equal(factories.inspect(32, 6, 36).powered, false);
  assert.equal(factories.inspect(32, 6, 36).cargo, null);
  world.set(30, 6, 34, GENERATOR); factories.refresh();
  world.set(32, 6, 35, 0); factories.refresh();
  advance(factories, 12);
  const extractor = factories.inspect(32, 6, 36);
  assert.equal(extractor.cargo.id, FACTORY_RESOURCES.ironOre);
  assert.match(extractor.status, /blocked/i);
  world.set(30, 6, 34, 0); factories.refresh();
  const paused = factories.snapshot();
  advance(factories, 10);
  assert.deepEqual(factories.snapshot(), paused);
  factories.dispose();
});

test('factory progress and storage survive saves, recipes switch, and removed machines lose stale state', () => {
  const { world, factories } = setup();
  assert.ok(factories.setResource(32, 6, 36, FACTORY_RESOURCES.roughCrystal).changed);
  advance(factories, 5);
  world.playState.factories = factories.snapshot();
  const restored = World.restore(world.serialize({ x: 20, y: 7, z: 20, yaw: 0, pitch: 0 }));
  const next = createFactories(new THREE.Scene(), restored.world, restored.world.playState.factories);
  assert.deepEqual(next.snapshot(), factories.snapshot());
  advance(next, 15);
  assert.equal(next.inspect(32, 6, 32).stock[0][0], FACTORY_RESOURCES.amethyst);
  restored.world.set(32, 6, 34, 0); next.refresh();
  assert.equal(next.inspect(32, 6, 34), null);
  assert.ok(!next.snapshot().machines.some(machine => machine.z === 34 && machine.x === 32));
  assert.ok(next.setResource(32, 6, 36, FACTORY_RESOURCES.iron).error);
  factories.dispose(); next.dispose();
});

test('full bins apply backpressure and malformed or orphan factory saves are rejected', () => {
  const { world, factories } = setup();
  const snapshot = factories.snapshot(), bin = snapshot.machines.find(machine => machine.z === 32);
  bin.stock = [[FACTORY_RESOURCES.iron, 64]];
  const full = createFactories(new THREE.Scene(), world, snapshot);
  advance(full, 20);
  assert.deepEqual(full.inspect(32, 6, 32).stock, [[FACTORY_RESOURCES.iron, 64]]);
  assert.match(full.inspect(32, 6, 33).status, /blocked/i);
  const maximum = structuredClone(snapshot);
  maximum.collected = [[FACTORY_RESOURCES.iron, 999_999]];
  const fullCollection = createFactories(new THREE.Scene(), world, maximum);
  assert.ok(fullCollection.collect(32, 6, 32).error);
  assert.deepEqual(fullCollection.inspect(32, 6, 32).stock, [[FACTORY_RESOURCES.iron, 64]]);
  fullCollection.dispose();
  const bad = structuredClone(snapshot);
  bad.machines.find(machine => machine.z === 32).stock[0][1] = 65;
  assert.throws(() => restoreFactories(bad, world), /inventory/i);
  const duplicate = structuredClone(snapshot); duplicate.machines.push({ ...duplicate.machines[0] });
  assert.throws(() => restoreFactories(duplicate, world), /duplicate/);
  world.set(32, 6, 32, 0);
  assert.throws(() => restoreFactories(snapshot, world), /without a machine/);
  factories.dispose(); full.dispose();
});

test('stone processing makes bricks and a world rejects a 257th functional machine', () => {
  const { factories } = setup();
  factories.setResource(32, 6, 36, FACTORY_RESOURCES.stone);
  advance(factories, 15);
  assert.equal(factories.inspect(32, 6, 32).stock[0][0], FACTORY_RESOURCES.brick);
  factories.dispose();
  const world = new World();
  world.blocks.fill(0);
  for (let x = 16; x < 32; x++) for (let z = 16; z < 32; z++) world.set(x, 10, z, EXTRACTOR);
  const bounded = createFactories(new THREE.Scene(), world);
  assert.equal(bounded.snapshot().machines.length, 256);
  assert.equal(bounded.canAdd(), false);
  world.set(50, 10, 50, EXTRACTOR);
  assert.throws(() => restoreFactories({ machines: [], collected: [] }, world), /256/);
  bounded.dispose();
});

function routedSetup() {
  const world = new World(); world.blocks.fill(0);
  for (const c of [[30, 6, 35, GENERATOR], [33, 6, 35, orientBlock(EXTRACTOR, 1)], [32, 6, 35, CONVEYOR_CORNER],
    [32, 6, 34, CONVEYOR_SPLITTER], [32, 6, 33, STORAGE_BIN], [33, 6, 34, STORAGE_BIN]]) world.set(...c);
  return { world, factories: createFactories(new THREE.Scene(), world) };
}
test('perpendicular corner and splitter routes move one cell per tick, split fairly, and save route state', () => {
  const { world, factories } = routedSetup();
  const saved = factories.snapshot();
  const source = saved.machines.find(c => c.x === 33 && c.z === 35);
  source.cargo = { id: FACTORY_RESOURCES.ironOre, age: 1 }; source.ready = true;
  const routed = createFactories(new THREE.Scene(), world, saved);
  advance(routed, 0.2);
  assert.equal(routed.inspect(32, 6, 35).cargo.id, FACTORY_RESOURCES.ironOre);
  assert.equal(routed.inspect(32, 6, 34).cargo, null, 'no multi-cell transfer shortcut');
  advance(routed, 0.8);
  assert.ok(routed.inspect(32, 6, 34).cargo);
  assert.deepEqual(routed.inspect(32, 6, 33).stock, []);
  advance(routed, 60);
  const a = routed.inspect(32, 6, 33).stock[0][1], b = routed.inspect(33, 6, 34).stock[0][1];
  assert.ok(a > 5 && b > 5); assert.ok(Math.abs(a - b) <= 1);
  world.playState.factories = routed.snapshot();
  const restored = World.restore(world.serialize({ x: 20, y: 7, z: 20, yaw: 0, pitch: 0 })).world;
  const reloaded = createFactories(new THREE.Scene(), restored, restored.playState.factories);
  assert.deepEqual(reloaded.snapshot(), routed.snapshot());
  advance(reloaded, 30); advance(routed, 30);
  assert.deepEqual(reloaded.snapshot(), routed.snapshot(), 'routing order is deterministic after reload');
  factories.dispose(); routed.dispose(); reloaded.dispose();
});
test('splitters skip full outputs, retain cargo when both blocked, and reject wrong-side corner input', () => {
  const { world, factories } = routedSetup(), data = factories.snapshot();
  const front = data.machines.find(c => c.z === 33); front.stock = [[FACTORY_RESOURCES.ironOre, 64]];
  const right = data.machines.find(c => c.x === 33 && c.z === 34); right.stock = [[FACTORY_RESOURCES.ironOre, 63]];
  const splitter = data.machines.find(c => c.x === 32 && c.z === 34);
  splitter.cargo = { id: FACTORY_RESOURCES.ironOre, age: 1 }; splitter.ready = true;
  const next = createFactories(new THREE.Scene(), world, data); advance(next, 0.2);
  assert.equal(next.inspect(33, 6, 34).stock[0][1], 64);
  assert.equal(next.inspect(32, 6, 34).cargo, null);
  advance(next, 10);
  assert.match(next.inspect(32, 6, 34).status, /blocked/);
  assert.ok(next.inspect(32, 6, 34).cargo);
  world.set(33, 6, 35, 0); world.set(32, 6, 36, EXTRACTOR);
  next.refresh(); advance(next, 10);
  assert.match(next.inspect(32, 6, 36).status, /blocked/);
  assert.ok(next.inspect(32, 6, 36).cargo);
  const bad = next.snapshot(); bad.machines[0].turn = 2;
  assert.throws(() => restoreFactories(bad, world), /splitter route/);
  next.dispose(); factories.dispose();
});
test('new clay/pottery and copper/sheet recipes produce saved collectible building resources', () => {
  for (const [raw, output] of [[FACTORY_RESOURCES.clay, FACTORY_RESOURCES.pottery], [FACTORY_RESOURCES.copperOre, FACTORY_RESOURCES.copperPlate]]) {
    const { factories } = setup();
    factories.setResource(32, 6, 36, raw); advance(factories, 18);
    assert.equal(factories.inspect(32, 6, 32).stock[0][0], output);
    factories.collect(32, 6, 32); assert.equal(factories.collection()[0][0], output);
    const old = factories.snapshot(); old.machines.forEach(c => delete c.turn);
    assert.ok(restoreFactories(old).machines.every(c => c.turn === 0));
    factories.dispose();
  }
});
