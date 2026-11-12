import * as THREE from 'three';

export const DAY_LENGTH = 1200;

const stops = [
  [0, 0xa6cbd0, 2.4, 2.1, 0],
  [0.20, 0xe9b38c, 2.0, 1.6, 0],
  [0.25, 0xc07d91, 1.35, 0.65, 0.15],
  [0.30, 0x263957, 0.85, 0.18, 1],
  [0.70, 0x263957, 0.85, 0.18, 1],
  [0.75, 0xd49aab, 1.35, 0.65, 0.15],
  [0.80, 0xe9c5a1, 2.0, 1.6, 0],
  [1, 0xa6cbd0, 2.4, 2.1, 0],
];
const mix = (a, b, t) => a + (b - a) * t;
function mixColor(a, b, t) {
  let color = 0;
  for (const shift of [16, 8, 0]) color |= Math.round(mix((a >> shift) & 255, (b >> shift) & 255, t)) << shift;
  return color;
}

/** Samples persisted game seconds; zero is noon and negative times wrap. */
export function sampleDay(seconds) {
  const time = Number.isFinite(seconds) ? seconds : 0;
  const fraction = ((time % DAY_LENGTH) + DAY_LENGTH) % DAY_LENGTH / DAY_LENGTH;
  const index = stops.findIndex((stop, i) => i > 0 && fraction <= stop[0]);
  const a = stops[index - 1], b = stops[index];
  const progress = (fraction - a[0]) / (b[0] - a[0]);
  const t = progress * progress * (3 - 2 * progress);
  return {
    phase: fraction < 0.20 || fraction >= 0.80 ? 'day' : fraction < 0.30 ? 'sunset' : fraction < 0.70 ? 'night' : 'sunrise',
    sky: mixColor(a[1], b[1], t),
    daylight: mix(a[2], b[2], t),
    sunlight: mix(a[3], b[3], t),
    starsOpacity: mix(a[4], b[4], t),
  };
}

/** Owns only its celestial meshes; scene lighting, fog and clouds remain caller-owned. */
export function createAtmosphere({ scene, renderer, daylight, sun, cloudMaterial }) {
  const sky = new THREE.Group();
  sky.name = 'atmosphere';
  scene.add(sky);
  const geometry = new THREE.SphereGeometry(1, 10, 6);
  const sunMaterial = new THREE.MeshBasicMaterial({ color: 0xffe6a3, fog: false, depthWrite: false });
  const moonMaterial = new THREE.MeshBasicMaterial({ color: 0xe4edff, fog: false, depthWrite: false });
  const sunDisc = new THREE.Mesh(geometry, sunMaterial);
  const moonDisc = new THREE.Mesh(geometry, moonMaterial);
  sunDisc.scale.setScalar(3.6);
  moonDisc.scale.setScalar(2.6);
  sky.add(sunDisc, moonDisc);
  const positions = [];
  // A deterministic golden-angle dome uses one small draw call, without textures.
  for (let i = 0; i < 160; i++) {
    const y = 0.08 + 0.91 * (i + 0.5) / 160;
    const radius = Math.sqrt(1 - y * y);
    const angle = i * 2.399963229728653;
    positions.push(Math.cos(angle) * radius * 94, y * 94, Math.sin(angle) * radius * 94);
  }
  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const starMaterial = new THREE.PointsMaterial({
    color: 0xe5edff, size: 0.23, transparent: true, opacity: 0,
    sizeAttenuation: true, fog: false, depthWrite: false,
  });
  const stars = new THREE.Points(starGeometry, starMaterial);
  sky.add(stars);
  const color = new THREE.Color();
  const direction = new THREE.Vector3();
  let disposed = false;
  return {
    update(seconds, player, underground = false) {
      if (disposed) return;
      const sample = sampleDay(seconds);
      const time = Number.isFinite(seconds) ? seconds : 0;
      const angle = (((time % DAY_LENGTH) + DAY_LENGTH) % DAY_LENGTH) / DAY_LENGTH * Math.PI * 2 + Math.PI / 2;
      sky.position.set(player.x, player.y, player.z);
      sky.visible = !underground;
      direction.set(Math.cos(angle), Math.sin(angle), Math.cos(angle) * 0.35).normalize();
      sunDisc.position.copy(direction).multiplyScalar(88);
      moonDisc.position.copy(direction).multiplyScalar(-88);
      sunDisc.visible = direction.y > -0.04;
      moonDisc.visible = direction.y < 0.04;
      starMaterial.opacity = sample.starsOpacity;
      stars.visible = sample.starsOpacity > 0;
      color.setHex(sample.sky);
      if (underground) color.setHex(0x26313b);
      renderer.setClearColor(color);
      if (scene.fog) scene.fog.color.copy(color);
      daylight.intensity = underground ? 0.25 : sample.daylight;
      sun.intensity = underground ? 0.1 : sample.sunlight;
      sun.position.copy(direction).multiplyScalar(80).add(sky.position);
      sun.target.position.copy(sky.position);
      sun.target.updateMatrixWorld();
      const warmth = mixColor(0xffc28c, 0xffefd0, Math.max(0, direction.y));
      sun.color.setHex(mixColor(0xb9cfff, warmth, (sample.daylight - 0.85) / 1.55));
      if (cloudMaterial) cloudMaterial.color.setHex(mixColor(0x8798b6, 0xf6f1dc, (sample.daylight - 0.85) / 1.55));
      return sample;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.remove(sky);
      geometry.dispose();
      starGeometry.dispose();
      sunMaterial.dispose();
      moonMaterial.dispose();
      starMaterial.dispose();
    },
  };
}
