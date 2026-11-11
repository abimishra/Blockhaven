import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { createHeldTool } from '../src/held-tool.js';

test('one tool swing returns to rest and another tap restarts the swing', () => {
  const tool = createHeldTool();
  const rig = tool.scene.children.find(child => child.isGroup);
  tool.update(0, false);
  const rest = rig.position.toArray();
  tool.swing();
  tool.update(0.1, false);
  assert.notDeepEqual(rig.position.toArray(), rest);
  const firstSwing = rig.position.toArray();
  tool.swing();
  tool.update(0.1, false);
  assert.deepEqual(rig.position.toArray(), firstSwing);
  tool.update(0.3, false);
  assert.ok(rig.position.distanceTo({ x: rest[0], y: rest[1], z: rest[2] }) < 1e-10);
});

test('pausing clears a swing and movement bob instead of resuming mid-animation', () => {
  const tool = createHeldTool();
  const rig = tool.scene.children.find(child => child.isGroup);
  tool.update(0, false);
  const rest = rig.position.toArray();
  tool.swing();
  tool.update(0.1, true);
  tool.reset();
  tool.update(0, false);
  assert.deepEqual(rig.position.toArray(), rest);
});

test('resting tool leaves the crosshair clear in iPad portrait and landscape', () => {
  for (const aspect of [4 / 3, 3 / 4]) {
    const tool = createHeldTool();
    tool.resize(aspect);
    tool.update(0, false);
    tool.scene.updateMatrixWorld(true);
    tool.camera.updateMatrixWorld(true);
    tool.scene.traverse(mesh => {
      if (!mesh.isMesh) return;
      for (const x of [-0.5, 0.5]) for (const y of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
        const projected = new Vector3(x, y, z).applyMatrix4(mesh.matrixWorld).project(tool.camera);
        assert.ok(projected.x > 0.08, `Tool covers center in aspect ${aspect}`);
        assert.ok(projected.x <= 1.05, `Tool is offscreen in aspect ${aspect}`);
      }
    });
  }
});
