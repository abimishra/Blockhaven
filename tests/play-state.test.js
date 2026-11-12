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
