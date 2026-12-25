import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import { createTrack } from '../../src/world/track.mjs';
import { createBarrierContact } from '../../src/driving/barrier-contact.mjs';

const track = createTrack(T), query = createBarrierContact(track, { halfWidth: 1.01, halfLength: 2.22 });
function pose(s, d, turn = 0) {
  const p = track.sample(s);
  return { x: p.x + d * Math.cos(p.yaw), z: p.z - d * Math.sin(p.yaw), yaw: p.yaw + turn };
}
function hit(a, b, type, kind) {
  const r = query.sweep(a, b);
  assert(r && r.contacts.length && r.time >= 0 && r.time <= 1, 'sweep should see real barrier');
  assert.equal(r.contacts[0].type, type);
  if (kind) assert.equal(r.contacts[0].kind, kind);
  for (const c of r.contacts) assert.ok(Math.abs(Math.hypot(c.nx, c.nz) - 1) < 1e-10);
  return r;
}
function interceptAt(s, side, obstacle, speed) {
  const a = pose(s, side * 4), b = pose(s, side * (4 + speed));
  const r = hit(a, b, obstacle, 'inner');
  assert(r.contacts.every(c => c.approach > 0 && c.depth === 0));
  const nx = Math.cos(a.yaw) * side, nz = -Math.sin(a.yaw) * side, c = r.contacts[0];
  assert(c.nx * nx + c.nz * nz < -.92, 'must push back toward lane');
  return 4 + r.time * speed;
}
const steelEnd = .031 * track.length;
const ordinaryContact = interceptAt(90, 1, 'rail', 10), stoneContact = interceptAt(8, -1, 'wall', 10);
assert(Math.abs(ordinaryContact - 6.845) < .10);
assert(Math.abs(stoneContact - 7.515) < .10);
assert(Math.abs(interceptAt(-5, -1, 'wall', 12) - stoneContact) < .06, 'wall continues through the lap origin');
assert(interceptAt(steelEnd + .7, 1, 'rail', 10) > ordinaryContact + .16, 'flared terminal is tapered before the standard rail');
assert.equal(query.sweep(pose(43, 4), pose(43, 13)), null, 'no fabricated bus turnout blocker');
assert.equal(query.sweep(pose(450, -5.5), pose(453, -9)), null, 'wide drivable turnout still open');
assert.equal(query.sweep(pose(90, 7), pose(90, 5)), null, 'already-near car moving away is not sucked onto rail');
const outside = hit(pose(90, 10), pose(90, 4), 'rail', 'outer').contacts[0];
assert(outside.nx > .95, 'outer-side contact pushes out, never teleports inside');
const start = hit(pose(steelEnd - 6.2, 8.51), pose(steelEnd + 9.1, 8.51), 'rail', 'start');
const startTime = start.time;
assert(startTime > .19 && startTime < .31);
const finish = .116 * track.length;
const reverseEnd = hit(pose(finish + 6, 8.56, Math.PI), pose(finish - 7.4, 8.56, Math.PI), 'rail', 'end');
assert(reverseEnd.contacts[0].approach > 10);
const rot = hit(pose(90, 6, .01), pose(90, 6, 1.4), 'rail', 'inner');
const turnTime = rot.time;
assert(turnTime > .20 && turnTime < .37, 'yaw alone can trigger car corner contact');
const complex = hit(pose(461, -9.9), pose(468, -9.9), 'rail', 'start');
assert(complex.time > .4 && complex.time < .64, 'stone-adjacent track end must hit its real cap, not a lateral ghost face');
assert.equal(query.sweep({ x: 0, z: 0, yaw: NaN }, pose(12, 4)), null);

