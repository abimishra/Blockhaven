import { BLOCKS, FACTORY_RESOURCES } from './blocks.js';

export const FACTORY_LIMIT = 256;
export const BIN_CAPACITY = 64;
const resourceIds = () => new Set(Object.values(FACTORY_RESOURCES));

function restoreStock(stock, capacity) {
  const allowed = resourceIds(), seen = new Set();
  if (!Array.isArray(stock) || stock.length > allowed.size) throw new Error('The world contains an invalid factory inventory.');
  let total = 0;
  const result = stock.map(entry => {
    if (!Array.isArray(entry) || entry.length !== 2 || !allowed.has(entry[0]) || seen.has(entry[0]) ||
        !Number.isInteger(entry[1]) || entry[1] < 1 || entry[1] > capacity) throw new Error('The world contains an invalid factory inventory.');
    seen.add(entry[0]); total += entry[1];
    return [...entry];
  });
  if (total > capacity) throw new Error('The world contains an overfilled factory inventory.');
  return result;
}

export function restoreFactories(data = { machines: [], collected: [] }, world) {
  if (!data || !Array.isArray(data.machines) || data.machines.length > FACTORY_LIMIT) throw new Error('The world contains an invalid factory list.');
  const cells = new Set(), allowed = resourceIds();
  const machines = data.machines.map(record => {
    if (!record || ![record.x, record.y, record.z].every(Number.isInteger) ||
        Math.abs(record.x) >= 1_000_000 || Math.abs(record.z) >= 1_000_000 || record.y < 1 || record.y >= 40 ||
        !Number.isFinite(record.progress) || record.progress < 0 || record.progress > 4 ||
        typeof record.ready !== 'boolean' || !allowed.has(record.resource) ||
        world && !world.inBounds(record.x, record.y, record.z)) throw new Error('The world contains an invalid factory machine.');
    const key = `${record.x},${record.y},${record.z}`;
    if (cells.has(key)) throw new Error('The world contains duplicate factory machines.');
    cells.add(key);
    if (record.cargo !== null && (!record.cargo || !allowed.has(record.cargo.id) ||
        !Number.isFinite(record.cargo.age) || record.cargo.age < 0 || record.cargo.age > 1)) throw new Error('The world contains invalid factory cargo.');
    const turn = record.turn ?? 0;
    if (!Number.isInteger(turn) || turn < 0 || turn > 1) throw new Error('The world contains an invalid splitter route.');
    return {
      x: record.x, y: record.y, z: record.z, progress: record.progress, ready: record.ready, turn,
      resource: record.resource, cargo: record.cargo ? { id: record.cargo.id, age: record.cargo.age } : null,
      stock: restoreStock(record.stock, BIN_CAPACITY),
    };
  });
  if (world) {
    let count = 0;
    for (const id of world.edits.values()) if (BLOCKS[id]?.machine) count++;
    if (count > FACTORY_LIMIT) throw new Error(`A world can have at most ${FACTORY_LIMIT} factory machines.`);
    if (machines.some(record => !BLOCKS[world.get(record.x, record.y, record.z)]?.machine)) throw new Error('The world contains factory state without a machine.');
  }
  return { machines, collected: restoreStock(data.collected, 999_999) };
}
