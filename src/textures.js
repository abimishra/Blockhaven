import * as THREE from 'three';
import { BLOCKS } from './blocks.js';
import { random } from './world.js';

export function createBlockAtlas() {
  const tiles = BLOCKS.slice(1).map(block => ({ ...block }));
  const tops = new Map();
  for (let id = 1; id < BLOCKS.length; id++) {
    if (BLOCKS[id].texture !== 'log' && BLOCKS[id].texture !== 'grass') continue;
    tops.set(id, tiles.length);
    tiles.push({ ...BLOCKS[id], texture: BLOCKS[id].texture === 'log' ? 'rings' : 'grassTop' });
  }
  const canvas = document.createElement('canvas');
  canvas.width = tiles.length * 16;
  canvas.height = 16;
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
      } else if (kind === 'gem' && (x + y) % 7 === 0) shade *= 1.25;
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
      ctx.fillRect(tile * 16 + x, y, 1, 1);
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
    tileFor(block, normalY) {
      if (normalY > 0 && tops.has(block)) return tops.get(block);
      if (normalY < 0 && BLOCKS[block].texture === 'grass') return 1;
      if (normalY < 0 && BLOCKS[block].texture === 'log') return tops.get(block);
      return block - 1;
    },
  };
}
