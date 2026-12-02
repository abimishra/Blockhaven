import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { World, spawn, collides } from '../src/world.js';
import { terrainColumn, generateChunk, LATEST_TERRAIN, WATER_LEVEL } from '../src/terrain.js';
import { SHALLOW_WATER, BLOCKS, isWater } from '../src/blocks.js';
import { createVehicles, moveVehicle, boatFloats, findBoatExit, dryFooting } from '../src/vehicles.js';
import { restoreVehicles, VEHICLE_COLORS } from '../src/vehicle-state.js';
import { inWater, swimVelocity, SWIM } from '../src/swimming.js';
import { horseInDeepWater } from '../src/riding.js';
import { animalSupport } from '../src/animals.js';

function pond() {
  const world = new World();
  world.blocks.fill(0);
  for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) {
    const wet = x >= 20 && x < 44 && z >= 20 && z < 44;
    for (let y = 1; y <= (wet ? 5 : 9); y++) world.set(x, y, z, wet ? 4 : 1);
    if (wet) for (let y = 6; y <= 8; y++) world.set(x, y, z, SHALLOW_WATER);
  }
  return world;
}

test('revision 4 adds still rivers and lakes beyond the spawn clearing; older revisions never change', () => {
  for (const seed of [271828, 12345]) {
    let water = 0;
    for (let x = -300; x < 300; x += 3) for (let z = -300; z < 300; z += 3) {
      const column = terrainColumn(seed, x, z, LATEST_TERRAIN);
      if (Math.hypot(x - 32, z - 32) < 30) assert.equal(column.water, undefined, 'spawn stays dry');
      if (!column.water) continue;
      water++;
      assert.equal(column.water, WATER_LEVEL);
      assert.ok(column.height >= 5 && column.height < WATER_LEVEL);
      for (const revision of [1, 2, 3]) assert.equal(terrainColumn(seed, x, z, revision).water, undefined);
    }
    assert.ok(water > 1000, `${seed} has rivers or lakes`);
  }
  const world = new World(271828, { endless: true, terrain: LATEST_TERRAIN });
  let cell = null;
  for (let x = 40; !cell && x < 400; x++) if (terrainColumn(world.seed, x, 0, 4).water) cell = [x, 0];
  const { height } = terrainColumn(world.seed, cell[0], cell[1], 4);
  for (let y = height + 1; y <= WATER_LEVEL; y++) assert.equal(world.get(cell[0], y, cell[1]), SHALLOW_WATER);
  assert.equal(world.get(cell[0], WATER_LEVEL + 1, cell[1]), 0);
  assert.equal(collides(world, spawn(world)), false);
  const restored = World.restore(world.serialize(spawn(world))).world;
  assert.equal(restored.terrain, 4);
  const old = World.restore(new World(271828, { endless: true, terrain: 3 }).serialize(spawn(world))).world;
  assert.equal(old.terrain, 3, 'old worlds never upgrade');
  assert.notEqual(old.get(cell[0], WATER_LEVEL, cell[1]), SHALLOW_WATER);
  assert.equal(generateChunk(271828, 2, 0, 3).length, generateChunk(271828, 2, 0, 4).length);
});

test('swimming floats up while held, sinks gently and cushions falls; water is never solid', () => {
  const world = pond();
  assert.ok(isWater(SHALLOW_WATER) && BLOCKS[SHALLOW_WATER].solid === false);
  const swimmer = { x: 30.5, y: 6, z: 30.5 };
  assert.equal(inWater(world, swimmer), true);
  assert.equal(collides(world, swimmer), false);
  assert.equal(inWater(world, { x: 10.5, y: 10, z: 10.5 }), false);
  let v = 0;
  for (let i = 0; i < 60; i++) v = swimVelocity(v, true, 1 / 60);
  assert.ok(Math.abs(v - SWIM.rise) < 1e-9);
  for (let i = 0; i < 120; i++) v = swimVelocity(v, false, 1 / 60);
  assert.ok(Math.abs(v + SWIM.sink) < 1e-9, 'sinks slowly, never faster');
  v = swimVelocity(-18, false, 1 / 2);
  assert.ok(v > -5, 'a dive is cushioned quickly');
});

