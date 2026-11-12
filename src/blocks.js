// IDs 1-8 are part of the original save format and must stay in this order.
export const BLOCKS = [
  null,
  { name: 'Grass', color: '#91b85c', category: 'Nature', texture: 'grass' },
  { name: 'Earth', color: '#a77954', category: 'Terrain', texture: 'noise' },
  { name: 'Stone', color: '#98a3a2', category: 'Stone', texture: 'noise' },
  { name: 'Sand', color: '#e5d3a0', category: 'Terrain', texture: 'sand' },
  { name: 'Timber', color: '#b58a57', category: 'Wood', texture: 'log' },
  { name: 'Leaves', color: '#5e9255', category: 'Nature', texture: 'leaves' },
  { name: 'Brick', color: '#bd7961', category: 'Masonry', texture: 'brick' },
  { name: 'Marble', color: '#dfddd1', category: 'Stone', texture: 'marble' },
  { name: 'Oak Planks', color: '#bc935f', category: 'Wood', texture: 'planks' },
  { name: 'Dark Planks', color: '#725140', category: 'Wood', texture: 'planks' },
  { name: 'Birch Planks', color: '#dfc995', category: 'Wood', texture: 'planks' },
  { name: 'Cobblestone', color: '#7a8584', category: 'Stone', texture: 'cobble' },
  { name: 'Mossy Stone', color: '#78927a', category: 'Stone', texture: 'moss' },
  { name: 'Slate', color: '#505e6d', category: 'Stone', texture: 'noise' },
  { name: 'Limestone', color: '#d5c6a5', category: 'Stone', texture: 'noise' },
  { name: 'Sandstone', color: '#dbc18a', category: 'Masonry', texture: 'brick' },
  { name: 'Red Sand', color: '#c58a63', category: 'Terrain', texture: 'sand' },
  { name: 'Gravel', color: '#99938e', category: 'Terrain', texture: 'cobble' },
  { name: 'Snow', color: '#e9f2ee', category: 'Nature', texture: 'sand' },
  { name: 'Ice', color: '#b0e1e9', category: 'Windows', texture: 'ice', transparent: true },
  { name: 'Glass', color: '#c2e9ed', category: 'Windows', texture: 'glass', transparent: true },
  { name: 'Amber Glass', color: '#f0c779', category: 'Windows', texture: 'glass', transparent: true },
  { name: 'Blue Glass', color: '#73b3da', category: 'Windows', texture: 'glass', transparent: true },
  { name: 'Red Brick', color: '#965d50', category: 'Masonry', texture: 'brick' },
  { name: 'White Brick', color: '#d9d4c3', category: 'Masonry', texture: 'brick' },
  { name: 'Roof Tiles', color: '#87a0a9', category: 'Masonry', texture: 'tiles' },
  { name: 'Terracotta', color: '#b87860', category: 'Masonry', texture: 'noise' },
  { name: 'Copper', color: '#b57650', category: 'Metal & Gems', texture: 'metal' },
  { name: 'Iron', color: '#b1bcc4', category: 'Metal & Gems', texture: 'metal' },
  { name: 'Gold', color: '#e4c36b', category: 'Metal & Gems', texture: 'metal' },
  { name: 'Amethyst', color: '#a18cc2', category: 'Metal & Gems', texture: 'gem' },
  { name: 'Basalt', color: '#464951', category: 'Stone', texture: 'noise' },
  { name: 'Flower Meadow', color: '#82a95e', category: 'Nature', texture: 'flowers' },
  { name: 'Hedge', color: '#42865c', category: 'Nature', texture: 'leaves' },
  { name: 'Dark Timber', color: '#735539', category: 'Wood', texture: 'log' },
  { name: 'Polished Marble', color: '#f0e9dc', category: 'Stone', texture: 'marble' },
];

