import test from 'node:test';
import assert from 'node:assert/strict';
import { World, spawn, indexOf } from '../src/world.js';
import { BLOCKS, BLAST_CRATE, DOOR, SIGN, LADDER, CROP_SEEDS, CONVEYOR, orientBlock } from '../src/blocks.js';
import { planBlast, activateBlast, BLAST_RADIUS, BLAST_CELL_LIMIT } from '../src/blast.js';
import { EditHistory } from '../src/edit-history.js';
import { createVehicles } from '../src/vehicles.js';
import { parseLibraryBackup } from '../src/library-backup.js';

const away = { x: 60.5, y: 35, z: 60.5 };
const C = [20, 10, 20];
const key = cell => cell.join(',');
function emptyWorld() {
  const world = new World();
  world.blocks.fill(0);
  for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) world.blocks[indexOf(x, 0, z)] = 3;
  return world;
}
function stoneCube(world, [cx, cy, cz], r) {
  for (let x = cx - r; x <= cx + r; x++) for (let y = cy - r; y <= cy + r; y++) for (let z = cz - r; z <= cz + r; z++) world.set(x, y, z, 3);
}
function sphere(origin) {
  const cells = [];
  for (let x = -2; x <= 2; x++) for (let y = -2; y <= 2; y++) for (let z = -2; z <= 2; z++)
    if (x * x + y * y + z * z <= 4) cells.push(key([origin[0] + x, origin[1] + y, origin[2] + z]));
  return cells.sort();
}
const occupied = world => world.blocks.reduce((n, id) => n + Number(id !== 0), 0);

test('blast removes exactly the radius-2 sphere of 33 cells, including the crate, and nothing beyond', () => {
  const world = emptyWorld();
  stoneCube(world, C, 3);
  world.set(...C, BLAST_CRATE);
  assert.equal(BLAST_RADIUS, 2);
  const plan = planBlast(world, C);
  assert.equal(plan.direct, 33);
  assert.deepEqual(plan.cells.map(key).sort(), sphere(C));
  const before = occupied(world);
  const result = activateBlast(world, C);
  assert.equal(result.cells.length, 33);
  assert.equal(occupied(world), before - 33);
  for (const cell of [[23, 10, 20], [22, 11, 20], [21, 11, 22], [18, 9, 20]])
    assert.equal(world.get(...cell), 3, `outside cell ${cell} must remain`);
  for (const cell of [[22, 10, 20], [21, 11, 21], [20, 8, 20], [19, 9, 19]]) assert.equal(world.get(...cell), 0);
});

test('preview and cancel are pure: planning never edits, records history or triggers on mining/import', () => {
  const world = emptyWorld();
  stoneCube(world, C, 2);
  world.set(...C, BLAST_CRATE);
  const history = new EditHistory(world);
  const snapshot = Buffer.from(world.blocks).toString('base64');
  for (let i = 0; i < 3; i++) planBlast(world, C);
  assert.equal(Buffer.from(world.blocks).toString('base64'), snapshot);
  assert.equal(history.undoStack.length, 0);
  history.run(() => world.mine(...C));
  assert.equal(world.get(...C), 0, 'mining the crate removes only the crate');
  assert.equal(world.get(21, 10, 20), 3);
  history.undo(away);
  const restored = World.restore(world.serialize(spawn(world))).world;
  assert.equal(restored.get(...C), BLAST_CRATE, 'saved crates import inactive');
  for (const k of sphere(C)) assert.equal(restored.get(...k.split(',').map(Number)), world.get(...k.split(',').map(Number)));
  const backup = parseLibraryBackup({ format: 'blockhaven-library-backup', version: 1, activeId: 'a', worlds: [{ id: 'a', name: 'Blasts', snapshot: world.serialize(spawn(world)) }] });
  assert.equal(World.restore(backup[0].snapshot).world.get(...C), BLAST_CRATE);
  assert.ok(planBlast(world, [21, 10, 20]).error, 'only a crate can be previewed');
  assert.ok(planBlast(world, [20.5, 10, 20]).error);
});

test('neighbouring crates are removed inertly without chain reactions', () => {
  const world = emptyWorld();
  stoneCube(world, C, 4);
  world.set(...C, BLAST_CRATE);
  world.set(22, 10, 20, BLAST_CRATE);
  world.set(24, 10, 20, 3);
  activateBlast(world, C);
  assert.equal(world.get(22, 10, 20), 0);
  assert.equal(world.get(23, 10, 20), 3, 'second crate did not blast its own radius');
  assert.equal(world.get(24, 10, 20), 3);
});

test('foundation is protected and the crate near the floor never touches y=0', () => {
  const world = emptyWorld();
  for (let x = 17; x <= 23; x++) for (let z = 17; z <= 23; z++) for (let y = 1; y <= 3; y++) world.set(x, y, z, 3);
  world.set(20, 1, 20, BLAST_CRATE);
  const plan = planBlast(world, [20, 1, 20]);
  assert.ok(plan.cells.every(([, y]) => y > 0));
  activateBlast(world, [20, 1, 20]);
  for (let x = 18; x <= 22; x++) for (let z = 18; z <= 22; z++) assert.equal(world.get(x, 0, z), 3);
});

