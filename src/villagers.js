import * as THREE from 'three';
import { nearbyVillages } from './terrain.js';
import { LANTERN, TORCH, WORLD_BLOCKS } from './blocks.js';
import { addBackpackItem, consumeBackpackItem, getItemCount, itemInfo } from './backpack-state.js';

export const VILLAGER_ROLES = [
  {
    role: 'mason',
    name: 'Maren the Mason',
    title: 'Stone Mason',
    tunic: '#5c7c94',
    apron: '#c7b89c',
    hat: '#6b5344',
    offset: [-3, -2],
    trades: [
      { id: 'mason_copper', give: ['b:3', 8], get: ['i:copper_ingot', 2] },
      { id: 'mason_glass', give: ['b:4', 6], get: ['b:21', 4] },
      { id: 'mason_crystal', give: ['i:ancient_relic', 1], get: ['i:crystal_shard', 3] },
      { id: 'mason_brick', give: ['b:3', 6], get: ['b:7', 8] },
    ],
  },
  {
    role: 'botanist',
    name: 'Bram the Botanist',
    title: 'Master Botanist',
    tunic: '#4c865b',
    apron: '#d9c58e',
    hat: '#8c6943',
    offset: [3, 2],
    trades: [
      { id: 'bot_carrot', give: ['i:carrot', 4], get: ['i:gold_ingot', 2] },
      { id: 'bot_berry', give: ['i:berry', 4], get: ['i:iron_ingot', 3] },
      { id: 'bot_corn', give: ['i:corn', 4], get: ['i:crystal_shard', 2] },
      { id: 'bot_koi', give: ['i:golden_koi', 1], get: ['i:gold_ingot', 3] },
      { id: 'bot_cherry', give: ['b:5', 4], get: ['b:' + WORLD_BLOCKS.cherryBlossom, 6] },
    ],
  },
  {
    role: 'tinker',
    name: 'Orin the Tinker',
    title: 'Traveling Tinker',
    tunic: '#9c5c52',
    apron: '#49525e',
    hat: '#3b4a5e',
    offset: [2, -3],
    trades: [
      { id: 'tink_relic', give: ['i:ancient_relic', 1], get: ['i:gold_ingot', 3] },
      { id: 'tink_torch', give: ['i:coal', 2], get: ['b:' + TORCH, 6] },
      { id: 'tink_lantern', give: ['i:copper_ingot', 2], get: ['b:' + LANTERN, 2] },
      { id: 'tink_pearl', give: ['i:pearl_shell', 1], get: ['i:crystal_shard', 3] },
      { id: 'tink_waystone', give: ['i:crystal_shard', 2], get: ['b:' + WORLD_BLOCKS.displayPedestal, 1] },
    ],
  },
];

export function tradeWithVillager(backpack, roleName, tradeId) {
  const role = VILLAGER_ROLES.find(r => r.role === roleName);
  const trade = role?.trades.find(t => t.id === tradeId);
  if (!trade || !backpack) return { error: 'Unknown village trade.' };
  const [giveKey, giveAmt] = trade.give;
  const [getKey, getAmt] = trade.get;
  if (getItemCount(backpack, giveKey) < giveAmt) {
    return { error: `Bring ${giveAmt} ${itemInfo(giveKey)?.name || giveKey} to trade.` };
  }
  consumeBackpackItem(backpack, giveKey, giveAmt);
  addBackpackItem(backpack, getKey, getAmt);
  return { traded: `${itemInfo(getKey)?.name || getKey} ×${getAmt}` };
}

