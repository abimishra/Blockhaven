import test from 'node:test';
import assert from 'node:assert/strict';
import { World, spawn } from '../src/world.js';
import { QUESTS, restoreQuests, recordQuestEvent, questProgress, stickerSvg } from '../src/quests.js';
import { createGameEvents } from '../src/game-events.js';

test('real events unlock each goal once, counted goals keep progress and unrelated events do nothing', () => {
  const state = restoreQuests(undefined);
  assert.deepEqual(state, { done: [], counts: [] });
  assert.deepEqual(recordQuestEvent(state, 'build').map(q => q.id), ['first-block']);
  assert.deepEqual(recordQuestEvent(state, 'build'), [], 'the first-block sticker is not awarded twice');
  const big = QUESTS.find(q => q.id === 'big-builder');
  assert.equal(questProgress(state, big), 2);
  assert.deepEqual(recordQuestEvent(state, 'build', 47), []);
  assert.deepEqual(recordQuestEvent(state, 'build').map(q => q.id), ['big-builder']);
  assert.deepEqual(state.counts, []);
  assert.deepEqual(recordQuestEvent(state, 'teleport'), []);
  assert.deepEqual(recordQuestEvent(state, 'swim', 0), []);
  for (const event of new Set(QUESTS.map(q => q.event))) recordQuestEvent(state, event, 50);
  assert.equal(state.done.length, QUESTS.length);
});

test('sticker progress saves per world, old saves start empty and invalid imports are refused', () => {
  const world = new World(5, { endless: true });
  recordQuestEvent(world.playState.quests, 'swim');
  recordQuestEvent(world.playState.quests, 'build');
  const data = JSON.parse(world.serialize(spawn(world)));
  assert.deepEqual(World.restore(JSON.stringify(data)).world.playState.quests, { done: ['swimmer', 'first-block'], counts: [['big-builder', 1]] });
  delete data.play.quests;
  assert.deepEqual(World.restore(JSON.stringify(data)).world.playState.quests, { done: [], counts: [] });
  for (const bad of [null, { done: ['dragon'], counts: [] }, { done: ['swimmer', 'swimmer'], counts: [] },
    { done: [], counts: [['big-builder', 50]] }, { done: [], counts: [['swimmer', 1]] }, { done: ['big-builder'], counts: [['big-builder', 3]] },
    { done: [], counts: [['big-builder', 1.5]] }, { done: 'all', counts: [] }]) {
    assert.throws(() => restoreQuests(bad), /sticker book/);
  }
});

test('every goal has a distinct original sticker and the event bus isolates failing listeners', () => {
  const art = new Set(QUESTS.map(q => stickerSvg(q)));
  assert.equal(art.size, QUESTS.length);
  assert.ok(QUESTS.length >= 20);
  for (const quest of QUESTS) assert.match(stickerSvg(quest, false), /not earned/);
  const events = createGameEvents(), heard = [];
  const original = console.error;
  console.error = () => {};
  try {
    events.on(() => { throw new Error('boom'); });
    const off = events.on((name, detail) => heard.push([name, detail.amount]));
    events.emit('build', { amount: 2 });
    off();
    events.emit('build');
  } finally { console.error = original; }
  assert.deepEqual(heard, [['build', 2]]);
});
