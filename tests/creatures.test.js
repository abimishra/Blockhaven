import test from 'node:test';
import assert from 'node:assert/strict';
import { createCreatures } from '../src/creatures.js';
import { World, SIZE, HEIGHT, indexOf, spawn } from '../src/world.js';

function flatWorld() {
  const world = new World(12345);
  world.blocks.fill(0);
  world.edits.clear();
  for (let x = 0; x < SIZE; x++) for (let z = 0; z < SIZE; z++) {
    for (let y = 0; y <= 5; y++) world.blocks[indexOf(x, y, z)] = y === 5 ? 4 : 2;
  }
  return world;
}

test('endless wildlife uses remote signed anchors, stays nearby and remains reproducible', () => {
  for (const center of [{ x: -10000.5, z: -8000.5 }, { x: 12000.5, z: 9000.5 }]) {
    const world = new World(271828, { endless: true });
    const a = createCreatures(world, center), b = createCreatures(world, center);
    try {
      assert.equal(a.group.children.length, 16);
      assert.equal(new Set(a.group.children.map(c => c.name)).size, 8);
      assert.deepEqual(a.group.children.map(c => c.position.toArray()), b.group.children.map(c => c.position.toArray()));
      for (let frame = 0; frame < 60; frame++) a.update(0.1, frame / 10, null);
      for (const creature of a.group.children) {
        assert.ok(Math.abs(creature.position.x - center.x) < 40);
        assert.ok(Math.abs(creature.position.z - center.z) < 40);
      }
    } finally { a.dispose(); b.dispose(); }
  }
});

test('seeded spawning fits terrain, avoids natural trees, and uses a small mesh budget', () => {
  const world = new World(271828);
  const a = createCreatures(world), b = createCreatures(world);
  assert.equal(a.group.children.length, 16);
  assert.deepEqual(a.group.children.map(c => c.position.toArray()), b.group.children.map(c => c.position.toArray()));
  assert.equal(new Set(a.group.children.map(c => c.name)).size, 8);
  let meshes = 0;
  a.group.traverse(object => { if (object.isMesh) meshes++; });
  assert.ok(meshes <= 120);
  for (const root of a.group.children) {
    assert.ok(root.position.x >= 1 && root.position.x <= SIZE - 1);
    for (let x = Math.floor(root.position.x - 1); x <= Math.floor(root.position.x + 1); x++)
      for (let z = Math.floor(root.position.z - 1); z <= Math.floor(root.position.z + 1); z++)
        for (let y = Math.floor(root.position.y + 0.02); y <= Math.floor(root.position.y + 2.05); y++)
          assert.equal(world.get(x, y, z), 0);
  }
  a.dispose();
  b.dispose();
});

test('a couple of different friendly creatures welcome players near center spawn', () => {
  for (const seed of [271828, 12345, 0, 4294967295]) {
    const world = new World(seed);
    const manager = createCreatures(world);
    const player = spawn(world);
    const nearby = manager.group.children.filter(root => {
      const distance = Math.hypot(root.position.x - player.x, root.position.z - player.z);
      return distance >= 4 && distance <= 10;
    });
    assert.ok(new Set(nearby.map(root => root.name)).size >= 2, `seed ${seed} needs a welcome pair`);
    assert.ok(manager.getNearby({ x: player.x, y: player.y, z: player.z }), `seed ${seed} needs a discoverable label`);
    manager.dispose();
  }
});

test('curious clouds approach, shy brambles flee, and grazers pause for visitors', () => {
  for (const side of [-1, 1]) for (const [name, direction] of [['Wispuff', 1], ['Mosskip', -1], ['Bramblebit', -1], ['Pebblefold', 0]]) {
    const manager = createCreatures(flatWorld());
    const root = manager.group.children.find(c => c.name === name);
    root.position.set(30, name === 'Wispuff' ? 8.6 : 6, 30);
    const player = { x: 30 + side * 3, y: root.position.y, z: 30 };
    const start = root.position.clone();
    for (let i = 0; i < 10; i++) manager.update(0.1, i / 10, player);
    const moved = root.position.x - start.x;
    if (direction === 0) assert.equal(moved, 0);
    else assert.ok(moved * direction * side > 0.2, `${name} moved ${moved}`);
    assert.equal(manager.getNearby({ ...player, x: root.position.x, z: root.position.z }).name, name);
    manager.dispose();
  }
});

