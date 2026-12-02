import * as THREE from 'three';
import { BLOCKS } from './blocks.js';
import { random } from './world.js';

export function createBlockAtlas() {
  const tiles = [], sides = new Map(), tops = new Map(), shared = new Map();
  const tileIndex = block => {
    const key = `${block.texture}:${block.color}:${Boolean(block.door?.upper)}:${block.textureOrientation ?? 0}`;
    if (!shared.has(key)) { shared.set(key, tiles.length); tiles.push(block); }
    return shared.get(key);
  };
  for (let id = 1; id < BLOCKS.length; id++) {
    sides.set(id, tileIndex(BLOCKS[id]));
    if (BLOCKS[id].texture !== 'log' && BLOCKS[id].texture !== 'grass') continue;
    tops.set(id, tileIndex({ ...BLOCKS[id], texture: BLOCKS[id].texture === 'log' ? 'rings' : 'grassTop' }));
  }
  const canvas = document.createElement('canvas');
  const columns = Math.min(64, tiles.length), rows = Math.ceil(tiles.length / columns);
  canvas.width = columns * 16;
  canvas.height = rows * 16;
  if (canvas.height > 2048) throw new Error('The block atlas exceeds the device texture budget.');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create the block textures.');
  const rng = random(9127);
  for (let tile = 0; tile < tiles.length; tile++) {
    const block = tiles[tile];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      const color = new THREE.Color(block.color);
      let shade = 0.88 + rng() * 0.23, alpha = 1;
      const kind = block.texture;
      if (kind === 'grass') {
        color.set(y < 4 + x % 3 ? '#82ac55' : '#a77954');
      } else if (kind === 'log' && (x % 5 === 0 || x % 9 === 0)) shade *= 0.72;
      else if (kind === 'rings' && Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)) % 3 < 1) shade *= 0.73;
      else if (kind === 'planks') {
        if (y % 5 === 0 || (x + Math.floor(y / 5) * 7) % 16 === 0) shade *= 0.65;
      } else if (kind === 'brick' || kind === 'tiles') {
        if (y % 8 === 0 || (x + (y < 8 ? 0 : 8)) % 16 === 0) { color.set(kind === 'tiles' ? '#50646a' : '#d6bea0'); shade = 0.9; }
      } else if (kind === 'cobble' || kind === 'moss') {
        if ((x + Math.floor(y / 5) * 3) % 7 === 0 || y % 5 === 0) shade *= 0.67;
        if (kind === 'moss' && (x * 3 + y * 5) % 13 < 4) color.set('#658447');
      } else if (kind === 'marble' && (x + y * 2) % 17 === 0) shade *= 0.79;
      else if (kind === 'metal') {
        if (x === 0 || y === 0) shade *= 0.75;
        if ((x === 2 || x === 13) && (y === 2 || y === 13)) shade *= 0.5;
      }       else if (kind === 'gem' && (x + y) % 7 === 0) shade *= 1.25;
      else if (kind === 'cloth') {
        if ((x + y) % 3 === 0) shade *= 0.85;
      } else if (kind === 'concrete' && (x * 11 + y * 7) % 31 === 0) shade *= 0.7;
      else if (kind === 'ore') {
        if ((x * 3 + y * 5) % 17 < 5) { color.set(block.color); shade *= 1.25; }
        else color.set('#626a70');
      } else if (kind === 'books') {
        if (y % 8 === 0) { color.set('#795838'); shade *= 0.8; }
        else {
          const colors = ['#b7786b', '#a8b68c', '#839bb7', '#d2bd86', '#b69abb'];
          color.set(colors[Math.floor(x / 3) % colors.length]);
          if (x % 3 === 0) shade *= 0.6;
        }
      } else if (kind === 'grate') {
        if (x % 4 < 2 && y > 1 && y < 14) color.set('#39434b');
      } else if (kind === 'blastCrate') {
        if (x < 2 || x > 13 || y < 2 || y > 13) color.set('#684f3f');
        else if (Math.abs(x - 7.5) + Math.abs(y - 7.5) < 4) color.set('#f4e3a1');
        else if (x === 7 || x === 8) color.set('#996549');
      } else if (kind === 'crate') {
        if (x < 2 || x > 13 || y < 2 || y > 13 || Math.abs(x - y) < 2) shade *= 0.65;
      } else if (kind === 'clock') {
        if (x > 3 && x < 12 && y > 3 && y < 12) color.set((x === 8 && y < 9 || y === 8 && x < 9) ? '#39434b' : '#f1e3be');
      } else if (kind === 'machine') {
        if (x < 2 || x > 13 || y === 0 || y === 15) shade *= 0.6;
        if (x > 3 && x < 12 && y > 4 && y < 12) color.set(y % 3 === 0 ? '#91ceb7' : '#394b58');
        if (y > 12 && x % 4 < 2) color.set('#efd075');
      } else if (['lane', 'yellowLane', 'doubleLane', 'crosswalk', 'stop', 'parking', 'arrow', 'chevron'].includes(kind)) {
        const marked = kind === 'lane' || kind === 'yellowLane' ? x >= 7 && x <= 8 && y < 11
          : kind === 'doubleLane' ? x === 5 || x === 6 || x === 9 || x === 10
          : kind === 'crosswalk' ? x % 5 < 3
          : kind === 'stop' ? y > 11
          : kind === 'parking' ? x < 2 || x > 13 || y > 13
          : kind === 'chevron' ? Math.abs(x - 7.5) + y > 12 && Math.abs(x - 7.5) + y < 15
          : x >= 7 && x <= 8 && y >= 4 || y >= 2 && y <= 7 && Math.abs(x - 7.5) <= y - 1;
        if (marked) color.set(kind.includes('Lane') ? '#efd075' : '#e8e4d7');
      }
      else if (kind === 'tilled') {
        if (y % 4 === 0) shade *= 0.62;
        else if (y % 4 === 1) shade *= 1.12;
      }
      else if (kind === 'torch') {
        color.set('#92633d');
        if (x % 5 === 0) shade *= 0.7;
      }
      else if (kind === 'flowers') {
        if ((x * 7 + y * 11) % 41 < 3) color.set(y % 2 ? '#f3d9d4' : '#f3df86');
      } else if (kind === 'leaves' && (x * 3 + y * 7) % 5 === 0) shade *= 0.73;
      else if (kind === 'glass' || kind === 'ice') {
        alpha = kind === 'ice' ? 0.48 : 0.13;
        if (x === 0 || y === 0 || x === 15 || y === 15) { alpha = 0.85; shade *= 0.75; }
        else if (x === y || x === y + 1) alpha = 0.52;
      } else if (kind === 'door') {
        if (x < 2 || x > 13 || y === 0 || y === 15 || x === 7) shade *= 0.66;
        if (block.door.upper && x > 3 && x < 12 && y > 3 && y < 11) color.set(x === 7 || y === 7 ? '#b28a54' : '#496c69');
        if (!block.door.upper && x === 12 && y === 5) color.set('#eed58d');
      }
      color.multiplyScalar(shade);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = `#${color.getHexString()}`;
      let tx = x, ty = y;
      for (let turn = 0; turn < (block.textureOrientation ?? 0); turn++) [tx, ty] = [ty, 15 - tx];
      ctx.fillRect(tile % columns * 16 + tx, Math.floor(tile / columns) * 16 + ty, 1, 1);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  return {
    texture,
    count: tiles.length,
    width: canvas.width,
    height: canvas.height,
    uvFor(tile, u, v) {
      return [(tile % columns + 0.015 + u * 0.97) / columns,
        (rows - 1 - Math.floor(tile / columns) + 0.015 + v * 0.97) / rows];
    },
    tileFor(block, normalY) {
      if (normalY > 0 && tops.has(block)) return tops.get(block);
      if (normalY < 0 && BLOCKS[block].texture === 'grass') return sides.get(2);
      if (normalY < 0 && BLOCKS[block].texture === 'log') return tops.get(block);
      return sides.get(block);
    },
  };
}
