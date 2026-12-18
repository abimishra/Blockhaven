import * as THREE from 'three';

export const RAINBOW_SECONDS = 80;
const FADE_RATE = 0.5;

/**
 * Pure state machine: a rainbow appears when daytime rain clears and fades away
 * after RAINBOW_SECONDS. Returns the next state; `strength` is 0..1 for the arc's opacity.
 */
export function stepRainbow(state, dt, { raining = false, phase = 'day', hidden = false } = {}) {
  let { timer, strength, wasRaining } = state;
  if (raining) { timer = 0; wasRaining = true; } else {
    if (wasRaining && phase === 'day' && !hidden) timer = RAINBOW_SECONDS;
    wasRaining = false;
  }
  if (phase !== 'day' || hidden) timer = 0;
  timer = Math.max(0, timer - dt);
  const target = timer > 0 ? 1 : 0;
  strength += (target - strength) * Math.min(1, dt * FADE_RATE);
  if (strength < 0.01 && target === 0) strength = 0;
  return { timer, strength, wasRaining };
}

export const initialRainbow = () => ({ timer: 0, strength: 0, wasRaining: false });

const BANDS = [[0.58, 0.3, 0.85], [0.3, 0.3, 0.9], [0.25, 0.55, 1], [0.3, 0.85, 0.45], [1, 0.92, 0.3], [1, 0.6, 0.2], [1, 0.28, 0.25], [1, 0.28, 0.25]];

/** A translucent, wide rainbow arc that always rises opposite the sun. */
export function createRainbow(scene) {
  const thetaSegments = 48, phiSegments = BANDS.length - 1;
  const geometry = new THREE.RingGeometry(40, 52, thetaSegments, phiSegments, 0, Math.PI);
  const colors = [];
  for (let ring = 0; ring <= phiSegments; ring++) {
    const edge = ring === 0 || ring === phiSegments ? 0.35 : 0.95;
    for (let i = 0; i <= thetaSegments; i++) {
      const along = Math.sin(Math.PI * i / thetaSegments);
      colors.push(...BANDS[ring], edge * Math.min(1, along * 3.5));
    }
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, fog: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'rainbow';
  mesh.visible = false;
  mesh.frustumCulled = false;
  scene.add(mesh);
  let state = initialRainbow();
  return {
    mesh,
    get state() { return state; },
    update(dt, player, sunDirection, conditions) {
      state = stepRainbow(state, dt, conditions);
      mesh.visible = state.strength > 0.01;
      material.opacity = state.strength * 0.62;
      if (!mesh.visible) return state;
      // A sun almost overhead has no useful bearing, so the arc rises to the north instead.
      const length = Math.hypot(sunDirection.x, sunDirection.z);
      const bearingX = length > 12 ? -sunDirection.x / length : 0, bearingZ = length > 12 ? -sunDirection.z / length : -1;
      mesh.position.set(player.x + bearingX * 95, player.y - 4, player.z + bearingZ * 95);
      mesh.lookAt(player.x, mesh.position.y, player.z);
      return state;
    },
    dispose() { scene.remove(mesh); geometry.dispose(); material.dispose(); },
  };
}