function makeVillagerMesh(role) {
  const root = new THREE.Group();
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const skinMat = new THREE.MeshLambertMaterial({ color: '#d7a57c' });
  const tunicMat = new THREE.MeshLambertMaterial({ color: role.tunic });
  const apronMat = new THREE.MeshLambertMaterial({ color: role.apron });
  const hatMat = new THREE.MeshLambertMaterial({ color: role.hat });
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#1b2421' });
  const part = (mat, sx, sy, sz, x, y, z) => {
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    root.add(m);
    return m;
  };
  const legL = part(apronMat, 0.22, 0.55, 0.24, -0.14, 0.275, 0);
  const legR = part(apronMat, 0.22, 0.55, 0.24, 0.14, 0.275, 0);
  part(tunicMat, 0.54, 0.68, 0.34, 0, 0.89, 0);
  part(apronMat, 0.42, 0.48, 0.37, 0, 0.82, 0);
  const armL = part(tunicMat, 0.18, 0.54, 0.2, -0.37, 0.92, 0);
  const armR = part(tunicMat, 0.18, 0.54, 0.2, 0.37, 0.92, 0);
  part(skinMat, 0.44, 0.44, 0.44, 0, 1.46, 0);
  part(hatMat, 0.56, 0.1, 0.56, 0, 1.71, 0);
  part(hatMat, 0.42, 0.16, 0.42, 0, 1.82, 0);
  part(eyeMat, 0.06, 0.07, 0.04, -0.11, 1.49, 0.22);
  part(eyeMat, 0.06, 0.07, 0.04, 0.11, 1.49, 0.22);
  return { root, legL, legR, armL, armR, resources: [geo, skinMat, tunicMat, apronMat, hatMat, eyeMat] };
}

/**
 * Spawns lively, peaceful villagers around the nearest village in endless terrain >= 3.
 */
export function createVillagers(world, anchor) {
  const group = new THREE.Group();
  group.name = 'villagers';
  const actors = [];
  let disposed = false;

  if (world.endless && world.terrain >= 3) {
    const sites = nearbyVillages(world.seed, anchor.x, anchor.z, world.terrain);
    const nearest = sites[0];
    if (nearest && Math.hypot(nearest.x - anchor.x, nearest.z - anchor.z) < 96) {
      VILLAGER_ROLES.forEach((role, idx) => {
        const rig = makeVillagerMesh(role);
        const homeX = nearest.x + role.offset[0] + 0.5;
        const homeZ = nearest.z + role.offset[1] + 0.5;
        const y = nearest.y + 1;
        rig.root.position.set(homeX, y, homeZ);
        group.add(rig.root);
        actors.push({
          role,
          rig,
          village: nearest.name,
          homeX,
          homeZ,
          x: homeX,
          y,
          z: homeZ,
          yaw: idx * 2.1,
          phase: idx * 1.9,
        });
      });
    }
  }

  return {
    group,
    update(dt, time, player) {
      if (disposed || !actors.length) return;
      for (const actor of actors) {
        const dx = player.x - actor.x, dz = player.z - actor.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 6) {
          // Pause and turn warmly toward the visitor.
          const targetYaw = Math.atan2(dx, dz);
          actor.yaw += Math.atan2(Math.sin(targetYaw - actor.yaw), Math.cos(targetYaw - actor.yaw)) * Math.min(1, dt * 6);
          actor.rig.legL.rotation.x *= 0.85;
          actor.rig.legR.rotation.x *= 0.85;
          actor.rig.armR.rotation.x = Math.sin(time * 5 + actor.phase) * 0.28 - 0.35; // Friendly wave!
        } else {
          // Gentle patrol loop around the market crossroad.
          const orbit = time * 0.38 + actor.phase;
          const tx = actor.homeX + Math.cos(orbit) * 2.4;
          const tz = actor.homeZ + Math.sin(orbit) * 2.4;
          const mx = tx - actor.x, mz = tz - actor.z;
          actor.x += mx * Math.min(1, dt * 1.4);
          actor.z += mz * Math.min(1, dt * 1.4);
          if (Math.hypot(mx, mz) > 0.02) actor.yaw = Math.atan2(mx, mz);
          const stride = Math.sin(time * 5.2 + actor.phase) * 0.38;
          actor.rig.legL.rotation.x = stride;
          actor.rig.legR.rotation.x = -stride;
          actor.rig.armL.rotation.x = -stride * 0.6;
          actor.rig.armR.rotation.x = stride * 0.6;
        }
        actor.rig.root.position.set(actor.x, actor.y, actor.z);
        actor.rig.root.rotation.y = actor.yaw;
      }
    },
    getNearby(player) {
      let best = null, bestDist = 4.6;
      for (const actor of actors) {
        const dist = Math.hypot(actor.x - player.x, actor.y - player.y, actor.z - player.z);
        if (dist < bestDist) {
          bestDist = dist;
          best = { ...actor.role, village: actor.village, x: actor.x, y: actor.y, z: actor.z };
        }
      }
      return best;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const actor of actors) {
        for (const r of actor.rig.resources) r.dispose();
      }
      actors.length = 0;
    },
  };
}
