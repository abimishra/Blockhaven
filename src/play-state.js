import { validateCompanions } from './companion-state.js';

export function restorePlayState(data, world) {
  if (data === undefined) return { time: 0, companions: [] };
  if (!data || typeof data !== 'object' || !Number.isFinite(data.time) || data.time < 0 || data.time >= 1200) throw new Error('The world contains an invalid day clock.');
  const companions = validateCompanions(data.companions);
  if (world && companions.some(record => !world.inBounds(Math.floor(record.x), 1, Math.floor(record.z)))) throw new Error('The world contains a companion outside its boundaries.');
  return { time: data.time, companions };
}
