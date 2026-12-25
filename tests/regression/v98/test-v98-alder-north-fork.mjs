import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {alderNorthForkHeight,growAlderNorthFork,northForkAt,plantAlderNorthForkFloor} from '../../../assets/terrain/alder-north-fork.mjs';
import {alderLandingFrame} from '../../../assets/terrain/alder-working-landing.mjs';
import {mountAlderFloodplain} from '../../../assets/terrain/alder-reaches.mjs';
import {decodeVineMaple} from '../../../assets/terrain/woodland-v98/vine-maple.mjs';

const asset=name=>readFile(new URL('../../../assets/terrain/'+name,import.meta.url));
const raw=gunzipSync(await asset('grand/alder-divide.bin.gz'));
const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'forest',layout:'grand',quickArt:true});
track.divideElevation=decodeDivide(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength));
const terrain=createTerrain(T,scene,track,{quickArt:true});
const ground=terrain.renderedGroundY,original=terrain.groundY.beforeSouthCut;

for(let s=1930;s<=3290;s+=13){
 const p=track.sample(s),c=Math.cos(p.yaw),n=Math.sin(p.yaw);
 for(const d of [-track.width-3.4,0,track.width+3.4]){
  const x=p.x+c*d,z=p.z-n*d;
  assert.equal(ground(x,z),original(x,z),'grade and guardrail foundations remain on their original road surface');
 }
}
const landing=alderLandingFrame();
for(const [u,v] of [[0,0],[12,37],[-15,-35]]){
 const [x,z]=landing.world(u,v);
 assert.equal(alderNorthForkHeight(x,z,75),0,'the working timber landing remains level with its existing facilities');
}
assert(northForkAt(131,552).water>.80&&ground(131,552)<original(131,552)-5.0);
assert(northForkAt(203,757).shelf>.60&&alderNorthForkHeight(203,757,65)>3.0);

for(const low of [false,true]){
 const quality=low?'low':'high';
 const source=gunzipSync(await asset('woodland-v98/vine-maple-'+quality+'.bin.gz'));
 const [body,crown]=decodeVineMaple(T,source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength));
 assert(body.index.count>640&&crown.index.count>800&&crown.index.count<(low?3400:13000));
 assert(Array.from(body.attributes.position.array).some((_,i,a)=>i%3===0&&a[i+1]>.30&&Math.hypot(a[i],a[i+2])>.42),
  'the crown is carried by a broad forked stem structure');
 body.dispose();crown.dispose();

 const sites={conifers:[],riparian:[],ridge:[]};growAlderNorthFork(track,sites,ground,low);
 for(const [a,b] of [[1930,2310],[2310,2710],[2710,3290]]){
  const members=Object.values(sites).flat().filter(p=>p.s>=a&&p.s<b);
  assert(members.length>24&&members.some(p=>p.height<9)&&members.some(p=>p.height>20));
  assert(members.every(p=>p.y<ground(p.x,p.z)&&Math.abs(p.lateral)>=19));
 }
 assert(sites.riparian.filter(p=>p.vineMaple).length>10,'the wet fringe contains a distinct low broadleaf crown type');
 assert(sites.conifers.some(p=>p.northForkForm===0)&&sites.conifers.some(p=>p.northForkForm===6));
 const floor={grass:[],fern:[],stone:[]};
 plantAlderNorthForkFloor(track,ground,floor,low);
 assert(floor.fern.length>23&&floor.fern.every(p=>p.y<ground(p.x,p.z)&&p.d>track.width+6.9));

 const parent=new T.Group(),water=mountAlderFloodplain(T,parent,track,ground,low);
 const riffles=parent.getObjectByName('Alder North Fork / glacial gravel riffles');
 assert(riffles?.geometry.index.count>120);
 for(const i of riffles.geometry.index.array){
  const p=riffles.geometry.attributes.position;
  assert(Math.abs(track.project(p.getX(i),p.getZ(i)).lateral)>track.width+13.0);
 }
 water.dispose();
}

console.log('Alder North Fork grades, retained timber, vine maple LODs and tributary pass.');
