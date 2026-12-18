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
BLOCKS.push({ name: 'Torch', color: '#f5bc63', category: 'Lighting', texture: 'torch', solid: false, light: true, floorSupport: true });
const FULL = { min: [0, 0, 0], max: [1, 1, 1] };
export function blockBounds(block) {
  if (!block) return null;
  if (!BLOCKS[block] || BLOCKS[block].spawnVehicle) return null;
  if (BLOCKS[block].parts) {
    const parts = blockShapes(block);
    return { min: [0, 1, 2].map(a => Math.min(...parts.map(p => p.min[a]))), max: [0, 1, 2].map(a => Math.max(...parts.map(p => p.max[a]))) };
  }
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
  if (!block || !BLOCKS[block] || BLOCKS[block].spawnVehicle) return [];
  const definition = BLOCKS[block];
  if (definition.parts) return definition.parts.map(part => rotatePart(part, definition.orientation ?? 0));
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
      const gateConnects = neighbor?.gate && neighbor.gate.orientation % 2 === (dx ? 0 : 1);
      if (!neighbor || !(neighbor.fence || gateConnects || isFullBlock(world.get(x + dx, y, z + dz)))) continue;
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
  return Boolean(definition && !definition.spawnVehicle && !definition.parts && !definition.door && !definition.slab && !definition.fence && definition.stairs === undefined && definition.solid !== false);
}

