// Short, playful lessons for young early readers. Each step is one idea, waits
// for a real game event and never scolds: other actions are simply ignored.
// `target` names the real control to point at for touch / keyboard layouts.
const step = (event, touch, desk, target = {}) => ({ event, say: { touch, desk }, target });
export const LESSONS = Object.freeze([
  { id: 'moving', title: 'Moving', icon: ['star', '#f4c95d', '#e0874f'], steps: [
    step('look', 'Drag here to look around!', 'Move the mouse to look around!', { touch: 'look-zone' }),
    step('walk', 'Push the stick to walk!', 'Press W to walk!', { touch: 'joystick' }),
    step('jump', "Let's jump! Tap the arrow.", "Let's jump! Press Space.", { touch: 'jump' }),
  ] },
  { id: 'building', title: 'Building', icon: ['house', '#e58b6d', '#f6e7c8'], steps: [
    step('mine', 'Tap minus to dig a block!', 'Click to dig a block!', { touch: 'mine' }),
    step('build', 'Tap plus to build a block!', 'Right click to build!', { touch: 'place' }),
    step('blocks-open', 'Tap Blocks to see more!', 'Press B to see more blocks!', { touch: 'inventory-toggle', desk: 'inventory-toggle' }),
    step('block-choose', 'Tap a block you like!', 'Click a block you like!'),
  ] },
  { id: 'flying', title: 'Flying', icon: ['cloud', '#ffffff', '#8cc4e6'], steps: [
    step('fly', 'Tap Fly to fly!', 'Press F to fly!', { touch: 'flight-toggle', desk: 'flight-toggle' }),
    step('fly-up', 'Tap the up arrow. Go up!', 'Press Space. Go up!', { touch: 'jump' }),
    step('fly-down', 'Tap the down arrow. Go down!', 'Press Shift. Go down!', { touch: 'descend' }),
  ] },
  { id: 'animals', title: 'Animals & riding', icon: ['heart', '#ee7f9c', '#fbd3dc'], steps: [
    step('near-animal', 'Walk to a farm animal!', 'Walk to a farm animal!'),
    step('befriend-animal', 'Tap Feed animal. Make a friend!', 'Press E. Feed it a treat!', { touch: 'use-door', desk: 'use-door' }),
    step('ride', 'Feed a horse. Then tap Ride!', 'Feed a horse. Then press E!', { touch: 'use-door', desk: 'use-door' }),
  ] },
  { id: 'farming', title: 'Farming', icon: ['carrot', '#ef9646', '#6ab04c'], steps: [
    step('blocks-open', 'Tap Blocks. Find a seedling!', 'Press B. Find a seedling!', { touch: 'inventory-toggle', desk: 'inventory-toggle' }),
    step('plant', 'Plant it on the grass!', 'Plant it on the grass!', { touch: 'place' }),
    step('water', 'Tap Tend crop. Then water it!', 'Press E. Then water it!', { touch: 'use-door', desk: 'use-door' }),
  ] },
  { id: 'water', title: 'Boats & swimming', icon: ['boat', '#c98b57', '#7cc0d8'], steps: [
    step('swim', 'Walk into the water. Swim!', 'Walk into the water. Swim!'),
    step('swim-up', 'Hold the up arrow. Float up!', 'Hold Space. Float up!', { touch: 'jump' }),
    step('boat-placed', 'Build a Rowboat Kit on water!', 'Build a Rowboat Kit on water!', { touch: 'inventory-toggle', desk: 'inventory-toggle' }),
    step('sail', 'Tap Row boat. Off we go!', 'Press E. Off we go!', { touch: 'use-door', desk: 'use-door' }),
  ] },
  { id: 'blueprints', title: 'Blueprints', icon: ['twin', '#65c7d0', '#eafafb'], steps: [
    step('blueprint-mode', 'Tap Blueprints to copy builds!', 'Press G to copy builds!', { touch: 'blueprint-toggle', desk: 'blueprint-toggle' }),
    step('blueprint-corners', 'Pick two corners of a build!', 'Click two corners of a build!', { touch: 'blueprint-corner' }),
    step('blueprint-copy', 'Tap Copy!', 'Press C to copy!', { touch: 'blueprint-copy', desk: 'blueprint-copy' }),
    step('blueprint-paste', 'Aim somewhere new. Tap Paste!', 'Aim somewhere new. Press V!', { touch: 'blueprint-paste', desk: 'blueprint-paste' }),
  ] },
  { id: 'factories', title: 'Factories', icon: ['gear', '#9aa7b4', '#f0c75e'], steps: [
    step('blocks-open', 'Tap Blocks. Find Factory!', 'Press B. Find Factory!', { touch: 'inventory-toggle', desk: 'inventory-toggle' }),
    step('build-machine', 'Build a factory machine!', 'Build a factory machine!', { touch: 'place' }),
    step('factories-open', 'Tap Factories to learn more!', 'Click Factories to learn more!', { touch: 'factory-toggle', desk: 'factory-toggle' }),
  ] },
  { id: 'vehicles', title: 'Vehicles', icon: ['wheel', '#4f5b66', '#d7dde2'], steps: [
    step('vehicle-placed', 'Build a Rover Kit on flat ground!', 'Build a Rover Kit on flat ground!', { touch: 'inventory-toggle', desk: 'inventory-toggle' }),
    step('drive', 'Tap Drive vehicle. Hop in!', 'Press E. Hop in!', { touch: 'use-door', desk: 'use-door' }),
    step('drive-move', 'Push the stick to drive!', 'Press W to drive!', { touch: 'joystick' }),
    step('vehicle-exit', 'Tap Exit vehicle. Hop out!', 'Press E. Hop out!', { touch: 'use-door', desk: 'use-door' }),
  ] },
  { id: 'stickers', title: 'Quests & stickers', icon: ['sparkle', '#b69ce0', '#f1e6ff'], steps: [
    step('stickers-open', 'Tap Stickers. See your book!', 'Press Q. See your book!', { touch: 'stickers-toggle', desk: 'stickers-toggle' }),
    step('stickers-close', 'Tap Back to world. Go play!', 'Click Back to world. Go play!', { touch: 'stickers-close', desk: 'stickers-close' }),
    step('sticker', 'Earn any sticker. You can do it!', 'Earn any sticker. You can do it!'),
  ] },
]);
export const FIRST_TIME = Object.freeze(['moving', 'building', 'flying']);
export const CHEERS = Object.freeze(['Yay! You did it!', 'Great job!', 'Wow, super!', 'Hooray!', 'You are a star!']);
const LESSON_IDS = new Set(LESSONS.map(lesson => lesson.id));
export const TUTORIAL_KEY = 'blockhaven-tutorial-v1';

