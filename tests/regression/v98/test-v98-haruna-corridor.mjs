import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import { createTrack } from '../../../src/world/track.mjs';
import { createTerrain } from '../../../src/world/terrain.mjs';
import { decodeSurvey95 } from '../../../assets/terrain/survey-relief.mjs';
import { installHarunaWoods, planHarunaWoods } from '../../../assets/terrain/haruna-woods.mjs';
import { installHarunaRetaining } from '../../../assets/terrain/haruna-retaining.mjs';
import { harunaFootRows, valleyCut } from '../../../assets/terrain/haruna-cut.mjs';

const scene = new T.Scene();
const track = createTrack(T, scene, { circuitId: 'akina', quickArt: true });
const terrain = createTerrain(T, scene, track);
const survey = gunzipSync(readFileSync(new URL('../../../assets/terrain/regions/akina-survey95.bin.gz', import.meta.url)));
terrain.groundY.setSurvey(decodeSurvey95(survey.buffer.slice(survey.byteOffset, survey.byteOffset + survey.byteLength)));
const datum = { near(x, z) {
  const { lateral, y } = track.project(x, z);
  return { d: Math.abs(lateral), y };
} };
const ground = terrain.renderedGroundY;
const protectedProbes = [17.99, 42.89, 480.90, 1153.24, 1830.54, 3218.18, 3286.97, 3336];
function roadSamples() {
  return protectedProbes.flatMap(s => {
    const { x, z, yaw } = track.sample(s);
    return [-track.width, 0, track.width].flatMap(d => [
      ground(x + Math.cos(yaw) * d, z - Math.sin(yaw) * d), track.surfaceY(s, d),
    ]);
  });
}
const baseline = roadSamples();
// The high return used to rise more than 40 m in a single short ramp.
// Measure the actual triangles at the drainage mouths, including both banks.
for (const [station, side] of [[2020,1],[3040,1],[3500,1],[3950,1],[4000,-1],[4050,-1]]) {
  const p=track.sample(station);
  const rise=d=>ground(p.x+side*d*Math.cos(p.yaw), p.z-side*d*Math.sin(p.yaw))-p.y;
  assert.ok(rise(30)<16 && rise(30)>1 && rise(40)<25, 'Drainage shelf at '+station);
  assert.ok(rise(13)<0,'Apron clearance at '+station);
}
for(const [x,z] of [[-25,-43],[430,89],[-281,412]]){
  assert.equal(Math.abs(valleyCut(x,z,10,26)),0);
  assert.equal(Math.abs(valleyCut(x,z,96,26)),0);
  assert.ok(valleyCut(x,z,24,26)<-8);
}
const fans=harunaFootRows(track,ground,datum);
const lightFans=harunaFootRows(track,ground,datum,true);
for(const [a,b] of [[0,370],[500,875],[900,1290],[1380,1730]]){
  for(const survey of [fans,lightFans]){
    const toe=survey.filter(r=>r.station>=a&&r.station<b);
    assert.ok(toe.some(r=>r.form===2)&&toe.some(r=>r.form<2),`Missing talus toe at ${a}`);
    assert.ok(toe.every(r=>r.y<ground(r.x,r.z)&&datum.near(r.x,r.z).d>=track.width+5.1+.7*r.size));
  }
}
for(const [a,b] of [[1950,2620],[2700,3110],[3440,4010]]){
  const bank=fans.filter(row=>row.station>=a&&row.station<b);
  assert.ok(bank.some(row=>row.form===2)&&bank.some(row=>row.form<2));
  for(const r of bank){
    assert.ok(r.y<ground(r.x,r.z));
    assert.ok(datum.near(r.x,r.z).d>=track.width+5.1+.7*r.size);
  }
}
const highPositions=new Set(fans.map(r=>[r.x,r.y,r.z].join(',')));
assert.ok(lightFans.length<fans.length);
assert.ok(lightFans.every(r=>highPositions.has([r.x,r.y,r.z].join(','))));
const gapTrack = track.sample(3171 + (0.19 - .5) * 105);
const lightGap = [gapTrack.x + Math.cos(gapTrack.yaw) * 22, NaN,
  gapTrack.z - Math.sin(gapTrack.yaw) * 22, 20, .8, false, 1];
