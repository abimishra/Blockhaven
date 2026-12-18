import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { World, spawn } from '../src/world.js';
import { CROP_SEEDS } from '../src/blocks.js';
import { LATEST_TERRAIN } from '../src/terrain.js';
import { createBlockDrops } from '../src/drops.js';
import { createWeatherSystem, restoreWeather, weatherKindForBiome } from '../src/weather.js';
import { renderExplorerMap } from '../src/world-map.js';
import { createFarmingState } from '../src/farming-state.js';

test('3D block drops bounce, magnetize toward the player, collect on touch and dispose cleanly', () => {
  const scene = new THREE.Scene();
  const world = { get: (x, y, z) => (y <= 5 ? 1 : 0) };
  const drops = createBlockDrops(scene, world);
  drops.spawn([10, 6, 10], 5, '#b58a57');
  assert.equal(drops.count, 1);

  // Far player does not collect immediately
  let picked = drops.update(0.3, { x: 20, y: 6, z: 20 });
  assert.equal(picked.length, 0);
  assert.equal(drops.count, 1);

  // Walk close and let magnet pull it in
  for (let i = 0; i < 30 && drops.count > 0; i++) {
    picked.push(...drops.update(0.05, { x: 11.2, y: 6, z: 10.5 }));
  }
  assert.deepEqual(picked, [5]);
  assert.equal(drops.count, 0);

  drops.spawn([10, 6, 10], 3, '#98a3a2');
  assert.deepEqual(drops.collectAll(), [3]);
  assert.equal(drops.count, 0);

  drops.dispose();
  drops.dispose();
  assert.equal(scene.children.length, 0);
});

test('weather selects rain/snow by biome, waters open-sky crops and round-trips in world saves', () => {
  assert.equal(weatherKindForBiome('Meadow', true), 'rain');
  assert.equal(weatherKindForBiome('Snowy mountains', true), 'snow');
  assert.equal(weatherKindForBiome('Pine taiga', true), 'snow');
  assert.equal(weatherKindForBiome('Desert', true), 'clear');
  assert.equal(weatherKindForBiome('Meadow', false), 'clear');

  const scene = new THREE.Scene();
  const system = createWeatherSystem(scene);
  const state = restoreWeather({ mode: 'rain', raining: true, timer: 120 });
  const player = { x: 32, y: 14, z: 32 };
  const out = system.update(0.5, state, player, 'Meadow', false, false);
  assert.equal(out.kind, 'rain');
  assert.ok(out.intensity > 0);
  const cave = system.update(10, state, player, 'Meadow', true, false);
  assert.equal(cave.kind, 'clear');
  system.dispose();
  assert.equal(scene.children.length, 0);

  // Open-sky crop gets watered by rain while glass-roofed crop stays dry
  const world = new World(123, { endless: true, terrain: 3 });
  world.set(0, 29, -5, 2);
  world.set(1, 29, -5, 2);
  world.set(1, 33, -5, 21); // Glass greenhouse roof
  world.placeObject(0, 30, -5, CROP_SEEDS.carrot, 0);
  world.placeObject(1, 30, -5, CROP_SEEDS.berry, 0);
  const farm = createFarmingState(world);
  assert.equal(farm.waterRain(), 1);
  assert.equal(farm.inspect(0, 30, -5).watered, true);
  assert.equal(farm.inspect(1, 30, -5).watered, false);

  world.playState.weather.mode = 'rain';
  const restored = World.restore(world.serialize(spawn(world))).world;
  assert.equal(restored.playState.weather.mode, 'rain');
  assert.throws(() => restoreWeather({ mode: 'tornado' }));
});

test('explorer map renders biome terrain and returns sorted nearby landmarks', () => {
  const world = new World(7777, { endless: true, terrain: LATEST_TERRAIN });
  let rects = 0;
  const ctx = {
    fillRect() { rects++; },
    beginPath() {}, moveTo() {}, lineTo() {}, closePath() {}, stroke() {}, arc() {}, fill() {},
    save() {}, translate() {}, rotate() {}, restore() {},
  };
  const canvas = { width: 160, height: 160, getContext: () => ctx };
  const result = renderExplorerMap(canvas, world, spawn(world), 2);
  assert.ok(rects > 1000, 'sampled map grid cells');
  assert.ok(result.landmarks.length >= 3, 'lists nearby ruins, villages and outposts');
  for (let i = 1; i < result.landmarks.length; i++) {
    assert.ok(result.landmarks[i].dist >= result.landmarks[i - 1].dist);
  }
});
