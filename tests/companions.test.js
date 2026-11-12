import test from 'node:test';
import assert from 'node:assert/strict';
import { createCreatures } from '../src/creatures.js';
import { COMPANION_SPECIES, validateCompanions } from '../src/companion-state.js';

function flatWorld() {
  const walls = new Map(), reads = [];
  return {
    seed: 12345, endless: true, walls, reads,
    inBounds: (x, y, z) => [x, y, z].every(Number.isInteger) && Math.abs(x) < 1e6 && Math.abs(z) < 1e6 && y >= 0 && y < 40,
    isEdited: () => true,
    get(x, y, z) {
      reads.push([x, y, z]);
      return walls.get(`${x},${y},${z}`) ?? (y <= 5 ? 4 : 0);
    },
  };
}

const saved = (overrides = {}) => ({
  id: 'Bramblebit:0@0,0', species: 'Bramblebit', name: 'Berry', mode: 'stay',
  x: 30, y: 6, z: 30, ...overrides,
});
const playerAt = root => ({ x: root.position.x, y: root.position.y + 0.7, z: root.position.z });
const advance = (manager, player, frames = 100) => {
  for (let frame = 0; frame < frames; frame++) manager.update(0.1, frame / 10, player);
};

test('validation returns plain normalized copies and rejects malformed saves', () => {
  const input = saved({ name: '  Berry  ', ignored: true });
  const copy = validateCompanions([input]);
  assert.deepEqual(copy, [saved()]);
  copy[0].name = 'Other';
  assert.equal(input.name, '  Berry  ');
  assert.deepEqual(validateCompanions(), []);
  for (const invalid of [
    null, {}, [null], Array(1), [saved(), saved()], Array.from({ length: 4 }, (_, i) => saved({ id: String(i) })),
    ...[
      { id: '' }, { id: ' ' }, { id: 'x'.repeat(101) }, { species: 'wolf' }, { mode: 'attack' },
      { name: '' }, { name: '  ' }, { name: 'a'.repeat(33) }, { name: 7 },
      { x: Infinity }, { x: NaN }, { x: 1000001 }, { z: -1000001 },
      { y: 0 }, { y: 45 }, { z: '30' },
    ].map(overrides => [saved(overrides)]),
  ]) assert.throws(() => validateCompanions(invalid), TypeError);
  assert.equal(validateCompanions([saved({ name: 'a'.repeat(32), x: -1e6, z: 1e6, y: 44 })]).length, 1);
});

test('free befriending converts nearest wild creatures, exposes identity, and enforces three', () => {
  const manager = createCreatures(flatWorld());
  try {
    const ids = manager.group.children.map(root => root.userData.id);
    assert.equal(new Set(ids).size, 16);
    assert.equal(manager.befriend({ x: -500, y: 6, z: -500 }, 'Far').error !== undefined, true);
    assert.ok(manager.befriend(playerAt(manager.group.children[0]), ' ').error);
    for (let i = 0; i < 3; i++) {
      const root = manager.group.children.find(root => !root.userData.isCompanion);
      const before = manager.group.children.length;
      const { companion } = manager.befriend(playerAt(root), `  Friend ${i}  `);
      assert.equal(companion.name, `Friend ${i}`);
      assert.equal(companion.id, root.userData.id);
      assert.equal(companion.species, root.userData.species);
      assert.equal(manager.group.children.length, before);
      assert.deepEqual(manager.getNearby(playerAt(root)), {
        id: companion.id, species: companion.species, name: companion.name,
        trait: root.userData.trait, isCompanion: true, mode: 'follow',
      });
    }
    assert.ok(manager.befriend(playerAt(manager.group.children[4]), 'Fourth').error);
    assert.equal(manager.snapshot().length, 3);
    assert.ok(manager.setMode('missing', 'stay').error);
    assert.ok(manager.setMode(ids[0], 'attack').error);
    assert.ok(manager.rename(ids[0], 'x'.repeat(33)).error);
    assert.equal(manager.rename(ids[0], '  Cloud  ').companion.name, 'Cloud');
    const snapshot = manager.snapshot();
    snapshot[0].name = 'Changed outside';
    assert.equal(manager.snapshot()[0].name, 'Cloud');
  } finally { manager.dispose(); }
  assert.ok(manager.befriend({ x: 30, y: 6, z: 30 }, 'Gone').error);
});

