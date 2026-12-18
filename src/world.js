import { BLOCKS, doorId, doorInfo, blockShapes, isFullBlock, orientBlock, gateInfo, ladderSupport } from './blocks.js';
import { generateChunk, COORD_LIMIT, CHUNK_LIMIT, TERRAIN_VERSION, heightForTerrain } from './terrain.js';
import { restorePlayState } from './play-state.js';
import { cropConditions, CROP_LIMIT, SPRINKLER_LIMIT } from './farming-state.js';
export { COORD_LIMIT, CHUNK_LIMIT } from './terrain.js';
export { BLOCKS, DOOR, doorId, doorInfo, blockBounds, isOnLadder } from './blocks.js';

export const SIZE = 64;
export const HEIGHT = 40;
export const CHUNK = 16;
export const indexOf = (x, y, z) => x + SIZE * (z + SIZE * y);
export const inBounds = (x, y, z) => [x, y, z].every(Number.isInteger) && x >= 0 && z >= 0 && y >= 0 && x < SIZE && z < SIZE && y < HEIGHT;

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
  constructor(seed = 271828, { endless = false, terrain = TERRAIN_VERSION } = {}) {
    this.seed = seed;
    this.endless = Boolean(endless);
    if (endless && ![1, 2, 3, 4, 5].includes(terrain)) throw new Error('Unsupported terrain revision.');
    this.terrain = endless ? terrain : 0;
    this.height = endless ? heightForTerrain(terrain) : HEIGHT;
    this.playState = restorePlayState();
    this.blocks = endless ? undefined : new Uint16Array(SIZE * SIZE * HEIGHT);
    this.chunks = new Map(); // Natural chunks only; edits live independently of this LRU.
    this.edits = new Map(); // Legacy numeric indices; endless "x,y,z" keys.
    this.signs = new Map(); // Canonical coordinate keys in both world formats.
    if (!endless) this.generate();
  }
  // Practical endless range: integer cells [-1,000,000, 1,000,000) on both axes.
  inBounds(x, y, z) {
    return this.endless ? [x, y, z].every(Number.isInteger) && y >= 0 && y < this.height &&
      x >= -COORD_LIMIT && x < COORD_LIMIT && z >= -COORD_LIMIT && z < COORD_LIMIT : inBounds(x, y, z);
  }
  isEdited(x, y, z) {
    return this.inBounds(x, y, z) && this.edits.has(this.endless ? `${x},${y},${z}` : indexOf(x, y, z));
  }
  // Center is in block coordinates; radius is in chunks (Chebyshev distance).
  trimChunks(centerX, centerZ, radius) {
    if (![centerX, centerZ, radius].every(Number.isFinite) || radius < 0) return;
    const cx = Math.floor(centerX / CHUNK), cz = Math.floor(centerZ / CHUNK);
    for (const key of this.chunks.keys()) {
      const [x, z] = key.split(',').map(Number);
      if (Math.max(Math.abs(x - cx), Math.abs(z - cz)) > radius) this.chunks.delete(key);
    }
  }
  get(x, y, z) {
    if (!this.inBounds(x, y, z)) return 0;
    if (!this.endless) return this.blocks[indexOf(x, y, z)];
    const edit = this.edits.get(`${x},${y},${z}`);
    if (edit !== undefined) return edit;
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK), key = `${cx},${cz}`;
    const chunk = this.chunks.get(key) ?? generateChunk(this.seed, cx, cz, this.terrain);
    this.chunks.delete(key);
    this.chunks.set(key, chunk);
    if (this.chunks.size > CHUNK_LIMIT) this.chunks.delete(this.chunks.keys().next().value);
    return chunk[x - cx * CHUNK + CHUNK * (z - cz * CHUNK + CHUNK * y)];
  }
  set(x, y, z, block) {
    if (!this.inBounds(x, y, z) || y === 0 || !Number.isInteger(block) || block < 0 || block >= BLOCKS.length || BLOCKS[block]?.spawnVehicle) return false;
    const i = this.endless ? `${x},${y},${z}` : indexOf(x, y, z);
    this.recordCell(x, y, z);
    this.signs.delete(`${x},${y},${z}`);
    if (!this.endless) this.blocks[i] = block;
    this.edits.set(i, block);
    return true;
  }
  recordCell(x, y, z) {
    const key = this.endless ? `${x},${y},${z}` : indexOf(x, y, z);
    if (this.recording && !this.recording.has(key)) this.recording.set(key, {
      cell: [x, y, z], before: this.get(x, y, z), beforeText: this.getSignText(x, y, z),
      edited: this.edits.has(key), edit: this.edits.get(key),
    });
  }
  getSignText(x, y, z) { return this.signs.get(`${x},${y},${z}`) ?? ''; }
  setSignText(x, y, z, text) {
    if (!this.inBounds(x, y, z) || !BLOCKS[this.get(x, y, z)]?.sign || typeof text !== 'string') return { error: 'Aim at a standing sign to edit its label.' };
    const cleaned = cleanSignText(text);
    this.recordCell(x, y, z);
    if (cleaned) this.signs.set(`${x},${y},${z}`, cleaned);
    else this.signs.delete(`${x},${y},${z}`);
    return { cells: [[x, y, z]] };
  }
  captureEdit(action) {
    if (this.recording) throw new Error('A world edit is already in progress.');
    const changes = this.recording = new Map();
    const rollback = () => {
      for (const [key, { cell, before, beforeText, edited, edit }] of changes) {
        if (!this.endless) this.blocks[key] = before;
        if (edited) this.edits.set(key, edit);
        else this.edits.delete(key);
        const signKey = cell.join(',');
        if (beforeText) this.signs.set(signKey, beforeText);
        else this.signs.delete(signKey);
      }
    };
    try {
      const result = action();
      if (result?.error) { rollback(); return { result, changes: [] }; }
      return { result, changes: [...changes.values()].map(({ cell, before, beforeText }) => ({
        cell, before, beforeText, after: this.get(...cell), afterText: this.getSignText(...cell),
      })).filter(change => change.before !== change.after || change.beforeText !== change.afterText) };
    } catch (error) {
      rollback();
      throw error;
    } finally { this.recording = null; }
  }
  placeObject(x, y, z, baseId, orientation, player) {
    const block = orientBlock(baseId, orientation), definition = BLOCKS[block];
    if (!definition || definition.door || definition.spawnVehicle || y <= 0 || !this.inBounds(x, y, z)) return { error: 'Choose a placeable object within the world.' };
    if (this.get(x, y, z)) return { error: 'Clear a cell for this object.' };
    if (definition.crop) {
      const conditions = cropConditions(this, x, y, z);
      if (conditions.error) return conditions;
      if ([...this.edits.values()].filter(id => BLOCKS[id]?.crop).length >= CROP_LIMIT) return { error: 'This world has reached the 128-crop planting limit.' };
    }
    if (definition.sprinkler && [...this.edits.values()].filter(id => BLOCKS[id]?.sprinkler).length >= SPRINKLER_LIMIT) return { error: `This world has reached the ${SPRINKLER_LIMIT}-sprinkler limit.` };
    if (definition.floorSupport && !isFullBlock(this.get(x, y - 1, z))) return { error: 'This object needs a full solid floor block.' };
    const wall = ladderSupport(block);
    if (wall && !isFullBlock(this.get(x + wall[0], y, z + wall[1]))) return { error: 'Attach the ladder to a full solid wall block.' };
    if (player && intersectsPlayer(x, y, z, player, block, this)) return { error: 'Step back to leave room for this object.' };
    this.set(x, y, z, block);
    return { cells: [[x, y, z]] };
  }
  toggleGate(x, y, z, player) {
    const block = this.get(x, y, z), info = gateInfo(block);
    if (!info) return { error: 'Aim at a gate to open or close it.' };
    const definition = BLOCKS[block];
    const next = definition.variants[info.orientation * 2 + Number(!info.open)];
    if (player && intersectsPlayer(x, y, z, player, next, this)) return { error: 'Step away from the gate before moving it.' };
    this.set(x, y, z, next);
    return { cells: [[x, y, z]] };
  }
  placeDoor(x, y, z, orientation, player) {
    if (![x, y, z, orientation].every(Number.isInteger) || orientation < 0 || orientation > 3 || y <= 0 || !this.inBounds(x, y + 1, z)) return { error: 'A door needs two blocks of space within the world.' };
    if (this.get(x, y, z) || this.get(x, y + 1, z)) return { error: 'Clear two blocks of space for the door.' };
    if (!isFullBlock(this.get(x, y - 1, z))) return { error: 'Place the door on a full solid floor block.' };
    const lower = doorId(orientation);
    if (intersectsPlayer(x, y, z, player, lower) || intersectsPlayer(x, y + 1, z, player, lower)) return { error: 'Step back to leave room for the door.' };
    this.set(x, y, z, lower);
    this.set(x, y + 1, z, lower + 1);
    return { cells: [[x, y, z], [x, y + 1, z]] };
  }
  toggleDoor(x, y, z, player) {
    const info = doorInfo(this.get(x, y, z));
    if (!info) return { error: 'Aim at a nearby door to open or close it.' };
    const bottom = y - Number(info.upper);
    const lower = doorId(info.orientation, info.open);
    if (this.get(x, bottom, z) !== lower || this.get(x, bottom + 1, z) !== lower + 1) return { error: 'This door is incomplete. Mine it and place it again.' };
    const next = doorId(info.orientation, !info.open);
    if (intersectsPlayer(x, bottom, z, player, next) || intersectsPlayer(x, bottom + 1, z, player, next)) return { error: 'Step away from the door before moving it.' };
    this.set(x, bottom, z, next);
    this.set(x, bottom + 1, z, next + 1);
    return { cells: [[x, bottom, z], [x, bottom + 1, z]] };
  }
  mine(x, y, z) {
    const id = this.get(x, y, z);
    if (!id) return { error: 'Aim at a nearby block first.' };
    if (y === 0) return { error: 'The foundation of the island cannot be mined.' };
    const cells = this.removalCells(x, y, z);
    for (const cell of cells) this.set(...cell, 0);
    return { cells };
  }
  removalCells(x, y, z) {
    if (!this.inBounds(x, y, z) || y === 0 || !this.get(x, y, z)) return [];
    const cells = [[x, y, z]], seen = new Set([`${x},${y},${z}`]);
    const include = (a, b, c) => {
      const key = `${a},${b},${c}`;
      if (b > 0 && this.inBounds(a, b, c) && this.get(a, b, c) && !seen.has(key)) {
        seen.add(key); cells.push([a, b, c]);
      }
    };
    for (let i = 0; i < cells.length; i++) {
      const [a, b, c] = cells[i], info = doorInfo(this.get(a, b, c));
      if (info) include(a, b + (info.upper ? -1 : 1), c);
      const above = BLOCKS[this.get(a, b + 1, c)];
      if (above?.floorSupport || above?.door && !above.door.upper) include(a, b + 1, c);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const support = ladderSupport(this.get(a + dx, b, c + dz));
        if (support && support[0] === -dx && support[1] === -dz) include(a + dx, b, c + dz);
      }
    }
    return cells;
  }
  surface(x, z) {
    for (let y = this.height - 1; y >= 0; y--) if (this.get(x, y, z)) return y;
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
  serialize(player, builder) {
    const signs = this.signs.size ? [...this.signs].map(([key, text]) => [...key.split(',').map(Number), text]) : undefined;
    // v2 uses [x,y,z,block] edits and pins the procedural terrain revision.
    if (this.endless) return JSON.stringify({
      version: 2, format: 'blockhaven-endless', terrain: this.terrain, seed: this.seed,
      edits: [...this.edits].map(([key, block]) => [...key.split(',').map(Number), block]), player, builder, play: this.playState, signs,
    });
    return JSON.stringify({ version: 1, seed: this.seed, edits: [...this.edits], player, builder, play: this.playState, signs });
  }
  static restore(text) {
    const data = JSON.parse(text);
    if (data?.version === 2) return restoreEndless(data);
    if (!data || data.version !== 1 || !Number.isInteger(data.seed) || data.seed < 0 || data.seed > 0xffffffff || !Array.isArray(data.edits) || data.edits.length > SIZE * SIZE * HEIGHT) throw new Error('This is not a supported Blockhaven world.');
    for (const edit of data.edits) {
      if (!Array.isArray(edit) || edit.length !== 2 || !Number.isInteger(edit[0]) || edit[0] < SIZE * SIZE || edit[0] >= SIZE * SIZE * HEIGHT || !Number.isInteger(edit[1]) || edit[1] < 0 || edit[1] >= BLOCKS.length || BLOCKS[edit[1]]?.spawnVehicle) throw new Error('The world contains invalid blocks.');
    }
    const p = data.player;
    if (!p || !['x', 'y', 'z', 'yaw', 'pitch'].every(key => typeof p[key] === 'number' && Number.isFinite(p[key])) || p.x < 0.3 || p.x > SIZE - 0.3 || p.z < 0.3 || p.z > SIZE - 0.3 || p.y < 1 || p.y > HEIGHT + 4 || Math.abs(p.pitch) > Math.PI / 2 || Math.abs(p.yaw) > 1e6) throw new Error('The world contains an invalid player position.');
    const world = new World(data.seed);
    for (const [i, block] of data.edits) { world.blocks[i] = block; world.edits.set(i, block); }
    for (const [i, block] of world.edits) {
      const info = doorInfo(block);
      if (!info) continue;
      const other = i + (info.upper ? -1 : 1) * SIZE * SIZE;
      if (world.blocks[other] !== doorId(info.orientation, info.open, !info.upper)) throw new Error('The world contains an incomplete door.');
    }
    const builder = data.builder === undefined ? { slots: [1, 2, 3, 4, 5, 6, 7, 8], active: 0, flying: false } : data.builder;
    if (!builder || !Array.isArray(builder.slots) || builder.slots.length !== 8 || !builder.slots.every(id => Number.isInteger(id) && id > 0 && BLOCKS[id] && BLOCKS[id].inventory !== false) || !Number.isInteger(builder.active) || builder.active < 0 || builder.active > 7 || typeof builder.flying !== 'boolean') throw new Error('The world contains invalid builder controls.');
    restoreSigns(world, data.signs);
    world.playState = restorePlayState(data.play, world);
    return { world, player: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch }, builder: { slots: [...builder.slots], active: builder.active, flying: builder.flying } };
  }
}
function restoreEndless(data) {
  if (data.format !== 'blockhaven-endless' || ![1, 2, 3, 4, 5].includes(data.terrain) ||
      !Number.isInteger(data.seed) || data.seed < 0 || data.seed > 0xffffffff ||
      !Array.isArray(data.edits) || data.edits.length > 500_000) throw new Error('This is not a supported endless Blockhaven world.');
  const world = new World(data.seed, { endless: true, terrain: data.terrain });
  for (const edit of data.edits) {
    if (!Array.isArray(edit) || edit.length !== 4) throw new Error('The world contains invalid blocks.');
    const [x, y, z, block] = edit;
    if (!world.inBounds(x, y, z) || y === 0 || !Number.isInteger(block) || block < 0 ||
        block >= BLOCKS.length || BLOCKS[block]?.spawnVehicle || world.isEdited(x, y, z)) throw new Error('The world contains invalid blocks.');
    world.set(x, y, z, block);
  }
  const p = data.player;
  if (!p || !['x', 'y', 'z', 'yaw', 'pitch'].every(key => typeof p[key] === 'number' && Number.isFinite(p[key])) ||
      p.x < -COORD_LIMIT + 0.3 || p.x > COORD_LIMIT - 0.3 ||
      p.z < -COORD_LIMIT + 0.3 || p.z > COORD_LIMIT - 0.3 ||
      p.y < 1 || p.y > world.height + 4 || Math.abs(p.pitch) > Math.PI / 2 || Math.abs(p.yaw) > 1e6) throw new Error('The world contains an invalid player position.');
  const builder = data.builder === undefined ? { slots: [1, 2, 3, 4, 5, 6, 7, 8], active: 0, flying: false } : data.builder;
  if (!builder || !Array.isArray(builder.slots) || builder.slots.length !== 8 ||
      !builder.slots.every(id => Number.isInteger(id) && id > 0 && BLOCKS[id] && BLOCKS[id].inventory !== false) ||
      !Number.isInteger(builder.active) || builder.active < 0 || builder.active > 7 ||
      typeof builder.flying !== 'boolean') throw new Error('The world contains invalid builder controls.');
  for (const [key, block] of world.edits) {
    const info = doorInfo(block);
    if (!info) continue;
    const [x, y, z] = key.split(',').map(Number);
    const otherY = y + (info.upper ? -1 : 1);
    if (!world.inBounds(x, otherY, z) ||
        world.get(x, otherY, z) !== doorId(info.orientation, info.open, !info.upper)) throw new Error('The world contains an incomplete door.');
  }
  restoreSigns(world, data.signs);
  world.playState = restorePlayState(data.play, world);
  return {
    world, player: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch },
    builder: { slots: [...builder.slots], active: builder.active, flying: builder.flying },
  };
}
function cleanSignText(text) {
  return text.replace(/\r\n?/g, '\n').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().split('\n').slice(0, 3).join('\n').slice(0, 96).trim();
}
function restoreSigns(world, signs) {
  if (signs === undefined) return;
  if (!Array.isArray(signs) || signs.length > 500_000) throw new Error('The world contains invalid sign labels.');
  for (const entry of signs) {
    if (!Array.isArray(entry) || entry.length !== 4) throw new Error('The world contains invalid sign labels.');
    const [x, y, z, text] = entry;
    if (!world.inBounds(x, y, z) || !BLOCKS[world.get(x, y, z)]?.sign || typeof text !== 'string' ||
      !text || cleanSignText(text) !== text || world.signs.has(`${x},${y},${z}`)) throw new Error('The world contains invalid sign labels.');
    world.signs.set(`${x},${y},${z}`, text);
  }
}
export function intersectsPlayer(x, y, z, player, block = 1, world) {
  if (BLOCKS[block]?.solid === false) return false;
  return blockShapes(block, world, x, y, z).some(bounds => x + bounds.min[0] < player.x + 0.3 && x + bounds.max[0] > player.x - 0.3 && z + bounds.min[2] < player.z + 0.3 && z + bounds.max[2] > player.z - 0.3 && y + bounds.min[1] < player.y + 1.75 && y + bounds.max[1] > player.y);
}
export function collides(world, player) {
  const low = world.endless ? -COORD_LIMIT : 0, high = world.endless ? COORD_LIMIT : SIZE;
  if (![player.x, player.y, player.z].every(Number.isFinite) || player.x < low + 0.3 || player.z < low + 0.3 || player.x > high - 0.3 || player.z > high - 0.3 || player.y < 1) return true;
  for (let x = Math.floor(player.x - 0.3); x <= Math.floor(player.x + 0.3); x++)
    for (let y = Math.floor(player.y); y <= Math.floor(player.y + 1.75); y++)
      for (let z = Math.floor(player.z - 0.3); z <= Math.floor(player.z + 0.3); z++)
        if (intersectsPlayer(x, y, z, player, world.get(x, y, z), world)) return true;
  return false;
}
export function spawn(world) {
  return { x: 32.5, y: world.surface(32, 32) + 1.01, z: 32.5, yaw: -0.6, pitch: -0.15 };
}