const box = (x, y, z, X, Y, Z, extra = {}) => ({ min: [x, y, z], max: [X, Y, Z], ...extra });
function rotatePart(part, orientation) {
  let { min, max } = part;
  for (let turn = 0; turn < orientation; turn++) {
    [min, max] = [[min[2], min[1], 1 - max[0]], [max[2], max[1], 1 - min[0]]];
  }
  return { ...part, min, max };
}
const legs = [0.08, 0.76].flatMap(x => [0.08, 0.76].map(z => box(x, 0, z, x + 0.16, 0.7, z + 0.16)));
const FORMS = {
  table: [box(0, 0.7, 0, 1, 0.84, 1), ...legs],
  chair: [box(0.08, 0.4, 0.08, 0.92, 0.54, 0.92), box(0.08, 0.54, 0.78, 0.92, 1, 0.94), ...legs.map(p => ({ ...p, max: [p.max[0], 0.4, p.max[2]] }))],
  bed: [box(0.05, 0.14, 0.03, 0.95, 0.4, 0.97), box(0.12, 0.4, 0.08, 0.88, 0.52, 0.32), box(0.05, 0, 0.03, 0.18, 0.14, 0.97), box(0.82, 0, 0.03, 0.95, 0.14, 0.97)],
  bookcase: [box(0, 0, 0.78, 1, 1, 1), box(0, 0, 0, 0.12, 1, 0.78), box(0.88, 0, 0, 1, 1, 0.78), ...[0, 0.45, 0.9].map(y => box(0.12, y, 0, 0.88, y + 0.1, 0.78))],
  lantern: [box(0.25, 0, 0.25, 0.75, 0.1, 0.75), box(0.32, 0.1, 0.32, 0.68, 0.65, 0.68, { emissive: true }), box(0.25, 0.65, 0.25, 0.75, 0.75, 0.75), box(0.43, 0.75, 0.43, 0.57, 0.95, 0.57)],
  sign: [box(0.44, 0, 0.44, 0.56, 0.5, 0.56), box(0.05, 0.45, 0.42, 0.95, 0.95, 0.58)],
  ladder: [box(0.14, 0, 0.88, 0.24, 1, 1), box(0.76, 0, 0.88, 0.86, 1, 1), ...[0.12, 0.37, 0.62, 0.87].map(y => box(0.24, y, 0.88, 0.76, y + 0.08, 0.98))],
  gate: [box(0, 0, 0.4, 0.12, 1, 0.6), box(0.88, 0, 0.4, 1, 1, 0.6), box(0.12, 0.28, 0.44, 0.88, 0.42, 0.56), box(0.12, 0.68, 0.44, 0.88, 0.82, 0.56)],
  openGate: [box(0, 0, 0.4, 0.12, 1, 0.6), box(0.88, 0, 0.4, 1, 1, 0.6), box(0.02, 0.28, 0.02, 0.14, 0.42, 0.88), box(0.02, 0.68, 0.02, 0.14, 0.82, 0.88)],
  beam: [box(0.3, 0, 0.3, 0.7, 1, 0.7)],
  pane: [box(0, 0, 0.44, 1, 1, 0.56)],
  cushion: [box(0.05, 0, 0.05, 0.95, 0.24, 0.95)],
  pot: [box(0.23, 0, 0.23, 0.77, 0.35, 0.77), box(0.42, 0.35, 0.42, 0.58, 0.8, 0.58), box(0.16, 0.55, 0.2, 0.84, 0.75, 0.8)],
  bench: [box(0, 0.42, 0.18, 1, 0.55, 0.82), box(0.08, 0, 0.25, 0.23, 0.42, 0.75), box(0.77, 0, 0.25, 0.92, 0.42, 0.75)],
  pipe: [box(0.32, 0, 0.32, 0.68, 1, 0.68), box(0.25, 0, 0.25, 0.75, 0.12, 0.75), box(0.25, 0.88, 0.25, 0.75, 1, 0.75)],
  tank: [box(0.12, 0.1, 0.12, 0.88, 0.88, 0.88), box(0.3, 0.88, 0.3, 0.7, 1, 0.7), box(0.18, 0, 0.18, 0.82, 0.1, 0.82)],
  vent: [box(0.05, 0, 0.05, 0.95, 0.25, 0.95), ...[0.16, 0.36, 0.56, 0.76].map(x => box(x, 0.25, 0.1, x + 0.07, 0.45, 0.9))],
  machine: [box(0.08, 0, 0.12, 0.92, 0.85, 0.92), box(0.32, 0.32, 0, 0.68, 0.65, 0.12), box(0.2, 0.85, 0.3, 0.8, 0.95, 0.8)],
  conveyor: [box(0, 0.25, 0, 1, 0.4, 1), box(0.02, 0, 0.1, 0.16, 0.25, 0.9), box(0.84, 0, 0.1, 0.98, 0.25, 0.9)],
  bin: [box(0, 0, 0, 1, 0.12, 1), box(0, 0.12, 0, 0.12, 0.8, 1), box(0.88, 0.12, 0, 1, 0.8, 1), box(0.12, 0.12, 0.88, 0.88, 0.8, 1), box(0.12, 0.12, 0, 0.88, 0.48, 0.12)],
  desk: [box(0, 0.72, 0, 1, 0.86, 0.85), box(0.04, 0, 0.08, 0.32, 0.72, 0.8), box(0.84, 0, 0.08, 0.96, 0.72, 0.8)],
  sofa: [box(0.04, 0.12, 0.08, 0.96, 0.5, 0.92), box(0.04, 0.5, 0.76, 0.96, 0.94, 0.96), box(0, 0.35, 0.08, 0.16, 0.72, 0.8), box(0.84, 0.35, 0.08, 1, 0.72, 0.8)],
  cabinet: [box(0.05, 0.08, 0.15, 0.95, 0.92, 0.95), box(0.2, 0.42, 0.08, 0.3, 0.52, 0.15), box(0.7, 0.42, 0.08, 0.8, 0.52, 0.15)],
  sink: [box(0, 0, 0.12, 1, 0.66, 0.92), box(0, 0.66, 0.08, 0.15, 0.8, 0.96), box(0.85, 0.66, 0.08, 1, 0.8, 0.96), box(0.15, 0.66, 0.08, 0.85, 0.8, 0.22), box(0.15, 0.66, 0.8, 0.85, 0.8, 0.96), box(0.45, 0.8, 0.82, 0.55, 1, 0.92)],
  easel: [box(0.12, 0, 0.5, 0.23, 0.8, 0.66), box(0.77, 0, 0.5, 0.88, 0.8, 0.66), box(0.05, 0.36, 0.4, 0.95, 0.94, 0.52)],
  clock: [box(0.27, 0, 0.3, 0.73, 0.15, 0.7), box(0.36, 0.15, 0.38, 0.64, 0.58, 0.62), box(0.15, 0.58, 0.33, 0.85, 1, 0.67)],
  rack: [box(0.44, 0, 0.44, 0.56, 1, 0.56), box(0.12, 0, 0.12, 0.88, 0.1, 0.88), box(0.1, 0.74, 0.43, 0.9, 0.84, 0.57)],
  counter: [box(0.03, 0, 0.15, 0.97, 0.72, 0.95), box(0, 0.72, 0, 1, 0.86, 1)],
  oven: [box(0.08, 0, 0.12, 0.92, 0.8, 0.95), box(0.17, 0.2, 0.05, 0.83, 0.6, 0.12), box(0.15, 0.8, 0.2, 0.4, 0.85, 0.45), box(0.6, 0.8, 0.55, 0.85, 0.85, 0.8)],
  fountain: [box(0, 0, 0, 1, 0.18, 1), box(0, 0.18, 0, 0.12, 0.38, 1), box(0.88, 0.18, 0, 1, 0.38, 1), box(0.12, 0.18, 0, 0.88, 0.38, 0.12), box(0.12, 0.18, 0.88, 0.88, 0.38, 1), box(0.4, 0.18, 0.4, 0.6, 0.9, 0.6)],
  pedestal: [box(0.12, 0, 0.12, 0.88, 0.12, 0.88), box(0.3, 0.12, 0.3, 0.7, 0.8, 0.7), box(0.05, 0.8, 0.05, 0.95, 0.95, 0.95)],
  crate: [box(0.05, 0, 0.05, 0.95, 0.82, 0.95), box(0, 0.12, 0, 1, 0.24, 1), box(0, 0.62, 0, 1, 0.74, 1)],
  pallet: [box(0.08, 0, 0.12, 0.22, 0.15, 0.88), box(0.78, 0, 0.12, 0.92, 0.15, 0.88), ...[0, 0.24, 0.48, 0.72].map(z => box(0, 0.15, z, 1, 0.25, z + 0.18))],
  workbench: [box(0, 0.65, 0, 1, 0.82, 1), ...legs, box(0.72, 0.82, 0.08, 0.94, 1, 0.4)],
};
function add(name, color, category, texture = 'noise', extra = {}) {
  const id = BLOCKS.length;
  BLOCKS.push({ name, color, category, texture, ...extra });
  return id;
}
function object(name, color, category, form, extra = {}, texture = 'planks') {
  // Orientation rotates local AABBs: front -Z, -X, +Z, +X. Only decor needs a full floor;
  // structural panes, posts and pipes remain stackable like other building materials.
  const baseId = BLOCKS.length, variants = [];
  const states = form === 'gate' ? 2 : 1;
  const top = form === 'conveyor' ? 0.4 : form === 'bin' ? 0.8 : 0.95;
  const arrow = extra.machine ? [
    box(0.46, top, 0.3, 0.54, top + 0.025, 0.72, { emissive: true }),
    box(0.35, top, 0.3, 0.65, top + 0.025, 0.38, { emissive: true }),
    box(0.4, top, 0.22, 0.6, top + 0.025, 0.3, { emissive: true }),
    box(0.46, top, 0.16, 0.54, top + 0.025, 0.22, { emissive: true }),
  ] : [];
  for (let orientation = 0; orientation < 4; orientation++) for (let state = 0; state < states; state++) {
    variants.push(BLOCKS.length);
    add(name, color, category, texture, {
      ...extra, parts: [...FORMS[state ? 'openGate' : form], ...arrow], orientation, baseId,
      inventory: orientation === 0 && state === 0, variants,
      floorSupport: Boolean(extra.furniture || extra.light || extra.sign || extra.machine || form === 'gate' || form === 'tank' || form === 'vent'),
      ...(form === 'gate' ? { gate: { orientation, open: Boolean(state) } } : {}),
    });
  }
  return baseId;
}
function stairs(name, color, category, texture) {
  const baseId = BLOCKS.length, variants = [];
  for (let orientation = 0; orientation < 4; orientation++) {
    variants.push(BLOCKS.length);
    add(name, color, category, texture, { stairs: orientation, orientation, baseId, variants, inventory: orientation === 0 });
  }
  return baseId;
}
function road(name, color, texture) {
  const baseId = BLOCKS.length, variants = [];
  for (let orientation = 0; orientation < 4; orientation++) {
    variants.push(BLOCKS.length);
    add(name, color, 'Streets', texture, { orientation, textureOrientation: orientation, baseId, variants, inventory: orientation === 0 });
  }
}
export const TABLE = object('Oak Table', '#bc935f', 'Furniture', 'table', { furniture: 'table' });
export const CHAIR = object('Oak Chair', '#bc935f', 'Furniture', 'chair', { furniture: 'chair' });
export const BED = object('Camp Bed', '#8eaa96', 'Furniture', 'bed', { furniture: 'bed' }, 'cloth');
export const BOOKCASE = object('Library Bookcase', '#a97c4b', 'Furniture', 'bookcase', { furniture: 'bookcase' }, 'books');
export const LANTERN = object('Copper Lantern', '#e6bb68', 'Lighting', 'lantern', { lantern: true, light: true }, 'metal');
export const SIGN = object('Standing Sign', '#c5a16b', 'Signs', 'sign', { sign: true });
export const LADDER = object('Wall Ladder', '#b08a54', 'Access', 'ladder', { ladder: true, solid: false });
export const GATE = object('Garden Gate', '#ad8755', 'Access', 'gate');
export const ROVER_KIT = add('Rover Kit', '#dcac4f', 'Vehicles', 'machine', { spawnVehicle: true, solid: false });
export const GENERATOR = object('Generator', '#dfad4e', 'Factory', 'machine', { machine: 'generator' }, 'machine');
export const EXTRACTOR = object('Extractor', '#929cb7', 'Factory', 'machine', { machine: 'extractor' }, 'machine');
export const CONVEYOR = object('Conveyor', '#667580', 'Factory', 'conveyor', { machine: 'conveyor' }, 'arrow');
export const PROCESSOR = object('Processor', '#78a99b', 'Factory', 'machine', { machine: 'processor' }, 'machine');
export const STORAGE_BIN = object('Storage Bin', '#a98257', 'Factory', 'bin', { machine: 'storage' }, 'arrow');
const ironOre = add('Iron Ore', '#8b7770', 'Resources', 'ore');
const roughCrystal = add('Rough Crystal', '#ae9ac9', 'Resources', 'gem');
export const FACTORY_RESOURCES = { ironOre, roughCrystal, iron: 29, stone: 3, brick: 7, amethyst: 31 };

