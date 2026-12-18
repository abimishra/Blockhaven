import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { RAINBOW_SECONDS, createRainbow, initialRainbow, stepRainbow } from '../src/rainbow.js';
import { createAtmosphere } from '../src/atmosphere.js';

const run = (state, seconds, conditions, dt = 1) => {
  for (let t = 0; t < seconds; t += dt) state = stepRainbow(state, dt, conditions);
  return state;
};

test('a rainbow appears when daytime rain clears and fades after its time is up', () => {
  let state = run(initialRainbow(), 30, { raining: true, phase: 'day' });
  assert.equal(state.strength, 0);
  assert.equal(state.wasRaining, true);
  state = stepRainbow(state, 1, { raining: false, phase: 'day' });
  assert.ok(state.timer > RAINBOW_SECONDS - 2 && state.timer <= RAINBOW_SECONDS);
  state = run(state, 20, { raining: false, phase: 'day' });
  assert.ok(state.strength > 0.9);
  state = run(state, RAINBOW_SECONDS + 20, { raining: false, phase: 'day' });
  assert.equal(state.timer, 0);
  assert.equal(state.strength, 0);
  assert.equal(stepRainbow(state, 1, { raining: false, phase: 'day' }).timer, 0, 'no rain, no new rainbow');
});

test('rainbows never appear at night, underground, or while it is still raining', () => {
  const rained = run(initialRainbow(), 5, { raining: true });
  assert.equal(stepRainbow(rained, 1, { raining: false, phase: 'night' }).timer, 0);
  assert.equal(stepRainbow(rained, 1, { raining: false, phase: 'day', hidden: true }).timer, 0);
  const shining = run(stepRainbow(rained, 1, { raining: false, phase: 'day' }), 10, { raining: false, phase: 'day' });
  assert.ok(shining.strength > 0.5);
  assert.equal(stepRainbow(shining, 1, { raining: true, phase: 'day' }).timer, 0, 'new rain washes it away');
  const faded = run(stepRainbow(shining, 1, { raining: false, phase: 'sunset' }), 12, { raining: false, phase: 'sunset' });
  assert.ok(faded.strength < 0.01);
});

test('the rainbow arc sits opposite the sun, faces the player and cleans up', () => {
  const scene = new THREE.Scene();
  const rainbow = createRainbow(scene);
  const player = new THREE.Vector3(10, 20, -5);
  const sun = new THREE.Vector3(80, 0, 0);
  rainbow.update(1, player, sun, { raining: true, phase: 'day' });
  assert.equal(rainbow.mesh.visible, false);
  rainbow.update(1, player, sun, { raining: false, phase: 'day' });
  for (let i = 0; i < 20; i++) rainbow.update(1, player, sun, { raining: false, phase: 'day' });
  assert.equal(rainbow.mesh.visible, true);
  assert.ok(rainbow.mesh.material.opacity > 0.5);
  assert.ok(Math.abs(rainbow.mesh.position.x - (10 - 95)) < 1e-9);
  assert.ok(Math.abs(rainbow.mesh.position.z - -5) < 1e-9);
  assert.equal(rainbow.mesh.geometry.getAttribute('color').itemSize, 4);
  rainbow.update(0.1, player, new THREE.Vector3(0, 0, 0), { raining: false, phase: 'day' });
  assert.ok(Math.abs(rainbow.mesh.position.z - (-5 - 95)) < 1e-9, 'a sun straight overhead falls back to the north');
  assert.ok(Math.abs(rainbow.mesh.position.x - 10) < 1e-9);
  rainbow.dispose();
  assert.equal(scene.getObjectByName('rainbow'), undefined);
});

test('clouds are shaded per face, and the sky works without a DOM for the sun glow', () => {
  const scene = new THREE.Scene();
  const cloudMaterial = new THREE.MeshBasicMaterial({ vertexColors: true });
  const sky = createAtmosphere({ scene, renderer: { setClearColor() {} }, daylight: new THREE.HemisphereLight(), sun: new THREE.DirectionalLight(), cloudMaterial });
  const clouds = scene.getObjectByName('atmosphere').getObjectByName('drifting-clouds');
  const colors = clouds.geometry.getAttribute('color');
  assert.equal(colors.count, 24);
  assert.ok(colors.getX(8) > colors.getX(12), 'tops are brighter than undersides');
  assert.equal(scene.getObjectByName('sun-glow'), undefined, 'no canvas in node, so no halo sprite');
  sky.update(0, { x: 0, y: 10, z: 0 });
  sky.dispose();
});
