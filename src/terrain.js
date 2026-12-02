import { SHALLOW_WATER, REEDS, doorId, TABLE, BED, LANTERN } from './blocks.js';
// Saved worlds pin their revision; new nature/structures never enter older builds.
// TERRAIN_VERSION is the constructor default; the game creates new endless worlds
// with LATEST_TERRAIN (revision 4 adds still rivers and lakes).
export const TERRAIN_VERSION = 3;
export const LATEST_TERRAIN = 4;
export const WATER_LEVEL = 8;
export const COORD_LIMIT = 1_000_000;
export const CHUNK_LIMIT = 128;
const WIDTH = 16, HEIGHT = 40;
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const mod = (n, d) => ((n % d) + d) % d;

function hash(seed, x, z) {
  let n = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ seed;
  n = Math.imul(n ^ n >>> 13, 1274126177);
  return ((n ^ n >>> 16) >>> 0) / 4294967296;
}
function noise(seed, x, z, scale) {
  x /= scale; z /= scale;
  const ix = Math.floor(x), iz = Math.floor(z);
  const u = smooth(x - ix), v = smooth(z - iz);
  return mix(mix(hash(seed, ix, iz), hash(seed, ix + 1, iz), u),
    mix(hash(seed, ix, iz + 1), hash(seed, ix + 1, iz + 1), u), v);
}

export function terrainColumn(seed, x, z, revision = 1) {
  const temperature = noise(seed ^ 0x712ab, x, z, 220);
  const moisture = noise(seed ^ 0x9fe12, x, z, 170);
  const cold = Math.max(0, (0.4 - temperature) / 0.4);
  let biome = temperature < 0.32 ? 'Snowy mountains' :
    temperature > 0.62 && moisture < 0.52 ? 'Desert' : moisture > 0.5 ? 'Forest' : 'Meadow';
  const hills = noise(seed ^ 0x421ff, x, z, 65);
  let height = 6 + hills * 12 + cold * (7 + noise(seed, x, z, 42) * 13);
  // A tree-free, cave-free clearing protects the default spawn for every seed.
  const distance = Math.hypot(x - 32, z - 32);
  if (revision >= 3 && distance > 24) {
    if (moisture > 0.66 && temperature > 0.35) {
      biome = 'Reed wetlands';
      if (!Number.isFinite(caveFloor(x, z))) height = 7 + noise(seed ^ 0x77ac, x, z, 28) * 3;
    } else if (temperature > 0.6 && moisture < 0.44) {
      biome = 'Redrock mesas';
      if (!Number.isFinite(caveFloor(x, z))) height = 10 + Math.floor(hills * 5) * 3;
    }
  }
  let water;
  if (revision >= 4 && distance > 30 && !Number.isFinite(caveFloor(x, z))) {
    // Winding river ribbons and round lakes fade in beyond the spawn clearing;
    // wide banks slope down to one block above the still water.
    const river = Math.abs(noise(seed ^ 0x3c1d5, x, z, 150) - 0.5), lake = noise(seed ^ 0x6a7e1, x, z, 80);
    const fade = smooth(Math.min(1, (distance - 30) / 16));
    const wet = Math.min(1, Math.max(1 - river / 0.03, (lake - 0.78) / 0.05)) * fade;
    const bank = Math.min(1, Math.max(0, 1 - river / 0.09, (lake - 0.68) / 0.1)) * fade;
    if (wet > 0.1) {
      height = WATER_LEVEL - 1 - Math.round(wet * 2);
      water = WATER_LEVEL;
      biome = 1 - river / 0.03 >= (lake - 0.78) / 0.05 ? 'River' : 'Lake';
    } else if (bank > 0) height = Math.round(mix(height, WATER_LEVEL + 1, smooth(bank)));
  }
  height = Math.floor(mix(12, height, smooth(Math.min(1, Math.max(0, (distance - 12) / 12)))));
  if (water) return { height, top: 4, biome, water };
  const top = biome === 'Reed wetlands' ? 2 : biome === 'Redrock mesas' ? 17 : height <= 7 || biome === 'Desert' ? 4 :
    biome === 'Snowy mountains' ? 19 : biome === 'Meadow' ? 33 : 1;
  return { height, top, biome };
}

