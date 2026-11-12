import { validateCompanions } from './companion-state.js';

export function restorePlayState(data, world) {
  if (data === undefined) return { time: 0, companions: [], discoveries: [] };
  if (!data || typeof data !== 'object' || !Number.isFinite(data.time) || data.time < 0 || data.time >= 1200) throw new Error('The world contains an invalid day clock.');
  const companions = validateCompanions(data.companions);
  if (world && companions.some(record => !world.inBounds(Math.floor(record.x), 1, Math.floor(record.z)))) throw new Error('The world contains a companion outside its boundaries.');
  const discoveries = data.discoveries === undefined ? [] : data.discoveries;
  if (!Array.isArray(discoveries) || discoveries.length > 10_000 ||
      new Set(discoveries).size !== discoveries.length ||
      discoveries.some(id => typeof id !== 'string' || !/^(0|-?[1-9]\d{0,3}),(0|-?[1-9]\d{0,3})$/.test(id) || id.split(',').some(value => Number(value) < -6250 || Number(value) > 6249))) throw new Error('The world contains an invalid discovery journal.');
  return { time: data.time, companions, discoveries: [...discoveries] };
}
