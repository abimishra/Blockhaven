import * as THREE from 'three';

const DROP_COUNT = 220;
const COLD_BIOMES = new Set(['Snowy mountains', 'Pine taiga']);
const DRY_BIOMES = new Set(['Desert', 'Redrock mesas']);

export function restoreWeather(data) {
  if (data === undefined) return { mode: 'auto', raining: false, timer: 240 };
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('The world contains invalid weather state.');
  const mode = data.mode ?? 'auto';
  if (!['auto', 'clear', 'rain'].includes(mode)) throw new Error('The world contains an invalid weather mode.');
  const raining = Boolean(data.raining);
  const timer = Number.isFinite(data.timer) && data.timer >= 0 && data.timer <= 3600 ? data.timer : 240;
  return { mode, raining, timer };
}

export function weatherKindForBiome(biome, raining) {
  if (!raining) return 'clear';
  if (DRY_BIOMES.has(biome)) return 'clear';
  return COLD_BIOMES.has(biome) ? 'snow' : 'rain';
}

/**
 * Living 3D precipitation (rain streaks & drifting snowflakes) rendered in one
 * pooled InstancedMesh around the player.
 */
export function createWeatherSystem(scene) {
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshBasicMaterial({ color: 0xcfe8f8, transparent: true, opacity: 0.55, depthWrite: false });
  const mesh = new THREE.InstancedMesh(geometry, material, DROP_COUNT);
  mesh.name = 'weather-precipitation';
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.visible = false;
  scene.add(mesh);

  const particles = Array.from({ length: DROP_COUNT }, (_, i) => ({
    ox: ((i * 73 % 100) / 100 - 0.5) * 30,
    oy: ((i * 41 % 100) / 100) * 20,
    oz: ((i * 97 % 100) / 100 - 0.5) * 30,
    speed: 0.85 + ((i * 19) % 10) * 0.04,
    phase: i * 0.7,
  }));
  const dummy = new THREE.Object3D();
  let intensity = 0;
  let elapsed = 0;
  let disposed = false;

  return {
    update(dt, state, player, biome, underground = false, underwater = false) {
      if (disposed) return { kind: 'clear', intensity: 0 };
      elapsed += dt;
      if (state.mode === 'auto') {
        state.timer -= dt;
        if (state.timer <= 0) {
          state.raining = !state.raining;
          state.timer = state.raining ? 90 + Math.random() * 75 : 220 + Math.random() * 180;
        }
      } else {
        state.raining = state.mode === 'rain';
      }

      const kind = (underground || underwater) ? 'clear' : weatherKindForBiome(biome, state.raining);
      const target = kind === 'clear' ? 0 : 1;
      intensity = Math.max(0, Math.min(1, intensity + (target - intensity) * Math.min(1, dt * 1.2)));

      if (intensity < 0.02) {
        mesh.visible = false;
        return { kind: 'clear', intensity: 0 };
      }

      const isSnow = kind === 'snow';
      mesh.visible = true;
      material.color.setHex(isSnow ? 0xf2f8ff : 0xbddbf0);
      material.opacity = intensity * (isSnow ? 0.78 : 0.48);

      const fallSpeed = isSnow ? 2.4 : 18.5;
      for (let i = 0; i < DROP_COUNT; i++) {
        const p = particles[i];
        p.oy -= fallSpeed * p.speed * dt;
        if (p.oy < -4) p.oy += 22;
        const swayX = isSnow ? Math.sin(elapsed * 1.6 + p.phase) * 0.8 : -0.6;
        const swayZ = isSnow ? Math.cos(elapsed * 1.3 + p.phase) * 0.6 : 0;
        dummy.position.set(player.x + p.ox + swayX, player.y + p.oy, player.z + p.oz + swayZ);
        if (isSnow) {
          dummy.scale.set(0.11, 0.11, 0.11);
          dummy.rotation.set(elapsed + p.phase, elapsed * 0.7, 0);
        } else {
          dummy.scale.set(0.032, 0.62, 0.032);
          dummy.rotation.set(0, 0, -0.05);
        }
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
      return { kind, intensity };
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
    },
  };
}
