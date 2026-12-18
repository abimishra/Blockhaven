import { terrainColumn } from './terrain.js';

// Multipliers applied on top of the grass and leaf textures, like Minecraft's biome colour maps.
export const BIOME_TINTS = {
  Meadow: { grass: [1.08, 1.1, 0.78], leaf: [1.05, 1.08, 0.85] },
  Forest: { grass: [0.86, 1, 0.75], leaf: [0.95, 1.08, 0.82] },
  'Cherry grove': { grass: [1.05, 1.08, 0.9], leaf: [1, 1, 1] },
  'Pine taiga': { grass: [0.68, 0.92, 0.82], leaf: [0.7, 0.92, 0.88] },
  'Snowy mountains': { grass: [0.78, 0.98, 0.98], leaf: [0.75, 0.95, 1] },
  Desert: { grass: [1.3, 1.02, 0.55], leaf: [1.25, 1.02, 0.6] },
  'Redrock mesas': { grass: [1.32, 0.98, 0.5], leaf: [1.3, 0.95, 0.5] },
  'Reed wetlands': { grass: [0.86, 0.9, 0.5], leaf: [0.8, 0.88, 0.55] },
  River: { grass: [1, 1.05, 0.9], leaf: [1, 1.05, 0.9] },
  Lake: { grass: [1, 1.05, 0.9], leaf: [1, 1.05, 0.9] },
};
const NEUTRAL = [1, 1, 1];
const RADIUS = 2;

/**
 * Smooth per-vertex biome tint for a chunk: every corner averages the surrounding
 * columns, so colours blend softly across biome borders and chunk edges.
 */
export function createChunkTint(world, cx, cz, chunkSize = 16) {
  if (!world.endless) {
    const flat = () => NEUTRAL;
    flat.biomeAt = () => 'Meadow';
    return flat;
  }
  const minX = cx * chunkSize - RADIUS, minZ = cz * chunkSize - RADIUS;
  const span = chunkSize + RADIUS * 2;
  const tints = new Array(span * span), biomes = new Array(span * span);
  for (let lx = 0; lx < span; lx++) for (let lz = 0; lz < span; lz++) {
    const biome = terrainColumn(world.seed, minX + lx, minZ + lz, world.terrain).biome;
    biomes[lx * span + lz] = biome;
    tints[lx * span + lz] = BIOME_TINTS[biome] ?? BIOME_TINTS.Meadow;
  }
  const cache = new Map();
  const tint = (cornerX, cornerZ, kind) => {
    const key = `${cornerX},${cornerZ},${kind}`;
    let value = cache.get(key);
    if (!value) {
      value = [0, 0, 0];
      let count = 0;
      for (let dx = -RADIUS; dx < RADIUS; dx++) for (let dz = -RADIUS; dz < RADIUS; dz++) {
        const lx = cornerX + dx - minX, lz = cornerZ + dz - minZ;
        if (lx < 0 || lz < 0 || lx >= span || lz >= span) continue;
        const entry = tints[lx * span + lz][kind];
        value[0] += entry[0]; value[1] += entry[1]; value[2] += entry[2]; count++;
      }
      value = count ? value.map(v => v / count) : NEUTRAL;
      cache.set(key, value);
    }
    return value;
  };
  tint.biomeAt = (x, z) => biomes[(x - minX) * span + (z - minZ)] ?? 'Meadow';
  return tint;
}

/** Which blocks pick up a biome tint: 'grass' for turf, 'leaf' for foliage, otherwise none. */
export function tintKind(definition) {
  if (!definition) return null;
  if (definition.texture === 'grass' || definition.name === 'Flower Meadow' || definition.name === 'Alpine Turf') return 'grass';
  if (definition.name === 'Leaves' || definition.name === 'Hedge') return 'leaf';
  return null;
}
