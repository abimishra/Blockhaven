// Original 16x16 pixel art for natural plants. Row 15 is the bottom of the sprite;
// null pixels are transparent, so each tile works as an alpha-tested cross-quad.

export const PLANT_KINDS = ['tallgrass', 'fern', 'poppy', 'dandelion', 'cornflower', 'tulip', 'daisy', 'mushroomRed', 'mushroomBrown', 'deadbush', 'cane', 'lilypad'];

const GRASS = { dark: '#4a8a2a', mid: '#6cae3a', light: '#92d04e', tip: '#b4e468' };
const maps = new Map();

const blank = () => Array.from({ length: 16 }, () => Array(16).fill(null));
function put(map, x, y, color) {
  const px = Math.round(x), py = Math.round(y);
  if (px >= 0 && px < 16 && py >= 0 && py < 16) map[py][px] = color;
}
function line(map, x0, y0, x1, y1, colors) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= steps; i++) {
    put(map, x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps, colors[i % colors.length]);
  }
}
function ascii(rows, palette) {
  const map = blank();
  const offset = 16 - rows.length;
  rows.forEach((row, r) => [...row.padEnd(16, '.')].forEach((ch, x) => {
    if (palette[ch]) map[r + offset][x] = palette[ch];
  }));
  return map;
}
function blade(map, cx, height, lean, palette = GRASS) {
  for (let r = 0; r < height; r++) {
    const t = r / height;
    const x = cx + lean * t * 3;
    const color = t < 0.3 ? palette.dark : t < 0.65 ? palette.mid : t < 0.92 ? palette.light : palette.tip;
    put(map, x, 15 - r, color);
    if (r < 3) put(map, x + 1, 15 - r, palette.dark);
  }
}

function tallGrass() {
  const map = blank();
  for (const [cx, height, lean] of [[1, 9, 0.5], [3, 13, -0.8], [4, 7, 0.4], [6, 15, 0.7], [7, 10, -0.4], [9, 14, -0.6], [10, 8, 0.5], [12, 13, 0.9], [13, 9, -0.5], [14, 11, 0.4]]) {
    blade(map, cx, height, lean);
  }
  return map;
}

function fern() {
  const map = blank();
  const greens = ['#3f8433', '#58a63f', '#7cc656'];
  for (const [angle, length] of [[-1.2, 8], [-0.78, 11], [-0.32, 13], [0, 14], [0.32, 13], [0.78, 11], [1.2, 8]]) {
    for (let t = 0; t <= length; t++) {
      const x = 7.5 + Math.sin(angle) * t * 0.8;
      const y = 15 - Math.cos(angle) * t * 0.95 + t * t * 0.018 * Math.abs(Math.sin(angle)) * 5;
      put(map, x, y, greens[t % 3]);
      if (t > 2 && t % 2 === 0) { put(map, x - 1, y, greens[2]); put(map, x + 1, y, greens[1]); }
    }
  }
  return map;
}

function deadBush() {
  const map = blank();
  const wood = ['#7a5a34', '#5e4326'];
  for (const [x0, y0, x1, y1] of [[8, 15, 8, 8], [8, 12, 4, 6], [8, 10, 12, 4], [8, 13, 5, 10], [8, 13, 11, 9], [4, 6, 3, 2], [12, 4, 13, 1], [4, 6, 6, 3]]) {
    line(map, x0, y0, x1, y1, wood);
  }
  return map;
}

function sugarCane() {
  const map = blank();
  for (const [x, top] of [[4, 2], [8, 0], [12, 4]]) {
    for (let y = top; y < 16; y++) {
      const node = (y - top) % 5 === 4;
      put(map, x, y, node ? '#6c9a3c' : '#98c95a');
      put(map, x + 1, y, node ? '#547d2d' : '#7fb145');
    }
    put(map, x - 1, top + 2, '#98c95a'); put(map, x - 2, top + 1, '#b4e468');
    put(map, x + 2, top + 3, '#7fb145'); put(map, x + 3, top + 2, '#98c95a');
  }
  return map;
}

function lilyPad() {
  const map = blank();
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const d = Math.hypot(x - 7.5, y - 7.5);
    const notch = x > 8 && Math.abs(y - 7.5) < 1.6 + (x - 8) * 0.12;
    if (d > 7.2 || notch) continue;
    map[y][x] = d > 6 ? '#2f7d33' : (x + y) % 5 === 0 ? '#58b34a' : '#3f9a3a';
  }
  return map;
}

function flower(petal, center, head) {
  const map = blank();
  for (let y = 8; y < 16; y++) put(map, 7, y, '#3a7a2b');
  for (const [x, y] of [[6, 12], [5, 11], [8, 13], [9, 12]]) put(map, x, y, '#4f9a35');
  for (const [x, y] of [[3, 15], [3, 14], [4, 15], [10, 15], [11, 15], [11, 14]]) put(map, x, y, GRASS.mid);
  head.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === 'P') put(map, 5 + c, 2 + r, petal);
    else if (ch === 'C') put(map, 5 + c, 2 + r, center);
  }));
  return map;
}

const ROUND = ['.PPP.', 'PPCPP', 'PCCCP', 'PPCPP', '.PPP.'];
const MUSHROOM_RED = { R: '#d63a2e', W: '#f4f0e6', S: '#e8dfc8', D: '#b02a22' };
const MUSHROOM_BROWN = { R: '#8c6a45', W: '#a8845a', S: '#d8cdb0', D: '#6e5236' };
const MUSHROOM = ['....RRRRRRR.....', '...RRWRRRWRR....', '..RRRRRRRRRRR...', '..RWRRRRRRRWR...', '..DDDDDDDDDDD...', '......SSS.......', '......SSS.......', '.....SSSSS......'];

const BUILDERS = {
  tallgrass: tallGrass,
  fern,
  poppy: () => flower('#e63b3b', '#2e2418', ROUND),
  dandelion: () => flower('#f7d531', '#c99a12', ['..P..', '.PPP.', 'PPCPP', '.PPP.', '..P..']),
  cornflower: () => flower('#4b7bf0', '#a9c0ff', ['P.P.P', '.PCP.', 'PCCCP', '.PCP.', 'P.P.P']),
  tulip: () => flower('#f07ab5', '#fbb2d6', ['P.P.P', 'PPPPP', '.PCP.', '.PPP.', '..P..']),
  daisy: () => flower('#ffffff', '#f7c520', ROUND),
  mushroomRed: () => ascii(MUSHROOM, MUSHROOM_RED),
  mushroomBrown: () => ascii(MUSHROOM, MUSHROOM_BROWN),
  deadbush: deadBush,
  cane: sugarCane,
  lilypad: lilyPad,
};

/** Colour (hex string) of one plant pixel, or null where the sprite is see-through. */
export function plantPixel(kind, x, y) {
  let map = maps.get(kind);
  if (!map) { map = BUILDERS[kind]?.() ?? blank(); maps.set(kind, map); }
  return map[y]?.[x] ?? null;
}
