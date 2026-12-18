import { BLOCKS } from './blocks.js';

export const WAYSTONE_LIMIT = 32;

export function isWaystoneBlock(blockId) {
  return BLOCKS[blockId]?.furniture === 'pedestal';
}

export function cleanWaystoneName(name) {
  if (typeof name !== 'string') return '';
  return name.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 32);
}

export function restoreWaystones(data, world) {
  if (data === undefined) return [];
  if (!Array.isArray(data) || data.length > WAYSTONE_LIMIT) throw new Error('The world contains invalid waystones.');
  const seen = new Set();
  const result = [];
  for (const entry of data) {
    if (!entry || typeof entry !== 'object' || !Array.isArray(entry.cell) || entry.cell.length !== 3 || !entry.cell.every(Number.isInteger)) {
      throw new Error('The world contains an invalid waystone coordinate.');
    }
    const [x, y, z] = entry.cell;
    const name = cleanWaystoneName(entry.name);
    if (!name) throw new Error('Waystones must have a non-empty name.');
    const key = `${x},${y},${z}`;
    if (seen.has(key)) throw new Error('Duplicate waystone coordinate.');
    if (world && (!world.inBounds(x, y, z) || !isWaystoneBlock(world.get(x, y, z)))) continue;
    seen.add(key);
    result.push({ cell: [x, y, z], name });
  }
  return result;
}

export function registerWaystone(waystones, world, x, y, z, name) {
  if (!world.inBounds(x, y, z) || !isWaystoneBlock(world.get(x, y, z))) {
    return { error: 'Aim at a Display Pedestal to activate it as a Waystone.' };
  }
  const cleaned = cleanWaystoneName(name);
  if (!cleaned) return { error: 'Give this Waystone a short name (1–32 characters).' };
  const existing = waystones.find(w => w.cell[0] === x && w.cell[1] === y && w.cell[2] === z);
  if (existing) {
    existing.name = cleaned;
    return { waystone: existing, updated: true };
  }
  if (waystones.length >= WAYSTONE_LIMIT) return { error: 'This world has reached the 32-waystone limit.' };
  const created = { cell: [x, y, z], name: cleaned };
  waystones.push(created);
  return { waystone: created, updated: false };
}

export function pruneMissingWaystones(waystones, world) {
  for (let i = waystones.length - 1; i >= 0; i--) {
    const [x, y, z] = waystones[i].cell;
    if (!world.inBounds(x, y, z) || !isWaystoneBlock(world.get(x, y, z))) waystones.splice(i, 1);
  }
}

export function findWaystoneArrival(world, cell, collidesFn) {
  const [x, y, z] = cell;
  const offsets = [[0, -1.5], [0, 1.5], [1.5, 0], [-1.5, 0], [1.5, 1.5], [-1.5, -1.5], [0, 0]];
  for (const [dx, dz] of offsets) {
    for (const dy of [0, 1, -1, 2]) {
      const candidate = { x: x + 0.5 + dx, y: y + dy + 0.01, z: z + 0.5 + dz };
      if (candidate.y < 1 || candidate.y >= (world.height ?? 40) - 2) continue;
      if (!collidesFn(world, candidate) && world.get(Math.floor(candidate.x), Math.floor(candidate.y - 0.1), Math.floor(candidate.z))) {
        return candidate;
      }
    }
  }
  return { x: x + 0.5, y: Math.min((world.height ?? 40) - 2, y + 1.05), z: z + 0.5 };
}
