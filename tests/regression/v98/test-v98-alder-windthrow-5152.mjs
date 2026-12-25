import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import { createTrack } from '../../../src/world/track.mjs';
import { createTerrain } from '../../../src/world/terrain.mjs';
import { decodeDivide } from '../../../assets/terrain/grand/divide.mjs';
import { alderLandscapeSites } from '../../../assets/terrain/alder-landscape.mjs';
import { planSouthWindthrow, mountSouthWindthrow } from '../../../assets/terrain/alder-south-windthrow.mjs';

const source = await readFile(new URL('../../../assets/terrain/grand/alder-divide.bin.gz', import.meta.url));
const bytes = gunzipSync(source);
const scene = new T.Scene();
const track = createTrack(T, scene, { circuitId: 'forest', layout: 'grand', quickArt: true });
track.divideElevation = decodeDivide(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
const terrain = createTerrain(T, scene, track, { quickArt: true });
const previous = terrain.groundY.beforeSouthCut;
const ground = terrain.renderedGroundY;
const datum = { near(x,z) {
  const station = track.project(x,z);
  return { s: station.s, d: Math.abs(station.lateral) };
} };
const oldStands = alderLandscapeSites({ track, groundY: previous, datum });
const stems = [...oldStands.conifers, ...oldStands.riparian, ...oldStands.ridge];
const tier = [];
for (const low of [false,true]) {
  const floor = { fern: [], grass: [], stone: [] };
  const plan = planSouthWindthrow(track,ground,datum,stems,floor,low);
  const counts = Object.fromEntries(Object.entries({...plan,...floor}).map(([key,rows])=>[key,rows.length]));
  tier.push({low,...counts});
  assert.ok(counts.uproots>=3&&counts.boles>=3&&counts.conifers>=9,'Both tiers keep woody structure and young trees');
  assert.ok(counts.fern>=30&&counts.stone>=7&&counts.shrubs>=4,'Differentiated colonies and debris remain on the slope');
  assert.ok(plan.conifers.some(site=>site.height<6)&&plan.conifers.some(site=>site.height>9));
  assert.equal(new Set(plan.boles.map(site=>site.type)).size,2);
  for (const row of [...plan.uproots,...plan.boles,...plan.shrubs,...plan.conifers,...floor.fern,...floor.grass,...floor.stone]) {
    const projected=track.project(row.x,row.z);
    assert.ok(projected.s>=5120&&projected.s<=5280&&projected.lateral < -14);
    assert.ok(Number.isFinite(row.y));
  }
  for (const [x,z] of plan.footprints) assert.ok(track.project(x,z).lateral < -14);
  if(low)continue;
  const group=new T.Group();
  const mounted=mountSouthWindthrow(T,group,plan.uproots,ground,low);
  await mounted.ready;
  assert.equal(group.children.length,plan.uproots.length+1);
  assert.ok(group.children.every(row=>row.geometry.index.count>500));
  mounted.dispose();
  assert.equal(group.children.length,0);
}
const classicalPlan=planSouthWindthrow({...track,layout:'classic'},ground,datum,[],{fern:[],grass:[],stone:[]});
assert.ok(Object.values(classicalPlan).every(rows=>!rows.length));
for (let s=5120;s<=5280;s+=7) {
  const p=track.sample(s);
  for (const offset of [-13,-8,0,8,13]) {
    const x=p.x+offset*Math.cos(p.yaw),z=p.z-offset*Math.sin(p.yaw);
    assert.ok(Math.abs(ground(x,z)-previous(x,z))<.00003,'No change over 0.03 mm under the road, verge or steel rail');
  }
}
console.log('Alder 5152 windthrow, debris and regrowth stay in the right-side landscaped section',tier);