// Each material family offers building roles, not just renamed cubes.
const woods = [
  ['Cedar', '#b47454'], ['Willow', '#b8aa79'], ['Walnut', '#695142'], ['Maple', '#dab989'],
  ['Pine', '#cab06e'], ['Cherry', '#bb7d72'], ['Ash', '#c4b9a2'], ['Teak', '#9c773e'],
  ['Elm', '#9d8b63'], ['Cypress', '#8a9470'], ['Rosewood', '#824e57'], ['Bamboo', '#bdba6d'],
];
for (const [name, color] of woods) {
  add(`${name} Log`, color, 'Wood', 'log');
  add(`${name} Boards`, color, 'Wood', 'planks');
  object(`${name} Post`, color, 'Wood', 'beam');
  add(`${name} Slab`, color, 'Wood Shapes', 'planks', { slab: true });
  stairs(`${name} Stairs`, color, 'Wood Shapes', 'planks');
  add(`${name} Fence`, color, 'Wood Shapes', 'planks', { fence: true });
  for (const form of ['table', 'chair', 'bookcase']) object(`${name} ${form[0].toUpperCase() + form.slice(1)}`, color, 'Furniture', form, { furniture: form }, form === 'bookcase' ? 'books' : 'planks');
}
const stones = [
  ['Granite', '#a9948a'], ['Diorite', '#c2c6c1'], ['Gabbro', '#586167'], ['Travertine', '#ddcfa9'],
  ['Onyx', '#394f52'], ['Quartzite', '#e4d7ce'], ['Soapstone', '#809593'], ['Pumice', '#bbb6a9'],
  ['Tuff', '#928f74'], ['Chalk', '#eee8d7'], ['Schist', '#7b8292'], ['Gneiss', '#a5a198'],
  ['Porphyry', '#99767a'], ['Blue Limestone', '#899cae'], ['Red Granite', '#a66f61'], ['Serpentine', '#658b74'],
];
for (const [name, color] of stones) {
  add(name, color, 'Stone', 'noise');
  add(`Polished ${name}`, color, 'Stone', 'marble');
  add(`${name} Pavers`, color, 'Masonry', 'tiles');
  add(`${name} Slab`, color, 'Stone Shapes', 'noise', { slab: true });
  object(`${name} Column`, color, 'Stone Shapes', 'pipe', {}, 'marble');
}
for (const [name, color] of [
  ['Ochre', '#c9a157'], ['Russet', '#a75d44'], ['Cream', '#e2d4b4'], ['Charcoal', '#555961'], ['Sage', '#829582'],
  ['Clay', '#c18973'], ['Umber', '#826650'], ['Mist', '#a9bec0'], ['Rose', '#c5979e'], ['Indigo', '#667490'],
]) {
  add(`${name} Masonry`, color, 'Masonry', 'brick');
  add(`${name} Roof Shingles`, color, 'Roofs', 'tiles');
  stairs(`${name} Roof Step`, color, 'Roofs', 'tiles');
  add(`${name} Coping Slab`, color, 'Masonry', 'brick', { slab: true });
}
const palette = [
  ['Ivory', '#eee2cb'], ['Coal', '#414752'], ['Scarlet', '#ba5555'], ['Orange', '#d88c4f'],
  ['Sunflower', '#dfc25a'], ['Lime', '#a8bb59'], ['Forest', '#527b60'], ['Mint', '#91bca5'],
  ['Teal', '#529494'], ['Cyan', '#79bfd1'], ['Navy', '#515f88'], ['Lavender', '#a99bc4'],
  ['Violet', '#8d6ca6'], ['Pink', '#d3a0b2'], ['Cocoa', '#8c6e5f'], ['Silver', '#b3b9bc'],
];
for (const [name, color] of palette) {
  add(`${name} Fabric`, color, 'Textiles', 'cloth');
  object(`${name} Floor Cushion`, color, 'Furniture', 'cushion', { furniture: 'cushion' }, 'cloth');
  add(`${name} Concrete`, color, 'Concrete', 'concrete');
  add(`${name} Window Glass`, color, 'Windows', 'glass', { transparent: true });
  object(`${name} Window Pane`, color, 'Windows', 'pane', { transparent: true }, 'glass');
}
for (const [name, color, texture] of [
  ['Peat', '#655441', 'noise'], ['Silt', '#b0a18a', 'sand'], ['Red Clay', '#af7865', 'noise'],
  ['White Clay', '#d6c9b5', 'noise'], ['Volcanic Ash', '#777a80', 'sand'], ['Coarse Sand', '#c7ae81', 'cobble'],
  ['River Pebbles', '#96a6a7', 'cobble'], ['Dry Soil', '#b18e67', 'noise'], ['Compost', '#594e3c', 'noise'],
  ['Garden Soil', '#6a573f', 'noise'], ['Moss Carpet', '#718a50', 'leaves'], ['Alpine Turf', '#9cb47c', 'leaves'],
]) add(name, color, 'Terrain', texture);
for (const [name, color] of [
  ['Fern', '#55966b'], ['Aloe', '#78a58a'], ['Lavender Plant', '#b1a2c9'], ['Sunflower Plant', '#e1c363'],
  ['Rose Bush', '#bd7385'], ['Bluebell', '#829bcc'], ['Poppy', '#d67d6a'], ['Daisy', '#e0dec4'],
  ['Reed', '#a4b67c'], ['Sage Plant', '#92a997'], ['Dwarf Palm', '#79a879'], ['Juniper', '#628b85'],
  ['Iris', '#aa94bd'], ['Marigold', '#dba35e'], ['Orchid', '#c58eae'], ['Heather', '#ae8cad'],
]) {
  object(`Potted ${name}`, color, 'Garden', 'pot', { furniture: 'plant' }, 'flowers');
}
for (const [name, color] of [
  ['Cedar Foliage', '#5a8963'], ['Willow Foliage', '#91aa65'], ['Cherry Blossom', '#d6a5b1'], ['Autumn Canopy', '#c49b58'],
  ['Pine Needles', '#486c5c'], ['Maple Canopy', '#b87757'], ['Cypress Foliage', '#6c947c'], ['Bamboo Leaves', '#a1b56c'],
  ['Flowering Hedge', '#9dab79'], ['Berry Hedge', '#827e8b'], ['Dry Thatch', '#cdb877'], ['Straw Bale', '#d7bd77'],
]) add(name, color, 'Garden', name.includes('Thatch') || name.includes('Bale') ? 'cloth' : 'leaves');
for (const [name, color, texture] of [
  ['Asphalt', '#50575e', 'noise'], ['Fresh Asphalt', '#333b44', 'noise'], ['Pale Sidewalk', '#c5c2b5', 'tiles'],
  ['Brick Sidewalk', '#b18c79', 'brick'], ['Cobble Street', '#898d8b', 'cobble'], ['Cycle Lane', '#779c84', 'lane'],
  ['Bus Lane', '#b3796c', 'lane'], ['White Center Line', '#61676c', 'lane'], ['Yellow Center Line', '#6a6659', 'yellowLane'],
  ['Double Yellow Line', '#5d6061', 'doubleLane'], ['Zebra Crossing', '#636a70', 'crosswalk'], ['Stop Line', '#5b6267', 'stop'],
  ['Parking Bay', '#626a73', 'parking'], ['Accessible Bay', '#748fb1', 'parking'], ['Road Arrow', '#58606a', 'arrow'],
  ['Road Chevron', '#595e65', 'chevron'], ['Drain Cover', '#758087', 'grate'], ['Utility Cover', '#929397', 'metal'],
]) {
  if (['lane', 'yellowLane', 'doubleLane', 'crosswalk', 'stop', 'parking', 'arrow', 'chevron'].includes(texture)) road(name, color, texture);
  else add(name, color, 'Streets', texture);
}
for (const [name, color] of [['Granite Curb', '#a3a6a0'], ['Concrete Curb', '#bdbbb2'], ['Red Curb', '#be7d6a'], ['Bicycle Divider', '#a0b8a4']]) add(name, color, 'Streets', 'concrete', { slab: true });
for (const [name, form, color, extra] of [
  ['Streetlight', 'lantern', '#b9c9b9', { light: true, lantern: true }],
  ['Bollard', 'beam', '#d6bb65', {}], ['Park Bench', 'bench', '#a88d69', { furniture: 'bench' }],
  ['Bus Stop Sign', 'sign', '#84b2ba', { sign: true }], ['Trail Sign', 'sign', '#a4b578', { sign: true }],
  ['Metal Gate', 'gate', '#85959d', {}], ['Steel Ladder', 'ladder', '#a5b1b8', { ladder: true, solid: false }],
  ['Road Barrier', 'bench', '#d6a768', {}],
]) object(name, color, 'Streets', form, extra, 'metal');
for (const [name, color] of [
  ['Steel', '#95a4b0'], ['Brass', '#c6ad69'], ['Bronze', '#ad8863'], ['Aluminum', '#c8d0d1'],
  ['Weathered Copper', '#719c90'], ['Blackened Iron', '#535e69'], ['Titanium', '#a3a0b3'],
]) {
  add(`${name} Plate`, color, 'Industrial', 'metal');
  object(`${name} Pipe`, color, 'Industrial', 'pipe', {}, 'metal');
  object(`${name} Beam`, color, 'Industrial', 'beam', {}, 'metal');
  object(`${name} Vent`, color, 'Industrial', 'vent', {}, 'grate');
  object(`${name} Tank`, color, 'Industrial', 'tank', {}, 'metal');
}
for (const [name, color, texture] of [
  ['Copper Ore', '#b98565', 'ore'], ['Gold Ore', '#c4b078', 'ore'], ['Coal Seam', '#50545c', 'ore'],
  ['Sulfur Ore', '#c2b36c', 'ore'], ['Tin Ore', '#a0ada8', 'ore'], ['Zinc Ore', '#929fa3', 'ore'],
  ['Ruby Matrix', '#b56e7e', 'gem'], ['Sapphire Matrix', '#6f8bb8', 'gem'], ['Jade', '#7aa88a', 'gem'],
  ['Citrine', '#d4b875', 'gem'], ['Rose Quartz', '#d2a7b0', 'gem'], ['Obsidian', '#4b4b65', 'gem'],
  ['Salt Crystal', '#e3daca', 'gem'], ['Lapis', '#617fa8', 'gem'], ['Malachite', '#6e9a80', 'marble'],
]) add(name, color, 'Resources', texture);
for (const [name, form, color, texture] of [
  ['Writing Desk', 'desk', '#b69b76', 'planks'], ['Linen Sofa', 'sofa', '#a9b5b0', 'cloth'],
  ['Kitchen Cabinet', 'cabinet', '#d2c4a4', 'planks'], ['Ceramic Sink', 'sink', '#d8e1da', 'marble'],
  ['Artist Easel', 'easel', '#bd9864', 'cloth'], ['Standing Clock', 'clock', '#9c7959', 'clock'],
  ['Coat Rack', 'rack', '#a0805f', 'planks'], ['Shop Counter', 'counter', '#bba382', 'planks'],
  ['Cooking Range', 'oven', '#a0a9ad', 'metal'], ['Courtyard Fountain', 'fountain', '#a0b7bc', 'marble'],
  ['Display Pedestal', 'pedestal', '#d5c9b9', 'marble'], ['Shipping Crate', 'crate', '#af9466', 'crate'],
  ['Loading Pallet', 'pallet', '#ac966e', 'planks'], ['Workshop Bench', 'workbench', '#a48c6a', 'metal'],
]) object(name, color, 'Furniture', form, { furniture: form }, texture);