function caveFloor(x, z) {
  if (Math.hypot(x - 32, z - 32) < 24) return Infinity;
  // Five-wide orthogonal galleries meet at floor 4. Gentle periodic ramps lead
  // out through hillsides, not vertical shafts; every step rises at most one block.
  const gallery = Math.abs(mod(z, 96) - 48) <= 2;
  const cross = Math.min(mod(x, 128), 128 - mod(x, 128)) <= 2;
  const ramp = 4 + Math.floor(Math.max(0, 1 - Math.abs(mod(x, 128) - 64) / 40) * 36);
  return cross ? 4 : gallery ? ramp : Infinity;
}

export function ruinSite(seed, rx, rz) {
  const x = rx * 160 + 48 + Math.floor(hash(seed ^ 0x51a7, rx, rz) * 64);
  const z = rz * 160 + 48 + Math.floor(hash(seed ^ 0x34bf, rx, rz) * 64);
  const { biome } = terrainColumn(seed, x, z);
  const y = Math.min(32, Math.max(...[[-4, -4], [-4, 4], [4, -4], [4, 4], [0, 0]].map(([dx, dz]) => terrainColumn(seed, x + dx, z + dz).height)) + 1);
  const styles = {
    Forest: { name: 'Mosswatch courtyard', stone: 13, gem: 31 },
    Meadow: { name: 'Crystal circle', stone: 36, gem: 31 },
    Desert: { name: 'Sunstone sanctuary', stone: 16, gem: 30 },
    'Snowy mountains': { name: 'Frostlight lookout', stone: 25, gem: 23 },
  };
  return { id: `${rx},${rz}`, x, y, z, biome, ...styles[biome] };
}

export function nearbyRuins(seed, x, z) {
  const rx = Math.floor(x / 160), rz = Math.floor(z / 160), sites = [];
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const site = ruinSite(seed, rx + dx, rz + dz);
    if (Math.abs(site.x) < COORD_LIMIT - 6 && Math.abs(site.z) < COORD_LIMIT - 6) sites.push(site);
  }
  return sites.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
}

function buildRuin(site, put) {
  const { x, y, z, stone, gem, biome } = site;
  for (let dx = -4; dx <= 4; dx++) for (let dz = -4; dz <= 4; dz++) {
    for (let dy = y + 1; dy <= y + 6; dy++) put(x + dx, dy, z + dz, 0);
    for (let dy = y - 3; dy <= y; dy++) put(x + dx, dy, z + dz, stone);
    const edge = Math.abs(dx) === 4 || Math.abs(dz) === 4;
    const entrance = dz === -4 && Math.abs(dx) <= 1;
    if (edge && !entrance && mod(dx + dz, 3) !== 0) put(x + dx, y + 1, z + dz, stone);
    if (edge && !entrance && biome !== 'Meadow' && mod(dx - dz, 4) === 0) put(x + dx, y + 2, z + dz, stone);
  }
  for (const [dx, dz] of [[-3, -3], [-3, 3], [3, -3], [3, 3]]) {
    const height = biome === 'Snowy mountains' ? 5 : biome === 'Meadow' ? 2 : 4;
    for (let dy = 1; dy <= height; dy++) put(x + dx, y + dy, z + dz, stone);
    put(x + dx, y + height + 1, z + dz, gem);
  }
  if (biome === 'Desert') for (let dx = -3; dx <= 3; dx++) put(x + dx, y + 4, z - 3, stone);
  if (biome === 'Forest') for (const dx of [-4, 4]) put(x + dx, y + 2, z + 4, 34);
  if (biome === 'Snowy mountains') {
    for (let dx = -2; dx <= 2; dx++) put(x + dx, y + 5, z + 3, 20);
  }
  for (let dx = -1; dx <= 1; dx++) {
    put(x + dx, y, z - 5, 58);
    for (let dy = 1; dy <= 3; dy++) put(x + dx, y + dy, z - 5, 0);
  }
  put(x, y + 1, z, stone);
  put(x, y + 2, z, gem);
}