const woods = planHarunaWoods(track, ground, datum, [lightGap]);
assert.equal(woods.keep(lightGap), false, 'A designed toe-to-canopy opening must remain unplanted');
const canopyByRange = [];
for (const [from, to] of [[8, 164], [395, 553], [758, 900], [1090, 1225], [1413, 1560], [1754, 1900], [3125, 3440]]) {
  const trees = woods.planted.filter(([x,,z]) => {
    const { s } = track.project(x, z);
    return s > from && s < to;
  });
  canopyByRange.push(trees.length);
  assert.ok(trees.length > 1, `No off-road overstory between stations ${from} and ${to}`);
}
assert.ok(woods.planted.some(([, , , height, , broadleaf]) => height > 24 && !broadleaf), 'Mature sugi tier');
assert.ok(woods.planted.some(([, , , height, , broadleaf]) => height < 17.6 && broadleaf), 'Subordinate deciduous tier');
for (const [x, y, z] of woods.planted) {
  assert.ok(y < ground(x, z) && datum.near(x, z).d > track.width + 8.6, 'Rooted trunks behind the rail envelope');
}
for (const { x, y, z, height, bamboo } of woods.undergrowth) {
  assert.ok(y < ground(x, z) && datum.near(x, z).d > track.width + 4.5, 'Understory root inside the terrain and beyond the apron');
  assert.ok(bamboo ? height >= .44 && height < 1 : height >= 1.4 && height < 4.3);
}

const plantLayer = installHarunaWoods(T, scene, woods.undergrowth);
const lowLayer = installHarunaWoods(T, scene, woods.undergrowth, { low: true });
const walls = installHarunaRetaining(T, scene, { track, groundY: terrain.groundY, datum });
await Promise.all([plantLayer.ready, lowLayer.ready, walls.ready]);
assert.deepEqual(walls.plan.map(w => w.turn), [0, 2, 4, 5], 'Retained switchbacks and east foot of the cut');
assert.deepEqual(roadSamples(), baseline, 'New scenery leaves the terrain and tire datum on the road untouched');
for (const wall of walls.plan) {
  const start = wall.station(wall.start);
  const mid = wall.station((wall.start + wall.finish) / 2);
  const end = wall.station(wall.finish);
  assert.ok(start.crest - start.foot < .10 && end.crest - end.foot < .10, 'Wall returns taper into the slope');
  assert.ok(mid.crest > mid.foot + .40 && mid.crest > mid.back, 'Wall batter rises to the foot of the cut');
  for(let s=wall.start+9;s<wall.finish-9;s+=2){
    const section=wall.station(s);
    assert.ok(Math.abs(section.crest-section.sample.y-(mid.crest-mid.sample.y))<.04,
      'The coping follows the road grade across the whole masonry wall');
  }
}
for (const mesh of walls.root.children) {
  const position = mesh.geometry.getAttribute('position');
  for (let i = 0; i < position.count; i += 4) {
    assert.ok(datum.near(position.getX(i), position.getZ(i)).d > track.width + 3, 'Wall, drains and fittings remain out of the lane');
  }
}

const camera = new T.PerspectiveCamera(52, 16 / 9, .1, 1500), outside = new T.Vector3(7000, 50, 7000);
function geometryAt(layer, s) {
  const { x, y, z, yaw } = track.sample(s);
  camera.position.set(x, y + 2.6, z);
  camera.lookAt(x + Math.sin(yaw) * 20, y + 1, z + Math.cos(yaw) * 20);
  camera.updateMatrixWorld();
  const matrix = new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  const frustum = new T.Frustum().setFromProjectionMatrix(matrix);
  layer.update(camera);
  const visible = layer.root.children.filter(o => o.visible && frustum.intersectsObject(o));
  return { draws: visible.length, triangles: visible.reduce((sum, mesh) => sum + mesh.count * mesh.geometry.index.count / 3, 0) };
}
const highLaunch = geometryAt(plantLayer, 42.89), lowLaunch = geometryAt(lowLayer, 42.89);
const east = geometryAt(plantLayer, 3218.18);
assert.ok(highLaunch.draws >= 6 && highLaunch.draws <= 48 && east.draws >= 4 && east.draws <= 48);
assert.ok(lowLaunch.triangles < highLaunch.triangles * .75, 'Low tier uses simpler sprigs and stems');
plantLayer.update({ position: outside });
walls.update({ position: outside });
assert.ok(plantLayer.root.children.every(o => !o.visible) && walls.root.children.every(o => !o.visible));
console.log('Haruna corridor on surveyed terrain', { canopyByRange, highLaunch, lowLaunch, east });