export function orientBlock(baseId, orientation) {
  if (!Number.isInteger(baseId) || !Number.isInteger(orientation) || orientation < 0 || orientation > 3 || !BLOCKS[baseId]) return undefined;
  if (baseId >= STAIRS && baseId < STAIRS + 4) return STAIRS + orientation;
  const definition = BLOCKS[baseId];
  return definition.variants ? definition.variants[orientation * (definition.gate ? 2 : 1)] : baseId;
}
export const gateInfo = block => BLOCKS[block]?.gate;
export function machineDirection(block) {
  return BLOCKS[block]?.machine ? [[0, -1], [-1, 0], [0, 1], [1, 0]][BLOCKS[block].orientation] : undefined;
}
export function ladderSupport(block) {
  return BLOCKS[block]?.ladder ? [[0, 1], [1, 0], [0, -1], [-1, 0]][BLOCKS[block].orientation] : undefined;
}
export function isOnLadder(world, player) {
  for (let x = Math.floor(player.x - 0.4); x <= Math.floor(player.x + 0.4); x++)
    for (let y = Math.floor(player.y); y <= Math.floor(player.y + 1.75); y++)
      for (let z = Math.floor(player.z - 0.4); z <= Math.floor(player.z + 0.4); z++) {
        const id = world.get(x, y, z), support = ladderSupport(id);
        if (!support || !isFullBlock(world.get(x + support[0], y, z + support[1]))) continue;
        if (blockShapes(id).some(p => x + p.min[0] < player.x + 0.4 && x + p.max[0] > player.x - 0.4 &&
          z + p.min[2] < player.z + 0.4 && z + p.max[2] > player.z - 0.4 &&
          y + p.min[1] < player.y + 1.75 && y + p.max[1] > player.y)) return true;
      }
  return false;
}