/** Device-level progress; missing, corrupt or unavailable storage never breaks startup. */
export function loadTutorialProgress(storage) {
  const fresh = { seen: false, done: [], voice: true };
  try {
    const raw = storage?.getItem(TUTORIAL_KEY);
    if (!raw) return fresh;
    const data = JSON.parse(raw);
    if (!data || typeof data !== 'object') return fresh;
    return {
      seen: data.seen === true,
      done: Array.isArray(data.done) ? [...new Set(data.done.filter(id => LESSON_IDS.has(id)))] : [],
      voice: data.voice !== false,
    };
  } catch { return fresh; }
}
export function saveTutorialProgress(storage, progress) {
  try { storage?.setItem(TUTORIAL_KEY, JSON.stringify({ seen: progress.seen, done: progress.done, voice: progress.voice })); return true; }
  catch { return false; }
}

/** Pure lesson runner: start a queue of lessons, then feed it real game events. */
export function createTutorialEngine() {
  let queue = [], lesson = 0, index = 0;
  const current = () => {
    const active = LESSONS.find(l => l.id === queue[lesson]);
    return active ? { lesson: active, step: active.steps[index], index, total: active.steps.length } : null;
  };
  return {
    current,
    active: () => Boolean(current()),
    start(ids) {
      queue = ids.filter(id => LESSON_IDS.has(id)); lesson = 0; index = 0;
      return current();
    },
    stop() { queue = []; lesson = 0; index = 0; },
    /** Returns { advanced, lessonDone, finished } when the event matches the waiting step. */
    handle(event) {
      const now = current();
      if (!now || now.step.event !== event) return null;
      index++;
      if (index < now.total) return { advanced: true, lessonDone: null, finished: false };
      lesson++; index = 0;
      return { advanced: true, lessonDone: now.lesson.id, finished: !current() };
    },
  };
}

/** Pick the words and target for the active control layout. */
export function stepView(step, touch) {
  return { text: touch ? step.say.touch : step.say.desk, target: touch ? step.target.touch ?? null : step.target.desk ?? null };
}

const overlap = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
/**
 * Choose the bubble's top edge from candidate rows (in preference order) so it never
 * covers the pointed-at control or its arrow. Falls back to the least-covering row.
 */
export function placeBubble({ width, height, viewport, slots, avoid }) {
  const left = (viewport.width - width) / 2;
  const rows = slots.filter(top => Number.isFinite(top) && top >= 0 && top + height <= viewport.height);
  if (!rows.length) return 0;
  const cost = top => avoid.reduce((sum, rect) => sum + overlap({ left, right: left + width, top, bottom: top + height }, rect), 0);
  return rows.find(top => cost(top) === 0) ?? rows.reduce((best, top) => cost(top) < cost(best) ? top : best);
}
