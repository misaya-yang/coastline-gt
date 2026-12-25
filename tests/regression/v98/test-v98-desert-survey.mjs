import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../../assets/terrain/desert-survey/index.mjs';
import {sculptAprons} from '../../../assets/terrain/desert-survey/aprons.mjs';
import {washGroves} from '../../../assets/terrain/desert-survey/groves.mjs';
import {redMesaVergeSites,clastTrains} from '../../../assets/terrain/desert-survey/verge.mjs';
import {installSandstoneFins} from '../../../assets/terrain/desert-survey/fins.mjs';
import {bakeRidgeVisibility} from '../../../src/render/ridge-visibility.mjs';
import {mesaRunoff} from '../../../src/world/mesa/drainage.mjs';

const root=new URL('../../../assets/terrain/desert-survey/',import.meta.url);
const manifest=JSON.parse(readFileSync(new URL('SOURCES.json',root),'utf8'));
for(const [path,sha256] of Object.entries(manifest.derivatives)){
 const data=readFileSync(new URL(path,root));
 assert.equal(createHash('sha256').update(data).digest('hex'),sha256);
}
const packed=gunzipSync(readFileSync(new URL('red-canyon-height.bin.gz',root)));
const buffer=packed.buffer.slice(packed.byteOffset,packed.byteOffset+packed.byteLength);
const sample=decodeRedCanyon(buffer);
assert.equal(sample(-1321,100).weight,0);
assert.throws(()=>decodeRedCanyon(buffer.slice(0,80)),/Invalid/);
assert.equal(sample(-384,94).weight,1);
assert(Math.abs(sample(-384,94).y-sample(-385,95).y)<3);
assert(sample(-383,94).grade>.15);

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'desert',quickArt:true});
const terrain=createTerrain(T,scene,track);
await terrain.scansReady;
const lane=[];
for(let s=0;s<track.length;s+=14){
 const {x,z,yaw}=track.sample(s);
 for(const d of [-11,-7.1,-2,0,2,7.1,11]){
  const a=x+Math.cos(yaw)*d,b=z-Math.sin(yaw)*d;
  lane.push([a,b,terrain.groundY(a,b)]);
 }
}
const probe=[];
for(let j=-380;j<610;j+=15)for(let i=-520;i<530;i+=15)probe.push([i,j,terrain.groundY(i,j)]);
terrain.groundY.setRedCanyon(sample,surveyedRedCanyonHeight,weatherBeds);
const survey=terrain.group.userData.topographicalSurvey;
assert(survey.grid>320,'Desktop survey must subdivide the broad temporary 12 m triangles');
const tiles=terrain.group.children.filter(o=>o.geometry?.attributes.arroyos);
assert(tiles.length>10);
const {arroyos,position}=tiles[0].geometry.attributes;
assert.equal(arroyos.count,position.count);
assert.equal(arroyos.normalized,true);
assert(tiles.every(o=>o.geometry.attributes.arroyos===arroyos));
assert(arroyos.array.some((v,i)=>i%2===0&&v>128),'Missing channels');
assert(arroyos.array.some((v,i)=>i%2===1&&v>128),'Missing alluvial fans');
const axis=Array.from({length:25},(_,i)=>(i-12)*4);
const bed=Float32Array.from({length:625},(_,i)=>.5*Math.abs(axis[i%25])+axis[Math.floor(i/25)]*.35);
const clearance=bed.map((_,i)=>Math.abs(axis[Math.floor(i/25)])*2),original=bed.slice();
weatherBeds(axis,bed,clearance);
for(const [i,h] of bed.entries())if(clearance[i]<=24)assert.equal(h,original[i]);
assert(bed.some((h,i)=>h<original[i]-.1));
const apronAxis=Array.from({length:201},(_,i)=>-400+i*4);
const apronSize=apronAxis.length;
const apronCut=new Float32Array(apronSize**2),apronDrain=new Uint8Array(apronSize**2*2);
const apronSetback=new Float32Array(apronSize**2).fill(80);
const cell=(x,z)=>(x+400)/4+apronSize*(z+400)/4;
apronSetback[cell(-344,152)]=22;
sculptAprons(apronAxis,apronSetback,apronCut,apronDrain);
assert(apronCut[cell(-348,152)]>4.5,'Western caprock chute cuts below the talus');
assert(apronCut[cell(-336,96)]<-.5&&apronDrain[2*cell(-336,96)+1]>120,'Western foot deposits a distinct fan');
assert(apronCut[cell(288,-196)]>4.5&&apronCut[cell(320,-96)]<-.5,'Eastern return contains both deep rills and raised runout');
assert(apronCut[cell(-256,140)]>1&&apronCut[cell(-256,140)]<2.2,'Inside flats keep a shallow profile');
assert.equal(apronCut[cell(-344,152)],0,'Authored incision stops at the engineered shoulder');
assert.equal(apronDrain[2*cell(-344,152)],0,'Rockfall pigment stays off the same protected cell');
for(const [x,z,old] of lane)assert.equal(terrain.groundY(x,z),old,'Survey movement under the vehicle or shoulder');
assert(probe.filter(([x,z,old])=>Math.abs(terrain.groundY(x,z)-old)>4).length>280,
 'Measured profile must change substantial terrain beyond the surveyed shoulder');
