import { BLOCKS, CROP_SEEDS } from './blocks.js';

export const CROP_LIMIT = 128;
export const CROPS = {
  carrot: { seconds: 30, yield: 3, harvest: 'Carrots', color: '#ef9646' },
  berry: { seconds: 45, yield: 5, harvest: 'Berries', color: '#be548d' },
  corn: { seconds: 60, yield: 2, harvest: 'Corn cobs', color: '#f4d268' },
};
const key = cell => cell.join(',');
export const CROP_STAGES = ['seedling', 'growing', 'ripe'];
export function cropStage(crop) {
  const ratio = crop.growth / CROPS[crop.kind].seconds;
  return ratio >= 1 ? 2 : ratio >= 0.5 ? 1 : 0;
}
export function cropConditions(world, x, y, z) {
  if (![1, 2].includes(world.get(x, y - 1, z))) return { error: 'Plant on grass or dirt, not stone or flooring.' };
  for (let h = y + 1; h < 40; h++) if (world.get(x, h, z)) return { error: 'Crops need open sky above them.' };
  return {};
}
export function restoreFarming(data = { crops: [], collected: [] }, world) {
  if (!data || !Array.isArray(data.crops) || data.crops.length > CROP_LIMIT || !Array.isArray(data.collected)) throw new Error('The world contains invalid farming state.');
  const seen = new Set();
  const crops = data.crops.map(c => {
    if (!c || !Array.isArray(c.cell) || c.cell.length !== 3 || !c.cell.every(Number.isInteger) || !CROPS[c.kind] ||
      !Number.isFinite(c.growth) || c.growth < 0 || c.growth > CROPS[c.kind].seconds || typeof c.watered !== 'boolean' ||
      seen.has(key(c.cell)) || world && (!world.inBounds(...c.cell) || world.get(...c.cell) !== CROP_SEEDS[c.kind] || ![1, 2].includes(world.get(c.cell[0], c.cell[1] - 1, c.cell[2])))) throw new Error('The world contains an invalid crop or missing crop support.');
    seen.add(key(c.cell));
    return { cell: [...c.cell], kind: c.kind, growth: c.growth, watered: c.watered };
  });
  const collectedKinds = new Set();
  if (data.collected.length > 3) throw new Error('The world contains an invalid harvest tally.');
  const collected = data.collected.map(entry => {
    if (!Array.isArray(entry) || entry.length !== 2 || !CROPS[entry[0]] || collectedKinds.has(entry[0]) || !Number.isInteger(entry[1]) || entry[1] < 1 || entry[1] > 999999) throw new Error('The world contains an invalid harvest tally.');
    collectedKinds.add(entry[0]); return [...entry];
  });
  if (world && [...world.edits.values()].filter(id => BLOCKS[id]?.crop).length > CROP_LIMIT) throw new Error('A world can have at most 128 crops.');
  return { crops, collected };
}
export function createFarmingState(world) {
  const state = world.playState.farming;
  function refresh() {
    state.crops = state.crops.filter(c => world.get(...c.cell) === CROP_SEEDS[c.kind] && [1, 2].includes(world.get(c.cell[0], c.cell[1] - 1, c.cell[2])));
    const seen = new Set(state.crops.map(c => key(c.cell)));
    for (const [p, id] of world.edits) if (BLOCKS[id]?.crop) {
      const cell = typeof p === 'string' ? p.split(',').map(Number) : [p % 64, Math.floor(p / 4096), Math.floor(p / 64) % 64];
      if (!seen.has(key(cell)) && state.crops.length < CROP_LIMIT && [1, 2].includes(world.get(cell[0], cell[1] - 1, cell[2]))) {
        state.crops.push({ cell, kind: BLOCKS[id].crop, growth: 0, watered: false }); seen.add(key(cell));
      }
    }
  }
  refresh();
  function inspect(...cell) { return state.crops.find(c => key(c.cell) === key(cell)); }
  return {
    refresh, inspect, canAdd: () => state.crops.length < CROP_LIMIT,
    update(dt, playing = true) {
      if (!playing || !Number.isFinite(dt) || dt <= 0) return false;
      let changed = false;
      for (const c of state.crops) if (c.watered && c.growth < CROPS[c.kind].seconds && !cropConditions(world, ...c.cell).error) {
        c.growth = Math.min(CROPS[c.kind].seconds, c.growth + dt); changed = true;
      }
      return changed;
    },
    water(...cell) {
      const c = inspect(...cell);
      if (!c) return { error: 'Aim at a planted crop.' };
      const conditions = cropConditions(world, ...cell);
      if (conditions.error) return conditions;
      c.watered = true; return { message: 'Watered! Growth continues only while playing. Water once per harvest.' };
    },
    harvest(...cell) {
      const c = inspect(...cell);
      if (!c || c.growth < CROPS[c.kind].seconds) return { error: 'This crop is not ready. Water it and play until it matures.' };
      const amount = CROPS[c.kind].yield;
      const tally = state.collected.find(e => e[0] === c.kind);
      if ((tally?.[1] ?? 0) + amount > 999999) return { error: 'The harvest collection is full for this crop.' };
      if (tally) tally[1] += amount; else state.collected.push([c.kind, amount]);
      c.growth = 0; c.watered = false;
      return { message: `Harvested ${amount} ${CROPS[c.kind].harvest}. Replanted automatically; water again to grow.` };
    },
  };
}
