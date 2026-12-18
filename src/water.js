import * as THREE from 'three';

// Shared, per-frame uniforms for every water surface.
export const waterUniforms = {
  time: { value: 0 },
  sun: { value: 1 },
  sky: { value: new THREE.Color(0x8cc2ff) },
};

export const WATER_PARTS = {
  vertexDecl: `
varying vec3 vWaterPos;
uniform float uWaterTime;`,
  vertexMain: `
vec4 waterWorld = modelMatrix * vec4(position, 1.0);
float surfaceFract = fract(waterWorld.y + 0.002);
float topMask = step(0.8, surfaceFract) * (1.0 - step(0.95, surfaceFract));
float swell = sin(uWaterTime * 1.4 + waterWorld.x * 0.9 + waterWorld.z * 0.6) * 0.5 + sin(uWaterTime * 2.1 - waterWorld.x * 0.5 + waterWorld.z * 1.1) * 0.5;
transformed.y += swell * 0.03 * topMask;
vWaterPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
  fragmentDecl: `
varying vec3 vWaterPos;
uniform float uWaterTime;
uniform float uWaterSun;
uniform vec3 uWaterSky;
float waterHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float waterNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(waterHash(i), waterHash(i + vec2(1.0, 0.0)), f.x), mix(waterHash(i + vec2(0.0, 1.0)), waterHash(i + vec2(1.0, 1.0)), f.x), f.y);
}`,
  color: `
vec2 waterXZ = vWaterPos.xz;
float ripple = waterNoise(waterXZ * 1.7 + vec2(uWaterTime * 0.35, uWaterTime * 0.22)) * 0.6 + waterNoise(waterXZ * 3.9 - vec2(uWaterTime * 0.28, -uWaterTime * 0.4)) * 0.4;
vec3 waterColor = mix(vec3(0.016, 0.085, 0.40), vec3(0.05, 0.26, 0.72), ripple);
float glint = smoothstep(0.84, 0.97, waterNoise(waterXZ * 11.0 + vec2(uWaterTime * 0.8, -uWaterTime * 0.6)));
waterColor += glint * 0.55 * uWaterSun;
diffuseColor.rgb = waterColor;
diffuseColor.a = 0.8 + ripple * 0.08;`,
  output: `
float waterFresnel = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0);
outgoingLight = mix(outgoingLight, uWaterSky, waterFresnel * 0.5);
diffuseColor.a = mix(diffuseColor.a, 0.96, waterFresnel);
#include <opaque_fragment>`,
};

/**
 * Lambert-lit water with rolling swell on the surface, two layers of drifting ripples, sun glints
 * and a sky-reflecting rim at grazing angles. Lighting still comes from the chunk vertex colours.
 */
export function createWaterMaterial() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  material.onBeforeCompile = shader => {
    shader.uniforms.uWaterTime = waterUniforms.time;
    shader.uniforms.uWaterSun = waterUniforms.sun;
    shader.uniforms.uWaterSky = waterUniforms.sky;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>${WATER_PARTS.vertexDecl}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>${WATER_PARTS.vertexMain}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>${WATER_PARTS.fragmentDecl}`)
      .replace('#include <map_fragment>', WATER_PARTS.color)
      .replace('#include <opaque_fragment>', WATER_PARTS.output);
  };
  material.customProgramCacheKey = () => 'blockhaven-water';
  return material;
}

/** Called once per frame with the current clock and sky so every surface shimmers in step. */
export function updateWater(seconds, sunLevel, skyColor) {
  waterUniforms.time.value = seconds;
  waterUniforms.sun.value = Math.min(1, Math.max(0, sunLevel));
  if (skyColor) waterUniforms.sky.value.copy(skyColor);
}
