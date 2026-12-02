import { BLOCKS } from './blocks.js';

export const BLAST_RADIUS = 2;
export const BLAST_CELL_LIMIT = 256;
export function planBlast(world, origin) {
  if (!Array.isArray(origin) || origin.length !== 3 || !origin.every(Number.isInteger) || !world.inBounds(...origin) || !BLOCKS[world.get(...origin)]?.blast) return { error: 'Aim at an inactive Blast Crate to preview its small terrain blast.' };
  const cells = new Map();
  let direct = 0;
  for (let dx = -BLAST_RADIUS; dx <= BLAST_RADIUS; dx++)
    for (let dy = -BLAST_RADIUS; dy <= BLAST_RADIUS; dy++)
      for (let dz = -BLAST_RADIUS; dz <= BLAST_RADIUS; dz++) {
        if (dx * dx + dy * dy + dz * dz > BLAST_RADIUS ** 2) continue;
        const cell = origin.map((v, i) => v + [dx, dy, dz][i]);
        if (cell[1] <= 0 || !world.inBounds(...cell) || !world.get(...cell)) continue;
        direct++;
        for (const p of world.removalCells(...cell)) cells.set(p.join(','), p);
        if (cells.size > BLAST_CELL_LIMIT) return { error: 'Too many supported objects would be removed. This blast is limited to 256 changed cells; move the crate or remove some supports first.' };
      }
  return { cells: [...cells.values()], direct, radius: BLAST_RADIUS };
}
export function activateBlast(world, origin) {
  const plan = planBlast(world, origin);
  if (plan.error) return plan;
  for (const cell of plan.cells) world.set(...cell, 0);
  return { cells: plan.cells };
}
