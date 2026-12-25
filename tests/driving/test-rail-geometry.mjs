// Audit the live Three.js rail faces against gameplay collision. No renderer,
// synthetic track doubles, fabricated initial velocities, or rail metadata as
// a substitute for reading the mesh itself. Run with node test-rail-geometry.mjs.
import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import { createTrack } from '../../src/world/track.mjs';
import { createVehicle } from '../../src/driving/physics.mjs';

const scene = new T.Scene(), track = createTrack(T, scene), L = track.length;
scene.updateMatrixWorld(true);
const beam = scene.getObjectByName('W-beam / formed galvanized roadside barriers');
const stone = scene.children.flatMap(g => g.children).filter(o => /Clifftop parapet|coping stones|Recessed lime mortar/.test(o.name));
assert(beam?.isMesh && stone.length === 3, 'live barrier geometry loaded');
assert.equal(typeof track.barrierFaces, 'function');
const ray = new T.Raycaster(), eye = new T.Vector3(), normal = new T.Vector3();
ray.far = 15;
function face(s, side, objs) {
  const q = track.sample(s);
  let depth = Infinity;
  // Cross the full height of the W profile, including the flared ends, and
  // the stone tiers. The painted fascia and vertical wall don't need to have
  // their foremost point at a particular y.
  normal.set(side * Math.cos(q.yaw), 0, -side * Math.sin(q.yaw));
  for (let h = -.13; h <= .83; h += .05) {
    ray.set(eye.set(q.x, q.y + h, q.z), normal);
    depth = Math.min(depth, ray.intersectObjects(objs, false)[0]?.distance ?? Infinity);
  }
  return depth;
}
function probe(s, side, type, objs) {
  const hit = face(s, side, objs);
  const actual = track.barrierFaces(s).find(q => q.side === side && q.type === type);
  assert(Number.isFinite(hit), `no visible ${type} at ${s.toFixed(3)} / ${side}`);
  assert(actual && actual.inner < actual.outer, `visible but unprotected ${type} at ${s.toFixed(3)} / ${side}`);
  // Allow a few centimetres between the conservative collision surface and
  // the galvanised edge or the irregular stone. Not a wide invisible wall.
  const margin = hit - actual.inner;
  assert(margin > -.065 && margin < .10, JSON.stringify({ s, side, type, hit, actual, margin }));
  return { s, side, type, hit, inner: actual.inner, margin };
}
const measurements = [];
for (const side of [-1, 1]) for (const [a, b] of track.railRanges[side]) {
  const start = a * L, end = b * L;
  for (const s of [start + .46, start + 2.27, start + 5.5, (start + end) / 2, end - 5.5, end - 2.27, end - .46]) {
    measurements.push(probe(s, side, 'rail', [beam]));
  }
}
for (const s of [-17, -3, 0, 8, 20, 24, 36, 50, 92, 104, 447, 453, 459, 462]) {
  measurements.push(probe(s, -1, 'wall', stone));
}
// Intentional openings stay open (rail taps must not ignore a bus halt or
// treat the entire pull-off as at the rail's ordinary offset).
for (const [s, side] of [[45, 1], [70, 1], [490, 1], [435, 1]]) {
  assert(!Number.isFinite(face(s, side, [beam, ...stone])));
  assert(!track.barrierFaces(s).some(q => q.side === side), 'open geometry must not become a ghost wall');
}

const realCollisions = [];
for (const model of ['930', 'svj']) for (const [start, side, expectType] of [[-8, -1, 'wall'], [0, -1, 'wall'], [73, 1, 'rail'], [93, 1, 'rail'], [444, -1, 'wall']]) {
  const car = createVehicle(track, { model }), q = car.state;
  car.reset(start);
  let first = null, peak = 0;
  for (let i = 0; i < 350; i++) {
    car.update(1 / 120, { throttle: 1, steer: i > 30 ? -side : 0, digitalSteer: true });
    const f = track.barrierFaces(q.s).find(o => o.side === side && o.type === expectType);
    if (f) assert(q.lateral * side < f.outer - .45, `${model} got onto the rail at ${q.s}, lateral ${q.lateral}`);
    if (!first && q.impact > .06) first = { s: q.s > L - 50 ? q.s - L : q.s, offset: q.lateral, atSec: i / 120, rail: q.impactMaterial };
    if (first) {
      peak = Math.max(peak, q.impact);
      if (i / 120 - first.atSec > .58) break;
    }
  }
  assert(first && peak > .09, `drive naturally into ${expectType} from ${start}m`);
  assert.equal(first.rail, expectType, 'impact event must identify the barrier it actually hit');
  realCollisions.push({ model, start, side, ...first, peak });
}
const range = v => [Math.min(...v), Math.max(...v)].map(n => +n.toFixed(3));
// At the end of the scenic turnout the nose can see the next, narrower rail
// while the tail is still beside the outer stone wall. Choosing the larger
// lateral penetration without testing whether each end actually overlaps
// can teleport the car, or make it toggle side-to-side at zero speed.
const transitions = [];
for (const [model, start, side] of [['930', 283, 1], ['930', 437, -1], ['930', 440, -1], ['svj', 447, -1]]) {
  const car = createVehicle(track, { model }), q = car.state;
  car.reset(start);
  let maxWorldStep = 0, largestCorrection = 0, snapFrames = 0, stationarySnapFrames = 0;
  for (let i = 0; i < 540; i++) {
    const { x, z, speed } = q;
    car.update(1 / 120, { throttle: 1, steer: i > 30 ? -side : 0, digitalSteer: true });
    const move = Math.hypot(x - q.x, z - q.z), physicalStep = Math.max(Math.abs(speed), Math.abs(q.speed)) / 120;
    const correction = Math.max(0, move - physicalStep);
    maxWorldStep = Math.max(maxWorldStep, move);
    largestCorrection = Math.max(largestCorrection, correction);
    snapFrames += Number(correction > .19);
    stationarySnapFrames += Number(Math.abs(speed) < .20 && Math.abs(q.speed) < .20 && move > .10);
  }
  transitions.push({ model, start, side, maxWorldStep, largestCorrection, snapFrames, stationarySnapFrames });
}
for (const probe of transitions) {
  assert(probe.largestCorrection < .16, 'must not teleport across a tapered end: ' + JSON.stringify(probe));
  assert(probe.snapFrames === 0 && probe.stationarySnapFrames === 0, 'must not ping-pong when both walls are nearby: ' + JSON.stringify(probe));
}
console.log(JSON.stringify({
  steelSections: measurements.filter(m => m.type === 'rail').length,
  stoneSections: measurements.filter(m => m.type === 'wall').length,
  innerFaceMarginM: range(measurements.map(m => m.margin)),
  drivingEntries: realCollisions,
  gapTransitions: transitions,
}, null, 2));
