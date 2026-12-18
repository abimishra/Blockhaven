import * as THREE from 'three';

// One shared wind clock drives every swaying material (plants today, anything later).
export const wind = { time: { value: 0 }, strength: { value: 1 } };

export const PLANT_INFO = {
  tallgrass: { tinted: true, height: 0.92, width: 0.9, sway: 1 },
  fern: { tinted: true, height: 0.85, width: 1, sway: 0.7 },
  poppy: { tinted: false, height: 0.8, width: 0.7, sway: 0.8 },
  dandelion: { tinted: false, height: 0.8, width: 0.7, sway: 0.8 },
  cornflower: { tinted: false, height: 0.8, width: 0.7, sway: 0.8 },
  tulip: { tinted: false, height: 0.8, width: 0.7, sway: 0.8 },
  daisy: { tinted: false, height: 0.8, width: 0.7, sway: 0.8 },
  mushroomRed: { tinted: false, height: 0.45, width: 0.5, sway: 0 },
  mushroomBrown: { tinted: false, height: 0.45, width: 0.5, sway: 0 },
  deadbush: { tinted: false, height: 0.85, width: 0.95, sway: 0.25 },
  cane: { tinted: true, height: 1, width: 1, sway: 0.6 },
  lilypad: { tinted: false, height: 0, width: 0.92, sway: 0 },
};

const BIOME_PLANTS = {
  Meadow: { density: 0.55, mix: [['tallgrass', 6], ['dandelion', 1.3], ['poppy', 1.1], ['cornflower', 0.9], ['daisy', 1], ['tulip', 0.5]] },
  Forest: { density: 0.38, mix: [['tallgrass', 5], ['fern', 2.2], ['mushroomBrown', 0.35], ['mushroomRed', 0.25], ['poppy', 0.15], ['daisy', 0.15]] },
  'Cherry grove': { density: 0.45, mix: [['tallgrass', 4], ['tulip', 1.8], ['daisy', 0.7], ['dandelion', 0.3]] },
  'Pine taiga': { density: 0.34, mix: [['fern', 4], ['tallgrass', 2], ['mushroomBrown', 0.4], ['mushroomRed', 0.2]] },
  'Snowy mountains': { density: 0.1, mix: [['tallgrass', 1]] },
  'Reed wetlands': { density: 0.5, mix: [['tallgrass', 5], ['fern', 1], ['daisy', 0.4], ['dandelion', 0.3]] },
  River: { density: 0.3, mix: [['tallgrass', 4], ['dandelion', 0.4], ['daisy', 0.3]] },
  Lake: { density: 0.3, mix: [['tallgrass', 4], ['dandelion', 0.4], ['daisy', 0.3]] },
  Desert: { density: 0, mix: [] },
  'Redrock mesas': { density: 0, mix: [] },
};
for (const entry of Object.values(BIOME_PLANTS)) entry.total = entry.mix.reduce((sum, [, weight]) => sum + weight, 0);

const DRY_BIOMES = { Desert: 0.02, 'Redrock mesas': 0.03 };
const LILY_BIOMES = { 'Reed wetlands': 0.1, River: 0.04, Lake: 0.05 };

/** Deterministic 0..1 value for a cell, so plants never move or flicker between rebuilds. */
export function hash3(seed, x, y, z) {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(seed | 0, 2246822519);
  n = Math.imul(n ^ (n >>> 13), 1103515245);
  n ^= n >>> 16;
  return (n >>> 0) / 4294967296;
}

/** What kind of ground a block is for decoration purposes, or null when nothing grows on it. */
export function groundKind(definition) {
  switch (definition?.name) {
    case 'Grass': case 'Flower Meadow': return 'grass';
    case 'Alpine Turf': case 'Moss Carpet': return 'turf';
    case 'Sand': return 'sand';
    case 'Red Sand': return 'redsand';
    default: return null;
  }
}

/** The plant (if any) that grows on top of a natural ground block. */
export function plantFor({ biome, ground, seed = 0, x, y, z, nearWater = false }) {
  if (!ground) return null;
  const roll = hash3(seed, x, y, z);
  if (ground === 'sand' || ground === 'redsand') {
    if (nearWater && roll < 0.3) return 'cane';
    const chance = DRY_BIOMES[biome];
    return chance && roll < chance ? 'deadbush' : null;
  }
  if (nearWater && ground === 'grass' && roll < 0.34) return 'cane';
  const entry = BIOME_PLANTS[biome] ?? BIOME_PLANTS.Meadow;
  const density = ground === 'turf' ? entry.density * 0.5 : entry.density;
  if (!entry.total || hash3(seed ^ 0x2f1b, x, z, y) >= density) return null;
  let pick = hash3(seed ^ 0x5bd1, z, x, y) * entry.total;
  for (const [kind, weight] of entry.mix) {
    pick -= weight;
    if (pick <= 0) return kind;
  }
  return entry.mix[0][0];
}

