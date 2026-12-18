import { nearbyRuins, nearbyVillages, nearbyOutposts } from './terrain.js';

export function discoverRuin(world, player) {
  if (!world.endless || world.terrain < 2) return null;
  const site = nearbyRuins(world.seed, player.x, player.z).find(site =>
    Math.hypot(site.x + 0.5 - player.x, site.z + 0.5 - player.z) < 11 &&
    Math.abs(site.y + 1 - player.y) < 8);
  if (!site || world.playState.discoveries.includes(site.id)) return null;
  world.playState.discoveries.push(site.id);
  if (world.playState.discoveries.length > 10_000) world.playState.discoveries.shift();
  return site;
}
export function discoverVillage(world, player) {
  if (!world.endless || world.terrain < 3) return null;
  const site = nearbyVillages(world.seed, player.x, player.z, world.terrain).find(site =>
    Math.hypot(site.x + 0.5 - player.x, site.z + 0.5 - player.z) < 19 && Math.abs(site.y + 1 - player.y) < 8);
  if (!site || world.playState.discoveries.includes(site.id)) return null;
  world.playState.discoveries.push(site.id);
  if (world.playState.discoveries.length > 10000) world.playState.discoveries.shift();
  return site;
}
export function discoverOutpost(world, player) {
  if (!world.endless || world.terrain < 5) return null;
  const site = nearbyOutposts(world.seed, player.x, player.z).find(site =>
    Math.hypot(site.x + 0.5 - player.x, site.z + 0.5 - player.z) < 12 && Math.abs(site.y + 1 - player.y) < 9);
  if (!site || world.playState.discoveries.includes(site.id)) return null;
  world.playState.discoveries.push(site.id);
  if (world.playState.discoveries.length > 10000) world.playState.discoveries.shift();
  return site;
}
