// Gentle optional goals. No timers, failure, penalties or currency: each goal
// unlocks an original procedural sticker the first time its real event happens.
export const QUESTS = Object.freeze([
  { id: 'first-block', title: 'First block', hint: 'Build any block.', event: 'build', sticker: ['star', '#f4c95d', '#e0874f'] },
  { id: 'big-builder', title: 'Big builder', hint: 'Build 50 blocks.', event: 'build', target: 50, sticker: ['house', '#e58b6d', '#f6e7c8'] },
  { id: 'first-dig', title: 'Little digger', hint: 'Mine a block.', event: 'mine', sticker: ['gem', '#8fc8e8', '#5a7fc4'] },
  { id: 'sky-flier', title: 'Sky flier', hint: 'Turn on flying.', event: 'fly', sticker: ['cloud', '#ffffff', '#8cc4e6'] },
  { id: 'animal-friend', title: 'Animal friend', hint: 'Feed and name a farm animal.', event: 'befriend-animal', sticker: ['heart', '#ee7f9c', '#fbd3dc'] },
  { id: 'creature-pal', title: 'Creature pal', hint: 'Befriend a wild creature.', event: 'befriend-creature', sticker: ['sparkle', '#b69ce0', '#f1e6ff'] },
  { id: 'horse-rider', title: 'Horse rider', hint: 'Ride a Breezemane.', event: 'ride', sticker: ['horseshoe', '#c98b57', '#f3d6a4'] },
  { id: 'egg-basket', title: 'Egg basket', hint: 'Collect eggs from a Clucklet.', event: 'collect-egg', sticker: ['egg', '#f7eedc', '#e8b86a'] },
  { id: 'sailor', title: 'Little sailor', hint: 'Row a boat.', event: 'sail', sticker: ['boat', '#c98b57', '#7cc0d8'] },
  { id: 'swimmer', title: 'Splash!', hint: 'Go for a swim.', event: 'swim', sticker: ['drop', '#5fb2d9', '#c9ecf7'] },
  { id: 'gardener', title: 'Gardener', hint: 'Plant a seedling.', event: 'plant', sticker: ['leaf', '#7bbf63', '#d6efb5'] },
  { id: 'harvest', title: 'Harvest time', hint: 'Harvest a ripe crop.', event: 'harvest', sticker: ['carrot', '#ef9646', '#6ab04c'] },
  { id: 'watering-can', title: 'Splish splash', hint: 'Use the Watering Can.', event: 'watering-can', sticker: ['can', '#7fb7c4', '#d9f0f4'] },
  { id: 'sprinkler', title: 'Rain maker', hint: 'Let a sprinkler water crops.', event: 'sprinkled', sticker: ['rain', '#7fb7c4', '#eaf6f8'] },
  { id: 'greenhouse', title: 'Glass garden', hint: 'Grow a crop under glass.', event: 'greenhouse-ripe', sticker: ['flower', '#f2a7c3', '#f7dd72'] },
  { id: 'village', title: 'Village visitor', hint: 'Find a village.', event: 'village', sticker: ['flag', '#e06f5c', '#f6e7c8'] },
  { id: 'ruin', title: 'Explorer', hint: 'Discover a ruin.', event: 'ruin', sticker: ['compass', '#d9b45a', '#fff4d0'] },
  { id: 'blueprint', title: 'Copy cat', hint: 'Copy a build with Blueprints.', event: 'blueprint-copy', sticker: ['twin', '#65c7d0', '#eafafb'] },
  { id: 'factory', title: 'Factory helper', hint: 'Collect from a storage bin.', event: 'factory-collect', sticker: ['gear', '#9aa7b4', '#f0c75e'] },
  { id: 'driver', title: 'Road trip', hint: 'Drive a rover.', event: 'drive', sticker: ['wheel', '#4f5b66', '#d7dde2'] },
  { id: 'sign-writer', title: 'Sign writer', hint: 'Write on a sign.', event: 'sign', sticker: ['note', '#f6e7c8', '#b07a4f'] },
]);
const BY_ID = new Map(QUESTS.map(quest => [quest.id, quest]));

