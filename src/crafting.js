import { DOOR, FENCE, LANTERN, ROVER_KIT, BUGGY_KIT, ROWBOAT_KIT, SIGN, STAIRS, TORCH, WORLD_BLOCKS } from './blocks.js';
import { PICKAXE_TIERS, addBackpackItem, consumeBackpackItem, getItemCount, itemInfo } from './backpack-state.js';

// Kid-friendly "where do I get that?" hints shown for anything you are missing.
export const ITEM_HINTS = {
  'b:5': 'Chop a tree trunk',
  'b:35': 'Chop a dark pine tree',
  'b:9': 'Craft Oak Planks from Timber',
  'b:3': 'Mine gray stone',
  'b:4': 'Dig sand (deserts and beaches)',
  'i:stick': 'Craft Sticks from Oak Planks',
  'i:coal': 'Mine black Coal Seam underground',
  'i:iron_ingot': 'Smelt Iron Ore with coal',
  'i:copper_ingot': 'Smelt Copper Ore with coal',
  'i:gold_ingot': 'Smelt Gold Ore with coal',
  'i:crystal_shard': 'Mine glowing crystals deep down',
  'b:21': 'Craft Clear Glass from sand',
};
for (const [key, hint] of [[`b:${WORLD_BLOCKS.ironOre}`, 'Mine rusty Iron Ore underground'], [`b:${WORLD_BLOCKS.copperOre}`, 'Mine orange Copper Ore underground'], [`b:${WORLD_BLOCKS.goldOre}`, 'Mine yellow Gold Ore deep down'], [`b:${TORCH}`, 'Craft Torches from sticks and coal']]) ITEM_HINTS[key] = hint;

/** What is still missing for a recipe: [{ key, have, need, short, hint }]. */
export function missingIngredients(backpack, recipe, times = 1) {
  return recipe.inputs.map(([key, need]) => {
    const have = getItemCount(backpack, key);
    return { key, have, need: need * times, short: Math.max(0, need * times - have), hint: ITEM_HINTS[key] ?? null };
  }).filter(entry => entry.short > 0);
}

/** Recipes you can make right now, best first (used for the bench's default tab). */
export function craftableRecipes(backpack) {
  return RECIPES.filter(recipe => canCraft(backpack, recipe.id, 1));
}

