import { BLOCKS, DOOR, WORLD_BLOCKS } from './blocks.js';

export const MAX_ITEM_STACK = 99_999;

// A friendly first bundle so the Crafting Bench works the very first time it opens.
export const STARTER_KIT = [['b:5', 8], ['b:3', 8], ['b:4', 4], ['i:coal', 4], ['i:stick', 4]];

export function grantStarterKit(backpack) {
  if (!backpack || backpack.starterGiven) return [];
  backpack.starterGiven = true;
  const granted = [];
  for (const [key, amount] of STARTER_KIT) {
    const added = addBackpackItem(backpack, key, amount);
    if (added > 0) granted.push({ key, name: itemInfo(key)?.name ?? key, count: added });
  }
  return granted;
}

export const SPECIAL_ITEMS = {
  'i:stick': { name: 'Wooden Stick', color: '#b58a57', category: 'Material' },
  'i:coal': { name: 'Coal Lump', color: '#424750', category: 'Fuel' },
  'i:iron_ingot': { name: 'Iron Ingot', color: '#c9d4dc', category: 'Ingot' },
  'i:copper_ingot': { name: 'Copper Ingot', color: '#d68a5c', category: 'Ingot' },
  'i:gold_ingot': { name: 'Gold Ingot', color: '#f0cc64', category: 'Ingot' },
  'i:crystal_shard': { name: 'Crystal Shard', color: '#b99ce3', category: 'Gem' },
  'i:ancient_relic': { name: 'Ancient Relic', color: '#e8be66', category: 'Relic' },
  'i:carrot': { name: 'Fresh Carrot', color: '#e79542', category: 'Harvest' },
  'i:berry': { name: 'Wild Berries', color: '#c75b86', category: 'Harvest' },
  'i:corn': { name: 'Sweet Corn', color: '#ebd060', category: 'Harvest' },
  'i:river_trout': { name: 'River Trout', color: '#6ba8b8', category: 'Catch' },
  'i:sun_perch': { name: 'Sun Perch', color: '#e2b659', category: 'Catch' },
  'i:golden_koi': { name: 'Golden Koi', color: '#f29e4c', category: 'Catch' },
  'i:pearl_shell': { name: 'Pearl Shell', color: '#e8e4ee', category: 'Treasure' },
  'i:butterfly_orange': { name: 'Orange Butterfly', color: '#f28c28', category: 'Critter' },
  'i:butterfly_blue': { name: 'Blue Butterfly', color: '#4aa3ff', category: 'Critter' },
  'i:butterfly_yellow': { name: 'Yellow Butterfly', color: '#ffe03a', category: 'Critter' },
  'i:butterfly_white': { name: 'White Butterfly', color: '#ffffff', category: 'Critter' },
  'i:butterfly_pink': { name: 'Pink Butterfly', color: '#ff7ab5', category: 'Critter' },
  'i:butterfly_violet': { name: 'Violet Butterfly', color: '#a56bff', category: 'Critter' },
};

export const PICKAXE_TIERS = {
  wood: { order: 0, name: 'Wooden Pickaxe', reach: 6, oreYield: 1, color: '#b58a57' },
  stone: { order: 1, name: 'Stone Pickaxe', reach: 7, oreYield: 1, color: '#98a3a2' },
  iron: { order: 2, name: 'Iron Pickaxe', reach: 8, oreYield: 2, color: '#c9d4dc' },
  crystal: { order: 3, name: 'Crystal Pickaxe', reach: 9.5, oreYield: 3, color: '#b99ce3' },
};

export function defaultBackpack() {
  return { items: {}, pickaxe: 'wood', compass: false, lanternCharm: false, fishingRod: false, starterGiven: false, mode: 'creative' };
}

export function normalizeBlockItemId(blockId) {
  const def = BLOCKS[blockId];
  if (!def) return null;
  if (def.door) return DOOR;
  if (def.baseId !== undefined) return def.baseId;
  if (def.stairs !== undefined && def.inventory === false) {
    return blockId - def.stairs;
  }
  return def.inventory === false ? null : blockId;
}

export function isValidItemKey(key) {
  if (typeof key !== 'string') return false;
  if (Object.hasOwn(SPECIAL_ITEMS, key)) return true;
  if (!/^b:[1-9]\d*$/.test(key)) return false;
  const id = Number(key.slice(2));
  return Number.isInteger(id) && id > 0 && id < BLOCKS.length && BLOCKS[id] && BLOCKS[id].inventory !== false;
}

export function itemInfo(key) {
  if (Object.hasOwn(SPECIAL_ITEMS, key)) return { key, ...SPECIAL_ITEMS[key], blockId: null };
  if (typeof key === 'string' && key.startsWith('b:')) {
    const id = Number(key.slice(2));
    const block = BLOCKS[id];
    if (block) return { key, name: block.name, color: block.color, category: block.category || 'Block', blockId: id };
  }
  return null;
}

