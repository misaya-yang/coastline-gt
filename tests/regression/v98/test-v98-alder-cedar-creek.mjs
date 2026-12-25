import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {alderCedarCreekCourse,alderCedarCreekGrade,growAlderCedarCreek,plantAlderCedarCreek} from '../../../assets/terrain/alder-cedar-creek.mjs';
import {mountAlderFloodplain} from '../../../assets/terrain/alder-reaches.mjs';
import {decodeVineMaple} from '../../../assets/terrain/woodland-v98/vine-maple.mjs';

async function asset(path){
 const raw=gunzipSync(await readFile(new URL('../../../assets/terrain/'+path,import.meta.url)));
 return raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength);
}
const survey=decodeDivide(await asset('grand/alder-divide.bin.gz'));
assert.equal(alderCedarCreekGrade(140,255,23),0);
assert.equal(alderCedarCreekGrade(675,155,120),0,'the steel bridge opening retains the earlier terrain frame');

for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'forest',layout:'grand',quickArt:true});
 track.divideElevation=survey;
 const {renderedGroundY:ground}=createTerrain(T,scene,track,{quickArt:true,low});
 for(const [x,z,water] of alderCedarCreekCourse.slice(1,-2)){
  assert(ground(x,z)<water-.26,'the water surface follows a bed below the original slope');
 }
 const trees={conifers:[],ridge:[],riparian:[]};
 growAlderCedarCreek(track,trees,ground,low);
 assert(trees.conifers.some(t=>t.interiorHemlock!==undefined&&t.height>26)&&trees.conifers.some(t=>t.young&&t.height<11));
 assert(trees.riparian.some(t=>t.cedarCreek&&t.vineMaple));
 assert(Object.values(trees).flat().every(t=>t.y<ground(t.x,t.z)));
 const floor={fern:[],grass:[],stone:[]},shrubs=[];
 plantAlderCedarCreek(track,ground,floor,shrubs,low);
 assert(floor.fern.length>160&&shrubs.length>34);
 assert(floor.fern.every(p=>p.y<ground(p.x,p.z)&&p.d>track.width+6));
 const parent=new T.Group(),floodplain=mountAlderFloodplain(T,parent,track,ground,low);
 const riffle=parent.getObjectByName('Alder Cedar Creek / glacial gravel riffles');
 assert(riffle.geometry.index.count/3>(low?400:1120));
 for(const i of riffle.geometry.index.array){
  const p=riffle.geometry.attributes.position;
  assert(Math.abs(track.project(p.getX(i),p.getZ(i)).lateral)>track.width+13);
 }
 floodplain.dispose();
 const [wood,leaves]=decodeVineMaple(T,await asset('woodland-v98/cedar-creek-maple-'+(low?'low':'high')+'.bin.gz'));
 assert(wood.index.count/3>(low?1000:2800));
 assert(leaves.index.count/3>(low?1800:10500)&&leaves.index.count/3<(low?2380:12020));
 wood.dispose();leaves.dispose();
}
console.log('Alder Cedar Creek terrain, water clearance, multigeneration stands and maple tiers PASS.');
