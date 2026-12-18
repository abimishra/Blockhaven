import { BLOCKS } from './blocks.js';
import { terrainColumn } from './terrain.js';

/** The original spawn clearing, measured from natural terrain so holes or builds there never move it. */
export function naturalSpawn(world) {
  if (!world.endless) return { x: 32.5, y: world.surface(32, 32) + 1.01, z: 32.5 };
  return { x: 32.5, y: terrainColumn(world.seed, 32, 32, world.terrain).height + 1.01, z: 32.5 };
}

/**
 * A saved "home" cell (set by sleeping in a bed). When unset, Home takes the
 * player back to the world's original spawn clearing.
 */
export function restoreHome(data, world) {
  if (data === undefined || data === null) return null;
  if (!data || typeof data !== 'object' || !Array.isArray(data.cell) || data.cell.length !== 3 || !data.cell.every(Number.isInteger)) {
    throw new Error('The world contains an invalid home location.');
  }
  const [x, y, z] = data.cell;
  if (world && !world.inBounds(x, y, z)) throw new Error('The world contains a home outside its boundaries.');
  return { cell: [x, y, z] };
}

export function setHome(playState, cell) {
  playState.home = { cell: [...cell] };
  return playState.home;
}

export function homeCell(world, spawnPoint) {
  const home = world.playState.home;
  // A bed that was mined no longer counts as home; fall back to the spawn clearing.
  if (home && BLOCKS[world.get(...home.cell)]?.furniture === 'bed') return { cell: home.cell, isBed: true };
  return { cell: [Math.floor(spawnPoint.x), Math.floor(spawnPoint.y), Math.floor(spawnPoint.z)], isBed: false };
}
