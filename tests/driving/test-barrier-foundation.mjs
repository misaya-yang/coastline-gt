// Node-only test of the same world geometry the browser renders. A solver may
// consume these polygons without relying on approximate road-station gating.
import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import { createTrack } from '../../src/world/track.mjs';

const scene = new T.Scene(), track = createTrack(T, scene), length = track.length;
scene.updateMatrixWorld(true);
const all = track.barrierSegmentsIn({ minX: -1e4, maxX: 1e4, minZ: -1e4, maxZ: 1e4 });
assert(all.length > 1000, 'the whole circuit includes all barrier pieces');
assert.equal(new Set(all.map(p => p.index)).size, all.length);
const runs = new Map();
const normTol = 1e-10;
for (const p of all) {
  assert.ok(Object.isFrozen(p) && Object.isFrozen(p.vertices) && p.vertices.every(Object.isFrozen));
  assert.ok(p.end > p.start && p.end - p.start < 2.51);
  assert.ok(p.vertices.length === 4 && p.edges.length === 4);
  assert.ok(p.edges.every(e => Math.abs(Math.hypot(e.nx, e.nz) - 1) < normTol));
  const center = p.vertices.reduce((o, v) => ({ x: o.x + .25 * v.x, z: o.z + .25 * v.z }), { x: 0, z: 0 });
  for (const e of p.edges) {
    assert((center.x - e.ax) * e.nx + (center.z - e.az) * e.nz < -.07, 'normal must face out, whichever side the road curves');
    assert(p.vertices.every(v => (v.x - e.ax) * e.nx + (v.z - e.az) * e.nz < normTol), 'quad must be convex');
    assert.equal(e.exposed, e.kind === 'inner' || e.kind === 'outer' ||
      (e.kind === 'start' && !runs.has(p.id)) ||
      (e.kind === 'end' && all[p.index + 1]?.id !== p.id));
  }
  const r = runs.get(p.id) || [];
  if (r.length) {
    const prev = r.at(-1);
    assert.equal(prev.end, p.start);
    assert.equal(prev.vertices[1], p.vertices[0], 'no crack where two pieces meet');
    assert.equal(prev.vertices[2], p.vertices[3]);
  }
  r.push(p);runs.set(p.id, r);
}
assert.equal(runs.size, 14);
assert.equal(runs.get('parapet:0')[0].start, -21);
assert.equal(runs.get('parapet:0').at(-1).end, 29);
assert.deepEqual(track.barrierFaceAt(-3, 'parapet:0'), track.barrierFaceAt(length - 3, 'parapet:0'), 'wrapped wall must have one continuous identity');
assert.equal(track.barrierFaceAt(29.2, 'parapet:0'), null, 'legacy point shell kept unchanged');
assert.equal(track.barrierFaceAt(8, 'unknown'), null);
const pointFaces=track.barrierFaces(8),pointFace=pointFaces[0];
assert.equal(track.barrierFaces(9,pointFaces),pointFaces);
assert.equal(pointFaces[0],pointFace,'same occupied scratch item is reused');
assert.strictEqual(track.barrierFaces(NaN,pointFaces).length,0);

const out = [], reused = {};
let seed = 773;
const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
for (let i = 0; i < 540; i++) {
  const p = i % 2 ? track.sample(length * rnd()) : { x: -280 + 614 * rnd(), z: -460 + 960 * rnd(), yaw: 0 };
  const d = (rnd() - .5) * 26, x = p.x + d * Math.cos(p.yaw), z = p.z - d * Math.sin(p.yaw), w = rnd() * 15 + .04, h = rnd() * 14 + .04;
  const bounds = { minX: x - w, maxX: x + w, minZ: z - h, maxZ: z + h };
  assert.equal(track.barrierSegmentsIn(bounds, out), out, 'broadphase can recycle the caller’s storage');
  assert.deepEqual(out.map(x => x.index), all.filter(q =>
    q.minX <= bounds.maxX && q.maxX >= bounds.minX && q.minZ <= bounds.maxZ && q.maxZ >= bounds.minZ).map(x => x.index), 'grid has no duplicates or missing quads');
  const s = i / 540 * length, ref = track.barrierFaces(s);
  ref.forEach(q => { assert.equal(track.barrierFaceAt(s, q.id, reused), reused);assert.deepEqual(reused, q); });
}
assert.deepEqual(track.barrierSegmentsIn({ minX: 20, maxX: 0, minZ: 0, maxZ: 20 }, out), []);

const beam = scene.getObjectByName('W-beam / formed galvanized roadside barriers');
const verts = beam.geometry.getAttribute('position'), v = new T.Vector3();
let cursor = 0, maxInset = 0;
for (const run of runs.values()) if (run[0].type === 'rail') {
  for (const p of run) {
    // Compare every quad to all vertices of the strip it was based on, not
    // hard-coded hypothetical station values. End caps and ±1 side both tested.
    const e = p.edges[0];
    let minInset = Infinity;
    for (let j = 0; j < 16; j++) {
      v.fromBufferAttribute(verts, cursor + j);
      for (const edge of p.edges)
        assert((v.x - edge.ax) * edge.nx + (v.z - edge.az) * edge.nz < 2e-5, 'visible steel must not protrude beyond the support strip');
      minInset = Math.min(minInset, -(v.x - e.ax) * e.nx - (v.z - e.az) * e.nz);
    }
    maxInset = Math.max(maxInset, minInset);
    cursor += 8;
  }
  cursor += 8;
}
assert.equal(cursor, verts.count);
assert(maxInset > .015 && maxInset < .04, 'world support of rail is centimetres from the true nearest folded profile ridge');

// Narrow compound traces cannot be collapsed just because two structures
// share one side. Wrap and bus halt geometry remain independently queryable.
function sceneAround(s, d, leeway = 2.25) {
  const p = track.sample(s), x = p.x + Math.cos(p.yaw) * d, z = p.z - Math.sin(p.yaw) * d;
  return track.barrierSegmentsIn({ minX: x - leeway, maxX: x + leeway, minZ: z - leeway, maxZ: z + leeway });
}
assert.deepEqual(new Set(sceneAround(0, -8.8).map(r => r.id)), new Set(['parapet:0']));
assert(!sceneAround(43, 9).length, 'open bus turnout, not a ghost blocker');
assert(!sceneAround(451, -8).length, 'widened pull-off is unobstructed inward of its actual stone wall');
assert.deepEqual(new Set(sceneAround(464.8, -10.5, 3).map(r => r.id)), new Set(['parapet:2', 'steel:-1:0.19']));
assert(sceneAround(.19 * length + .25, -8.7).some(r => r.edges.find(e => e.kind === 'start').exposed));

console.log(JSON.stringify({ sections: all.length, runs: runs.size, broadphaseFixtureBoxes: 540, maximumSteelInsetM: +maxInset.toFixed(4),
  steadyAndFlaredSteel: verts.count, wrapId: 'parapet:0', compoundTurnout: 'separate wall + steel' }, null, 2));
