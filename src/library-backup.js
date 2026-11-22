import { World } from './world.js';

export function parseLibraryBackup(data) {
  if (!data || data.format !== 'blockhaven-library-backup' || data.version !== 1 ||
      !Array.isArray(data.worlds) || !data.worlds.length || data.worlds.length > 1000) throw new Error('Invalid world-library backup.');
  const ids = new Set();
  const worlds = data.worlds.map(record => {
    if (!record || typeof record.id !== 'string' || !record.id || ids.has(record.id) ||
        typeof record.name !== 'string' || !record.name.trim() || record.name.length > 60 ||
        typeof record.snapshot !== 'string') throw new Error('Invalid world in library backup.');
    ids.add(record.id);
    World.restore(record.snapshot);
    return { id: record.id, name: record.name.trim(), snapshot: record.snapshot };
  });
  if (!ids.has(data.activeId)) throw new Error('The library backup has an invalid active world.');
  return [worlds.find(record => record.id === data.activeId), ...worlds.filter(record => record.id !== data.activeId)];
}