export function moveHorizontal(world, player, dx, dz, grounded) {
  for (const [axis, delta] of [['x', dx], ['z', dz]]) {
    if (!delta) continue;
    const previous = player[axis], previousY = player.y;
    player[axis] += delta;
    if (!collides(world, player)) continue;
    if (grounded) {
      player.y += 0.501;
      if (!collides(world, player)) {
        const destination = player[axis];
        player[axis] = previous;
        const headroom = !collides(world, player);
        player[axis] = destination;
        if (headroom) continue;
      }
    }
    player[axis] = previous;
    player.y = previousY;
  }
}

export function moveFlight(world, player, targetY, direction, dt) {
  const ceiling = (world.height ?? HEIGHT) + 3;
  targetY = Math.max(1, Math.min(ceiling, direction ? player.y + direction * 4 * dt : targetY));
  const dy = Math.max(-4 * dt, Math.min(4 * dt, targetY - player.y));
  player.y += dy;
  if (collides(world, player)) {
    player.y -= dy;
    return player.y;
  }
  return targetY;
}

// Grid traversal selects the first solid cell, including its entry face.
export function raycast(world, origin, direction, reach = 6) {
  if (!origin.every(Number.isFinite) || !direction.every(Number.isFinite) || !Number.isFinite(reach) || reach < 0) return null;
  const cell = origin.map(Math.floor);
  const step = direction.map(v => Math.sign(v));
  const delta = direction.map(v => v === 0 ? Infinity : Math.abs(1 / v));
  const distance = direction.map((v, i) => v === 0 ? Infinity : ((v > 0 ? cell[i] + 1 : cell[i]) - origin[i]) / v);
  let normal = [0, 0, 0], traveled = 0;
  while (traveled <= reach) {
    const block = world.get(...cell);
    if (block) {
      if (isFullBlock(block)) return rayHit([...cell], normal, traveled);
      let nearest = null, nearestDistance = Infinity;
      for (const bounds of blockShapes(block, world, ...cell)) {
        let near = -Infinity, far = Infinity, face = [0, 0, 0], misses = false;
        for (let axis = 0; axis < 3; axis++) {
          const low = cell[axis] + bounds.min[axis], high = cell[axis] + bounds.max[axis];
          if (direction[axis] === 0) {
            if (origin[axis] < low || origin[axis] > high) misses = true;
            continue;
          }
          const a = (low - origin[axis]) / direction[axis], b = (high - origin[axis]) / direction[axis];
          if (Math.min(a, b) > near) {
            near = Math.min(a, b); face = [0, 0, 0]; face[axis] = -Math.sign(direction[axis]);
          }
          far = Math.min(far, Math.max(a, b));
        }
        if (!misses && far >= Math.max(0, near) && Math.max(0, near) <= reach && Math.max(0, near) < nearestDistance) {
          nearestDistance = Math.max(0, near);
          nearest = rayHit([...cell], near < 0 ? normal : face, Math.max(0, near));
        }
      }
      if (nearest) return nearest;
    }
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
function rayHit(cell, normal, distance) {
  // Keep the enumerable shape compatible with existing selection consumers.
  return Object.defineProperty({ cell, normal }, 'distance', { value: distance, enumerable: false });
}