export const RECIPES = [
  // Basics
  { id: 'oak_planks', name: 'Oak Planks', category: 'Basics', inputs: [['b:5', 1]], output: ['b:9', 4], description: 'Split timber logs into versatile building planks.' },
  { id: 'dark_planks', name: 'Dark Planks', category: 'Basics', inputs: [['b:35', 1]], output: ['b:10', 4], description: 'Mill dark pine timber into deep-toned planks.' },
  { id: 'sticks', name: 'Wooden Sticks', category: 'Basics', inputs: [['b:9', 2]], output: ['i:stick', 4], description: 'Essential handles for tools, torches and signs.' },
  { id: 'torches', name: 'Torches', category: 'Basics', inputs: [['i:stick', 1], ['i:coal', 1]], output: ['b:' + TORCH, 4], description: 'Warm cave and night lighting.' },
  { id: 'workbench', name: 'Workshop Bench', category: 'Basics', inputs: [['b:9', 4]], output: ['b:' + WORLD_BLOCKS.workshopBench, 1], description: 'Place anywhere and press E to craft.' },

  // Smelting & Refining
  { id: 'iron_ingot', name: 'Iron Ingots', category: 'Smelting', inputs: [['b:' + WORLD_BLOCKS.ironOre, 1], ['i:coal', 1]], output: ['i:iron_ingot', 2], description: 'Refine raw iron ore into strong ingots.' },
  { id: 'copper_ingot', name: 'Copper Ingots', category: 'Smelting', inputs: [['b:' + WORLD_BLOCKS.copperOre, 1], ['i:coal', 1]], output: ['i:copper_ingot', 2], description: 'Smelt copper ore for lanterns and kits.' },
  { id: 'gold_ingot', name: 'Gold Ingots', category: 'Smelting', inputs: [['b:' + WORLD_BLOCKS.goldOre, 1], ['i:coal', 1]], output: ['i:gold_ingot', 2], description: 'Pure gold for compasses and fine gear.' },
  { id: 'glass', name: 'Clear Glass', category: 'Smelting', inputs: [['b:4', 2], ['i:coal', 1]], output: ['b:21', 4], description: 'Fuse desert or riverbank sand into windows.' },
  { id: 'brick', name: 'Fired Brick', category: 'Smelting', inputs: [['b:3', 2], ['i:coal', 1]], output: ['b:7', 4], description: 'Kiln-fire stone into warm masonry bricks.' },
  { id: 'amethyst', name: 'Cut Amethyst', category: 'Smelting', inputs: [['i:crystal_shard', 2], ['i:coal', 1]], output: ['b:31', 2], description: 'Polish crystal shards into luminous amethyst blocks.' },

  // Tools & Gear
  { id: 'stone_pickaxe', name: 'Stone Pickaxe', category: 'Tools & Gear', inputs: [['b:3', 3], ['i:stick', 2]], gear: { pickaxe: 'stone' }, description: 'Extends mining reach to 7 blocks.' },
  { id: 'iron_pickaxe', name: 'Iron Pickaxe', category: 'Tools & Gear', inputs: [['i:iron_ingot', 3], ['i:stick', 2]], gear: { pickaxe: 'iron' }, description: '8-block reach and 2× ore & crystal drops.' },
  { id: 'crystal_pickaxe', name: 'Crystal Pickaxe', category: 'Tools & Gear', inputs: [['i:crystal_shard', 3], ['i:iron_ingot', 2], ['i:stick', 2]], gear: { pickaxe: 'crystal' }, description: '9.5-block reach and 3× ore & crystal drops.' },
  { id: 'explorer_compass', name: "Explorer's Compass", category: 'Tools & Gear', inputs: [['i:iron_ingot', 2], ['i:gold_ingot', 1], ['i:crystal_shard', 1]], gear: { compass: true }, description: 'Shows bearing and distance to the nearest undiscovered landmark.' },
  { id: 'lantern_charm', name: 'Lantern Charm', category: 'Tools & Gear', inputs: [['i:copper_ingot', 2], ['b:21', 1], ['b:' + TORCH, 1]], gear: { lanternCharm: true }, description: 'Casts a warm personal glow in dark caves and at night.' },
  { id: 'fishing_rod', name: 'Fishing Rod', category: 'Tools & Gear', inputs: [['i:stick', 3], ['i:copper_ingot', 1]], gear: { fishingRod: true }, description: 'Cast into any river or lake (E) to catch fish and sunken treasures.' },

  // Building & Kits
  { id: 'timber_door', name: 'Timber Door', category: 'Building & Kits', inputs: [['b:9', 6]], output: ['b:' + DOOR, 2], description: 'Sturdy swinging doorway for your builds.' },
  { id: 'oak_fence', name: 'Oak Fence', category: 'Building & Kits', inputs: [['b:9', 4], ['i:stick', 2]], output: ['b:' + FENCE, 6], description: 'Connects automatically around yards and gardens.' },
  { id: 'oak_stairs', name: 'Oak Stairs', category: 'Building & Kits', inputs: [['b:9', 6]], output: ['b:' + STAIRS, 4], description: 'Smooth half-step stairs for climbing.' },
  { id: 'copper_lantern', name: 'Copper Lantern', category: 'Building & Kits', inputs: [['i:copper_ingot', 2], ['b:21', 1], ['b:' + TORCH, 1]], output: ['b:' + LANTERN, 2], description: 'Bright, decorative lantern for streets and rooms.' },
  { id: 'standing_sign', name: 'Standing Sign', category: 'Building & Kits', inputs: [['b:9', 3], ['i:stick', 1]], output: ['b:' + SIGN, 2], description: 'Label trails, workshops and villages.' },
  { id: 'storage_chest', name: 'Storage Crate', category: 'Building & Kits', inputs: [['b:9', 8]], output: ['b:' + WORLD_BLOCKS.shippingCrate, 1], description: 'Place in your base and press E to store items.' },
  { id: 'waystone', name: 'Waystone Pedestal', category: 'Building & Kits', inputs: [['b:3', 4], ['i:crystal_shard', 2], ['i:gold_ingot', 1]], output: ['b:' + WORLD_BLOCKS.displayPedestal, 1], description: 'Place and name to fast-travel across your world.' },
  { id: 'rover_kit', name: 'Rover Kit', category: 'Building & Kits', inputs: [['i:iron_ingot', 4], ['i:copper_ingot', 2], ['b:9', 4]], output: ['b:' + ROVER_KIT, 1], description: 'Craft a rover kit for fast overland exploration.' },
  { id: 'buggy_kit', name: 'Trail Buggy Kit', category: 'Building & Kits', inputs: [['i:iron_ingot', 3], ['i:gold_ingot', 2], ['b:9', 4]], output: ['b:' + BUGGY_KIT, 1], description: 'Nimble high-speed buggy for forest and mountain trails.' },
  { id: 'rowboat_kit', name: 'Rowboat Kit', category: 'Building & Kits', inputs: [['b:9', 5], ['i:stick', 2]], output: ['b:' + ROWBOAT_KIT, 1], description: 'Wooden rowboat for exploring rivers and lakes.' },
];