test('all eight species follow peacefully instead of fleeing or orbiting, stop nearby, and stay exactly', () => {
  for (const species of COMPANION_SPECIES) {
    const record = saved({ species, id: `${species}:custom`, mode: 'follow', y: ['Wispuff', 'Glimmerloom', 'Cinderibbon'].includes(species) ? 9 : 6 });
    const manager = createCreatures(flatWorld(), undefined, { companions: [record] });
    try {
      const root = manager.group.children.find(root => root.userData.id === record.id);
      root.rotation.y = Math.PI / 2;
      const player = { x: 37, y: root.position.y, z: 30 };
      advance(manager, player);
      const distance = Math.hypot(root.position.x - player.x, root.position.z - player.z);
      assert.ok(distance > 1.8 && distance < 2.3, `${species} stops nearby: ${distance}`);
      assert.ok(root.position.x > 34, `${species} approaches`);
      assert.equal(manager.setMode(record.id, 'stay').companion.mode, 'stay');
      manager.update(0, 10, player);
      const position = root.position.toArray();
      advance(manager, { x: -200, y: 6, z: -200 });
      assert.deepEqual(root.position.toArray(), position, `${species} holds its stay position`);
      assert.deepEqual(manager.snapshot()[0], {
        ...record, mode: 'stay', x: position[0], y: position[1], z: position[2],
      });
    } finally { manager.dispose(); }
  }
});

test('save/recreate preserves nicknames, positions, stable ids, and prevents duplicate wild individuals', () => {
  const world = flatWorld();
  const manager = createCreatures(world);
  const root = manager.group.children.find(root => root.userData.species === 'Bramblebit');
  const { companion } = manager.befriend(playerAt(root), '  Berry  ');
  manager.setMode(companion.id, 'stay');
  const records = manager.snapshot();
  manager.dispose();
  const restored = createCreatures(world, undefined, { companions: records });
  try {
    assert.equal(restored.group.children.length, 16);
    assert.equal(restored.group.children.filter(root => root.userData.id === companion.id).length, 1);
    assert.deepEqual(restored.snapshot(), records);
    assert.deepEqual(restored.group.children.find(root => root.userData.id === companion.id).position.toArray(),
      [records[0].x, records[0].y, records[0].z]);
    records[0].name = 'Caller mutation';
    assert.equal(restored.snapshot()[0].name, 'Berry');
  } finally { restored.dispose(); }
});

test('signed remote resets bring followers safely, retain distant stays without querying their terrain, and restore them later', () => {
  for (const center of [{ x: 12000.5, z: 9000.5 }, { x: -12000.5, z: -9000.5 }]) {
    const world = flatWorld();
    const staying = saved();
    const following = saved({ id: 'Mosskip:0@0,0', species: 'Mosskip', mode: 'follow', name: 'Mossy' });
    const manager = createCreatures(world, center, { companions: [staying, following] });
    let records;
    try {
      assert.equal(manager.group.children.filter(root => root.userData.isCompanion).length, 1);
      const follower = manager.group.children.find(root => root.userData.id === following.id);
      assert.ok(Math.hypot(follower.position.x - center.x, follower.position.z - center.z) < 10);
      advance(manager, { x: center.x, y: 6, z: center.z }, 2);
      assert.ok(world.reads.every(([x, , z]) => Math.abs(x - center.x) < 50 && Math.abs(z - center.z) < 50));
      records = manager.snapshot();
      assert.deepEqual(records.find(record => record.id === staying.id), staying);
      assert.equal(manager.setMode(staying.id, 'stay').companion.mode, 'stay');
    } finally { manager.dispose(); }
    const back = createCreatures(world, { x: 32.5, z: 32.5 }, { companions: records });
    try {
      const root = back.group.children.find(root => root.userData.id === staying.id);
      assert.deepEqual(root.position.toArray(), [30, 6, 30]);
      assert.equal(root.userData.mode, 'stay');
    } finally { back.dispose(); }
  }
});

function obstruct(world, x, z, radius = 2) {
  for (let ix = Math.floor(x) - radius; ix <= Math.floor(x) + radius; ix++)
    for (let iz = Math.floor(z) - radius; iz <= Math.floor(z) + radius; iz++)
      for (let y = 6; y < 40; y++) world.walls.set(`${ix},${y},${iz}`, 7);
}

function assertClear(world, root) {
  for (let x = Math.floor(root.position.x - 1); x <= Math.floor(root.position.x + 1); x++)
    for (let z = Math.floor(root.position.z - 1); z <= Math.floor(root.position.z + 1); z++)
      for (let y = Math.floor(root.position.y + 0.02); y <= Math.floor(root.position.y + 2.05); y++)
        assert.equal(world.get(x, y, z), 0);
}