test('rowboats launch only on water, row and turn there, stop at land and share the fleet limit', () => {
  const world = pond(), cars = createVehicles(new THREE.Scene(), world);
  assert.match(cars.spawn(10.5, 10.01, 10.5, 0, 'land', null, 'rowboat').error, /water/);
  const boat = cars.spawn(32.5, 9.01, 32.5, 0, 'boat', null, 'rowboat').car;
  assert.equal(boat.y, 9);
  assert.ok(boatFloats(world, boat));
  for (let i = 0; i < 30; i++) moveVehicle(world, boat, { forward: 0, turn: 1 }, 1 / 60);
  assert.ok(boat.yaw < -0.5, 'oars turn the boat in place');
  for (let i = 0; i < 30; i++) moveVehicle(world, boat, { forward: 0, turn: -1 }, 1 / 60);
  for (let i = 0; i < 600; i++) moveVehicle(world, boat, { forward: 1, turn: 0 }, 1 / 60);
  assert.ok(boat.z < 23 && boat.z > 20, `stopped at the shore (${boat.z})`);
  assert.equal(boat.y, 9);
  assert.ok(boatFloats(world, boat));
  for (let i = 0; i < 3; i++) assert.ok(cars.spawn(5.5 + i * 6, 10.01, 5.5, 0, `car${i}`, null, 'rover').car);
  assert.match(cars.spawn(36.5, 9.01, 36.5, 0, 'extra', null, 'rowboat').error, /four/);
  assert.deepEqual(restoreVehicles(cars.snapshot()).map(car => car.type), ['rowboat', 'rover', 'rover', 'rover']);
  // A boat left on dry land settles down and cannot be rowed there.
  const stranded = { id: 's', type: 'rowboat', x: 10.5, y: 14, z: 10.5, yaw: 0, color: VEHICLE_COLORS[0], speed: 0, velocity: 0 };
  for (let i = 0; i < 120; i++) moveVehicle(world, stranded, { forward: 1, turn: 0 }, 1 / 60);
  assert.ok(Math.abs(stranded.y - 10) < 0.05 && Math.abs(stranded.z - 10.5) < 1e-9);
  const dropped = { ...stranded, x: 32.5, y: 12, z: 32.5 };
  for (let i = 0; i < 120; i++) moveVehicle(world, dropped, { forward: 0, turn: 0 }, 1 / 60);
  assert.equal(dropped.y, 9, 'a boat dropped over water floats at the surface');
  cars.dispose();
});

test('horses and farm animals keep to dry land and shallow puddles', () => {
  const world = pond();
  assert.equal(horseInDeepWater(world, { x: 10.5, y: 10, z: 10.5 }), false);
  assert.equal(horseInDeepWater(world, { x: 30.5, y: 9, z: 30.5 }), true, 'stepping off the bank over deep water');
  assert.equal(horseInDeepWater(world, { x: 30.5, y: 6, z: 30.5 }), true, 'wading chest-deep');
  world.set(5, 10, 5, SHALLOW_WATER);
  assert.equal(horseInDeepWater(world, { x: 5.5, y: 10, z: 5.5 }), false, 'puddles are fine');
  assert.equal(animalSupport(world, 30.5, 30.5, 0.3), null);
  assert.equal(animalSupport(world, 10.5, 10.5, 0.3), 10);
});

test('leaving a boat prefers a dry bank within reach and only splashes into water when none is near', () => {
  const world = new World();
  world.blocks.fill(0);
  for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) {
    const pool = x >= 36 && x <= 46 && z >= 36 && z <= 46;
    for (let y = 1; y <= 26; y++) world.set(x, y, z, pool && y >= 25 ? SHALLOW_WATER : 3);
  }
  const player = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0 };
  const boat = { id: 'b', type: 'rowboat', x: 37.5, y: 27, z: 43.5, yaw: 0, color: VEHICLE_COLORS[0] };
  assert.ok(boatFloats(world, boat));
  const ashore = findBoatExit(world, boat, player);
  assert.equal(ashore.dry, true);
  assert.ok(ashore.exit.x < 36 && dryFooting(world, ashore.exit) && !collides(world, ashore.exit));
  assert.equal(dryFooting(world, { x: 37.5, y: 27, z: 41.5 }), false, 'standing over the pool is not dry land');
  const middle = findBoatExit(world, { ...boat, x: 41.5, z: 41.5 }, player);
  assert.equal(middle.dry, false);
  assert.ok(inWater(world, { ...middle.exit, y: 25 }), 'the only exit is into the water');
});
