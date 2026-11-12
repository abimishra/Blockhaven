// Saved worlds pin their revision; ruins must never appear in older builds.
export const TERRAIN_VERSION = 2;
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

export function terrainColumn(seed, x, z) {
  const temperature = noise(seed ^ 0x712ab, x, z, 220);
  const moisture = noise(seed ^ 0x9fe12, x, z, 170);
  const cold = Math.max(0, (0.4 - temperature) / 0.4);
  const biome = temperature < 0.32 ? 'Snowy mountains' :
    temperature > 0.62 && moisture < 0.52 ? 'Desert' : moisture > 0.5 ? 'Forest' : 'Meadow';
  const hills = noise(seed ^ 0x421ff, x, z, 65);
  let height = 6 + hills * 12 + cold * (7 + noise(seed, x, z, 42) * 13);
  // A tree-free, cave-free clearing protects the default spawn for every seed.
  const distance = Math.hypot(x - 32, z - 32);
  height = Math.floor(mix(12, height, smooth(Math.min(1, Math.max(0, (distance - 12) / 12)))));
  const top = height <= 7 || biome === 'Desert' ? 4 :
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
  const blocks = new Uint8Array(WIDTH * WIDTH * HEIGHT);
  const index = (x, y, z) => x + WIDTH * (z + WIDTH * y);
  const put = (x, y, z, id, onlyAir = false) => {
    x -= cx * WIDTH; z -= cz * WIDTH;
    if (x < 0 || x >= WIDTH || z < 0 || z >= WIDTH || y < 1 || y >= HEIGHT) return;
    const i = index(x, y, z);
    if (!onlyAir || !blocks[i]) blocks[i] = id;
  };
  for (let x = 0; x < WIDTH; x++) for (let z = 0; z < WIDTH; z++) {
    const wx = cx * WIDTH + x, wz = cz * WIDTH + z;
    const { height, top } = terrainColumn(seed, wx, wz);
    const floor = caveFloor(wx, wz);
    for (let y = 0; y <= height; y++) {
      blocks[index(x, y, z)] = y > 0 && y >= floor && y < floor + 4 ? 0 :
        y === height ? top : y >= height - 3 ? (top === 4 ? 4 : 2) : 3;
    }
  }
  // Anchor trees in world coordinates with a halo so chunk edges cannot clip them.
  for (let x = cx * WIDTH - 2; x < (cx + 1) * WIDTH + 2; x++)
    for (let z = cz * WIDTH - 2; z < (cz + 1) * WIDTH + 2; z++) {
      const { height, biome, top } = terrainColumn(seed, x, z);
      if (Math.hypot(x - 32, z - 32) < 14 || top === 4 || top === 19 ||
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
  return blocks;
}
