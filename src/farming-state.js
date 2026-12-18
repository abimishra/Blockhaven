import { BLOCKS, CROP_SEEDS, isFarmSoil, isGreenhouseGlass } from './blocks.js';
import { PRODUCE } from './animal-state.js';

export const CROP_LIMIT = 128;
export const SPRINKLER_LIMIT = 32;
export const WATER_RADIUS = 2;
const TALLY_MAX = 999999;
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
/** Soil below, and only air or glass above: open sky, or a greenhouse roof of window glass. */
export function cropConditions(world, x, y, z) {
  if (!isFarmSoil(world.get(x, y - 1, z))) return { error: 'Plant on grass or dirt (or Tilled Earth), not stone or flooring.' };
  let greenhouse = false;
  const limit = world.height ?? 40;
  for (let h = y + 1; h < limit; h++) {
    const block = world.get(x, h, z);
    if (!block) continue;
    if (!isGreenhouseGlass(block)) return { error: 'Crops need open sky or a glass greenhouse roof above them.' };
    greenhouse = true;
  }
  return { greenhouse };
}
function restoreTally(entries, kinds, label) {
  if (!Array.isArray(entries) || entries.length > Object.keys(kinds).length) throw new Error(`The world contains an invalid ${label} tally.`);
  const seen = new Set();
  return entries.map(entry => {
    if (!Array.isArray(entry) || entry.length !== 2 || !Object.hasOwn(kinds, entry[0]) || seen.has(entry[0]) || !Number.isInteger(entry[1]) || entry[1] < 1 || entry[1] > TALLY_MAX) throw new Error(`The world contains an invalid ${label} tally.`);
    seen.add(entry[0]); return [...entry];
  });
}
/** Add to a [kind, count] tally; refuses instead of overflowing. */
export function addTally(tally, kind, amount) {
  const entry = tally.find(e => e[0] === kind);
  if ((entry?.[1] ?? 0) + amount > TALLY_MAX) return false;
  if (entry) entry[1] += amount; else tally.push([kind, amount]);
  return true;
}
export function restoreFarming(data = { crops: [], collected: [] }, world) {
  if (!data || !Array.isArray(data.crops) || data.crops.length > CROP_LIMIT || !Array.isArray(data.collected)) throw new Error('The world contains invalid farming state.');
  const seen = new Set();
  const crops = data.crops.map(c => {
    if (!c || !Array.isArray(c.cell) || c.cell.length !== 3 || !c.cell.every(Number.isInteger) || !CROPS[c.kind] ||
      !Number.isFinite(c.growth) || c.growth < 0 || c.growth > CROPS[c.kind].seconds || typeof c.watered !== 'boolean' ||
      seen.has(key(c.cell)) || world && (!world.inBounds(...c.cell) || world.get(...c.cell) !== CROP_SEEDS[c.kind] || !isFarmSoil(world.get(c.cell[0], c.cell[1] - 1, c.cell[2])))) throw new Error('The world contains an invalid crop or missing crop support.');
    seen.add(key(c.cell));
    return { cell: [...c.cell], kind: c.kind, growth: c.growth, watered: c.watered };
  });
  const collected = restoreTally(data.collected, CROPS, 'harvest');
  const produce = restoreTally(data.produce ?? [], PRODUCE, 'farm produce');
  if (world && [...world.edits.values()].filter(id => BLOCKS[id]?.crop).length > CROP_LIMIT) throw new Error('A world can have at most 128 crops.');
  return { crops, collected, produce };
}
export function createFarmingState(world) {
  const state = world.playState.farming;
  state.produce ??= [];
  let sprinklers = [];
  const events = [];
  const emit = event => { if (events.length < 32) events.push(event); };
  const near = (c, [x, y, z], radius) => Math.abs(c.cell[0] - x) <= radius && Math.abs(c.cell[2] - z) <= radius && Math.abs(c.cell[1] - y) <= 1;
  function refresh() {
    state.crops = state.crops.filter(c => world.get(...c.cell) === CROP_SEEDS[c.kind] && isFarmSoil(world.get(c.cell[0], c.cell[1] - 1, c.cell[2])));
    const seen = new Set(state.crops.map(c => key(c.cell)));
    sprinklers = [];
    for (const [p, id] of world.edits) {
      if (!BLOCKS[id]?.crop && !BLOCKS[id]?.sprinkler) continue;
      const cell = typeof p === 'string' ? p.split(',').map(Number) : [p % 64, Math.floor(p / 4096), Math.floor(p / 64) % 64];
      if (BLOCKS[id].sprinkler) { if (sprinklers.length < SPRINKLER_LIMIT) sprinklers.push(cell); continue; }
      if (!seen.has(key(cell)) && state.crops.length < CROP_LIMIT && isFarmSoil(world.get(cell[0], cell[1] - 1, cell[2]))) {
        state.crops.push({ cell, kind: BLOCKS[id].crop, growth: 0, watered: false }); seen.add(key(cell));
      }
    }
  }
  refresh();
  function inspect(...cell) { return state.crops.find(c => key(c.cell) === key(cell)); }
  return {
    refresh, inspect, canAdd: () => state.crops.length < CROP_LIMIT,
    sprinklerCount: () => sprinklers.length,
    /** Real game events since the last call: 'sprinkled', 'ripe', 'greenhouse-ripe'. */
    drainEvents: () => events.splice(0),
    update(dt, playing = true) {
      if (!playing || !Number.isFinite(dt) || dt <= 0) return false;
      let changed = false;
      for (const s of sprinklers) for (const c of state.crops) if (!c.watered && near(c, s, WATER_RADIUS) && !cropConditions(world, ...c.cell).error) {
        c.watered = true; changed = true; emit('sprinkled');
      }
      for (const c of state.crops) {
        if (!c.watered || c.growth >= CROPS[c.kind].seconds) continue;
        const conditions = cropConditions(world, ...c.cell);
        if (conditions.error) continue;
        c.growth = Math.min(CROPS[c.kind].seconds, c.growth + dt); changed = true;
        if (c.growth >= CROPS[c.kind].seconds) emit(conditions.greenhouse ? 'greenhouse-ripe' : 'ripe');
      }
      return changed;
    },
    /** Watering Can: waters every crop within WATER_RADIUS blocks (one layer up or down) of the cell. */
    waterArea(...cell) {
      if (!cell.every(Number.isFinite)) return { error: 'Aim at a crop or stand in your garden.' };
      const center = cell.map(Math.floor);
      let count = 0;
      for (const c of state.crops) if (near(c, center, WATER_RADIUS) && !c.watered && !cropConditions(world, ...c.cell).error) { c.watered = true; count++; }
      if (!count) return { error: `No thirsty crops within ${WATER_RADIUS} blocks. Everything nearby is already watered.` };
      return { count, message: `Watering Can splashed ${count} crop${count === 1 ? '' : 's'}!` };
    },
    waterRain() {
      let count = 0;
      for (const c of state.crops) {
        if (c.watered) continue;
        const conditions = cropConditions(world, ...c.cell);
        if (!conditions.error && !conditions.greenhouse) { c.watered = true; count++; }
      }
      return count;
    },
    addProduce(kind, amount) {
      if (!Object.hasOwn(PRODUCE, kind) || !Number.isInteger(amount) || amount < 1) return { error: 'Unknown farm produce.' };
      if (!addTally(state.produce, kind, amount)) return { error: 'The produce collection is full.' };
      return { message: `Collected ${amount} ${PRODUCE[kind].name}.` };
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
      if (!addTally(state.collected, c.kind, amount)) return { error: 'The harvest collection is full for this crop.' };
      c.growth = 0; c.watered = false;
      return { message: `Harvested ${amount} ${CROPS[c.kind].harvest}. Replanted automatically; water again to grow.` };
    },
  };
}
