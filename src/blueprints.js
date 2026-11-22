import { BLOCKS, doorId, doorInfo, STAIRS, isFullBlock, ladderSupport } from './blocks.js';
import { collides } from './world.js';
import { cropConditions, CROP_LIMIT } from './farming-state.js';

export const BLUEPRINT_LIMIT = 4096;
export function selectionBounds(a, b) {
  if (![a, b].every(cell => Array.isArray(cell) && cell.length === 3 && cell.every(Number.isInteger))) return { error: 'Select two block corners first.' };
  const min = a.map((v, i) => Math.min(v, b[i])), size = a.map((v, i) => Math.abs(v - b[i]) + 1);
  if (size.some(v => v > 32) || size.reduce((a, b) => a * b) > BLUEPRINT_LIMIT) return { error: 'Select at most 4096 cells, with no side longer than 32 blocks.' };
  return { min, size };
}
export function rotateBlock(id, turns) {
  const d = BLOCKS[id], door = doorInfo(id);
  if (door) return doorId((door.orientation + turns) % 4, door.open, door.upper);
  if (id >= STAIRS && id < STAIRS + 4) return STAIRS + (id - STAIRS + turns) % 4;
  if (d.variants) return d.variants[((d.orientation + turns) % 4) * (d.gate ? 2 : 1) + Number(d.gate?.open ?? false)];
  return id;
}
export function copyBlueprint(world, a, b) {
  const bounds = selectionBounds(a, b);
  if (bounds.error) return bounds;
  const { min, size } = bounds, cells = [];
  for (let x = 0; x < size[0]; x++) for (let y = 0; y < size[1]; y++) for (let z = 0; z < size[2]; z++) {
    const p = [x, y, z].map((v, i) => v + min[i]);
    if (!world.inBounds(...p) || p[1] === 0) return { error: 'Selection must stay inside the world and above its foundation.' };
    const id = world.get(...p);
    if (id) cells.push({ cell: [x, y, z], id, text: world.getSignText(...p) });
  }
  const map = new Map(cells.map(c => [c.cell.join(','), c.id]));
  for (const { cell: [x, y, z], id } of cells) {
    const door = doorInfo(id);
    if (door && map.get([x, y + (door.upper ? -1 : 1), z].join(',')) !== doorId(door.orientation, door.open, !door.upper)) return { error: 'Include both halves of every door in the selection.' };
  }
  if (!cells.length) return { error: 'The selection contains no blocks.' };
  return { size, cells };
}
export function blueprintPlacement(blueprint, origin, turns = 0) {
  let size = [...blueprint.size];
  let cells = blueprint.cells.map(c => ({ ...c, cell: [...c.cell], id: rotateBlock(c.id, turns) }));
  for (let t = 0; t < turns; t++) {
    cells = cells.map(c => ({ ...c, cell: [c.cell[2], c.cell[1], size[0] - 1 - c.cell[0]] }));
    size = [size[2], size[1], size[0]];
  }
  return { size, cells: cells.map(c => ({ ...c, cell: c.cell.map((v, i) => v + origin[i]) })) };
}
export function pasteBlueprint(world, blueprint, origin, turns, player, { blocksCell = () => false, machineCount = 0 } = {}) {
  if (!blueprint?.cells || !origin?.every(Number.isInteger) || !Number.isInteger(turns) || turns < 0 || turns > 3) return { error: 'Copy a selection and choose a valid placement first.' };
  const { cells } = blueprintPlacement(blueprint, origin, turns);
  if (machineCount + cells.filter(c => BLOCKS[c.id].machine).length > 256) return { error: 'Paste would exceed the 256-machine world limit.' };
  const map = new Map(cells.map(c => [c.cell.join(','), c.id]));
  const get = (...p) => map.get(p.join(',')) ?? world.get(...p);
  for (const { cell: [x, y, z], id } of cells) {
    if (y <= 0 || !world.inBounds(x, y, z)) return { error: 'The entire paste must fit inside the world, above the foundation.' };
    if (world.get(x, y, z)) return { error: 'Destination blocked. Clear space or choose another position; no blocks were replaced.' };
    if (blocksCell(x, y, z, id)) return { error: 'Move the vehicle out of the paste area.' };
    const d = BLOCKS[id], wall = ladderSupport(id);
    if ((d.floorSupport || d.door && !d.door.upper) && !isFullBlock(get(x, y - 1, z))) return { error: 'Include supports or paste onto a full solid floor.' };
    if (wall && !isFullBlock(get(x + wall[0], y, z + wall[1]))) return { error: 'The rotated ladder needs a full solid wall support.' };
  }
  const preview = Object.create(world);
  preview.get = get;
  const cropCells = cells.filter(c => BLOCKS[c.id].crop);
  if ([...world.edits.values()].filter(id => BLOCKS[id]?.crop).length + cropCells.length > CROP_LIMIT) return { error: 'Paste would exceed the 128-crop world limit.' };
  for (const c of cropCells) {
    const conditions = cropConditions(preview, ...c.cell);
    if (conditions.error) return conditions;
  }
  if (player && collides(preview, player)) return { error: 'Step away from the preview before pasting.' };
  for (const { cell, id, text } of cells) {
    world.set(...cell, id);
    if (text) world.setSignText(...cell, text);
  }
  return { cells: cells.map(c => c.cell) };
}
