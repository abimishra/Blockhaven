import { BLOCKS } from './blocks.js';
import { MAX_ITEM_STACK, isValidItemKey, addBackpackItem, consumeBackpackItem } from './backpack-state.js';

export const CHEST_LIMIT = 128;
const CHEST_FURNITURE = new Set(['crate', 'cabinet']);

export function isChestBlock(blockId) {
  return CHEST_FURNITURE.has(BLOCKS[blockId]?.furniture);
}

export function chestKey(x, y, z) {
  return `${x},${y},${z}`;
}

export function restoreChests(data, world) {
  if (data === undefined) return {};
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('The world contains invalid storage chest state.');
  const entries = Object.entries(data);
  if (entries.length > CHEST_LIMIT) throw new Error('The world exceeds the 128-chest storage limit.');
  const chests = {};
  for (const [key, items] of entries) {
    if (!/^-?\d+,-?\d+,-?\d+$/.test(key)) throw new Error('The world contains an invalid chest coordinate.');
    const [x, y, z] = key.split(',').map(Number);
    if (world && (!world.inBounds(x, y, z) || !isChestBlock(world.get(x, y, z)))) continue;
    if (!items || typeof items !== 'object' || Array.isArray(items)) throw new Error('The world contains invalid chest items.');
    const clean = {};
    for (const [itemKey, count] of Object.entries(items)) {
      if (!isValidItemKey(itemKey) || !Number.isInteger(count) || count < 1 || count > MAX_ITEM_STACK) {
        throw new Error('The world contains an invalid chest item entry.');
      }
      clean[itemKey] = count;
    }
    if (Object.keys(clean).length) chests[key] = clean;
  }
  return chests;
}

export function getChestItems(chests, x, y, z) {
  return chests[chestKey(x, y, z)] ?? {};
}

export function depositToChest(chests, backpack, x, y, z, itemKey, amount = 1) {
  if (!isValidItemKey(itemKey) || !Number.isInteger(amount) || amount < 1) return { error: 'Invalid item transfer.' };
  const key = chestKey(x, y, z);
  if (!chests[key] && Object.keys(chests).length >= CHEST_LIMIT) return { error: 'This world has reached the 128-chest storage limit.' };
  if (!consumeBackpackItem(backpack, itemKey, amount)) return { error: 'Not enough items in your backpack.' };
  if (!chests[key]) chests[key] = {};
  const next = Math.min(MAX_ITEM_STACK, (chests[key][itemKey] ?? 0) + amount);
  chests[key][itemKey] = next;
  return { stored: amount };
}

export function withdrawFromChest(chests, backpack, x, y, z, itemKey, amount = 1) {
  const key = chestKey(x, y, z);
  const chest = chests[key];
  if (!chest || !chest[itemKey] || !Number.isInteger(amount) || amount < 1) return { error: 'Item not available in this chest.' };
  const take = Math.min(amount, chest[itemKey]);
  const added = addBackpackItem(backpack, itemKey, take);
  if (added < 1) return { error: 'Your backpack stack is full.' };
  if (chest[itemKey] === added) delete chest[itemKey];
  else chest[itemKey] -= added;
  if (!Object.keys(chest).length) delete chests[key];
  return { taken: added };
}

export function pruneMissingChests(chests, world) {
  for (const key of Object.keys(chests)) {
    const [x, y, z] = key.split(',').map(Number);
    if (!world.inBounds(x, y, z) || !isChestBlock(world.get(x, y, z))) delete chests[key];
  }
}