export function generateChunk(seed, cx, cz, revision = 1) {
  const blocks = revision >= 3 ? new Uint16Array(WIDTH * WIDTH * HEIGHT) : new Uint8Array(WIDTH * WIDTH * HEIGHT);
  const index = (x, y, z) => x + WIDTH * (z + WIDTH * y);
  const put = (x, y, z, id, onlyAir = false) => {
    x -= cx * WIDTH; z -= cz * WIDTH;
    if (x < 0 || x >= WIDTH || z < 0 || z >= WIDTH || y < 1 || y >= HEIGHT) return;
    const i = index(x, y, z);
    if (!onlyAir || !blocks[i]) blocks[i] = id;
  };
  for (let x = 0; x < WIDTH; x++) for (let z = 0; z < WIDTH; z++) {
    const wx = cx * WIDTH + x, wz = cz * WIDTH + z;
    const { height, top, biome, water } = terrainColumn(seed, wx, wz, revision);
    const floor = caveFloor(wx, wz);
    for (let y = 0; y <= height; y++) {
      blocks[index(x, y, z)] = y > 0 && y >= floor && y < floor + 4 ? 0 :
        y === height ? top : biome === 'Redrock mesas' && y > 5 ? (y % 6 < 3 ? 27 : 16) : y >= height - 3 ? (top === 4 ? 4 : 2) : 3;
    }
    for (let y = height + 1; water && y <= water; y++) put(wx, y, wz, SHALLOW_WATER);
    if (revision >= 3 && biome === 'Reed wetlands') {
      if (height === 7 && !Number.isFinite(floor)) put(wx, 8, wz, SHALLOW_WATER);
      else if (!Number.isFinite(floor) && hash(seed ^ 0xdea1, wx, wz) < 0.12) put(wx, height + 1, wz, REEDS);
    }
  }
  // Anchor trees in world coordinates with a halo so chunk edges cannot clip them.
  for (let x = cx * WIDTH - 2; x < (cx + 1) * WIDTH + 2; x++)
    for (let z = cz * WIDTH - 2; z < (cz + 1) * WIDTH + 2; z++) {
      const { height, biome, top } = terrainColumn(seed, x, z, revision);
      if (Math.hypot(x - 32, z - 32) < 14 || top === 4 || top === 19 ||
          biome === 'Redrock mesas' || biome === 'Reed wetlands' ||
          hash(seed ^ 0x27da, x, z) > (biome === 'Forest' ? 0.025 : 0.003) ||
          Number.isFinite(caveFloor(x, z))) continue;
      const crown = height + 4;
      for (let y = height + 1; y <= crown; y++) put(x, y, z, 5);
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++)
        for (let dy = -1; dy <= 2; dy++) {
          if (Math.abs(dx) + Math.abs(dz) + Math.max(0, dy) <= 4) put(x + dx, crown + dy, z + dz, 6, true);
        }
    }
  if (revision >= 2) {
    const rx = Math.floor(cx * WIDTH / 160), rz = Math.floor(cz * WIDTH / 160);
    const site = ruinSite(seed, rx, rz);
    if (site.x + 5 >= cx * WIDTH && site.x - 5 < (cx + 1) * WIDTH &&
        site.z + 5 >= cz * WIDTH && site.z - 5 < (cz + 1) * WIDTH) buildRuin(site, put);
  }
  if (revision >= 3) {
    const site = villageSite(seed, Math.floor(cx * WIDTH / 256), Math.floor(cz * WIDTH / 256));
    if (site.x + 13 >= cx * WIDTH && site.x - 13 < (cx + 1) * WIDTH &&
        site.z + 13 >= cz * WIDTH && site.z - 13 < (cz + 1) * WIDTH) buildVillage(site, put);
  }
  return blocks;
}