export const DOOR = BLOCKS.length;
for (let orientation = 0; orientation < 4; orientation++) {
  for (const open of [false, true]) for (const upper of [false, true]) {
    BLOCKS.push({
      name: 'Timber Door', color: '#b28a54', category: 'Doors', texture: 'door',
      inventory: orientation === 0 && !open && !upper,
      door: { orientation, open, upper },
    });
  }
}
export const doorId = (orientation, open = false, upper = false) => DOOR + orientation * 4 + Number(open) * 2 + Number(upper);
export const doorInfo = block => BLOCKS[block]?.door;
export const STAIRS = BLOCKS.length;
for (let orientation = 0; orientation < 4; orientation++) BLOCKS.push({
  name: 'Oak Stairs', color: '#bc935f', category: 'Shapes', texture: 'planks',
  inventory: orientation === 0, stairs: orientation,
});
export const SLAB = BLOCKS.length;
BLOCKS.push({ name: 'Oak Slab', color: '#bc935f', category: 'Shapes', texture: 'planks', slab: true });
export const STONE_SLAB = BLOCKS.length;
BLOCKS.push({ name: 'Stone Slab', color: '#98a3a2', category: 'Shapes', texture: 'noise', slab: true });
export const FENCE = BLOCKS.length;
BLOCKS.push({ name: 'Oak Fence', color: '#bc935f', category: 'Shapes', texture: 'planks', fence: true });
export const TORCH = BLOCKS.length;
BLOCKS.push({ name: 'Torch', color: '#f5bc63', category: 'Lighting', texture: 'torch', solid: false });
const FULL = { min: [0, 0, 0], max: [1, 1, 1] };
export function blockBounds(block) {
  if (!block) return null;
  if (BLOCKS[block].slab) return { min: [0, 0, 0], max: [1, 0.5, 1] };
  if (block === TORCH) return { min: [0.375, 0, 0.375], max: [0.625, 0.875, 0.625] };
  const door = doorInfo(block);
  if (!door) return FULL;
  const { orientation, open } = door;
  if (!open) return orientation % 2 === 0
    ? { min: [0, 0, 0.4375], max: [1, 1, 0.5625] }
    : { min: [0.4375, 0, 0], max: [0.5625, 1, 1] };
  if (orientation === 0) return { min: [0, 0, 0], max: [0.125, 1, 1] };
  if (orientation === 1) return { min: [0, 0, 0.875], max: [1, 1, 1] };
  if (orientation === 2) return { min: [0.875, 0, 0], max: [1, 1, 1] };
  return { min: [0, 0, 0], max: [1, 1, 0.125] };
}

export function blockShapes(block, world, x = 0, y = 0, z = 0) {
  if (!block) return [];
  const definition = BLOCKS[block];
  if (definition.stairs !== undefined) {
    const upper = [
      { min: [0, 0.5, 0], max: [1, 1, 0.5] },
      { min: [0, 0.5, 0], max: [0.5, 1, 1] },
      { min: [0, 0.5, 0.5], max: [1, 1, 1] },
      { min: [0.5, 0.5, 0], max: [1, 1, 1] },
    ][definition.stairs];
    return [{ min: [0, 0, 0], max: [1, 0.5, 1] }, upper];
  }
  if (definition.fence) {
    const shapes = [{ min: [0.375, 0, 0.375], max: [0.625, 1, 0.625] }];
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const neighbor = BLOCKS[world?.get(x + dx, y, z + dz)];
      if (!neighbor || !(neighbor.fence || !neighbor.door && !neighbor.slab && neighbor.stairs === undefined && neighbor.solid !== false)) continue;
      for (const height of [0.3, 0.7]) shapes.push({
        min: [dx < 0 ? 0 : 0.4375, height, dz < 0 ? 0 : 0.4375],
        max: [dx > 0 ? 1 : 0.5625, height + 0.15, dz > 0 ? 1 : 0.5625],
      });
    }
    return shapes;
  }
  if (block === TORCH) return [
    { min: [0.4375, 0, 0.4375], max: [0.5625, 0.65, 0.5625] },
    { min: [0.375, 0.65, 0.375], max: [0.625, 0.875, 0.625], emissive: true },
  ];
  return [blockBounds(block)];
}

export function isFullBlock(block) {
  const definition = BLOCKS[block];
  return Boolean(definition && !definition.door && !definition.slab && !definition.fence && definition.stairs === undefined && definition.solid !== false);
}
