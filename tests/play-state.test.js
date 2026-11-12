import test from 'node:test';
import assert from 'node:assert/strict';
import { World, spawn } from '../src/world.js';

test('day clock round trips independently in finite and endless worlds and older saves get daytime', () => {
  for (const endless of [false, true]) {
    const world = new World(12345, { endless });
    world.playState.time = 912.25;
    const data = JSON.parse(world.serialize(spawn(world)));
    assert.equal(World.restore(JSON.stringify(data)).world.playState.time, 912.25);
    delete data.play;
    const legacy = World.restore(JSON.stringify(data)).world;
    assert.equal(legacy.playState.time, 0);
    legacy.playState.time = 1;
    assert.equal(world.playState.time, 912.25);
    for (const invalid of [null, {}, { time: -1 }, { time: 1200 }, { time: '300' }, { time: Infinity }]) {
      data.play = invalid;
      assert.throws(() => World.restore(JSON.stringify(data)), /invalid day clock/);
    }
  }
});

test('companions round trip with their own world and malformed imported companions are rejected', () => {
  for (const endless of [false, true]) {
    const world = new World(12345, { endless });
    const record = { id: 'Wispuff:0@0,0', species: 'Wispuff', name: 'Cloudlet', mode: 'stay', x: endless ? -100.5 : 20.5, y: 20, z: 20.5 };
    world.playState.companions.push(record);
    const data = JSON.parse(world.serialize(spawn(world)));
    const restored = World.restore(JSON.stringify(data)).world;
    assert.deepEqual(restored.playState.companions, [record]);
    restored.playState.companions[0].name = 'Another name';
    assert.equal(record.name, 'Cloudlet');
    assert.deepEqual(new World(12345, { endless }).playState.companions, []);
    for (const invalid of [{ ...record, species: 'unknown' }, { ...record, mode: 'attack' }, { ...record, x: -1_000_001 }, { ...record, name: '' }]) {
      data.play.companions = [invalid];
      assert.throws(() => World.restore(JSON.stringify(data)), /companion/i);
    }
    if (!endless) {
      data.play.companions = [{ ...record, x: -100 }];
      assert.throws(() => World.restore(JSON.stringify(data)), /boundaries/);
    }
  }
});
