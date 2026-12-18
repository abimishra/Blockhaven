import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { OUTFITS, computePose, createAvatar, thirdPersonCamera } from '../src/avatar.js';

test('walking swings opposite limbs, standing still barely moves, and speed scales the stride', () => {
  const still = computePose({ phase: 1, speed: 0, time: 0 });
  assert.equal(still.legL, 0);
  assert.equal(still.legR, 0);
  assert.ok(Math.abs(still.armL) < 0.06);
  const walk = computePose({ phase: Math.PI / 2, speed: 4.3 });
  assert.ok(walk.legL > 0.8 && walk.legR < -0.8, 'legs swing in opposition');
  assert.ok(walk.armL < 0 && walk.armR > 0, 'arms swing against the legs');
  const slow = computePose({ phase: Math.PI / 2, speed: 1 });
  assert.ok(Math.abs(slow.legL) < Math.abs(walk.legL));
  assert.ok(walk.bounce > 0);
});

test('jumping, flying, swimming and mining each strike their own pose', () => {
  const air = computePose({ grounded: false, speed: 3 });
  assert.ok(air.armL < -0.9 && air.legL > 0.5);
  const flyingStill = computePose({ flying: true, speed: 0 });
  const flyingFast = computePose({ flying: true, speed: 6 });
  assert.equal(flyingStill.lean, 0);
  assert.ok(flyingFast.lean > 0.3);
  const swim = computePose({ swimming: true, phase: 1, speed: 1 });
  assert.ok(swim.lean > 0.4 && Math.abs(swim.armL) > 1);
  const idle = computePose({ time: 0 });
  const mid = computePose({ time: 0, swing: 0.5 });
  const done = computePose({ time: 0, swing: 1 });
  assert.ok(mid.armR > idle.armR + 1.5, 'the pickaxe arm swings forward');
  assert.ok(Math.abs(done.armR - idle.armR) < 1e-9, 'and settles when the swing ends');
});

test('the third-person camera sits behind the eye and never ends up inside a wall', () => {
  const eye = [10, 21.58, 10];
  const open = thirdPersonCamera(eye, 0, 0, null);
  assert.ok(Math.abs(open.position[0] - 10) < 1e-9);
  assert.ok(Math.abs(open.position[2] - (10 + 4.2)) < 1e-9, 'yaw 0 looks toward -Z, so the camera trails at +Z');
  assert.equal(open.hideAvatar, false);
  const turned = thirdPersonCamera(eye, 0, Math.PI / 2, null);
  assert.ok(Math.abs(turned.position[0] - (10 + 4.2)) < 1e-9);
  const lookingUp = thirdPersonCamera(eye, 0.8, 0, null);
  assert.ok(lookingUp.position[1] < eye[1] + 0.35, 'looking up drops the camera below the eye line');
  const lookingDown = thirdPersonCamera(eye, -0.8, 0, null);
  assert.ok(lookingDown.position[1] > eye[1]);
  const walled = thirdPersonCamera(eye, 0, 0, 2);
  assert.ok(walled.distance < 2 && walled.distance > 1.6);
  const tight = thirdPersonCamera(eye, 0, 0, 0.5);
  assert.ok(tight.distance >= 0.2);
  assert.equal(tight.hideAvatar, true, 'when the camera is nearly in the head, hide the explorer');
});

test('the avatar builds, follows the player, switches outfits and cleans up', () => {
  const scene = new THREE.Scene();
  const avatar = createAvatar(scene);
  assert.equal(scene.getObjectByName('player-avatar'), avatar.group);
  assert.equal(avatar.group.visible, false);
  let meshes = 0;
  avatar.group.traverse(child => { if (child.isMesh) { meshes++; assert.equal(child.castShadow, true); } });
  assert.ok(meshes >= 20, 'a blocky body, backpack, face and pickaxe');
  avatar.setVisible(true);
  avatar.update(0.016, { x: 3, y: 7, z: -2, yaw: 1.2, pitch: 0.3 }, { speed: 4, grounded: true });
  assert.deepEqual(avatar.group.position.toArray(), [3, 7, -2]);
  assert.equal(avatar.group.rotation.y, 1.2);
  for (let i = 0; i < 40; i++) avatar.update(0.016, { x: 3, y: 7, z: -2, yaw: 1.2, pitch: 0 }, { speed: 4.3, grounded: true });
  const body = avatar.group.children[0];
  const legs = body.children.filter(child => child.isGroup && child.children.length === 2).map(leg => leg.rotation.x);
  assert.ok(legs.some(angle => Math.abs(angle) > 0.1), 'the legs are moving');
  const outfit = avatar.setOutfit(OUTFITS.length + 2);
  assert.equal(outfit, OUTFITS[2], 'outfit indices wrap around');
  assert.equal(avatar.setOutfit(-1), OUTFITS[OUTFITS.length - 1]);
  avatar.swing(); avatar.setPickaxe('#b99ce3');
  avatar.update(0.05, { x: 3, y: 7, z: -2, yaw: 0, pitch: 0 }, {});
  avatar.dispose();
  assert.equal(scene.getObjectByName('player-avatar'), undefined);
  assert.ok(OUTFITS.every(entry => /^#[0-9a-f]{6}$/i.test(entry.shirt) && entry.name));
});
