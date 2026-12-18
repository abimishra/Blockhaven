import { validateCompanions } from './companion-state.js';
import { restoreVehicles } from './vehicle-state.js';
import { restoreFactories } from './factory-state.js';
import { restoreFarming } from './farming-state.js';
import { restorePets, restoreRiding } from './animal-state.js';
import { restoreQuests } from './quests.js';
import { restoreBackpack } from './backpack-state.js';
import { restoreWeather } from './weather.js';
import { restoreChests } from './storage-state.js';
import { restoreWaystones } from './waystones-state.js';
import { restoreHome } from './home-state.js';

export function restorePlayState(data, world) {
  if (data === undefined) data = { time: 0, companions: [], discoveries: [] };
  if (!data || typeof data !== 'object' || !Number.isFinite(data.time) || data.time < 0 || data.time >= 1200) throw new Error('The world contains an invalid day clock.');
  const companions = validateCompanions(data.companions);
  if (world && companions.some(record => !world.inBounds(Math.floor(record.x), 1, Math.floor(record.z)))) throw new Error('The world contains a companion outside its boundaries.');
  const discoveries = data.discoveries === undefined ? [] : data.discoveries;
  if (!Array.isArray(discoveries) || discoveries.length > 10_000 ||
      new Set(discoveries).size !== discoveries.length ||
      discoveries.some(id => {
        if (typeof id !== 'string' || !/^([vo]:)?(0|-?[1-9]\d{0,3}),(0|-?[1-9]\d{0,3})$/.test(id)) return true;
        const prefix = id.startsWith('v:') ? 'v' : id.startsWith('o:') ? 'o' : '';
        if (prefix === 'v' && world?.terrain < 3) return true;
        if (prefix === 'o' && world?.terrain < 5) return true;
        const min = prefix === 'v' ? -3907 : prefix === 'o' ? -4465 : -6250;
        const max = prefix === 'v' ? 3906 : prefix === 'o' ? 4464 : 6249;
        return id.replace(/^[vo]:/, '').split(',').some(value => Number(value) < min || Number(value) > max);
      })) throw new Error('The world contains an invalid discovery journal.');
  const vehicles = restoreVehicles(data.vehicles, world);
  const drivingId = data.drivingId ?? null;
  if (drivingId !== null && (typeof drivingId !== 'string' || !vehicles.some(car => car.id === drivingId))) throw new Error('The saved driver does not belong to a rover.');
  const factories = restoreFactories(data.factories, world);
  const farming = restoreFarming(data.farming, world);
  const pets = restorePets(data.pets, world);
  const ridingId = restoreRiding(data.ridingId, pets);
  if (ridingId && drivingId) throw new Error('The saved player cannot ride and drive at the same time.');
  const quests = restoreQuests(data.quests);
  const backpack = restoreBackpack(data.backpack);
  const weather = restoreWeather(data.weather);
  const chests = restoreChests(data.chests, world);
  const waystones = restoreWaystones(data.waystones, world);
  const home = restoreHome(data.home, world);
  return { time: data.time, companions, discoveries: [...discoveries], vehicles, drivingId, factories, farming, pets, ridingId, quests, backpack, weather, chests, waystones, home };
}
