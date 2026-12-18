import * as THREE from 'three';
import { BLOCKS } from './blocks.js';
import { random } from './world.js';
import { PLANT_KINDS, plantPixel } from './plant-textures.js';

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
  // Plant sprites come last so every block tile keeps its original index and pixels.
  const plantTiles = new Map(PLANT_KINDS.map(kind => [kind, tileIndex({ texture: `plant:${kind}`, color: '#ffffff' })]));
  const canvas = document.createElement('canvas');
  const columns = Math.min(64, tiles.length), rows = Math.ceil(tiles.length / columns);
  canvas.width = columns * 16;
  canvas.height = rows * 16;
  if (canvas.height > 2048) throw new Error('The block atlas exceeds the device texture budget.');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Could not create the block textures.');
  const rng = random(9127);
  const color = new THREE.Color(), hsl = {};
  for (let tile = 0; tile < tiles.length; tile++) {
    const block = tiles[tile];
    for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
      color.set(block.color);
      const grain = rng();
      const patch = Math.sin(Math.floor(x / 2) * 2.7 + Math.floor(y / 2) * 4.1);
      let shade = 0.83 + grain * 0.25 + patch * 0.055, alpha = 1;
      const kind = block.texture;
      if (kind.startsWith('plant:')) {
        const plantColor = plantPixel(kind.slice(6), x, y);
        if (!plantColor) continue;
        color.set(plantColor);
        shade = 0.94 + grain * 0.12;
      } else if (kind === 'grass') {
        const edge = 3 + ((x * 7 + (x % 3) * 2) % 5);
        if (y < edge) {
          color.set((x + y) % 3 === 0 ? '#72b53c' : '#5a9a2e');
          if (y === 0) shade *= 1.1;
        } else {
          color.set('#8a5a34');
          if (y === edge) shade *= 0.64;
          if ((x * 7 + y * 11) % 19 < 3) color.set('#a8794d');
          else if ((x * 13 + y * 5) % 23 < 2) color.set('#5f3d22');
        }
      } else if (kind === 'grassTop') {
        color.set(block.color || '#68ad3a');
        const tuft = (x * 5 + y * 7) % 13;
        if (tuft < 3) shade *= 0.80;
        else if (tuft === 7 || tuft === 11) shade *= 1.14;
      } else if (kind === 'water') {
        alpha = 0.64;
        const wave = Math.sin((x + y * 0.6) * 0.78) * 0.08 + Math.cos((x * 0.5 - y) * 0.9) * 0.06;
        shade = 0.92 + wave + grain * 0.06;
        if ((x + y * 2) % 15 === 0 || (x * 3 + y) % 19 === 1) { color.set('#b9ecfa'); alpha = 0.76; shade = 1.06; }
      } else if (kind === 'sand') {
        const ripple = Math.sin((y + Math.floor(x / 4)) * 1.1) * 0.045;
        shade = 0.93 + ripple + grain * 0.11;
        if ((x * 7 + y * 13) % 29 < 2) shade *= 1.09;
      } else if (kind === 'noise') {
        const blob = Math.sin(Math.floor(x / 3) * 1.9 + Math.floor(y / 3) * 3.3) > 0.45 ? 0.86 : 1;
        shade = (0.8 + grain * 0.34) * blob;
        if ((x * 7 + y * 13) % 23 < 3) shade *= 1.14;
      } else if (kind === 'log') {
        const groove = (x + Math.floor(y / 5)) % 4;
        if (groove === 0) shade *= 0.74;
        else if (groove === 2) shade *= 1.14;
        if ((x * 3 + y) % 17 === 0) shade *= 0.75;
      } else if (kind === 'rings') {
        const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5));
        if (d <= 6.2) color.set(block.color === '#5c4730' ? '#8a6a45' : '#b08850');
        if (d > 6.2) shade *= 0.9;
        else if (Math.floor(d) % 2 === 0) shade *= 0.78;
        else shade *= 1.12;
      } else if (kind === 'planks') {
        if (y % 4 === 0 || (x + Math.floor(y / 4) * 7) % 16 === 0) shade *= 0.56;
        else if (y % 4 === 1) shade *= 1.15;
        else if (y % 4 === 3) shade *= 0.90;
        else if ((x * 3 + y) % 17 < 2) shade *= 0.84;
      } else if (kind === 'brick' || kind === 'tiles') {
        if (y % 8 === 0 || (x + (y < 8 ? 0 : 8)) % 16 === 0) { color.set(kind === 'tiles' ? '#4a5d64' : '#d6c2a5'); shade = 0.88; }
        else if (y % 8 === 1) shade *= 1.14;
        else if (y % 8 === 7) shade *= 0.86;
      } else if (kind === 'cobble' || kind === 'moss') {
        const seam = (x + Math.floor(y / 5) * 3) % 6 === 0 || y % 5 === 0;
        if (seam) shade *= 0.58;
        else if ((x + Math.floor(y / 5) * 3) % 6 === 1 || y % 5 === 1) shade *= 1.16;
        if (kind === 'moss' && (x * 3 + y * 5) % 11 < 4) { color.set('#5a863e'); shade *= 1.04; }
      } else if (kind === 'marble') {
        if ((x + y * 2) % 17 === 0 || (x * 2 - y + 32) % 23 === 0) shade *= 0.78;
        else shade *= 1.04;
      } else if (kind === 'metal') {
        if (x === 0 || y === 0) shade *= 1.18;
        if (x === 15 || y === 15) shade *= 0.68;
        if ((x === 2 || x === 13) && (y === 2 || y === 13)) shade *= 0.48;
      } else if (kind === 'gem') {
        const facet = (x + y) % 6;
        if (facet === 0) shade *= 1.32;
        else if (facet === 3) shade *= 0.74;
        if ((x === 3 && y === 3) || (x === 10 && y === 5)) { color.lerp(new THREE.Color('#ffffff'), 0.45); shade = 1.15; }
      } else if (kind === 'cloth') {
        if ((x + y) % 2 === 0) shade *= 0.92;
        if ((x * 3 + y) % 7 === 0) shade *= 1.07;
      } else if (kind === 'concrete' && (x * 11 + y * 7) % 31 === 0) shade *= 0.7;
      else if (kind === 'ore') {
        const cx = Math.floor(x / 2), cy = Math.floor(y / 2);
        const vein = (cx * 7 + cy * 13) % 11;
        if (vein < 3 && x > 1 && x < 14 && y > 1 && y < 14) {
          color.set(block.color);
          shade = ((x + y) % 2 === 0) ? 1.34 : 0.96;
        } else {
          color.set('#808080');
          if ((x + Math.floor(y / 4) * 5) % 13 === 0) shade *= 0.78;
        }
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
        if ((x * 7 + y * 11) % 131 === 0) color.set(['#f6d93a', '#e8433f', '#ffffff', '#5b8ff0'][(x + y * 3) % 4]);
      } else if (kind === 'leaves') {
        const clump = Math.sin(Math.floor(x / 2) * 2.3 + Math.floor(y / 2) * 3.7) * 0.07;
        shade = 0.78 + grain * 0.4 + clump;
        if (grain < 0.1) shade *= 0.55;
        else if (grain > 0.92) shade *= 1.12;
      }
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
      color.getHSL(hsl);
      color.setHSL(hsl.h, Math.min(1, hsl.s * 1.28 + (hsl.s > 0.08 ? 0.05 : 0)), THREE.MathUtils.clamp((hsl.l - 0.5) * 1.12 + 0.49, 0, 1));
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
    plantTile: kind => plantTiles.get(kind),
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