test('dependents leave atomically and one Undo restores doors, sign text, ladders, crops and machines', () => {
  const world = emptyWorld(), history = new EditHistory(world);
  for (const k of sphere(C)) world.set(...k.split(',').map(Number), 3);
  world.set(...C, BLAST_CRATE);
  world.set(19, 11, 20, orientBlock(CONVEYOR, 1));
  world.set(20, 12, 20, 2);
  assert.ok(world.placeObject(20, 13, 20, CROP_SEEDS.carrot, 0, away).cells);
  assert.ok(world.placeDoor(20, 11, 22, 0, away).cells, 'door outside the sphere stands on a blasted floor');
  assert.ok(world.placeObject(20, 11, 18, SIGN, 0, away).cells);
  world.setSignText(20, 11, 18, 'Workshop');
  const ladder = [0, 1, 2, 3].map(o => orientBlock(LADDER, o)).find(id => {
    const s = [[0, 1], [1, 0], [0, -1], [-1, 0]][BLOCKS[id].orientation]; return s[0] === -1 && s[1] === 0;
  });
  assert.ok(world.placeObject(23, 10, 20, LADDER, BLOCKS[ladder].orientation, away).cells);
  world.set(24, 10, 20, 3);
  const before = new Map([...sphere(C), '20,11,22', '20,12,22', '20,11,18', '23,10,20', '20,13,20'].map(k => [k, world.get(...k.split(',').map(Number))]));
  const plan = planBlast(world, C);
  const planned = new Set(plan.cells.map(key));
  assert.equal(plan.direct, 33);
  for (const cell of [[20, 11, 22], [20, 12, 22], [20, 11, 18], [23, 10, 20], [20, 13, 20], [19, 11, 20]]) assert.ok(planned.has(key(cell)), `dependent ${cell}`);
  assert.equal(plan.cells.length, 33 + 5);
  const result = history.run(() => activateBlast(world, C));
  assert.equal(result.cells.length, plan.cells.length);
  assert.equal(history.undoStack.length, 1);
  for (const k of before.keys()) assert.equal(world.get(...k.split(',').map(Number)), 0, k);
  assert.equal(world.getSignText(20, 11, 18), '');
  assert.equal(world.get(24, 10, 20), 3);
  assert.equal(history.undo(away).cells.length, plan.cells.length);
  for (const [k, id] of before) assert.equal(world.get(...k.split(',').map(Number)), id, k);
  assert.equal(world.get(20, 11, 22), DOOR);
  assert.equal(world.getSignText(20, 11, 18), 'Workshop');
  assert.ok(history.redo(away).cells);
  assert.equal(world.get(...C), 0);
});

test('the 256-cell limit refuses the whole blast and history rolls back to no change', () => {
  const world = emptyWorld(), history = new EditHistory(world);
  stoneCube(world, C, 2);
  world.set(...C, BLAST_CRATE);
  const crowded = Object.create(world);
  let n = 0;
  crowded.removalCells = (x, y, z) => [[x, y, z], ...Array.from({ length: 12 }, () => [1 + (n % 60), 30, 1 + Math.floor(n++ / 60)])];
  const plan = planBlast(crowded, C);
  assert.match(plan.error, /256 changed cells/);
  assert.equal(BLAST_CELL_LIMIT, 256);
  const snapshot = Buffer.from(world.blocks).toString('base64');
  assert.ok(history.run(() => activateBlast(crowded, C)).error);
  assert.equal(Buffer.from(world.blocks).toString('base64'), snapshot);
  assert.equal(history.undoStack.length, 0);
});

test('Undo refuses to trap the player or a parked vehicle and leaves the blasted area unchanged', () => {
  const world = emptyWorld(), history = new EditHistory(world);
  for (const k of sphere(C)) world.set(...k.split(',').map(Number), 3);
  world.set(...C, BLAST_CRATE);
  history.run(() => activateBlast(world, C));
  const inside = { x: 20.5, y: 9, z: 20.5 };
  assert.match(history.undo(inside).error, /Step away/);
  assert.equal(world.get(20, 9, 20), 0);
  assert.equal(history.undoStack.length, 1);
  const scene = { add() {}, remove() {} };
  const vehicles = createVehicles(scene, world);
  for (let x = 14; x <= 26; x++) for (let z = 14; z <= 26; z++) if (!world.get(x, 7, z)) world.blocks[indexOf(x, 7, z)] = 3;
  assert.ok(vehicles.spawn(20.5, 8.01, 20.5, 0, 'car-1', away).car);
  history.blocksCell = (...args) => vehicles.blocksCell(...args);
  assert.match(history.undo(away).error, /Move the vehicle/);
  assert.equal(world.get(20, 9, 20), 0);
  vehicles.remove('car-1');
  assert.ok(history.undo(away).cells);
  assert.equal(world.get(...C), BLAST_CRATE);
});

test('Undo cannot push machines past the 256 world limit after the blast', () => {
  const world = new World(9, { endless: true }), history = new EditHistory(world);
  for (let i = 0; i < 256; i++) world.set(100 + (i % 16), 30, 100 + Math.floor(i / 16), CONVEYOR);
  world.set(100, 31, 120, 3);
  world.set(100, 30, 120, BLAST_CRATE);
  for (const [x, z] of [[99, 120], [101, 120], [100, 119], [100, 121]]) world.set(x, 30, z, 0);
  world.set(101, 30, 120, CONVEYOR);
  world.set(100, 30, 100, 0);
  history.run(() => activateBlast(world, [100, 30, 120]));
  world.set(100, 30, 100, CONVEYOR);
  assert.match(history.undo(away).error, /256-machine/);
  assert.equal(world.get(101, 30, 120), 0);
});