export function restoreBackpack(data) {
  if (data === undefined) return defaultBackpack();
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('The world contains an invalid backpack.');
  const items = {};
  if (data.items !== undefined) {
    if (!data.items || typeof data.items !== 'object' || Array.isArray(data.items)) throw new Error('The world contains invalid backpack items.');
    const entries = Object.entries(data.items);
    if (entries.length > 600) throw new Error('The world contains too many backpack item types.');
    for (const [key, count] of entries) {
      if (!isValidItemKey(key) || !Number.isInteger(count) || count < 1 || count > MAX_ITEM_STACK) {
        throw new Error('The world contains an invalid backpack item entry.');
      }
      items[key] = count;
    }
  }
  const pickaxe = data.pickaxe ?? 'wood';
  if (!Object.hasOwn(PICKAXE_TIERS, pickaxe)) throw new Error('The world contains an invalid pickaxe tier.');
  const compass = data.compass ?? false;
  const lanternCharm = data.lanternCharm ?? false;
  const fishingRod = data.fishingRod ?? false;
  const starterGiven = data.starterGiven ?? false;
  if (typeof compass !== 'boolean' || typeof lanternCharm !== 'boolean' || typeof fishingRod !== 'boolean' || typeof starterGiven !== 'boolean') throw new Error('The world contains invalid gear flags.');
  const mode = data.mode ?? 'creative';
  if (mode !== 'creative' && mode !== 'adventure') throw new Error('The world contains an invalid play mode.');
  return { items, pickaxe, compass, lanternCharm, fishingRod, starterGiven, mode };
}

export function getItemCount(backpack, key) {
  return backpack?.items?.[key] ?? 0;
}

export function addBackpackItem(backpack, key, amount = 1) {
  if (!isValidItemKey(key) || !Number.isInteger(amount) || amount < 1) return 0;
  const current = backpack.items[key] ?? 0;
  const next = Math.min(MAX_ITEM_STACK, current + amount);
  const added = next - current;
  if (added > 0) backpack.items[key] = next;
  return added;
}

export function consumeBackpackItem(backpack, key, amount = 1) {
  if (!Number.isInteger(amount) || amount < 1) return false;
  const current = backpack.items[key] ?? 0;
  if (current < amount) return false;
  if (current === amount) delete backpack.items[key];
  else backpack.items[key] = current - amount;
  return true;
}

export function totalBackpackCount(backpack) {
  return Object.values(backpack?.items ?? {}).reduce((sum, count) => sum + count, 0);
}

export function collectMinedBlock(backpack, blockId) {
  if (!backpack || !blockId || !BLOCKS[blockId]) return [];
  const oreYield = PICKAXE_TIERS[backpack.pickaxe]?.oreYield ?? 1;
  const awarded = [];
  const give = (key, count) => {
    const added = addBackpackItem(backpack, key, count);
    if (added > 0) {
      const info = itemInfo(key);
      awarded.push({ key, name: info?.name ?? key, count: added });
    }
  };
  if (blockId === WORLD_BLOCKS.coalOre) {
    give('i:coal', oreYield);
    give('b:3', 1);
    return awarded;
  }
  if (blockId === WORLD_BLOCKS.ironOre || blockId === WORLD_BLOCKS.copperOre || blockId === WORLD_BLOCKS.goldOre) {
    give(`b:${blockId}`, oreYield);
    return awarded;
  }
  if (blockId === WORLD_BLOCKS.roughCrystal || blockId === WORLD_BLOCKS.rubyMatrix || blockId === WORLD_BLOCKS.sapphireMatrix || blockId === WORLD_BLOCKS.roseQuartz) {
    give('i:crystal_shard', oreYield);
    give(`b:${blockId}`, 1);
    return awarded;
  }
  const normalized = normalizeBlockItemId(blockId);
  if (normalized) give(`b:${normalized}`, 1);
  return awarded;
}

export function awardDiscoveryLoot(backpack, kind) {
  if (!backpack) return [];
  const drops = kind === 'ruin' ? [['i:ancient_relic', 1], ['i:crystal_shard', 2]]
    : kind === 'village' ? [['i:iron_ingot', 2], ['i:coal', 3]]
      : [['i:copper_ingot', 2], ['i:iron_ingot', 2], ['i:ancient_relic', 1]];
  const awarded = [];
  for (const [key, count] of drops) {
    const added = addBackpackItem(backpack, key, count);
    if (added > 0) awarded.push({ key, name: itemInfo(key).name, count: added });
  }
  return awarded;
}

export function awardHarvestLoot(backpack, cropKind) {
  const key = `i:${cropKind}`;
  if (!Object.hasOwn(SPECIAL_ITEMS, key)) return [];
  const added = addBackpackItem(backpack, key, 2);
  return added > 0 ? [{ key, name: SPECIAL_ITEMS[key].name, count: added }] : [];
}