/** Sugar cane stacks one to three cells tall. */
export const caneHeight = (seed, x, y, z) => 1 + Math.floor(hash3(seed ^ 0x77, x, y, z) * 3);

/** Lily pads float on calm water in wetlands, lakes and rivers. */
export function lilyPadFor({ biome, seed = 0, x, y, z }) {
  const chance = LILY_BIOMES[biome];
  return Boolean(chance) && hash3(seed ^ 0x4c1f, x, y, z) < chance;
}

/**
 * Adds a plant to a chunk part as two crossed alpha-tested quads (or one flat pad).
 * `light` and `tint` are RGB triples; base vertices are a little darker than the tips.
 */
export function appendPlant(part, atlas, kind, { lx, y, lz, wx, wz, light, tint = [1, 1, 1], seed = 0, offsetY = 0, swayFrom = 0, swayTo = 1 }) {
  const info = PLANT_INFO[kind];
  const tile = atlas.plantTile(kind);
  if (!info || tile === undefined) return;
  const h1 = hash3(seed ^ 0x9e37, wx, y, wz), h2 = hash3(seed ^ 0x85eb, wz, y, wx), h3 = hash3(seed ^ 0xc2b2, wx, wz, y);
  const jitter = kind === 'cane' || kind === 'lilypad' ? 0 : 0.2;
  const cx = lx + 0.5 + (h1 - 0.5) * 2 * jitter, cz = lz + 0.5 + (h2 - 0.5) * 2 * jitter;
  const r = 0.5 * info.width;
  const scale = kind === 'tallgrass' ? 0.82 + h3 * 0.2 : 1;
  const y0 = y + offsetY, y1 = y0 + info.height * scale;
  const mirror = h3 > 0.5;
  const tr = info.tinted ? tint : [1, 1, 1];
  const shade = 0.96 + h3 * 0.08;
  const sway = info.sway;
  const addQuad = corners => {
    const base = part.positions.length / 3;
    corners.forEach(([px, py, pz, u, v, top]) => {
      part.positions.push(px, py, pz);
      part.normals.push(0, 1, 0);
      part.uvs.push(...atlas.uvFor(tile, mirror ? 1 - u : u, v));
      const k = shade * (top ? 1 : 0.82);
      part.colors.push(light[0] * tr[0] * k, light[1] * tr[1] * k, light[2] * tr[2] * k);
      part.sways.push(top ? swayTo * sway : swayFrom * sway);
    });
    part.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  };
  if (kind === 'lilypad') {
    const flat = y0 + 0.02;
    addQuad([[cx - r, flat, cz - r, 0, 0, false], [cx + r, flat, cz - r, 1, 0, false], [cx + r, flat, cz + r, 1, 1, false], [cx - r, flat, cz + r, 0, 1, false]]);
    return;
  }
  addQuad([[cx - r, y0, cz - r, 0, 0, false], [cx + r, y0, cz + r, 1, 0, false], [cx + r, y1, cz + r, 1, 1, true], [cx - r, y1, cz - r, 0, 1, true]]);
  addQuad([[cx - r, y0, cz + r, 0, 0, false], [cx + r, y0, cz - r, 1, 0, false], [cx + r, y1, cz - r, 1, 1, true], [cx - r, y1, cz + r, 0, 1, true]]);
}

/** Lit, alpha-tested material whose tips sway in the shared wind. */
export function createPlantMaterial(texture) {
  const material = new THREE.MeshLambertMaterial({ map: texture, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.uWindTime = wind.time;
    shader.uniforms.uWindStrength = wind.strength;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float sway;\nuniform float uWindTime;\nuniform float uWindStrength;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 windWorld = modelMatrix * vec4(position, 1.0);
        float gust = sin(uWindTime * 1.6 + windWorld.x * 0.55 + windWorld.z * 0.35) + 0.5 * sin(uWindTime * 3.1 + windWorld.x * 1.3 - windWorld.z * 0.9);
        transformed.x += gust * 0.07 * sway * uWindStrength;
        transformed.z += cos(uWindTime * 1.3 + windWorld.z * 0.5 + windWorld.x * 0.2) * 0.045 * sway * uWindStrength;`);
  };
  material.customProgramCacheKey = () => 'blockhaven-plant-wind';
  return material;
}