export const CROP_SEEDS = {};
for (const [kind, name, color, parts] of [
  ['carrot', 'Carrot Seedling', '#e79542', [box(0.42, 0, 0.42, 0.58, 0.18, 0.58), box(0.2, 0.15, 0.43, 0.8, 0.25, 0.57)]],
  ['berry', 'Berry Seedling', '#bc587f', [box(0.3, 0, 0.3, 0.7, 0.28, 0.7), box(0.2, 0.12, 0.2, 0.4, 0.35, 0.4)]],
  ['corn', 'Corn Seedling', '#e4c45c', [box(0.45, 0, 0.45, 0.55, 0.4, 0.55), box(0.18, 0.16, 0.43, 0.82, 0.24, 0.57)]],
]) CROP_SEEDS[kind] = add(name, color, 'Farming', 'grassTop', { crop: kind, floorSupport: true, solid: false, parts });

FORMS.cornerBelt = [...FORMS.conveyor, box(0.7, 0.42, 0.35, 1, 0.47, 0.65, { emissive: true })];
FORMS.splitBelt = [...FORMS.conveyor, box(0.5, 0.42, 0.45, 0.92, 0.47, 0.55, { emissive: true }),
  box(0.72, 0.42, 0.35, 0.82, 0.47, 0.65, { emissive: true }), box(0.82, 0.42, 0.4, 0.95, 0.47, 0.6, { emissive: true })];