/** Validate saved progress; old saves (undefined) start empty. */
export function restoreQuests(data) {
  if (data === undefined) return { done: [], counts: [] };
  if (!data || typeof data !== 'object' || !Array.isArray(data.done) || !Array.isArray(data.counts) ||
      data.done.length > QUESTS.length || data.counts.length > QUESTS.length) throw new Error('The world contains an invalid sticker book.');
  const done = new Set(), counted = new Set();
  for (const id of data.done) {
    if (!BY_ID.has(id) || done.has(id)) throw new Error('The world contains an invalid sticker book.');
    done.add(id);
  }
  const counts = data.counts.map(entry => {
    const quest = Array.isArray(entry) && entry.length === 2 && BY_ID.get(entry[0]);
    if (!quest?.target || counted.has(entry[0]) || done.has(entry[0]) || !Number.isInteger(entry[1]) || entry[1] < 1 || entry[1] >= quest.target) throw new Error('The world contains an invalid sticker book.');
    counted.add(entry[0]);
    return [entry[0], entry[1]];
  });
  return { done: [...done], counts };
}

/** Record a real game event; returns the goals it newly completed. */
export function recordQuestEvent(state, event, amount = 1) {
  if (!Number.isInteger(amount) || amount < 1) return [];
  const unlocked = [];
  for (const quest of QUESTS) {
    if (quest.event !== event || state.done.includes(quest.id)) continue;
    if (quest.target) {
      const entry = state.counts.find(e => e[0] === quest.id);
      const count = Math.min(quest.target, (entry?.[1] ?? 0) + amount);
      if (count < quest.target) {
        if (entry) entry[1] = count; else state.counts.push([quest.id, count]);
        continue;
      }
      state.counts = state.counts.filter(e => e[0] !== quest.id);
    }
    state.done.push(quest.id);
    unlocked.push(quest);
  }
  return unlocked;
}
export function questProgress(state, quest) {
  if (state.done.includes(quest.id)) return quest.target ?? 1;
  return state.counts.find(e => e[0] === quest.id)?.[1] ?? 0;
}

