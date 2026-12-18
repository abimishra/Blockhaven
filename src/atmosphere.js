import * as THREE from 'three';

export const DAY_LENGTH = 1200;

const stops = [
  [0, 0x8cc2ff, 1.75, 1.45, 0],
  [0.20, 0xf2a678, 1.5, 1.1, 0],
  [0.25, 0xc07d91, 1.35, 0.65, 0.15],
  [0.30, 0x263957, 0.85, 0.18, 1],
  [0.70, 0x263957, 0.85, 0.18, 1],
  [0.75, 0xd49aab, 1.35, 0.65, 0.15],
  [0.80, 0xf2b98a, 1.5, 1.1, 0],
  [1, 0x8cc2ff, 1.75, 1.45, 0],
];
const mix = (a, b, t) => a + (b - a) * t;

/** Soft radial falloff used for the halo around the sun and moon (skipped without a DOM). */
function makeGlowTexture() {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.18, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(0.5, 'rgba(255,255,255,0.14)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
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

export const SHOOTING_STAR_SECONDS = 0.9;

/**
 * A shooting star's streak at `progress` (0..1): head and tail points on the sky dome plus its
 * brightness, which fades in and out. Deterministic for a given seed so it can be tested.
 */
export function shootingStarPath(seed, progress) {
  const unit = n => { const x = Math.sin(seed * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  const azimuth = unit(1) * Math.PI * 2, start = 0.8 + unit(2) * 0.45;
  const direction = -(0.3 + unit(3) * 2.5); // always falling, left or right
  const at = t => {
    const a = azimuth + Math.cos(direction) * t * 0.55 / Math.cos(start);
    const e = start + Math.sin(direction) * t * 0.55;
    return [Math.cos(e) * Math.cos(a) * 92, Math.sin(e) * 92, Math.cos(e) * Math.sin(a) * 92];
  };
  const t = Math.min(1, Math.max(0, progress));
  return { head: at(t), tail: at(Math.max(0, t - 0.2)), opacity: Math.sin(Math.PI * t) ** 0.6 };
}

/** Owns sky and ambient meshes; scene lighting, fog and cloud material remain caller-owned. */
export function createAtmosphere({ scene, renderer, daylight, sun, cloudMaterial }) {
  const sky = new THREE.Group();
  sky.name = 'atmosphere';
  scene.add(sky);
  const geometry = new THREE.BoxGeometry(1, 1, 0.03);
  const domeGeometry = new THREE.SphereGeometry(112, 24, 12);
  const domeColors = [];
  const vertex = new THREE.Vector3();
  const tint = new THREE.Color();
  const zenith = new THREE.Color(0.38, 0.64, 1);
  for (let i = 0; i < domeGeometry.attributes.position.count; i++) {
    vertex.fromBufferAttribute(domeGeometry.attributes.position, i);
    tint.setRGB(1, 1, 1).lerp(zenith, Math.max(0, vertex.y / 112));
    domeColors.push(tint.r, tint.g, tint.b);
  }
  domeGeometry.setAttribute('color', new THREE.Float32BufferAttribute(domeColors, 3));
  const domeMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false });
  const dome = new THREE.Mesh(domeGeometry, domeMaterial);
  dome.name = 'sky-gradient';
  sky.add(dome);
  const sunMaterial = new THREE.MeshBasicMaterial({ color: 0xffe6a3, fog: false, depthWrite: false });
  const moonMaterial = new THREE.MeshBasicMaterial({ color: 0xe4edff, fog: false, depthWrite: false });
  const sunDisc = new THREE.Mesh(geometry, sunMaterial);
  const moonDisc = new THREE.Mesh(geometry, moonMaterial);
  sunDisc.scale.setScalar(6.5);
  moonDisc.scale.setScalar(4.5);
  sky.add(sunDisc, moonDisc);
  const glowTexture = makeGlowTexture();
  const glowMaterial = color => new THREE.SpriteMaterial({ map: glowTexture, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 });
  const sunGlow = glowTexture ? new THREE.Sprite(glowMaterial(0xfff2c8)) : null;
  const moonGlow = glowTexture ? new THREE.Sprite(glowMaterial(0xbcd0ff)) : null;
  if (sunGlow) { sunGlow.name = 'sun-glow'; moonGlow.name = 'moon-glow'; sky.add(sunGlow, moonGlow); }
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
  const streakGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const streakMaterial = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
  const streak = new THREE.Line(streakGeometry, streakMaterial);
  streak.name = 'shooting-star';
  streak.visible = false;
  streak.frustumCulled = false;
  sky.add(streak);
  let nextStar = 14 + Math.random() * 25, starAge = -1, starSeed = 1, lastTime = null;
  const ambientGeometry = new THREE.BoxGeometry(1, 1, 1);
  // Soft cloud shading: bright tops, dimmer undersides and sides (ignored by the unlit birds).
  const faceShades = [];
  for (const shade of [0.9, 0.9, 1, 0.74, 0.84, 0.84]) for (let i = 0; i < 4; i++) faceShades.push(shade, shade, shade);
  ambientGeometry.setAttribute('color', new THREE.Float32BufferAttribute(faceShades, 3));
  const clouds = cloudMaterial ? new THREE.InstancedMesh(ambientGeometry, cloudMaterial, 48) : null;
  if (clouds) {
    clouds.name = 'drifting-clouds';
    clouds.frustumCulled = false;
    clouds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    sky.add(clouds);
  }
  const birdMaterial = new THREE.MeshBasicMaterial({ color: 0x364355 });
  const birds = new THREE.InstancedMesh(ambientGeometry, birdMaterial, 18);
  birds.name = 'ambient-birds';
  birds.frustumCulled = false;
  birds.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sky.add(birds);
  const transform = new THREE.Object3D();
  const forward = new THREE.Vector3(0, 0, 1);
  const color = new THREE.Color();
  const direction = new THREE.Vector3();
  let disposed = false;
  return {
    update(seconds, player, underground = false, underwater = false) {
      if (disposed) return;
      const sample = sampleDay(seconds);
      const time = Number.isFinite(seconds) ? seconds : 0;
      const angle = (((time % DAY_LENGTH) + DAY_LENGTH) % DAY_LENGTH) / DAY_LENGTH * Math.PI * 2 + Math.PI / 2;
      sky.position.set(player.x, player.y, player.z);
      sky.visible = !underground;
      direction.set(Math.cos(angle), Math.sin(angle), Math.cos(angle) * 0.35).normalize();
      sunDisc.position.copy(direction).multiplyScalar(88);
      moonDisc.position.copy(direction).multiplyScalar(-88);
      sunDisc.quaternion.setFromUnitVectors(forward, direction);
      moonDisc.quaternion.copy(sunDisc.quaternion);
      sunDisc.visible = direction.y > -0.04;
      moonDisc.visible = direction.y < 0.04;
      if (sunGlow) {
        const low = 1 - Math.min(1, Math.max(0, direction.y) * 2.2);
        sunGlow.position.copy(direction).multiplyScalar(84);
        sunGlow.scale.setScalar(38 + low * 74);
        sunGlow.material.opacity = direction.y > -0.12 ? (0.42 + low * 0.34) * Math.min(1, (direction.y + 0.12) * 6) : 0;
        sunGlow.material.color.setHex(mixColor(0xfff2c8, 0xff8a42, low));
        moonGlow.position.copy(direction).multiplyScalar(-84);
        moonGlow.scale.setScalar(26);
        moonGlow.material.opacity = direction.y < 0.12 ? 0.3 * Math.min(1, (0.12 - direction.y) * 6) : 0;
      }
      const step = lastTime === null ? 0 : Math.min(0.25, Math.max(0, time - lastTime));
      lastTime = time;
      if (starAge >= 0) {
        starAge += step;
        const path = shootingStarPath(starSeed, starAge / SHOOTING_STAR_SECONDS);
        const points = streakGeometry.attributes.position;
        points.setXYZ(0, ...path.head); points.setXYZ(1, ...path.tail);
        points.needsUpdate = true;
        streakMaterial.opacity = path.opacity * 0.9 * Math.min(1, sample.starsOpacity);
        streak.visible = true;
        if (starAge >= SHOOTING_STAR_SECONDS) { starAge = -1; streak.visible = false; nextStar = 18 + Math.random() * 30; }
      } else if (sample.starsOpacity > 0.6) {
        nextStar -= step;
        if (nextStar <= 0) { starAge = 0; starSeed = Math.floor(Math.random() * 1e6); }
      }
      starMaterial.opacity = sample.starsOpacity;
      stars.visible = sample.starsOpacity > 0;
      color.setHex(sample.sky);
      if (underground) color.setHex(0x26313b);
      else if (underwater) color.setHex(0x2b6e82);
      domeMaterial.color.copy(color);
      renderer.setClearColor(color);
      if (scene.fog) scene.fog.color.copy(color);
      daylight.intensity = underground ? 0.25 : sample.daylight;
      sun.intensity = underground ? 0.1 : sample.sunlight;
      sun.position.copy(direction).multiplyScalar(80).add(sky.position);
      sun.target.position.copy(sky.position);
      sun.target.updateMatrixWorld();
      const warmth = mixColor(0xffc28c, 0xffefd0, Math.max(0, direction.y));
      sun.color.setHex(mixColor(0xb9cfff, warmth, (sample.daylight - 0.85) / 0.9));
      if (cloudMaterial) cloudMaterial.color.setHex(mixColor(0x56627c, 0xffffff, (sample.daylight - 0.85) / 0.9));
      if (clouds) {
        for (let i = 0; i < 48; i++) {
          const cluster = Math.floor(i / 3), puff = i % 3;
          const x = ((cluster * 47 + time * 0.32 - player.x) % 192 + 192) % 192 - 96;
          const z = ((cluster * 71 - player.z) % 192 + 192) % 192 - 96;
          transform.position.set(x + puff * 4, 38 + cluster % 3 * 3 + (puff === 1 ? 1 : 0) - player.y, z + puff % 2 * 3);
          transform.scale.set(9 + cluster % 4, 1.5 + puff % 2, 6 + cluster % 3);
          transform.rotation.set(0, 0, 0);
          transform.updateMatrix();
          clouds.setMatrixAt(i, transform.matrix);
        }
        clouds.instanceMatrix.needsUpdate = true;
      }
      birds.visible = sample.starsOpacity < 0.5;
      for (let i = 0; i < 6; i++) {
        const angle = time * 0.07 + i * 0.55;
        const x = Math.cos(angle) * (26 + i * 2), z = Math.sin(angle) * (26 + i * 2);
        const y = 28 + i * 1.3 + Math.sin(time * 0.8 + i) * 0.5 - player.y;
        for (let part = 0; part < 3; part++) {
          const side = part - 1;
          transform.position.set(x + Math.cos(angle) * side * 0.3, y, z + Math.sin(angle) * side * 0.3);
          transform.scale.set(part === 1 ? 0.14 : 0.5, 0.065, part === 1 ? 0.5 : 0.18);
          transform.rotation.set(0, -angle, side * Math.sin(time * 6 + i) * 0.55);
          transform.updateMatrix();
          birds.setMatrixAt(i * 3 + part, transform.matrix);
        }
      }
      birds.instanceMatrix.needsUpdate = true;
      return sample;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      scene.remove(sky);
      geometry.dispose();
      domeGeometry.dispose();
      domeMaterial.dispose();
      ambientGeometry.dispose();
      birdMaterial.dispose();
      birds.dispose();
      clouds?.dispose();
      starGeometry.dispose();
      streakGeometry.dispose();
      streakMaterial.dispose();
      sunMaterial.dispose();
      moonMaterial.dispose();
      sunGlow?.material.dispose();
      moonGlow?.material.dispose();
      glowTexture?.dispose();
      starMaterial.dispose();
    },
  };
}