// Cross-check continuously swept fixed-yaw boxes against independent 2D SAT
// against actual polygons sampled in time. Motion is deliberately nearly
// perpendicular here, so even a grazing contact lasts many sample steps.
const all = track.barrierSegmentsIn({ minX: -1000, maxX: 1000, minZ: -1000, maxZ: 1000 }), nearby = [];
const W = 1.035, L = 2.245;
function strictlyOverlaps(p, x, z, yaw) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const corners = [[x+c*W+s*L,z-s*W+c*L],[x+c*W-s*L,z-s*W-c*L],[x-c*W-s*L,z+s*W-c*L],[x-c*W+s*L,z+s*W+c*L]];
  const axes = [[c, -s], [s, c], ...p.edges.map(q => [q.nx, q.nz])];
  return axes.every(([a,b]) => {
    const xs = corners.map(([cx,cz]) => a * cx + b * cz), ps = p.vertices.map(v => a * v.x + b * v.z);
    return Math.max(...xs) > Math.min(...ps) + 1e-8 && Math.min(...xs) < Math.max(...ps) - 1e-8;
  });
}
let maxMiss = 0, checked = 0;
for (const s of [8, 68, 89, 183, 266, 302, 450, 601, 632, 854, 1076, 1160, 1500, 1900, 2360]) {
  for (const side of [-1, 1]) for (const yaw of [-.48, 0, .43]) {
    const a = pose(s, side * 3.1, yaw), b = pose(s, side * 13.7, yaw), dx = b.x - a.x, dz = b.z - a.z;
    const obbRadius = Math.hypot(W,L), minX = Math.min(a.x,b.x)-obbRadius, maxX = Math.max(a.x,b.x)+obbRadius,
      minZ = Math.min(a.z,b.z)-obbRadius, maxZ = Math.max(a.z,b.z)+obbRadius;
    nearby.length = 0;
    for (const q of all) if (q.maxX >= minX && q.minX <= maxX && q.maxZ >= minZ && q.minZ <= maxZ) nearby.push(q);
    const r = query.sweep(a,b);
    let oracle = -1;
    for (let j=0;j<=1024;j++) {
      const t=j/1024, x=a.x+t*dx, z=a.z+t*dz;
      if (nearby.some(q=>strictlyOverlaps(q,x,z,a.yaw))) { oracle=t;break; }
    }
    if (oracle < 0) assert.equal(r,null,`ghost hit at ${s}/${side}/${yaw}`);
    else {
      assert(r,`missed collision at ${s}/${side}/${yaw}`);
      maxMiss=Math.max(maxMiss,Math.abs(r.time-oracle));
      assert(r.time<=oracle+1e-8&&oracle-r.time<=1/1024+1e-8,`continuous query disagrees at ${s}/${side}/${yaw}`);
    }
    checked++;
  }
}
let seed=9341, rotatingChecked=0, observedRotatingHits=0, rotatingEarly=0;
const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
for(let i=0;i<1200;i++){
  const s=rand()*track.length,d=(rand()<.5?1:-1)*(4+rand()*6.7),turn=(rand()-.5)*1.7,a=pose(s,d,turn),
    fz=Math.cos(a.yaw),fx=Math.sin(a.yaw),ds=.035+.54*rand(),dv=.018*(rand()-.5),yaw=a.yaw+(rand()-.5)*.078,
    b={x:a.x+fx*ds+fz*dv,z:a.z+fz*ds-fx*dv,yaw}, dx=b.x-a.x,dz=b.z-a.z,dy=b.yaw-a.yaw,r=2.6;
  track.barrierSegmentsIn({minX:Math.min(a.x,b.x)-r,maxX:Math.max(a.x,b.x)+r,minZ:Math.min(a.z,b.z)-r,maxZ:Math.max(a.z,b.z)+r},nearby);
  if(nearby.some(q=>strictlyOverlaps(q,a.x,a.z,a.yaw)))continue;
  rotatingChecked++;let oracle=-1;
  for(let j=1;j<=512;j++){
    const t=j/512;
    if(nearby.some(q=>strictlyOverlaps(q,a.x+t*dx,a.z+t*dz,a.yaw+t*dy))){oracle=t;break;}
  }
  const actual=query.sweep(a,b);
  if(oracle<0) assert.equal(actual,null,'no ghost contact in this small-step rotation sample');
  else {
    observedRotatingHits++;
    assert(actual&&actual.time<=oracle+1e-8&&oracle-actual.time<.05,'must catch rotating footprint a small conservative interval early');
    rotatingEarly=Math.max(rotatingEarly,oracle-actual.time);
  }
}
assert(observedRotatingHits>=10);
console.log(JSON.stringify({ fixedYawSweeps: checked, maxTimeDistanceToSamplingOracle: +maxMiss.toFixed(6),
  smallRotatingSweeps: rotatingChecked, observedRotatingHits, rotatingEarly: +rotatingEarly.toFixed(6),
  standardSteelContactM: +ordinaryContact.toFixed(3), stoneContactM: +stoneContact.toFixed(3), flareCapTOI: +startTime.toFixed(4),
  rotationFirstContact: +turnTime.toFixed(4) },null,2));