export function recipeById(id) {
  return RECIPES.find(recipe => recipe.id === id) ?? null;
}

export function isGearOwned(backpack, recipe) {
  if (!recipe.gear) return false;
  if (recipe.gear.pickaxe) {
    return (PICKAXE_TIERS[backpack.pickaxe]?.order ?? 0) >= PICKAXE_TIERS[recipe.gear.pickaxe].order;
  }
  if (recipe.gear.compass) return Boolean(backpack.compass);
  if (recipe.gear.lanternCharm) return Boolean(backpack.lanternCharm);
  if (recipe.gear.fishingRod) return Boolean(backpack.fishingRod);
  return false;
}

export function canCraft(backpack, recipeId, times = 1) {
  const recipe = recipeById(recipeId);
  if (!recipe || !backpack || !Number.isInteger(times) || times < 1) return false;
  if (recipe.gear) {
    if (times !== 1 || isGearOwned(backpack, recipe)) return false;
  }
  return recipe.inputs.every(([key, need]) => getItemCount(backpack, key) >= need * times);
}

export function craftRecipe(backpack, recipeId, times = 1) {
  const recipe = recipeById(recipeId);
  if (!recipe) return { error: 'Unknown recipe.' };
  if (recipe.gear && isGearOwned(backpack, recipe)) return { error: `You already have ${recipe.name}.` };
  if (!canCraft(backpack, recipeId, times)) return { error: `Gather more ingredients to craft ${recipe.name}.` };

  for (const [key, need] of recipe.inputs) consumeBackpackItem(backpack, key, need * times);

  if (recipe.gear) {
    if (recipe.gear.pickaxe) backpack.pickaxe = recipe.gear.pickaxe;
    if (recipe.gear.compass) backpack.compass = true;
    if (recipe.gear.lanternCharm) backpack.lanternCharm = true;
    if (recipe.gear.fishingRod) backpack.fishingRod = true;
    return { crafted: recipe.name, gear: recipe.gear, count: 1 };
  }

  const [outKey, outCount] = recipe.output;
  const total = outCount * times;
  addBackpackItem(backpack, outKey, total);
  const info = itemInfo(outKey);
  return { crafted: info?.name ?? recipe.name, key: outKey, count: total };
}