test('obstructed saved sites and remote follower arrivals use bounded clear placement', () => {
  const world = flatWorld();
  obstruct(world, 30, 30);
  const manager = createCreatures(world, undefined, { companions: [saved()] });
  try {
    const root = manager.group.children.find(root => root.userData.isCompanion);
    assert.ok(root);
    assert.notDeepEqual(root.position.toArray(), [30, 6, 30]);
    assert.ok(Math.hypot(root.position.x - 30, root.position.z - 30) < 9);
    assertClear(world, root);
  } finally { manager.dispose(); }
  const center = { x: -12000.5, z: 10000.5 };
  obstruct(world, center.x + 3, center.z);
  const remote = createCreatures(world, center, { companions: [saved({ mode: 'follow' })] });
  try { assertClear(world, remote.group.children.find(root => root.userData.isCompanion)); }
  finally { remote.dispose(); }
});

test('unplaceable records survive unchanged and reappear when cleared; unsafe befriending fails explicitly', () => {
  const world = flatWorld();
  const manager = createCreatures(world);
  const root = manager.group.children[0];
  const player = playerAt(root);
  const originalGet = world.get;
  world.get = () => 7;
  assert.ok(manager.befriend(player, 'Trapped').error);
  assert.deepEqual(manager.snapshot(), []);
  manager.dispose();
  const record = saved();
  const blocked = createCreatures(world, undefined, { companions: [record] });
  try {
    assert.equal(blocked.group.children.length, 0);
    advance(blocked, { x: 32, y: 6, z: 32 }, 2);
    assert.deepEqual(blocked.snapshot(), [record]);
    world.get = originalGet;
    blocked.update(0, 0, player);
    assert.equal(blocked.group.children.length, 1);
    assert.deepEqual(blocked.snapshot(), [record]);
    const companion = blocked.group.children[0];
    world.get = () => 7;
    blocked.update(0.1, 1, player);
    assert.equal(companion.visible, false);
    assert.deepEqual(blocked.snapshot(), [record]);
  } finally { blocked.dispose(); }
});

test('followers respect walls and loaded stays recover from edits without entering blocks', () => {
  const world = flatWorld();
  const manager = createCreatures(world, undefined, { companions: [saved({ mode: 'follow' })] });
  try {
    const root = manager.group.children.find(root => root.userData.isCompanion);
    root.rotation.y = Math.PI / 2;
    for (let z = 10; z < 50; z++) for (let y = 6; y < 40; y++) world.walls.set(`33,${y},${z}`, 7);
    advance(manager, { x: 40, y: 6, z: 30 });
    assert.ok(root.position.x <= 32);
    assertClear(world, root);
    manager.setMode(root.userData.id, 'stay');
    obstruct(world, root.position.x, root.position.z);
    manager.update(0.1, 11, { x: 40, y: 6, z: 30 });
    assert.ok(root.visible);
    assertClear(world, root);
    const record = manager.snapshot()[0];
    assert.deepEqual([record.x, record.y, record.z], root.position.toArray());
    const before = root.position.toArray();
    advance(manager, { x: -40, y: 6, z: 30 }, 10);
    assert.deepEqual(root.position.toArray(), before);
  } finally { manager.dispose(); }
});

test('staying companions settle vertically after mining support and recreation rejects floating saved heights', () => {
  for (const [species, flight] of [['Bramblebit', 0], ['Wispuff', 2.6]]) {
    const world = flatWorld();
    const manager = createCreatures(world, undefined, { companions: [saved({ species, y: 6 + flight })] });
    const staleRecords = manager.snapshot();
    let updated;
    try {
      const root = manager.group.children.find(root => root.userData.isCompanion);
      const beforeVisualY = root.position.y + root.children[0].position.y;
      for (let x = 29; x <= 31; x++) for (let z = 29; z <= 31; z++) world.walls.set(`${x},5,${z}`, 0);
      manager.update(1 / 60, 1 / 60, { x: -40, y: 6, z: -40 });
      assert.deepEqual(root.position.toArray(), [30, 5 + flight, 30]);
      const visualY = root.position.y + root.children[0].position.y;
      assert.ok(visualY < beforeVisualY && beforeVisualY - visualY < 0.25, 'keeps smooth visible descent');
      advance(manager, null, 20);
      assert.deepEqual(root.position.toArray(), [30, 5 + flight, 30], 'stay never adds flight bob');
      updated = manager.snapshot();
      assert.equal(updated[0].y, 5 + flight);
    } finally { manager.dispose(); }
    for (const records of [staleRecords, updated, [saved({ species, y: 25 })]]) {
      const restored = createCreatures(world, undefined, { companions: records });
      try {
        const root = restored.group.children.find(root => root.userData.isCompanion);
        assert.deepEqual(root.position.toArray(), [30, 5 + flight, 30]);
        assert.equal(restored.snapshot()[0].y, 5 + flight);
      } finally { restored.dispose(); }
    }
  }
});
