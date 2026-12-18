import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { SHOOTING_STAR_SECONDS, createAtmosphere, shootingStarPath } from '../src/atmosphere.js';

test('a shooting star streaks across the upper sky, fading in and out', () => {
  for (const seed of [1, 7, 42, 99999, 123456]) {
    const first = shootingStarPath(seed, 0), mid = shootingStarPath(seed, 0.5), last = shootingStarPath(seed, 1);
    assert.deepEqual(shootingStarPath(seed, 0.5), mid, 'deterministic');
    assert.ok(first.opacity < 0.01 && last.opacity < 0.01, 'invisible at both ends');
    assert.ok(mid.opacity > 0.9, 'brightest in the middle');
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const { head, tail } = shootingStarPath(seed, progress);
      assert.ok(Math.abs(Math.hypot(...head) - 92) < 1e-6, 'it stays on the sky dome');
      assert.ok(head[1] > 8 && tail[1] > 8, 'always above the horizon');
      assert.ok(Math.hypot(head[0] - tail[0], head[1] - tail[1], head[2] - tail[2]) < 40, 'a short streak, not a long line');
    }
    const [a, b] = [shootingStarPath(seed, 0.3).head, shootingStarPath(seed, 0.6).head];
    assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) > 5, 'it actually moves');
  }
  assert.notDeepEqual(shootingStarPath(1, 0.5).head, shootingStarPath(2, 0.5).head, 'each star takes its own path');
});

test('shooting stars only fall on clear nights and disappear again', () => {
  const scene = new THREE.Scene();
  const sky = createAtmosphere({ scene, renderer: { setClearColor() {} }, daylight: new THREE.HemisphereLight(), sun: new THREE.DirectionalLight() });
  const streak = scene.getObjectByName('atmosphere').getObjectByName('shooting-star');
  const player = { x: 0, y: 20, z: 0 };
  let seen = 0, wasVisible = false, finished = 0;
  for (let i = 0; i < 1000; i++) {
    sky.update(0 + i * 0.1, player);
    assert.equal(streak.visible, false, 'never in daylight');
  }
  for (let i = 0; i < 2400; i++) {
    sky.update(600 + i * 0.05, player);
    if (streak.visible && !wasVisible) seen++;
    if (!streak.visible && wasVisible) finished++;
    wasVisible = streak.visible;
  }
  assert.ok(seen >= 1, 'a star falls within two minutes of night');
  assert.ok(finished >= 1, 'and it burns out again');
  assert.ok(SHOOTING_STAR_SECONDS < 2);
  sky.dispose();
});
