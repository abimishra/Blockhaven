import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LESSONS, FIRST_TIME, CHEERS, TUTORIAL_KEY, createTutorialEngine, loadTutorialProgress, saveTutorialProgress, stepView } from '../src/tutorial.js';

const words = sentence => sentence.split(/\s+/).filter(Boolean).length;

test('lessons are short, one idea per step, in very short sentences and point at real controls', () => {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const titles = ['Moving', 'Building', 'Flying', 'Animals & riding', 'Farming', 'Boats & swimming', 'Blueprints', 'Factories', 'Vehicles', 'Quests & stickers'];
  assert.deepEqual(LESSONS.map(l => l.title), titles);
  assert.deepEqual(FIRST_TIME, ['moving', 'building', 'flying']);
  for (const lesson of LESSONS) {
    assert.ok(lesson.steps.length >= 3 && lesson.steps.length <= 5, lesson.id);
    for (const step of lesson.steps) {
      assert.ok(step.event);
      for (const text of [step.say.touch, step.say.desk]) {
        for (const sentence of text.split(/(?<=[.!?])\s+/)) assert.ok(words(sentence) <= 8, `"${sentence}" is short`);
        assert.doesNotMatch(text, /wrong|no!|don't|failed/i, 'never scolds');
      }
      for (const id of Object.values(step.target)) assert.ok(html.includes(`id="${id}"`), `${id} is a real control`);
    }
  }
  for (const cheer of CHEERS) assert.ok(words(cheer) <= 8);
  const jump = LESSONS[0].steps[2];
  assert.deepEqual(stepView(jump, true), { text: "Let's jump! Tap the arrow.", target: 'jump' });
  assert.deepEqual(stepView(jump, false), { text: "Let's jump! Press Space.", target: null });
});

test('the guide waits for the real action, ignores other play and cheers each finished lesson', () => {
  const engine = createTutorialEngine();
  assert.equal(engine.active(), false);
  assert.equal(engine.handle('jump'), null);
  engine.start(['moving', 'unknown', 'flying']);
  assert.equal(engine.current().step.event, 'look');
  for (const other of ['jump', 'mine', 'build', 'fly']) assert.equal(engine.handle(other), null, 'other actions are simply ignored');
  assert.equal(engine.current().index, 0);
  assert.deepEqual(engine.handle('look'), { advanced: true, lessonDone: null, finished: false });
  engine.handle('walk');
  assert.deepEqual(engine.handle('jump'), { advanced: true, lessonDone: 'moving', finished: false });
  assert.equal(engine.current().lesson.id, 'flying');
  engine.handle('fly'); engine.handle('fly-up');
  assert.deepEqual(engine.handle('fly-down'), { advanced: true, lessonDone: 'flying', finished: true });
  assert.equal(engine.active(), false);
  engine.start(['building']); engine.stop();
  assert.equal(engine.current(), null);
});

test('device progress survives missing, corrupt or unavailable storage without breaking startup', () => {
  const memory = new Map();
  const storage = { getItem: key => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) };
  assert.deepEqual(loadTutorialProgress(storage), { seen: false, done: [], voice: true });
  assert.ok(saveTutorialProgress(storage, { seen: true, done: ['moving'], voice: false }));
  assert.deepEqual(loadTutorialProgress(storage), { seen: true, done: ['moving'], voice: false });
  for (const bad of ['{nope', 'null', '42', JSON.stringify({ seen: 'yes', done: ['moving', 'moving', 'teleport'] })]) {
    memory.set(TUTORIAL_KEY, bad);
    const progress = loadTutorialProgress(storage);
    assert.equal(typeof progress.seen, 'boolean');
    assert.ok(progress.done.every(id => LESSONS.some(l => l.id === id)));
  }
  assert.deepEqual(loadTutorialProgress(storage).done, ['moving']);
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('full'); } };
  assert.deepEqual(loadTutorialProgress(broken), { seen: false, done: [], voice: true });
  assert.equal(saveTutorialProgress(broken, { seen: true, done: [], voice: true }), false);
  assert.deepEqual(loadTutorialProgress(null), { seen: false, done: [], voice: true });
});
