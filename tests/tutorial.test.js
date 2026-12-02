import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LESSONS, FIRST_TIME, CHEERS, TUTORIAL_KEY, createTutorialEngine, loadTutorialProgress, saveTutorialProgress, stepView, placeBubble } from '../src/tutorial.js';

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

test('the speech bubble moves so it never covers the control or arrow it points at', () => {
  const rect = (left, top, width, height) => ({ left, top, right: left + width, bottom: top + height });
  const box = (top, { width, height, viewport }) => rect((viewport.width - width) / 2, top, width, height);
  const hits = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const cases = [
    // Landscape iPad: a utility-bar button (Blueprints) with its arrow above it.
    { viewport: { width: 1024, height: 768 }, width: 486, height: 145, utilityBottom: 204, target: rect(520, 160, 120, 44), arrow: rect(554, 80, 52, 74) },
    // Portrait iPad: the utility bar wraps to two rows; Stickers sits on the second row.
    { viewport: { width: 768, height: 1024 }, width: 486, height: 145, utilityBottom: 256, target: rect(300, 212, 110, 44), arrow: rect(329, 132, 52, 74) },
    // A bottom-right action button stays visible with the bubble at the top.
    { viewport: { width: 768, height: 1024 }, width: 486, height: 145, utilityBottom: 256, target: rect(650, 820, 70, 70), arrow: rect(659, 740, 52, 74) },
  ];
  for (const c of cases) {
    const slots = [64, c.utilityBottom + 8, c.viewport.height * 0.5, c.viewport.height - 200 - c.height];
    const top = placeBubble({ ...c, slots, avoid: [c.target, c.arrow] });
    const bubble = box(top, c);
    assert.ok(!hits(bubble, c.target) && !hits(bubble, c.arrow), `bubble at ${top} stays clear`);
    assert.ok(bubble.bottom <= c.viewport.height);
  }
  assert.equal(placeBubble({ width: 400, height: 100, viewport: { width: 800, height: 600 }, slots: [64, 300], avoid: [] }), 64, 'the top row is preferred');
  const crowded = placeBubble({ width: 800, height: 100, viewport: { width: 800, height: 600 }, slots: [0, 200], avoid: [rect(0, 0, 800, 120), rect(0, 280, 800, 10)] });
  assert.equal(crowded, 200, 'when every row touches something, choose the least-covering row');
});
