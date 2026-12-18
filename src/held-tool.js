import * as THREE from 'three';

export function createHeldTool() {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(55, 1, 0.01, 10);
  scene.add(new THREE.HemisphereLight(0xfff5dc, 0x526853, 2.5));
  const light = new THREE.DirectionalLight(0xffffff, 1.8);
  light.position.set(-2, 4, 3);
  scene.add(light);
  const rig = new THREE.Group();
  rig.scale.setScalar(0.7);
  scene.add(rig);
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const palette = {
    skin: 0xc89268, sleeve: 0x3c817b, cuff: 0x285e5b,
    wood: 0x92613c, grip: 0x523e30, metal: 0xa9bbc0, edge: 0xd9e5e2,
  };
  const materials = Object.fromEntries(Object.entries(palette).map(([name, color]) => [name, new THREE.MeshLambertMaterial({ color })]));
  function box(parent, material, size, position, angle = 0) {
    const mesh = new THREE.Mesh(geometry, materials[material]);
    mesh.scale.set(...size);
    mesh.position.set(...position);
    mesh.rotation.z = angle;
    parent.add(mesh);
  }
  box(rig, 'sleeve', [0.19, 0.38, 0.2], [0.035, -0.25, 0.03], -0.08);
  box(rig, 'cuff', [0.2, 0.07, 0.21], [0.02, -0.09, 0.03]);
  box(rig, 'skin', [0.2, 0.2, 0.21], [0.01, 0.04, 0]);
  box(rig, 'skin', [0.08, 0.11, 0.13], [-0.105, 0.035, 0.045]);
  const pickaxe = new THREE.Group();
  pickaxe.rotation.z = 0.4;
  pickaxe.position.set(-0.02, 0.07, -0.12);
  rig.add(pickaxe);
  box(pickaxe, 'wood', [0.065, 0.66, 0.065], [0, 0.21, 0]);
  box(pickaxe, 'grip', [0.08, 0.17, 0.08], [0, -0.015, 0]);
  box(pickaxe, 'metal', [0.48, 0.09, 0.1], [0, 0.55, 0]);
  box(pickaxe, 'edge', [0.17, 0.075, 0.095], [-0.275, 0.51, 0], 0.55);
  box(pickaxe, 'edge', [0.13, 0.075, 0.095], [0.25, 0.515, 0], -0.65);
  box(pickaxe, 'metal', [0.1, 0.15, 0.11], [0, 0.52, 0]);
  const tierColors = {
    wood: { metal: 0xb08252, edge: 0xcfa46f },
    stone: { metal: 0x8d9799, edge: 0xb5bfc0 },
    iron: { metal: 0xa9bbc0, edge: 0xe3eef0 },
    crystal: { metal: 0x9b7bd8, edge: 0xe1d0ff },
  };
  let aspect = 1, swingTime = 1, stride = 0, sway = 0;
  return {
    scene,
    camera,
    setTier(tier) {
      const colors = tierColors[tier] || tierColors.iron;
      materials.metal.color.setHex(colors.metal);
      materials.edge.color.setHex(colors.edge);
    },
    resize(value) {
      aspect = value;
      rig.scale.setScalar(Math.min(0.7, value * 0.525));
      camera.aspect = value;
      camera.updateProjectionMatrix();
    },
    swing() { swingTime = 0; },
    update(dt, moving) {
      swingTime = Math.min(1, swingTime + dt / 0.32);
      const swing = Math.sin(swingTime * Math.PI);
      stride += moving ? dt * 10 : 0;
      sway = THREE.MathUtils.damp(sway, moving ? 1 : 0, 12, dt);
      rig.position.set(aspect * 0.36 - swing * 0.14 + Math.cos(stride) * 0.012 * sway, -0.34 + Math.sin(stride * 2) * 0.012 * sway - swing * 0.07, -1.05 - swing * 0.09);
      rig.rotation.set(-swing * 0.65, -swing * 0.3, 0.05 + swing * 0.65);
    },
    reset() { swingTime = 1; stride = 0; sway = 0; },
  };
}
