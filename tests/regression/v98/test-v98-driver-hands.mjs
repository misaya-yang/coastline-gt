import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {loadF40} from '../../../assets/cars/f40/loader.mjs';
import {loadCar as loadChiron} from '../../../assets/cars/chiron/loader.mjs';
import {attachDriver} from '../../../src/vehicles/driver-hands.mjs';

for (const [loadCar, radius] of [[loadF40, .172], [loadChiron, .151]]) {
  const cabin = new T.Group();
  const chassis = await loadCar(T);
  chassis.mount('body', cabin);
  const wheel = cabin.getObjectByName('driver-steering-wheel');
  const rim = wheel.children.filter((part) => part.isMesh);
  const hands = await attachDriver(T, wheel);
  const gloveRoot = wheel.getObjectByName('driver-gloves');
  const left = wheel.getObjectByName('driver-glove-left');
  const right = wheel.getObjectByName('driver-glove-right');
  const sleeve = wheel.getObjectByName('driver-sleeve-left');
  const sleeveEnds = sleeve.geometry.attributes.position;
  const endpoint = index => sleeve.localToWorld(new T.Vector3().fromBufferAttribute(sleeveEnds, index));
  function settle(angle) {
    wheel.rotation.z = angle;
    hands.update(angle);
    cabin.updateMatrixWorld(true);
  }
  settle(0);
  assert.equal(left.position.x, radius);
  assert.equal(right.position.x, -radius);
  assert.ok(left.children.length >= 5 && right.children.length === left.children.length);
  for (const [glove, sign] of [[left, 1], [right, -1]]) {
    const fingerMesh = glove.getObjectByName(`${glove.name} / fingers`);
    const fingers = fingerMesh.geometry.attributes.position;
    const thumb = glove.getObjectByName(`${glove.name} / thumb`).geometry.attributes.position;
    const verticesPerFinger = fingers.count / 4;
    for (let index = 1; index <= 4; index++) {
      const fingertip = index * verticesPerFinger - 1;
      assert.ok(fingers.getZ(fingertip) >= .013,
        'Four distal pads wrap onto the front of the rim, away from the driver');
      assert.ok(sign * fingers.getX(fingertip) < 0, 'Fingers curl around the outside towards the bore');
    }
    assert.ok(thumb.getZ(thumb.count - 1) < -.007, 'Opposed thumb lies on the driver side');
    assert.ok(sign * thumb.getX(thumb.count - 1) < -.036, 'Thumb reaches into the spoke shoulder');

    const ray = new T.Raycaster();
    const direction = new T.Vector3(-sign, 0, 0).transformDirection(wheel.matrixWorld);
    const side = fingerMesh.material.side;
    fingerMesh.material.side = T.BackSide;
    for (const y of [.025, .007, -.012, -.029]) {
      for (const z of [-.006, .006]) {
        ray.set(wheel.localToWorld(new T.Vector3(sign * .33, y, z)), direction);
        const wheelContact = ray.intersectObjects(rim, false)[0];
        const gripContact = ray.intersectObject(fingerMesh, false)[0];
        assert.ok(wheelContact && gripContact && Math.abs(wheelContact.distance - gripContact.distance) < .003,
          'The inner finger and real wheel rim touch within a 3 mm compression envelope');
      }
    }
    fingerMesh.material.side = side;
  }
  const elbow = endpoint(sleeveEnds.count - 1);
  const cuff = endpoint(sleeveEnds.count - 2);
  const grip = new T.Vector3();
  const anchor = new T.Vector3();
  for (const angle of [-1.68, -.65, .65, 1.68]) {
    settle(angle);
    assert.ok(left.getWorldPosition(grip).distanceTo(
      wheel.getObjectByName('steering-grip-left').getWorldPosition(anchor)) < .000001);
    assert.ok(endpoint(sleeveEnds.count - 1).distanceTo(elbow) < .000001,
      'Outside of sleeve anchors at the driver elbow rather than rotating about the hub');
    assert.ok(endpoint(sleeveEnds.count - 2).distanceTo(cuff) > .10,
      'Inside of sleeve travels with the glove at the grip');
  }
  let triangles = 0;
  const surfaces = new Set();
  gloveRoot.traverse((part) => {
    if (!part.isMesh) return;
    const position = part.geometry.attributes.position.array;
    const normal = part.geometry.attributes.normal.array;
    assert.ok(position.every(Number.isFinite));
    assert.ok(normal.every(Number.isFinite));
    triangles += part.geometry.index.count / 3;
    surfaces.add(part.material);
  });
  assert.ok(triangles > 2000 && triangles < 17000, `Cockpit hand triangles ${triangles}`);
  let disposed = 0;
  for (const surface of surfaces) surface.addEventListener('dispose', () => disposed++);
  hands.dispose();
  assert.equal(disposed, surfaces.size);
  assert.equal(wheel.getObjectByName('driver-gloves'), undefined);
  assert.equal(wheel.getObjectByName('steering-grip-left').position.x, radius);
}
console.log('F40 and Chiron keep fitted glove grips and anchored sleeves through full cockpit steering; disposal preserves the wheel');
