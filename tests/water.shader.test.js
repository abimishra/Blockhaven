import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { WATER_PARTS, createWaterMaterial, updateWater, waterUniforms } from '../src/water.js';

test('the water shader hooks exist in the installed three.js Lambert shader', () => {
  const { vertexShader, fragmentShader } = THREE.ShaderLib.lambert;
  for (const marker of ['#include <common>', '#include <begin_vertex>']) assert.ok(vertexShader.includes(marker), marker);
  for (const marker of ['#include <common>', '#include <map_fragment>', '#include <opaque_fragment>']) assert.ok(fragmentShader.includes(marker), marker);
  assert.ok(fragmentShader.indexOf('#include <map_fragment>') < fragmentShader.indexOf('#include <color_fragment>'), 'vertex lighting still multiplies the water colour');
});

test('water material patches the shaders and shares its uniforms', () => {
  const material = createWaterMaterial();
  assert.equal(material.transparent, true);
  assert.equal(material.depthWrite, false);
  assert.equal(material.vertexColors, true);
  const shader = {
    uniforms: {},
    vertexShader: THREE.ShaderLib.lambert.vertexShader,
    fragmentShader: THREE.ShaderLib.lambert.fragmentShader,
  };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.uWaterTime, waterUniforms.time);
  assert.equal(shader.uniforms.uWaterSun, waterUniforms.sun);
  assert.equal(shader.uniforms.uWaterSky, waterUniforms.sky);
  assert.ok(shader.vertexShader.includes('transformed.y += swell'));
  assert.ok(shader.vertexShader.includes('vWaterPos'));
  assert.ok(shader.fragmentShader.includes('waterFresnel'));
  assert.ok(shader.fragmentShader.includes('diffuseColor.rgb = waterColor'));
  assert.ok(!shader.fragmentShader.includes('#include <map_fragment>'), 'the flat atlas colour is replaced');
  assert.ok(shader.fragmentShader.includes('#include <opaque_fragment>'));
  assert.equal(material.customProgramCacheKey(), 'blockhaven-water');
  assert.ok(WATER_PARTS.vertexMain.includes('topMask'));
});

test('updateWater advances the clock, clamps the sun and tracks the sky', () => {
  updateWater(12.5, 3, new THREE.Color(0x336699));
  assert.equal(waterUniforms.time.value, 12.5);
  assert.equal(waterUniforms.sun.value, 1);
  assert.equal(waterUniforms.sky.value.getHex(), 0x336699);
  updateWater(13, -2);
  assert.equal(waterUniforms.sun.value, 0);
  assert.equal(waterUniforms.sky.value.getHex(), 0x336699);
});
