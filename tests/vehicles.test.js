import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { World } from '../src/world.js';
import { createVehicles, moveVehicle, vehicleCollides, findVehicleExit, vehicleBounds } from '../src/vehicles.js';
import { restoreVehicles, VEHICLE_COLORS, VEHICLE_TYPES } from '../src/vehicle-state.js';
import { SLAB } from '../src/blocks.js';
import { EditHistory } from '../src/edit-history.js';

function flatWorld() {
  const world = new World();
  world.blocks.fill(0);
  for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) world.set(x, 5, z, 3);
  return world;
}
const vehicle = () => ({ id: 'rover-1', x: 32.5, y: 6.01, z: 32.5, yaw: 0, color: VEHICLE_COLORS[0], speed: 0, velocity: 0 });

test('rovers accelerate, steer, reverse and brake with similar travel across frame rates', () => {
  const world = flatWorld(), distances = [];
  for (const fps of [30, 60, 120]) {
    const car = vehicle();
    for (let i = 0; i < fps * 2; i++) moveVehicle(world, car, { forward: 1, turn: 0 }, 1 / fps);
    assert.ok(car.z < 24 && Math.abs(car.x - 32.5) < 1e-8);
    distances.push(car.z);
    for (let i = 0; i < fps; i++) moveVehicle(world, car, { forward: 1, turn: 0, brake: true }, 1 / fps);
    assert.equal(car.speed, 0);
    const stopped = car.z;
    for (let i = 0; i < fps; i++) moveVehicle(world, car, { forward: -1, turn: 0 }, 1 / fps);
    assert.ok(car.z > stopped);
    for (let i = 0; i < fps; i++) moveVehicle(world, car, { forward: 1, turn: 1 }, 1 / fps);
    assert.ok(Math.abs(car.yaw) > 0.1);
    assert.equal(vehicleCollides(world, car), false);
  }
  assert.ok(Math.max(...distances) - Math.min(...distances) < 0.25);
  const turning = vehicle();
  for (let i = 0; i < 120; i++) moveVehicle(world, turning, { forward: 1, turn: 1 }, 1 / 120);
  assert.ok(turning.yaw < -0.1 && turning.x > 32.5, 'right steering turns toward positive X when facing north');
});

test('rovers cannot drive through walls and exits require clear room outside the chassis', () => {
  const world = flatWorld(), car = vehicle();
  for (let x = 25; x <= 40; x++) for (let y = 6; y <= 10; y++) world.set(x, y, 25, 3);
  for (let i = 0; i < 360; i++) moveVehicle(world, car, { forward: 1, turn: 0 }, 1 / 120);
  assert.ok(car.z >= 27);
  assert.equal(vehicleCollides(world, car), false);
  const player = { ...car, yaw: 0, pitch: 0 };
  const exit = findVehicleExit(world, car, player);
  assert.ok(exit && Math.hypot(exit.x - car.x, exit.z - car.z) >= 2.3);
  for (let x = 28; x <= 37; x++) for (let z = 22; z <= 32; z++) for (let y = 6; y <= 10; y++) world.set(x, y, z, 3);
  assert.equal(findVehicleExit(world, car, player), null);
});

test('vehicle snapshots are defensive, validated and bounded, and parked models are disposed', () => {
  const world = flatWorld(), scene = new THREE.Scene(), cars = createVehicles(scene, world);
  assert.ok(cars.spawn(32.5, 6.01, 32.5, 0, 'one').car);
  assert.ok(cars.spawn(32.5, 6.01, 32.5, 0, 'overlap').error);
  cars.update(1 / 120, null, { forward: 0, turn: 0 });
  const snapshot = cars.snapshot();
  snapshot[0].x = 10;
  assert.equal(cars.get('one').x, 32.5);
  assert.ok(cars.remove('one').removed);
  assert.equal(cars.snapshot().length, 0);
  for (const bad of [null, [{}], [{ ...vehicle(), y: -1 }], [{ ...vehicle(), color: 'invalid' }], [vehicle(), vehicle()]]) assert.throws(() => restoreVehicles(bad, world), /invalid/);
  const geometry = scene.children[0];
  assert.equal(geometry.children.length, 0);
  cars.dispose();
  assert.equal(scene.children.length, 0);
});