export function villageSite(seed, rx, rz) {
  // Keep the entire platform away from the existing orthogonal cave galleries.
  const x = rx * 256 + (hash(seed ^ 0xab23, rx, rz) < 0.5 ? 64 : 192) + Math.floor(hash(seed ^ 0xbc34, rx, rz) * 25) - 12;
  const rawZ = rz * 256 + 96 + hash(seed ^ 0xcb65, rx, rz) * 64;
  const z = Math.round(rawZ / 96) * 96 + Math.floor(hash(seed ^ 0xdc76, rx, rz) * 25) - 12;
  const { biome } = terrainColumn(seed, x, z, 3);
  const y = Math.min(30, Math.max(...[[-13, -13], [-13, 13], [13, -13], [13, 13], [0, 0]].map(([dx, dz]) => terrainColumn(seed, x + dx, z + dz, 3).height)) + 1);
  const wet = biome === 'Reed wetlands', mesa = biome === 'Redrock mesas';
  return { id: `v:${rx},${rz}`, x, y, z, biome,
    name: wet ? 'Reedbank village' : mesa ? 'Clayridge village' : biome === 'Snowy mountains' ? 'Snowbell village' : biome === 'Desert' ? 'Sunshade village' : 'Willowcross village',
    wall: wet ? 11 : mesa ? 27 : biome === 'Snowy mountains' ? 25 : 9,
    roof: mesa ? 16 : wet ? 10 : 26,
  };
}
export function nearbyVillages(seed, x, z) {
  const rx = Math.floor(x / 256), rz = Math.floor(z / 256), sites = [];
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
    const site = villageSite(seed, rx + dx, rz + dz);
    if (Math.abs(site.x) < COORD_LIMIT - 14 && Math.abs(site.z) < COORD_LIMIT - 14) sites.push(site);
  }
  return sites.sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z));
}
function buildVillage(site, put) {
  const { x, y, z, wall, roof } = site;
  for (let dx = -13; dx <= 13; dx++) for (let dz = -13; dz <= 13; dz++) {
    for (let h = y + 1; h < HEIGHT; h++) put(x + dx, h, z + dz, 0);
    for (let h = y - 3; h <= y; h++) put(x + dx, h, z + dz, h === y ? 1 : 2);
    if (Math.abs(dx) <= 1 || Math.abs(dz) <= 1 || [-3, 9].includes(dz) && Math.abs(dx) < 10) put(x + dx, y, z + dz, 58);
  }
  for (const [ox, oz] of [[-9, -9], [4, -9], [-9, 3], [4, 3]]) {
    for (let dx = 0; dx < 5; dx++) for (let dz = 0; dz < 5; dz++) {
      put(x + ox + dx, y, z + oz + dz, 9);
      const edge = dx === 0 || dx === 4 || dz === 0 || dz === 4;
      for (let dy = 1; dy <= 3; dy++) if (edge) put(x + ox + dx, y + dy, z + oz + dz, dy === 2 && dx === 0 && dz === 2 ? 21 : wall);
      put(x + ox + dx, y + 4, z + oz + dz, roof);
      if (dx >= 1 && dx <= 3) put(x + ox + dx, y + 5, z + oz + dz, roof);
    }
    const doorX = x + ox + 2, doorZ = z + oz + 4;
    put(doorX, y + 1, doorZ, doorId(2));
    put(doorX, y + 2, doorZ, doorId(2, false, true));
    put(doorX, y, doorZ + 1, 58);
    put(x + ox + 1, y + 1, z + oz + 1, BED);
    put(x + ox + 3, y + 1, z + oz + 1, TABLE);
  }
  // Open-sided market pavilion in the crossroad, not an impassable central wall.
  for (const dx of [-2, 2]) for (const dz of [-2, 2]) {
    for (let dy = 1; dy <= 3; dy++) put(x + dx, y + dy, z + dz, 5);
    put(x + dx, y + 4, z + dz, LANTERN);
  }
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) put(x + dx, y + 5, z + dz, roof);
}
