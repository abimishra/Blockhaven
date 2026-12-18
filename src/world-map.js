import { terrainColumn, nearbyRuins, nearbyVillages, nearbyOutposts } from './terrain.js';

export const BIOME_COLORS = {
  Meadow: '#84b95a',
  Forest: '#4e8446',
  'Cherry grove': '#d998ad',
  'Pine taiga': '#4b6e5c',
  'Snowy mountains': '#e5eff2',
  Desert: '#e2cc92',
  'Redrock mesas': '#c37b58',
  'Reed wetlands': '#699787',
  River: '#4a9ec0',
  Lake: '#3e8eb5',
};

function shadeHex(hex, factor) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.max(0, Math.round(((n >> 16) & 255) * factor)));
  const g = Math.min(255, Math.max(0, Math.round(((n >> 8) & 255) * factor)));
  const b = Math.min(255, Math.max(0, Math.round((n & 255) * factor)));
  return `rgb(${r},${g},${b})`;
}

/**
 * Renders a crisp top-down explorer map showing biome colors, elevation contours,
 * rivers/lakes, player heading, and nearby landmarks (villages, ruins, outposts).
 */
export function renderExplorerMap(canvas, world, player, scale = 2) {
  if (!canvas) return { landmarks: [] };
  const ctx = canvas.getContext('2d');
  if (!ctx) return { landmarks: [] };
  const w = canvas.width, h = canvas.height;
  const step = 4; // 4x4 crisp map pixels per sampled cell for instant rendering
  const blocksPerPixel = scale;
  const cx = Math.floor(player.x), cz = Math.floor(player.z);

  ctx.fillStyle = '#18342d';
  ctx.fillRect(0, 0, w, h);

  if (!world.endless) {
    for (let py = 0; py < h; py += step) for (let px = 0; px < w; px += step) {
      const wx = Math.floor((px / w) * 64), wz = Math.floor((py / h) * 64);
      const y = world.surface(wx, wz);
      ctx.fillStyle = y <= 5 ? '#4a9ec0' : shadeHex('#84b95a', 0.78 + (y / 28) * 0.42);
      ctx.fillRect(px, py, step, step);
    }
  } else {
    for (let py = 0; py < h; py += step) for (let px = 0; px < w; px += step) {
      const wx = cx + Math.round((px - w / 2) * blocksPerPixel);
      const wz = cz + Math.round((py - h / 2) * blocksPerPixel);
      const col = terrainColumn(world.seed, wx, wz, world.terrain);
      const base = BIOME_COLORS[col.biome] || '#84b95a';
      const factor = col.water ? 1 : (0.76 + Math.min(0.45, (col.height - 6) * 0.015));
      ctx.fillStyle = shadeHex(base, factor);
      ctx.fillRect(px, py, step, step);
    }
  }

  // Subtle compass grid
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h);
  ctx.moveTo(0, h / 2); ctx.lineTo(w, h / 2);
  ctx.stroke();

  // Plot landmarks within map view
  const landmarks = [];
  if (world.endless && world.terrain >= 2) {
    const discoveries = new Set(world.playState.discoveries);
    const all = [
      ...nearbyRuins(world.seed, player.x, player.z).map(s => ({ ...s, kind: 'ruin', color: '#c89ef2' })),
      ...(world.terrain >= 3 ? nearbyVillages(world.seed, player.x, player.z, world.terrain).map(s => ({ ...s, kind: 'village', color: '#f5cb6e' })) : []),
      ...(world.terrain >= 5 ? nearbyOutposts(world.seed, player.x, player.z).map(s => ({ ...s, kind: 'outpost', color: '#7de6d2' })) : []),
    ];
    for (const site of all) {
      const sx = w / 2 + (site.x - player.x) / blocksPerPixel;
      const sy = h / 2 + (site.z - player.z) / blocksPerPixel;
      const dist = Math.round(Math.hypot(site.x - player.x, site.z - player.z));
      landmarks.push({ ...site, dist, discovered: discoveries.has(site.id) });
      if (sx < 8 || sx > w - 8 || sy < 8 || sy > h - 8) continue;
      ctx.fillStyle = site.color;
      ctx.strokeStyle = '#12241f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, discoveries.has(site.id) ? 6 : 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Player directional arrow at center
  const px = world.endless ? w / 2 : (player.x / 64) * w;
  const py = world.endless ? h / 2 : (player.z / 64) * h;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(-player.yaw);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#112620';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -9);
  ctx.lineTo(6, 7);
  ctx.lineTo(0, 3.5);
  ctx.lineTo(-6, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  return { landmarks: landmarks.sort((a, b) => a.dist - b.dist).slice(0, 8) };
}
