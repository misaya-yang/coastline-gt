import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {alderOverlookHeight,alderDivideShoulders,alderValleyShoulder,growAlderOverlook,growAlderDivide} from '../../../assets/terrain/alder-overlook.mjs';
import {alderDivideCrown} from '../../../assets/terrain/alder-ridge.mjs';
import {alderLandingIsClear,alderOnLandingSpur} from '../../../assets/terrain/alder-working-landing.mjs';

const raw=gunzipSync(await readFile(new URL('../../../assets/terrain/grand/alder-divide.bin.gz',import.meta.url)));
const divide=decodeDivide(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));

for(const [x,z] of [[-344,569],[269,651],[-96,565]]){
 assert.equal(alderOverlookHeight(x,z,24),0,'the new grade stays clear of the road and its existing formation');
}
for(const [x,z] of [[-328,-970],[282,-936]]){
 assert.equal(alderDivideShoulders(x,z,100),0);
 assert(alderDivideShoulders(x,z,140)>17,
  'the outer basin field also shapes the real mesh beyond the local road grid');
}
for(const [x,z] of [[-800,-1480],[510,-1210],[1480,-440]]){
 assert(alderDivideShoulders(x,z,150)>8,'distinct raised shoulders continue above the outer forests');
 assert.equal(alderDivideShoulders(x,z,112),0,'new terrain stays off the whole road corridor');
}
assert.equal(alderValleyShoulder(233,290,33),0,'the middle shoulder never reshapes the road cut');
assert(alderValleyShoulder(233,290,114)>35&&alderValleyShoulder(420,246,73)>17,
 'the valley has two rising shoulders with separate drainage paths');
assert.equal(alderValleyShoulder(220,90,114),0,'the low creek outlet remains open');
for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'forest',layout:'grand',quickArt:true});
 track.divideElevation=divide;
 const terrain=createTerrain(T,scene,track,{quickArt:true,low});
 const ground=terrain.renderedGroundY,previous=terrain.groundY.beforeSouthCut;
 const mesh=terrain.group.getObjectByName('Creek valley and wooded ridgelines');
 const vertices=mesh.geometry.attributes.position;
 let last=vertices.getX(0);
 for(let i=1;i<vertices.count;i++){
  const x=vertices.getX(i);
  if(x<=last)break;
  if(last>=1210||x<=-1210)assert(x-last<=(low?80.01:45.01),
   'the drawn grid resolves the outer valley instead of spanning a whole draw with one chord');
  last=x;
 }
 assert(ground(-328,-970)-previous(-328,-970)>17,'the southern till spur alters the survey triangle surface');
 assert(ground(269,651)-previous(269,651)>3,'the verge rises into the old retention stand');
 assert(ground(233,290)-previous(233,290)>35,'the new middle shoulder is present in the drawn terrain');
 const sites={conifers:[],riparian:[],ridge:[]};
 growAlderOverlook(track,sites,ground,low);
 growAlderDivide(track,sites,ground,low);
 const close=Object.values(sites).flat().filter(p=>p.overlook),far=sites.ridge.filter(p=>p.divideForest);
 for(const [from,to] of [[1700,2000],[2000,2340],[2340,2660],[2660,2895]]){
  const members=close.filter(p=>p.s>=from&&p.s<to);
  assert(members.length>28&&members.some(p=>p.height<8)&&members.some(p=>p.height>17),
   'each continuous section retains mixed canopy heights');
 }
 for(const p of close){
  assert(p.y<ground(p.x,p.z)&&Math.abs(p.lateral)>=17.8);
  assert(!alderLandingIsClear(p.x,p.z)&&!alderOnLandingSpur(p.x,p.z,6));
 }
 assert(far.length>(low?350:550)&&far.length<(low?1400:2200),'distant timber stays within the crown budget');
 assert(far.some(p=>p.old&&p.height>25)&&far.some(p=>!p.old&&p.height<13));
 assert(far.every(p=>p.y<ground(p.x,p.z)));
}
for(let kind=0;kind<3;kind++){
 const crown=alderDivideCrown(T,kind),pos=crown.attributes.position;
 assert(!crown.attributes.uv&&crown.index.count>=120&&crown.index.count<=290);
 const bounds=new T.Box3(),vertex=new T.Vector3();
 for(const index of crown.index.array)bounds.expandByPoint(vertex.fromBufferAttribute(pos,index));
 const span=bounds.getSize(vertex);
 assert(span.x>.60&&span.y>1&&span.z>.60,'the drawn triangles preserve the trunk and branch depth');
 crown.dispose();
}
console.log('Alder outlook terrain, three-dimensional far crowns, distributed stand ages, and road clearance PASS.');
