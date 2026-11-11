export const SIZE = 64;
export const HEIGHT = 40;
export const CHUNK = 16;
export const BLOCKS = [
  null,
  { name: 'Grass', color: '#91b85c' },
  { name: 'Earth', color: '#a77954' },
  { name: 'Stone', color: '#98a3a2' },
  { name: 'Sand', color: '#e5d3a0' },
  { name: 'Timber', color: '#b58a57' },
  { name: 'Leaves', color: '#5e9255' },
  { name: 'Brick', color: '#bd7961' },
  { name: 'Marble', color: '#dfddd1' },
];
export const indexOf = (x, y, z) => x + SIZE * (z + SIZE * y);
export const inBounds = (x, y, z) => x >= 0 && z >= 0 && y >= 0 && x < SIZE && z < SIZE && y < HEIGHT;

export function random(seed) {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t ^= t + Math.imul(t ^ t >>> 7, 61 | t);
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export class World {
  constructor(seed = 271828) {
    this.seed = seed;
    this.blocks = new Uint8Array(SIZE * SIZE * HEIGHT);
    this.edits = new Map();
    this.generate();
  }
  get(x, y, z) {
    return inBounds(x, y, z) ? this.blocks[indexOf(x, y, z)] : 0;
  }
  set(x, y, z, block) {
    if (!inBounds(x, y, z) || y === 0 || !Number.isInteger(block) || block < 0 || block >= BLOCKS.length) return false;
    const i = indexOf(x, y, z);
    this.blocks[i] = block;
    this.edits.set(i, block);
    return true;
  }
  surface(x, z) {
    for (let y = HEIGHT - 1; y >= 0; y--) if (this.get(x, y, z)) return y;
    return 0;
  }
  generate() {
    const rng = random(this.seed);
    const phase = rng() * 20;
    for (let x = 0; x < SIZE; x++) for (let z = 0; z < SIZE; z++) {
      const edge = Math.min(x, z, SIZE - 1 - x, SIZE - 1 - z);
      const waves = Math.sin(x * 0.14 + phase) * 1.8 + Math.cos(z * 0.17) * 1.6 + Math.sin((x + z) * 0.09) * 2;
      const h = Math.max(3, Math.floor(9 + waves - Math.max(0, 9 - edge) * 0.65));
      for (let y = 0; y <= h; y++) this.blocks[indexOf(x, y, z)] = y < h - 3 ? 3 : y < h ? 2 : h <= 6 ? 4 : 1;
    }
    for (let x = 5; x < SIZE - 5; x++) for (let z = 5; z < SIZE - 5; z++) {
      if (rng() > 0.017 || Math.hypot(x - 32, z - 32) < 7) continue;
      const y = this.surface(x, z);
      if (this.get(x, y, z) !== 1) continue;
      const height = 4 + Math.floor(rng() * 2);
      for (let k = 1; k <= height; k++) this.blocks[indexOf(x, y + k, z)] = 5;
      for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let dy = -1; dy <= 2; dy++) {
        if (Math.abs(dx) + Math.abs(dz) + Math.max(0, dy) > 4) continue;
        const yy = y + height + dy;
        if (!this.get(x + dx, yy, z + dz)) this.blocks[indexOf(x + dx, yy, z + dz)] = 6;
      }
    }
  }
  serialize(player) {
    return JSON.stringify({ version: 1, seed: this.seed, edits: [...this.edits], player });
  }
  static restore(text) {
    const data = JSON.parse(text);
    if (!data || data.version !== 1 || !Number.isInteger(data.seed) || data.seed < 0 || data.seed > 0xffffffff || !Array.isArray(data.edits) || data.edits.length > SIZE * SIZE * HEIGHT) throw new Error('This is not a supported Blockhaven world.');
    for (const edit of data.edits) {
      if (!Array.isArray(edit) || edit.length !== 2 || !Number.isInteger(edit[0]) || edit[0] < SIZE * SIZE || edit[0] >= SIZE * SIZE * HEIGHT || !Number.isInteger(edit[1]) || edit[1] < 0 || edit[1] >= BLOCKS.length) throw new Error('The world contains invalid blocks.');
    }
    const p = data.player;
    if (!p || !['x', 'y', 'z', 'yaw', 'pitch'].every(key => typeof p[key] === 'number' && Number.isFinite(p[key])) || p.x < 0.3 || p.x > SIZE - 0.3 || p.z < 0.3 || p.z > SIZE - 0.3 || p.y < 1 || p.y > HEIGHT + 4 || Math.abs(p.pitch) > Math.PI / 2 || Math.abs(p.yaw) > 1e6) throw new Error('The world contains an invalid player position.');
    const world = new World(data.seed);
    for (const [i, block] of data.edits) { world.blocks[i] = block; world.edits.set(i, block); }
    return { world, player: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch } };
  }
}
export function intersectsPlayer(x, y, z, player) {
  return x < player.x + 0.3 && x + 1 > player.x - 0.3 && z < player.z + 0.3 && z + 1 > player.z - 0.3 && y < player.y + 1.75 && y + 1 > player.y;
}
export function collides(world, player) {
  if (player.x < 0.3 || player.z < 0.3 || player.x > SIZE - 0.3 || player.z > SIZE - 0.3 || player.y < 1) return true;
  for (let x = Math.floor(player.x - 0.3); x <= Math.floor(player.x + 0.3); x++)
    for (let y = Math.floor(player.y); y <= Math.floor(player.y + 1.75); y++)
      for (let z = Math.floor(player.z - 0.3); z <= Math.floor(player.z + 0.3); z++)
        if (world.get(x, y, z)) return true;
  return false;
}
export function spawn(world) {
  return { x: 32.5, y: world.surface(32, 32) + 1.01, z: 32.5, yaw: -0.6, pitch: -0.15 };
}

// Grid traversal selects the first solid cell, including its entry face.
export function raycast(world, origin, direction, reach = 6) {
  const cell = origin.map(Math.floor);
  const step = direction.map(v => Math.sign(v));
  const delta = direction.map(v => v === 0 ? Infinity : Math.abs(1 / v));
  const distance = direction.map((v, i) => v === 0 ? Infinity : ((v > 0 ? cell[i] + 1 : cell[i]) - origin[i]) / v);
  let normal = [0, 0, 0], traveled = 0;
  while (traveled <= reach) {
    if (world.get(...cell)) return { cell: [...cell], normal };
    const axis = distance[0] <= distance[1] && distance[0] <= distance[2] ? 0 : distance[1] <= distance[2] ? 1 : 2;
    traveled = distance[axis];
    if (!Number.isFinite(traveled)) break;
    cell[axis] += step[axis];
    distance[axis] += delta[axis];
    normal = [0, 0, 0];
    normal[axis] = -step[axis];
  }
  return null;
}
