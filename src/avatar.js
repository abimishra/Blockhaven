import * as THREE from 'three';

export const OUTFITS = [
  { name: 'Explorer', shirt: '#3c817b', pants: '#3d4f7a', hair: '#4a3222' },
  { name: 'Ranger', shirt: '#4c8a45', pants: '#5a4630', hair: '#2f2218' },
  { name: 'Adventurer', shirt: '#c1453b', pants: '#2f3e63', hair: '#d9b45a' },
  { name: 'Royal', shirt: '#7a4fc4', pants: '#2a2a44', hair: '#1f1a1a' },
  { name: 'Sunny', shirt: '#e6b830', pants: '#4a6fb0', hair: '#7a4a24' },
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * Pure animation pose: joint angles in radians (positive swings a limb forward) plus
 * a body lean and a little vertical bounce. Everything is derived from the game state.
 */
export function computePose({ phase = 0, speed = 0, grounded = true, flying = false, swimming = false, swing = 0, time = 0 } = {}) {
  const swingAngle = Math.sin(clamp(swing, 0, 1) * Math.PI) * 1.7;
  const amp = clamp(speed / 4.3, 0, 1.2);
  const idleSway = Math.sin(time * 1.4) * 0.05;
  const pose = { legL: 0, legR: 0, armL: idleSway, armR: 0.5 - idleSway + swingAngle, lean: 0, bounce: Math.sin(time * 1.4) * 0.004 };
  if (swimming) {
    pose.lean = 0.55;
    pose.legL = Math.sin(phase * 1.6) * 0.5; pose.legR = -pose.legL;
    pose.armL = Math.sin(phase * 0.9) * 1.4; pose.armR = -Math.sin(phase * 0.9) * 1.4 + swingAngle;
    pose.bounce = 0;
  } else if (flying) {
    pose.lean = amp > 0.1 ? 0.35 : 0;
    pose.legL = 0.15; pose.legR = -0.1;
    pose.armL = -0.35 + idleSway; pose.armR = -0.2 + swingAngle;
    pose.bounce = Math.sin(time * 2.2) * 0.03;
  } else if (!grounded) {
    pose.legL = 0.55; pose.legR = -0.4;
    pose.armL = -1.0; pose.armR = -0.9 + swingAngle;
    pose.bounce = 0;
  } else if (amp > 0.03) {
    pose.legL = Math.sin(phase) * 0.85 * amp; pose.legR = -pose.legL;
    pose.armL = -Math.sin(phase) * 0.7 * amp;
    pose.armR = Math.sin(phase) * 0.35 * amp + 0.3 + swingAngle;
    pose.bounce = Math.abs(Math.sin(phase)) * 0.05 * amp;
    pose.lean = amp > 0.9 ? 0.08 : 0;
  }
  return pose;
}

/** A blocky explorer with a backpack and pickaxe that mirrors what the player is doing. */
export function createAvatar(scene) {
  const group = new THREE.Group();
  group.name = 'player-avatar';
  group.visible = false;
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const palette = {
    skin: '#c89268', shirt: OUTFITS[0].shirt, pants: OUTFITS[0].pants, hair: OUTFITS[0].hair, shoe: '#2c2a30',
    eye: '#ffffff', pupil: '#1d2330', pack: '#8a5a34', strap: '#5c3a22', wood: '#92613c', metal: '#a9bbc0',
  };
  const materials = Object.fromEntries(Object.entries(palette).map(([name, color]) => [name, new THREE.MeshLambertMaterial({ color })]));
  const meshes = [];
  function box(parent, material, size, position) {
    const mesh = new THREE.Mesh(geometry, materials[material]);
    mesh.scale.set(...size);
    mesh.position.set(...position);
    mesh.castShadow = true;
    parent.add(mesh);
    meshes.push(mesh);
    return mesh;
  }
  const body = new THREE.Group();
  group.add(body);
  const limb = (x, y, w, h, d, upper, lower, tail) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    box(pivot, upper, [w, h, d], [0, -h / 2, 0]);
    if (lower) box(pivot, lower, [w * 1.02, tail, d * 1.02], [0, -h + tail / 2, 0]);
    body.add(pivot);
    return pivot;
  };
  const legL = limb(-0.14, 0.7, 0.26, 0.7, 0.26, 'pants', 'shoe', 0.14);
  const legR = limb(0.14, 0.7, 0.26, 0.7, 0.26, 'pants', 'shoe', 0.14);
  box(body, 'shirt', [0.56, 0.66, 0.3], [0, 1.03, 0]);
  const armL = limb(-0.4, 1.34, 0.22, 0.66, 0.24, 'shirt', 'skin', 0.2);
  const armR = limb(0.4, 1.34, 0.22, 0.66, 0.24, 'shirt', 'skin', 0.2);
  const head = new THREE.Group();
  head.position.set(0, 1.36, 0);
  body.add(head);
  box(head, 'skin', [0.42, 0.42, 0.42], [0, 0.21, 0]);
  box(head, 'hair', [0.45, 0.12, 0.45], [0, 0.45, 0.01]);
  box(head, 'hair', [0.45, 0.3, 0.1], [0, 0.28, 0.17]);
  for (const side of [-1, 1]) {
    box(head, 'eye', [0.1, 0.08, 0.02], [side * 0.1, 0.24, -0.215]);
    box(head, 'pupil', [0.05, 0.06, 0.02], [side * 0.1, 0.235, -0.225]);
  }
  box(head, 'skin', [0.07, 0.06, 0.05], [0, 0.15, -0.23]);
  box(body, 'pack', [0.4, 0.46, 0.2], [0, 1.08, 0.25]);
  box(body, 'strap', [0.06, 0.6, 0.02], [-0.16, 1.05, -0.16]);
  box(body, 'strap', [0.06, 0.6, 0.02], [0.16, 1.05, -0.16]);
  const pickaxe = new THREE.Group();
  pickaxe.position.set(0, -0.66, -0.1);
  pickaxe.rotation.x = -1.3;
  armR.add(pickaxe);
  box(pickaxe, 'wood', [0.06, 0.62, 0.06], [0, 0.18, 0]);
  box(pickaxe, 'metal', [0.46, 0.09, 0.09], [0, 0.5, 0]);
  scene.add(group);

  let phase = 0, swingTime = 1, time = 0;
  const lerpAngle = (current, target, amount) => current + (target - current) * amount;
  return {
    group,
    setOutfit(index) {
      const outfit = OUTFITS[((index % OUTFITS.length) + OUTFITS.length) % OUTFITS.length];
      materials.shirt.color.set(outfit.shirt);
      materials.pants.color.set(outfit.pants);
      materials.hair.color.set(outfit.hair);
      return outfit;
    },
    setPickaxe(color) { materials.metal.color.set(color); },
    swing() { swingTime = 0; },
    setVisible(visible) { group.visible = visible; },
    update(dt, player, state = {}) {
      time += dt;
      swingTime = Math.min(1, swingTime + dt / 0.32);
      phase += dt * (4.5 + Math.min(state.speed ?? 0, 8) * 1.1);
      const pose = computePose({ ...state, phase, swing: swingTime < 1 ? swingTime : 0, time });
      const blend = Math.min(1, dt * 18);
      legL.rotation.x = lerpAngle(legL.rotation.x, pose.legL, blend);
      legR.rotation.x = lerpAngle(legR.rotation.x, pose.legR, blend);
      armL.rotation.x = lerpAngle(armL.rotation.x, pose.armL, blend);
      armR.rotation.x = lerpAngle(armR.rotation.x, pose.armR, blend);
      body.rotation.x = lerpAngle(body.rotation.x, pose.lean, Math.min(1, dt * 8));
      head.rotation.x = clamp(player.pitch * 0.7, -0.9, 0.9);
      body.position.y = pose.bounce;
      group.position.set(player.x, player.y, player.z);
      group.rotation.y = player.yaw;
    },
    dispose() {
      scene.remove(group);
      geometry.dispose();
      Object.values(materials).forEach(material => material.dispose());
    },
  };
}

/** Where the third-person camera sits: behind and slightly above the eye, never inside a wall. */
export function thirdPersonCamera(eye, pitch, yaw, wallDistance, { distance = 4.2, lift = 0.35, margin = 0.3 } = {}) {
  const back = [Math.sin(yaw) * Math.cos(pitch), -Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const safe = wallDistance == null ? distance : clamp(wallDistance - margin, 0.2, distance);
  const position = [eye[0] + back[0] * safe, eye[1] + back[1] * safe + lift * (safe / distance), eye[2] + back[2] * safe];
  return { position, distance: safe, hideAvatar: safe < 1.0 };
}