export const CONVEYOR_CORNER = object('Conveyor Corner', '#608a94', 'Factory', 'cornerBelt', { machine: 'corner' }, 'arrow');
export const CONVEYOR_SPLITTER = object('Conveyor Splitter', '#b69659', 'Factory', 'splitBelt', { machine: 'splitter' }, 'arrow');
FACTORY_RESOURCES.clay = add('Factory Clay', '#c58d70', 'Resources', 'noise');
FACTORY_RESOURCES.pottery = add('Glazed Pottery', '#7eacb9', 'Resources', 'tiles');
FACTORY_RESOURCES.copperOre = add('Raw Copper Ore', '#bb8868', 'Resources', 'ore');
FACTORY_RESOURCES.copperPlate = add('Copper Sheet', '#bc785b', 'Resources', 'metal');
export const FACTORY_RECIPES = [
  [FACTORY_RESOURCES.ironOre, FACTORY_RESOURCES.iron],
  [FACTORY_RESOURCES.stone, FACTORY_RESOURCES.brick],
  [FACTORY_RESOURCES.roughCrystal, FACTORY_RESOURCES.amethyst],
  [FACTORY_RESOURCES.clay, FACTORY_RESOURCES.pottery],
  [FACTORY_RESOURCES.copperOre, FACTORY_RESOURCES.copperPlate],
];
export function machinePorts(id) {
  const d = BLOCKS[id];
  if (!d?.machine) return null;
  const rotate = ([x, z]) => {
    for (let i = 0; i < d.orientation; i++) [x, z] = [z, -x];
    return [x, z];
  };
  return {
    outputs: (d.machine === 'splitter' ? [[0, -1], [1, 0]] : [[0, -1]]).map(rotate),
    inputs: (d.machine === 'corner' ? [[1, 0]] : [[0, 1]]).map(rotate),
  };
}
export const BUGGY_KIT = add('Trail Buggy Kit', '#78b59b', 'Vehicles', 'machine', { spawnVehicle: 'buggy', solid: false });
export const TRUCK_KIT = add('Delivery Truck Kit', '#c6a164', 'Vehicles', 'crate', { spawnVehicle: 'truck', solid: false });
export const SHALLOW_WATER = add('Wetland Water', '#64a8ae', 'Nature', 'water', { solid: false, transparent: true, water: true });
export const REEDS = add('Wetland Reeds', '#b7b970', 'Nature', 'grassTop', { solid: false, floorSupport: true,
  parts: [box(0.28, 0, 0.38, 0.34, 0.8, 0.44), box(0.56, 0, 0.6, 0.62, 0.95, 0.66), box(0.68, 0, 0.3, 0.74, 0.65, 0.36)] });