const star = (points, outer, inner) => Array.from({ length: points * 2 }, (_, i) => {
  const r = i % 2 ? inner : outer, a = Math.PI * i / points - Math.PI / 2;
  return `${(50 + Math.cos(a) * r).toFixed(1)},${(50 + Math.sin(a) * r).toFixed(1)}`;
}).join(' ');
const SHAPES = {
  star: (a, b) => `<polygon points="${star(5, 38, 17)}" fill="${a}" stroke="${b}" stroke-width="4" stroke-linejoin="round"/>`,
  sparkle: (a, b) => `<polygon points="${star(4, 40, 11)}" fill="${a}"/><circle cx="74" cy="26" r="7" fill="${b}"/><circle cx="27" cy="74" r="5" fill="${b}"/>`,
  heart: (a, b) => `<path d="M50 82 C18 60 14 38 30 28 C40 22 48 28 50 36 C52 28 60 22 70 28 C86 38 82 60 50 82Z" fill="${a}"/><circle cx="36" cy="38" r="6" fill="${b}"/>`,
  house: (a, b) => `<rect x="24" y="46" width="52" height="34" rx="4" fill="${b}"/><polygon points="16,50 50,20 84,50" fill="${a}"/><rect x="44" y="60" width="12" height="20" fill="${a}"/>`,
  gem: (a, b) => `<polygon points="30,28 70,28 84,44 50,82 16,44" fill="${a}"/><polygon points="30,28 50,44 70,28 84,44 16,44" fill="${b}" opacity=".6"/>`,
  cloud: (a, b) => `<circle cx="38" cy="54" r="16" fill="${a}" stroke="${b}" stroke-width="3"/><circle cx="58" cy="46" r="20" fill="${a}" stroke="${b}" stroke-width="3"/><rect x="26" y="54" width="50" height="16" rx="8" fill="${a}"/>`,
  horseshoe: (a, b) => `<path d="M28 78 L28 46 A22 22 0 0 1 72 46 L72 78" fill="none" stroke="${a}" stroke-width="12" stroke-linecap="round"/><circle cx="36" cy="40" r="3" fill="${b}"/><circle cx="64" cy="40" r="3" fill="${b}"/>`,
  egg: (a, b) => `<ellipse cx="50" cy="54" rx="24" ry="30" fill="${a}" stroke="${b}" stroke-width="4"/><circle cx="42" cy="46" r="4" fill="${b}"/><circle cx="58" cy="60" r="5" fill="${b}"/>`,
  boat: (a, b) => `<path d="M16 58 H84 L72 78 H28Z" fill="${a}"/><rect x="48" y="22" width="4" height="36" fill="${a}"/><polygon points="52,24 76,52 52,52" fill="${b}"/>`,
  drop: (a, b) => `<path d="M50 16 C64 40 76 52 76 64 A26 26 0 0 1 24 64 C24 52 36 40 50 16Z" fill="${a}"/><circle cx="40" cy="62" r="6" fill="${b}"/>`,
  leaf: (a, b) => `<path d="M24 76 C24 40 44 22 80 20 C78 56 60 76 24 76Z" fill="${a}"/><path d="M26 74 L66 34" stroke="${b}" stroke-width="4"/>`,
  carrot: (a, b) => `<polygon points="50,86 36,40 64,40" fill="${a}"/><path d="M50 40 L40 18 M50 40 L50 14 M50 40 L60 18" stroke="${b}" stroke-width="6" stroke-linecap="round"/>`,
  can: (a, b) => `<rect x="28" y="40" width="36" height="36" rx="6" fill="${a}"/><path d="M64 50 L84 36" stroke="${a}" stroke-width="7"/><circle cx="86" cy="34" r="5" fill="${b}"/><path d="M32 40 A14 14 0 0 1 60 40" fill="none" stroke="${a}" stroke-width="5"/>`,
  rain: (a, b) => `<rect x="18" y="20" width="64" height="26" rx="13" fill="${b}" stroke="${a}" stroke-width="3"/>${[30, 50, 70].map(x => `<path d="M${x} 56 L${x - 4} 72" stroke="${a}" stroke-width="5" stroke-linecap="round"/>`).join('')}`,
  flower: (a, b) => `${[0, 72, 144, 216, 288].map(r => `<ellipse cx="50" cy="30" rx="11" ry="17" fill="${a}" transform="rotate(${r} 50 50)"/>`).join('')}<circle cx="50" cy="50" r="12" fill="${b}"/>`,
  flag: (a, b) => `<rect x="28" y="18" width="5" height="64" fill="${b}" stroke="#7a5a3c"/><polygon points="33,20 76,32 33,46" fill="${a}"/>`,
  compass: (a, b) => `<circle cx="50" cy="50" r="32" fill="${b}" stroke="${a}" stroke-width="6"/><polygon points="50,24 57,50 50,76 43,50" fill="${a}"/>`,
  twin: (a, b) => `<rect x="18" y="30" width="34" height="34" rx="6" fill="${a}"/><rect x="48" y="40" width="34" height="34" rx="6" fill="${b}" stroke="${a}" stroke-width="4"/>`,
  gear: (a, b) => `<polygon points="${star(8, 38, 28)}" fill="${a}"/><circle cx="50" cy="50" r="12" fill="${b}"/>`,
  wheel: (a, b) => `<circle cx="50" cy="50" r="32" fill="${a}"/><circle cx="50" cy="50" r="18" fill="${b}"/><circle cx="50" cy="50" r="6" fill="${a}"/>`,
  note: (a, b) => `<rect x="22" y="24" width="56" height="42" rx="4" fill="${a}" stroke="${b}" stroke-width="4"/><rect x="47" y="66" width="6" height="18" fill="${b}"/><path d="M32 38 H68 M32 50 H58" stroke="${b}" stroke-width="4"/>`,
};
/** A bare sticker shape (no badge), e.g. for lesson icons. */
export function shapeSvg([shape, a, b]) {
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${SHAPES[shape](a, b)}</svg>`;
}
/** Original procedural sticker art as an SVG string built only from constants. */
export function stickerSvg(quest, earned = true) {
  const [shape, a, b] = quest.sticker;
  const art = SHAPES[shape](earned ? a : '#9aa5a0', earned ? b : '#c6cdc9');
  return `<svg viewBox="0 0 100 100" role="img" aria-label="${earned ? `${quest.title} sticker` : 'Sticker not earned yet'}"><circle cx="50" cy="50" r="47" fill="${earned ? '#fffaf0' : '#e6ebe8'}" stroke="${earned ? a : '#b7c0bb'}" stroke-width="3" stroke-dasharray="${earned ? '0' : '6 5'}"/>${art}</svg>`;
}
