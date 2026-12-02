import { validateCompanions } from './companion-state.js';
import { restoreVehicles } from './vehicle-state.js';
import { restoreFactories } from './factory-state.js';
import { restoreFarming } from './farming-state.js';
import { restorePets, restoreRiding } from './animal-state.js';
import { restoreQuests } from './quests.js';

export function restorePlayState(data, world) {
  if (data === undefined) data = { time: 0, companions: [], discoveries: [] };
  if (!data || typeof data !== 'object' || !Number.isFinite(data.time) || data.time < 0 || data.time >= 1200) throw new Error('The world contains an invalid day clock.');
  const companions = validateCompanions(data.companions);
  if (world && companions.some(record => !world.inBounds(Math.floor(record.x), 1, Math.floor(record.z)))) throw new Error('The world contains a companion outside its boundaries.');
  const discoveries = data.discoveries === undefined ? [] : data.discoveries;
  if (!Array.isArray(discoveries) || discoveries.length > 10_000 ||
      new Set(discoveries).size !== discoveries.length ||
      discoveries.some(id => typeof id !== 'string' || !/^(v:)?(0|-?[1-9]\d{0,3}),(0|-?[1-9]\d{0,3})$/.test(id) || id.replace(/^v:/, '').split(',').some(value => Number(value) < (id.startsWith('v:') ? -3907 : -6250) || Number(value) > (id.startsWith('v:') ? 3906 : 6249)) || id.startsWith('v:') && world?.terrain < 3)) throw new Error('The world contains an invalid discovery journal.');
  const vehicles = restoreVehicles(data.vehicles, world);
  const drivingId = data.drivingId ?? null;
  if (drivingId !== null && (typeof drivingId !== 'string' || !vehicles.some(car => car.id === drivingId))) throw new Error('The saved driver does not belong to a rover.');
  const factories = restoreFactories(data.factories, world);
  const farming = restoreFarming(data.farming, world);
  const pets = restorePets(data.pets, world);
  const ridingId = restoreRiding(data.ridingId, pets);
  if (ridingId && drivingId) throw new Error('The saved player cannot ride and drive at the same time.');
  const quests = restoreQuests(data.quests);
  return { time: data.time, companions, discoveries: [...discoveries], vehicles, drivingId, factories, farming, pets, ridingId, quests };
}
