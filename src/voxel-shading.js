import { BLOCKS, isFullBlock } from './blocks.js';

export function createVoxelShading(world) {
  const cache = new Map();
  function opaque(x, y, z) {
    const key = `${x},${y},${z}`;
    if (!cache.has(key)) {
      const id = world.get(x, y, z);
      cache.set(key, isFullBlock(id) && !BLOCKS[id].transparent);
    }
    return Number(cache.get(key));
  }
  return (x, y, z, normal, corner) => {
    const axis = normal.findIndex(value => value !== 0);
    const a = (axis + 1) % 3, b = (axis + 2) % 3;
    const outside = [x + normal[0], y + normal[1], z + normal[2]];
    const sideA = [...outside], sideB = [...outside], diagonal = [...outside];
    sideA[a] += corner[a] ? 1 : -1;
    sideB[b] += corner[b] ? 1 : -1;
    diagonal[a] = sideA[a]; diagonal[b] = sideB[b];
    const sa = opaque(...sideA), sb = opaque(...sideB);
    const occlusion = sa && sb ? 3 : sa + sb + opaque(...diagonal);
    const directional = normal[1] > 0 ? 1 : normal[1] < 0 ? 0.6 : normal[0] ? 0.86 : 0.76;
    return directional * (1 - occlusion * 0.13);
  };
}

/**
 * Smooth voxel chunk lighting: combines directional face shade,
 * vertex ambient occlusion, smoothed skylight columns, and warm local glow
 * from nearby torches, lanterns, and glowing crystals.
 */
export function createChunkLighting(world, cx, cz, chunkSize = 16) {
  const height = world.height ?? 40;
  const minX = cx * chunkSize - 1;
  const minZ = cz * chunkSize - 1;
  const span = chunkSize + 2;
  const skyTop = new Int16Array(span * span);
  const emitters = [];

  for (let lx = 0; lx < span; lx++) for (let lz = 0; lz < span; lz++) {
    const wx = minX + lx, wz = minZ + lz;
    let highest = -1;
    for (let y = height - 1; y >= 0; y--) {
      const id = world.get(wx, y, wz);
      if (!id) continue;
      const def = BLOCKS[id];
      if (def?.light) emitters.push({ x: wx + 0.5, y: y + 0.6, z: wz + 0.5, radius: 9.5, r: 0.52, g: 0.36, b: 0.14 });
      else if (def?.texture === 'gem') emitters.push({ x: wx + 0.5, y: y + 0.5, z: wz + 0.5, radius: 4.5, r: 0.18, g: 0.14, b: 0.28 });
      if (highest < 0 && isFullBlock(id) && !def.transparent) highest = y;
    }
    skyTop[lx * span + lz] = highest;
  }

  const aoShade = createVoxelShading(world);

  function columnSky(wx, y, wz) {
    const lx = wx - minX, lz = wz - minZ;
    if (lx < 0 || lx >= span || lz < 0 || lz >= span) return 1;
    const top = skyTop[lx * span + lz];
    if (y > top) return 1;
    const depth = top - y;
    return Math.max(0.42, 0.84 - depth * 0.045);
  }

  return (x, y, z, normal, corner, fullOpaque = true) => {
    const base = fullOpaque ? aoShade(x, y, z, normal, corner) : (normal[1] > 0 ? 1 : normal[1] < 0 ? 0.66 : normal[0] ? 0.88 : 0.8);
    const ox = x + normal[0], oy = y + normal[1], oz = z + normal[2];
    const sky = (
      columnSky(ox, oy, oz) * 0.55 +
      columnSky(ox + (corner[0] ? 1 : -1), oy, oz) * 0.15 +
      columnSky(ox, oy, oz + (corner[2] ? 1 : -1)) * 0.15 +
      columnSky(ox + (corner[0] ? 1 : -1), oy, oz + (corner[2] ? 1 : -1)) * 0.15
    );
    let r = base * sky, g = base * sky, b = base * sky;
    if (emitters.length) {
      const vx = x + corner[0] + normal[0] * 0.15;
      const vy = y + corner[1] + normal[1] * 0.15;
      const vz = z + corner[2] + normal[2] * 0.15;
      for (const emitter of emitters) {
        const dist = Math.hypot(vx - emitter.x, vy - emitter.y, vz - emitter.z);
        if (dist >= emitter.radius) continue;
        const falloff = (1 - dist / emitter.radius) ** 1.6;
        r += emitter.r * falloff;
        g += emitter.g * falloff;
        b += emitter.b * falloff;
      }
    }
    return [Math.min(1.18, r), Math.min(1.16, g), Math.min(1.14, b)];
  };
}
