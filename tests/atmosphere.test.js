import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { DAY_LENGTH, sampleDay, createAtmosphere } from '../src/atmosphere.js';

test('persisted game seconds wrap in both directions and repeat without mutation', () => {
  for (const seconds of [0, 60, 300, 600, 900, 1199]) {
    assert.deepEqual(sampleDay(seconds), sampleDay(seconds + DAY_LENGTH * 3));
    assert.deepEqual(sampleDay(seconds), sampleDay(seconds - DAY_LENGTH));
  }
  assert.deepEqual(sampleDay(NaN), sampleDay(0));
  assert.deepEqual(sampleDay(Infinity), sampleDay(0));
  const sample = sampleDay(0);
  sample.daylight = -1;
  assert.ok(sampleDay(0).daylight > 0);
});

test('cycle includes warm sunsets, stars, safe nights and smooth keyframe boundaries', () => {
  assert.equal(sampleDay(0).phase, 'day');
  assert.equal(sampleDay(300).phase, 'sunset');
  assert.equal(sampleDay(600).phase, 'night');
  assert.equal(sampleDay(900).phase, 'sunrise');
  assert.equal(sampleDay(0).starsOpacity, 0);
  assert.equal(sampleDay(600).starsOpacity, 1);
  const sunset = sampleDay(300).sky;
  assert.ok((sunset >> 16) > (sunset & 255));
  for (let seconds = 0; seconds < DAY_LENGTH; seconds++) {
    const sample = sampleDay(seconds);
    assert.ok(sample.daylight >= 0.85 && sample.daylight <= 2.4);
    assert.ok(sample.sunlight >= 0.18 && sample.sunlight <= 2.1);
    assert.ok(sample.starsOpacity >= 0 && sample.starsOpacity <= 1);
  }
  for (const boundary of [0, 240, 300, 360, 840, 900, 960, 1200]) {
    const before = sampleDay(boundary - 0.001), after = sampleDay(boundary + 0.001);
    for (const key of ['daylight', 'sunlight', 'starsOpacity']) assert.ok(Math.abs(before[key] - after[key]) < 0.001);
    for (const shift of [0, 8, 16]) assert.ok(Math.abs(((before.sky >> shift) & 255) - ((after.sky >> shift) & 255)) <= 1);
  }
});

test('atmosphere follows player and persisted time, dims caves, and disposes only its resources', () => {
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0xffffff, 38, 100);
  const daylight = new THREE.HemisphereLight();
  const sun = new THREE.DirectionalLight();
  const cloudMaterial = new THREE.MeshLambertMaterial();
  scene.add(daylight, sun);
  let clear;
  const atmosphere = createAtmosphere({
    scene, daylight, sun, cloudMaterial,
    renderer: { setClearColor(color) { clear = color.getHex(); } },
  });
  const sky = scene.getObjectByName('atmosphere');
  const player = { x: 10000, y: 30, z: -9000 };
  atmosphere.update(600, player);
  assert.deepEqual(sky.position.toArray(), [10000, 30, -9000]);
  assert.equal(clear, sampleDay(600).sky);
  assert.equal(scene.fog.color.getHex(), clear);
  assert.equal(daylight.intensity, sampleDay(600).daylight);
  assert.equal(sky.children.find(child => child.isPoints).material.opacity, 1);
  assert.ok(sun.position.y < player.y);
  atmosphere.update(300 - 0.001, player);
  const before = sun.position.clone();
  atmosphere.update(300 + 0.001, player);
  assert.ok(sun.position.distanceTo(before) < 0.01);
  for (const seconds of [0, 600]) {
    atmosphere.update(seconds, player, true);
    assert.equal(daylight.intensity, 0.25);
    assert.equal(sun.intensity, 0.1);
    assert.equal(sky.visible, false);
  }
  atmosphere.update(0, player);
  const position = sun.position.clone();
  atmosphere.update(0, player);
  assert.ok(position.equals(sun.position));
  assert.equal(sky.visible, true);
  const clouds = sky.getObjectByName('drifting-clouds');
  const birds = sky.getObjectByName('ambient-birds');
  const matrix = new THREE.Matrix4(), positionInSky = new THREE.Vector3();
  for (let i = 0; i < clouds.count; i++) {
    clouds.getMatrixAt(i, matrix);
    positionInSky.setFromMatrixPosition(matrix);
    assert.ok(Math.abs(positionInSky.x) <= 108 && Math.abs(positionInSky.z) <= 99, 'clouds stay around remote players');
    assert.ok(positionInSky.y + player.y >= 38 && positionInSky.y + player.y <= 45);
  }
  const cloudPositions = clouds.instanceMatrix.array.slice();
  const birdPositions = birds.instanceMatrix.array.slice();
  atmosphere.update(10, player);
  assert.notDeepEqual(clouds.instanceMatrix.array, cloudPositions);
  assert.notDeepEqual(birds.instanceMatrix.array, birdPositions);
  const advancedClouds = clouds.instanceMatrix.array.slice();
  atmosphere.update(10, player);
  assert.deepEqual(clouds.instanceMatrix.array, advancedClouds, 'paused time freezes wind');
  atmosphere.update(600, player);
  assert.equal(birds.visible, false);
  atmosphere.update(0, player);
  assert.equal(birds.visible, true);
  const resources = new Set();
  sky.traverse(child => {
    if (child.geometry) resources.add(child.geometry);
    if (child.material && child.material !== cloudMaterial) resources.add(child.material);
  });
  let disposals = 0;
  for (const resource of resources) resource.addEventListener('dispose', () => disposals++);
  let callerDisposals = 0;
  cloudMaterial.addEventListener('dispose', () => callerDisposals++);
  atmosphere.dispose();
  atmosphere.dispose();
  atmosphere.update(600, player);
  assert.equal(disposals, resources.size);
  assert.equal(callerDisposals, 0);
  assert.deepEqual(scene.children, [daylight, sun]);
  assert.equal(scene.fog.near, 38);
});
