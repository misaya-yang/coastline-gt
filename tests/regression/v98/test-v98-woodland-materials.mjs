import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';
import {decodeSurvey95} from '../../../assets/terrain/survey-relief.mjs';
import {alderLandscapeSites} from '../../../assets/terrain/alder-landscape.mjs';
import {alderStumpSites} from '../../../assets/terrain/alder-cutover.mjs';
import {alderYardSites} from '../../../assets/terrain/alder-yard.mjs';
import {harunaRockSites} from '../../../assets/terrain/haruna-floor.mjs';
import {installHarunaTeahouse} from '../../../assets/terrain/haruna-teahouse.mjs';
import {akinaBeam} from '../../../src/render/akina-headlamps.mjs';

function course(id){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:id,quickArt:true});
 const terrain=createTerrain(T,scene,track);
 const datum={near:(x,z)=>({d:Math.abs(track.project(x,z).lateral)})};
 return {scene,track,terrain,datum,ground:terrain.renderedGroundY};
}
function data(path){
 const buf=readFileSync(new URL('../../../assets/terrain/'+path,import.meta.url));
 return buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.byteLength);
}

const forest=course('forest'),local={...forest,groundY:forest.terrain.groundY,landmarks:forest.terrain.landmarks};
const p=alderLandscapeSites(local);
const coarse=alderLandscapeSites({...local,low:true});
assert(p.ridge.length < coarse.ridge.length*.70,'High quality concentrates the upland inventory into stands');
const regen=p.ridge.filter(row=>row.stand===1),mature=p.ridge.filter(row=>row.stand===2&&row.kind===2);
assert(regen.length>40&&mature.length>110);
assert(Math.max(...regen.map(row=>row.height))<Math.max(...mature.map(row=>row.height))*.69,
 'Regeneration stays below the mature canopy');
const sample=mature.filter((_,i)=>i%7===0);
const touches=sample.filter(a=>mature.some(b=>b!==a&&
 Math.hypot(a.x-b.x,a.z-b.z)<.29*(a.width+b.width)));
assert(touches.length>sample.length*.55,'The retained trees have enough canopy overlap to read as forest');
assert(p.ridge.some(row=>row.distance>510),'Distant groves reach the wooded skyline');
assert(new Set(p.ridge.map(row=>row.kind)).size===3);
for(const site of p.ridge){
 assert(site.distance>108&&site.distance<725);
 assert(site.y<forest.ground(site.x,site.z)&&site.height>9);
}
const stumps=alderStumpSites(forest.track,forest.ground,forest.datum,local.landmarks,p.conifers);
assert(stumps.length>13);
for(const stump of stumps){
 assert(forest.datum.near(stump.x,stump.z).d>forest.track.width+4.5);
 assert(stump.y-forest.ground(stump.x,stump.z)<.1);
}
const harvesting=alderYardSites(forest.track,forest.ground,forest.datum);
assert.deepEqual(harvesting.map(v=>v.part),['dust','bandsaw','deck']);
const stumpGeo=decodeCoastalGeometry(T,data('woodland-v98/stump.geo'));
assert(stumpGeo.index.count/3>3600&&stumpGeo.index.count/3<4650);
assert(stumpGeo.boundingBox.min.y<-.1&&stumpGeo.boundingBox.max.y>.28);

const haruna=course('akina'),raw=gunzipSync(Buffer.from(data('regions/akina-survey95.bin.gz')));
haruna.terrain.groundY.setSurvey(decodeSurvey95(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength)));
const {track,datum,ground}=haruna;
const p2=track.sample(track.length*.018);
const site={x:p2.x+20*Math.cos(p2.yaw),z:p2.z-20*Math.sin(p2.yaw),yaw:p2.yaw};
site.y=ground(site.x,site.z);
const house=installHarunaTeahouse(T,haruna.scene,site,ground,{low:true});
assert(Math.abs(site.y+house.group.userData.sobaDeck-p2.y)<.8,'The entrance steps connect to a terrace at the road elevation');
assert.equal(house.group.userData.harunaPracticals.length,5);
let distance=Infinity;
house.group.updateMatrixWorld(true);
const model=new T.Matrix4(),point=new T.Vector3();
for(const batch of house.group.children){
 for(let i=0;i<batch.count;i++){
  batch.getMatrixAt(i,model);
  point.setFromMatrixPosition(model).applyMatrix4(batch.matrixWorld);
  distance=Math.min(distance,datum.near(point.x,point.z).d);
 }
}
assert(distance>track.width+5,'The new entrance and footings are clear of the original road');
const rocks=harunaRockSites(track,ground,datum);
assert(rocks.some(it=>it.s<180)&&rocks.some(it=>it.s>3350)&&rocks.some(it=>it.s>990&&it.s<1920));
assert(rocks.every(({x,z,w})=>datum.near(x,z).d>track.width+4.6+w*1.9));

// Photometric distribution and distance attenuation put visible illumination
// in the forward path while retaining a precise low cutoff.
function illuminance(distance,angle=0){
 return akinaBeam(angle,.030-.69/distance)*444/distance**1.13*(1-(distance/84)**4)**2;
}
assert(illuminance(32)>illuminance(8)*2.20);
assert(illuminance(48)>3.45);
assert(akinaBeam(.04,.035)<.01&&akinaBeam(-.24,.033)>.19);
for(let y=.013;y<.031;y+=.001){
 assert(akinaBeam(0,y)-akinaBeam(0,y+.004)<.41,'the dipped beam feathers across vertical surfaces before the cutoff');
}
for(const metres of [32,40,48,56]){
 const width=2.75/metres, centre=illuminance(metres);
 for(const angle of [-width,width]){
  const lateral=illuminance(metres,angle);
  assert(lateral>centre*.73&&lateral<centre*1.29,'both lanes retain useful light away from the optical axis');
 }
}
assert(illuminance(56)>2.35&&illuminance(70)>.50,'the useful light extends through the middle distance');
assert(illuminance(78)<illuminance(56)*.10,'the end of the beam fades without a hard isolated patch');
await house.ready;
console.log('Woodland grove, cutover scan, mill fixtures, Haruna terrace and dipped beam',p.ridge.length,stumps.length,rocks.length);