test('rovers block other rovers, walking players and builds', () => {
  const world = flatWorld(), scene = new THREE.Scene(), cars = createVehicles(scene, world);
  assert.ok(cars.spawn(32.5, 6.01, 32.5, 0, 'driver').car);
  assert.ok(cars.spawn(32.5, 6.01, 28.5, 0, 'parked').car);
  for (let i = 0; i < 360; i++) cars.update(1 / 120, 'driver', { forward: 1, turn: 0 });
  const driver = cars.get('driver'), parked = cars.get('parked');
  assert.ok(driver.z - parked.z >= 2.1);
  assert.equal(cars.playerCollides({ x: parked.x, y: parked.y, z: parked.z }), true);
  assert.equal(cars.playerCollides({ x: parked.x + 3, y: parked.y, z: parked.z }), false);
  assert.equal(cars.blocksCell(32, 6, 28, 3), true);
  assert.equal(cars.blocksCell(32, 5, 28, 3), false);
  cars.dispose();
});

test('world saves include parked vehicles and driver identity, while old saves default safely', () => {
  const world = flatWorld(), car = vehicle(), player = { x: 20, y: 6, z: 20, yaw: 0, pitch: 0 };
  world.playState.vehicles = [car]; world.playState.drivingId = car.id;
  const data = world.serialize(player);
  const restored = World.restore(data);
  assert.deepEqual(restored.world.playState.vehicles, restoreVehicles([car]));
  assert.equal(restored.world.playState.drivingId, car.id);
  const legacy = JSON.parse(data);
  delete legacy.play.vehicles; delete legacy.play.drivingId;
  assert.deepEqual(World.restore(JSON.stringify(legacy)).world.playState.vehicles, []);
  legacy.play.drivingId = 'missing';
  assert.throws(() => World.restore(JSON.stringify(legacy)), /driver/);
});

test('a fifth rover is rejected without changing the saved four', () => {
  const world = flatWorld(), cars = createVehicles(new THREE.Scene(), world);
  for (let i = 0; i < 4; i++) assert.ok(cars.spawn(20 + i * 8, 6.01, 30, 0, `car-${i}`).car);
  const before = cars.snapshot();
  assert.match(cars.spawn(50, 6.01, 40, 0, 'fifth').error, /four/);
  assert.deepEqual(cars.snapshot(), before);
  cars.dispose();
});
test('buggy and truck have exact distinct footprints, speeds and saved types; old rovers default safely', () => {
  const world = flatWorld(), cars = createVehicles(new THREE.Scene(), world);
  for (const [index, type] of Object.keys(VEHICLE_TYPES).entries()) {
    const spec = VEHICLE_TYPES[type];
    const car = { ...vehicle(), type, x: 20 + index * 10, z: 55 };
    assert.deepEqual(vehicleBounds(car), { x: spec.halfWidth, z: spec.halfLength, height: spec.height });
    for (let i = 0; i < 180; i++) moveVehicle(world, car, { forward: 1, turn: 0 }, 1 / 60);
    assert.equal(car.speed, spec.speed);
    assert.ok(cars.spawn(20 + index * 10, 6.01, 40, 0, type, undefined, type).car);
  }
  world.playState.vehicles = cars.snapshot();
  assert.deepEqual(World.restore(world.serialize({ x: 10, y: 6, z: 10, yaw: 0, pitch: 0 })).world.playState.vehicles.map(c => c.type), ['rover', 'buggy', 'truck']);
  assert.equal(restoreVehicles([vehicle()])[0].type, 'rover');
  assert.throws(() => restoreVehicles([{ ...vehicle(), type: 'hovercraft' }]), /invalid/);
  cars.dispose();
});
test('vehicles climb half-block road curbs but never full walls, and truck footprint blocks builds and undo', () => {
  const world = flatWorld();
  for (let x = 10; x < 54; x++) world.set(x, 6, 30, SLAB);
  for (const type of Object.keys(VEHICLE_TYPES)) {
    const car = { ...vehicle(), type, z: 34 };
    for (let i = 0; i < 130; i++) moveVehicle(world, car, { forward: 1, turn: 0 }, 1 / 60);
    assert.ok(car.z < 30 && car.y >= 5.99, type);
    assert.equal(vehicleCollides(world, car), false);
  }
  const scene = new THREE.Scene(), cars = createVehicles(scene, world);
  const truck = cars.spawn(40, 6.01, 40, 0, 'truck', undefined, 'truck').car;
  assert.ok(truck);
  assert.equal(cars.blocksCell(40, 8, 40, 3), true);
  assert.equal(cars.playerCollides({ x: 40, y: 8, z: 40 }), true);
  const history = new EditHistory(world, 100, (...args) => cars.blocksCell(...args));
  world.set(40, 8, 40, 3);
  history.run(() => world.mine(40, 8, 40));
  assert.match(history.undo({ x: 10, y: 30, z: 10 }).error, /vehicle/);
  assert.equal(world.get(40, 8, 40), 0);
  const exit = findVehicleExit(world, truck, { yaw: 0, pitch: 0 }, cars.playerCollides);
  assert.ok(exit && !cars.playerCollides(exit));
  cars.dispose();
});