export const BLAST_CRATE = add('Blast Crate', '#ca9165', 'Creative tools', 'blastCrate', { blast: true });

// Farm pack: appended after Blast Crate so every earlier ID keeps its meaning.
export const TILLED_EARTH = add('Tilled Earth', '#7b5a3d', 'Farming', 'tilled');
export const SPRINKLER = add('Garden Sprinkler', '#7fb7c4', 'Farming', 'metal', { sprinkler: true, floorSupport: true, parts: [
  box(0.3, 0, 0.3, 0.7, 0.12, 0.7), box(0.44, 0.12, 0.44, 0.56, 0.5, 0.56), box(0.2, 0.5, 0.44, 0.8, 0.58, 0.56), box(0.44, 0.5, 0.2, 0.56, 0.58, 0.8),
] });
export const FEEDING_TROUGH = add('Feeding Trough', '#a98257', 'Farming', 'planks', { trough: true, floorSupport: true, parts: [
  box(0, 0, 0.15, 1, 0.1, 0.85), box(0, 0.1, 0.15, 1, 0.5, 0.25), box(0, 0.1, 0.75, 1, 0.5, 0.85), box(0, 0.1, 0.25, 0.08, 0.5, 0.75),
  box(0.92, 0.1, 0.25, 1, 0.5, 0.75), box(0.08, 0.1, 0.25, 0.92, 0.3, 0.75),
] });
export const FARM_STAND = add('Farm Stand', '#c79a5b', 'Farming', 'planks', { farmStand: true, floorSupport: true, parts: [
  box(0.05, 0, 0.1, 0.95, 0.7, 0.9), box(0, 0.7, 0.05, 1, 0.8, 0.95), box(0.05, 0.8, 0.8, 0.15, 1, 0.9), box(0.85, 0.8, 0.8, 0.95, 1, 0.9),
  box(0.05, 0.95, 0.78, 0.95, 1, 0.92),
] });
export const BARN_WALL = add('Barn Wall', '#a5483c', 'Farming', 'planks');
export const BARN_TRIM = add('Barn Trim', '#ece3cf', 'Farming', 'planks');
export const BARN_ROOF = stairs('Barn Roof', '#6d4b3f', 'Farming', 'tiles');
export const BARN_GATE = object('Barn Gate', '#a5483c', 'Farming', 'gate');
export const isFarmSoil = id => id === 1 || id === 2 || id === TILLED_EARTH;
// Glass windows and panes (not ice) let light reach greenhouse crops.
export const isGreenhouseGlass = id => Boolean(BLOCKS[id]?.transparent && BLOCKS[id].texture === 'glass');
export const ROWBOAT_KIT = add('Rowboat Kit', '#9a6b43', 'Vehicles', 'planks', { spawnVehicle: 'rowboat', solid: false });
export const isWater = id => Boolean(BLOCKS[id]?.water);

const findBlockId = name => BLOCKS.findIndex(b => b && b.name === name && b.inventory !== false);
export const WORLD_BLOCKS = {
  coalOre: findBlockId('Coal Seam'),
  copperOre: findBlockId('Copper Ore'),
  goldOre: findBlockId('Gold Ore'),
  ironOre: FACTORY_RESOURCES.ironOre,
  roughCrystal: FACTORY_RESOURCES.roughCrystal,
  rubyMatrix: findBlockId('Ruby Matrix'),
  sapphireMatrix: findBlockId('Sapphire Matrix'),
  roseQuartz: findBlockId('Rose Quartz'),
  cherryBlossom: findBlockId('Cherry Blossom'),
  pineNeedles: findBlockId('Pine Needles'),
  alpineTurf: findBlockId('Alpine Turf'),
  riverPebbles: findBlockId('River Pebbles'),
  workshopBench: findBlockId('Workshop Bench'),
  shippingCrate: findBlockId('Shipping Crate'),
  displayPedestal: findBlockId('Display Pedestal'),
  mossCarpet: findBlockId('Moss Carpet'),
  autumnCanopy: findBlockId('Autumn Canopy'),
};