test('ground movement respects bounds, walls, and edited ground rather than natural canopy', () => {
  const world = flatWorld();
  const manager = createCreatures(world);
  const root = manager.group.children.find(c => c.name === 'Bramblebit');
  root.position.set(30, 6, 30);
  for (let z = 0; z < SIZE; z++) for (let y = 6; y < 14; y++) world.set(27, y, z, 7);
  const player = { x: 33, y: 6, z: 30 };
  for (let i = 0; i < 100; i++) manager.update(0.1, i / 10, player);
  assert.ok(root.position.x >= 29, 'cannot enter the wall');
  assert.equal(root.position.y, 6);
  for (let i = 0; i < 600; i++) manager.update(0.1, 10 + i / 10, { x: root.position.x + 2, y: 6, z: root.position.z });
  for (const creature of manager.group.children) {
    assert.ok(creature.position.x >= 1 && creature.position.x <= SIZE - 1);
    assert.ok(creature.position.z >= 1 && creature.position.z <= SIZE - 1);
    assert.ok(creature.position.y >= 6 && creature.position.y < HEIGHT);
  }
  root.position.set(40.5, 6, 40.5);
  for (let x = 39; x <= 41; x++) for (let z = 39; z <= 41; z++) world.blocks[indexOf(x, 12, z)] = 6;
  manager.update(0, 100, player);
  assert.equal(root.position.y, 6, 'natural canopy does not become ground');
  for (let x = 39; x <= 41; x++) for (let z = 39; z <= 41; z++) world.set(x, 6, z, 5);
  manager.update(0, 100, { x: 60, y: 6, z: 60 });
  assert.equal(root.position.y, 7, 'placed timber becomes new ground');
  for (let x = 39; x <= 41; x++) for (let z = 39; z <= 41; z++) world.set(x, 6, z, 0);
  manager.update(0, 100, player);
  assert.equal(root.position.y, 6, 'removed ground is sampled immediately');
  manager.dispose();
});

test('wandering creatures turn smoothly and return home without reversing every frame at the roaming boundary', () => {
  for (const fps of [30, 60, 120]) {
    const manager = createCreatures(flatWorld());
    try {
      const root = manager.group.children.find(c => c.name === 'Pebblefold');
      const home = root.position.clone();
      const dt = 1 / fps;
      manager.update(dt, dt, null);
      const outward = root.position.clone().sub(home).normalize();
      root.position.copy(home).addScaledVector(outward, 6.999);
      let reversals = 0, previousDirection = 0, largestTurn = 0;
      for (let frame = 2; frame <= 3 * fps; frame++) {
        const before = root.position.clone(), yaw = root.rotation.y;
        manager.update(dt, frame * dt, null);
        const turn = root.rotation.y - yaw;
        largestTurn = Math.max(largestTurn, Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))));
        const movement = root.position.clone().sub(before).dot(outward);
        const direction = Math.abs(movement) > 1e-7 ? Math.sign(movement) : 0;
        if (direction && previousDirection && direction !== previousDirection) reversals++;
        if (direction) previousDirection = direction;
      }
      assert.ok(largestTurn <= 2 * Math.PI * dt, `turned ${largestTurn} radians in one frame at ${fps} fps`);
      assert.ok(reversals <= 1, `reversed ${reversals} times at the roaming boundary at ${fps} fps`);
      assert.ok(root.position.distanceTo(home) < 6.9, 'continues home instead of vibrating on the boundary');
    } finally {
      manager.dispose();
    }
  }
});

test('walkers and fliers ease their visible height across terrain steps without changing logical support', () => {
  for (const name of ['Bramblebit', 'Wispuff']) {
    const world = flatWorld();
    const manager = createCreatures(world);
    try {
      const root = manager.group.children.find(c => c.name === name);
      const body = root.children[0];
      const flight = name === 'Wispuff' ? 2.6 : 0;
      root.position.set(30.9999, 6 + flight, 30);
      root.rotation.y = Math.PI / 2;
      for (let x = 32; x < SIZE; x++) for (let z = 0; z < SIZE; z++) world.set(x, 6, z, 4);
      const player = { x: name === 'Wispuff' ? 34 : 28, y: root.position.y, z: 30 };
      manager.update(0, 0, player);
      const before = root.position.y + body.position.y;
      manager.update(1 / 60, 1 / 60, player);
      const after = root.position.y + body.position.y;
      assert.ok(root.position.y > 6.8 + flight, `${name} keeps its collision envelope above the step`);
      assert.ok(after > before && after - before < 0.25, `${name} snapped ${after - before} blocks vertically`);
      for (let frame = 2; frame <= 60; frame++) manager.update(1 / 60, frame / 60, player);
      assert.ok(Math.abs(body.position.y) < 0.06, `${name} settles at its supported height`);
    } finally {
      manager.dispose();
    }
  }
});

test('owned shared GPU resources are disposed once; subsequent calls are safe', () => {
  const manager = createCreatures(flatWorld());
  const resources = new Set();
  manager.group.traverse(object => {
    if (object.isMesh) { resources.add(object.geometry); resources.add(object.material); }
  });
  const counts = new Map([...resources].map(resource => [resource, 0]));
  for (const resource of resources) resource.addEventListener('dispose', () => counts.set(resource, counts.get(resource) + 1));
  assert.equal(manager.getNearby({ x: -100, y: 0, z: -100 }), null);
  manager.dispose();
  manager.dispose();
  manager.update(0.1, 1, { x: 32, y: 6, z: 32 });
  assert.equal(manager.getNearby({ x: 32, y: 6, z: 32 }), null);
  assert.equal(manager.group.children.length, 0);
  for (const count of counts.values()) assert.equal(count, 1);
});