const datum={near(x,z){const q=track.project(x,z);return {d:Math.hypot(x-q.x,z-q.z),y:track.sample(q.s).y}}};
let highCount,highClasts;
for(const low of [false,true]){
 const folds=new T.Group(),ground=terrain.renderedGroundY;
 installSandstoneFins(T,folds,tiles[0].material,{ground,datum,track,low});
 assert(bakeRidgeVisibility(T,{children:[terrain.sun,...tiles,...folds.children]},tiles[0].material),
  'outcrops sharing the survey material cannot disable distant terrain shading');
 assert(folds.children.length>=3,'separate exposed headlands, inner slope and return bend');
 let count=0;
 for(const mesh of folds.children){
  assert.equal(mesh.material,tiles[0].material,'the rising wall must use the local sediment projection');
  const g=mesh.geometry,p=g.attributes.position;
  count+=g.index.count;
  assert.equal(g.attributes.arroyos.count,p.count);
  assert.equal(g.attributes.ridgeLight.count,p.count);
  assert.equal(g.attributes.landformCurvature.count,p.count);
  const boundary=new Set();
  for(let i=0;i<g.index.count;i++){
   const a=g.index.getX(i),b=g.index.getX(i%3===2?i-2:i+1);
   if(!boundary.delete(b*p.count+a))boundary.add(a*p.count+b);
  }
  assert(boundary.size>0,'the foot terminates below the soil');
  for(const key of boundary){
   const i=Math.floor(key/p.count),x=p.getX(i),z=p.getZ(i);
   assert(p.getY(i)<ground(x,z)-2,'a fin exposes its open underside');
  }
  for(let i=0;i<p.count;i+=9)assert(datum.near(p.getX(i),p.getZ(i)).d>track.width+5);
 }
 const fragments=clastTrains(ground,datum,track,low);
 for(const f of fragments){
  assert.equal(f.y,ground(f.x,f.z));
  assert(datum.near(f.x,f.z).d>track.width+6+f.width);
 }
 assert(fragments.length>0);
 if(!low){highCount=count;highClasts=fragments.length;}
 else assert(count<highCount*.43&&fragments.length<highClasts*.7,'compact terrain keeps the skyline at reduced cost');
}
const plants=washGroves({ground:terrain.groundY,profile:sample,datum});
assert(plants.some(p=>p.h>4)&&plants.some(p=>p.h<1.6));
assert(plants.some(p=>datum.near(p.x,p.z).d>200));
for(const p of plants){
 assert(datum.near(p.x,p.z).d>=33);
 const depth=terrain.groundY(p.x,p.z)-p.y;
 assert(depth>0&&depth<.07+p.h*.075);
}
const authored=redMesaVergeSites({track,datum,ground:terrain.groundY});
const rows=redMesaVergeSites({track,datum,ground:terrain.groundY,profile:sample});
assert(rows.length>authored.length+80,'Imagery canopy coverage must produce visible additional shrub patches');
assert(rows.some(r=>r.species==='scrub')&&rows.some(r=>r.species==='grass'));
for(const r of rows){
 assert(datum.near(r.x,r.z).d>track.width+5.39);
 assert(r.y<=terrain.groundY(r.x,r.z));
}

const w=21,h=11;
const channel=Float32Array.from({length:w*h},(_,i)=>2*(h-1-Math.floor(i/w))+.43*Math.abs(i%w-10));
const runoff=mesaRunoff(w,h,4,channel);
assert(runoff.area[10+(h-1)*w]>runoff.area[0+(h-1)*w]*5,'Downhill fall lines should converge in the thalweg');
assert(runoff.grade.every(Number.isFinite));
console.log('Red Canyon geodata, stable rendered shoulders, surveyed new relief, grounded photographed plants and runoff profile.');
