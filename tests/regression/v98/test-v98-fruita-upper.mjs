import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {decodeSurvey} from '../../../assets/terrain/mesa-survey/survey.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {buildField} from '../../../src/world/mesa/field.mjs';
import {decodeUpperLedges,placeUpperLedges} from '../../../src/world/mesa/upper-ledges.mjs';

function read(file){
 const b=gunzipSync(readFileSync(new URL('../../../assets/terrain/'+file,import.meta.url)));
 return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}
const track=createTrack(T,new T.Scene(),{circuitId:'desert',quickArt:true});
const survey=decodeSurvey(read('mesa-survey/fruita-dem.bin.gz'));
const field=buildField(T,track,survey,new T.Vector3(.707,.48,.707).normalize(),[]);
const count=[];
const contactViews=[
 {bed:0,eye:[55.4159,36.8290,243.6391],at:[46.786,47.117,176.015]},
 {bed:0,eye:[55.4159,36.8290,243.6391],at:[49.426,46.976,178.256]},
 {bed:1,eye:[44.0218,32.7638,111.5180],at:[84.762,41.159,161.379]},
];
for(const low of [false,true]){
 const data=decodeUpperLedges(read('mesa-upper/upper-ledges'+(low?'-low':'')+'.bin.gz'));
 const group=placeUpperLedges(T,new T.Group(),new T.MeshStandardMaterial(),field,data,{low});
 assert.equal(group.children.length,4);
 let triangles=0,exposed=0,buried=0,tallest=0;
 for(const [i,mesh] of group.children.entries()){
  assert.equal(mesh.castShadow,!low);
  const {position,normal,mesaLight,mesaRange}=mesh.geometry.attributes;
  assert.equal(position.count,mesaLight.count);
  assert.equal(position.count,mesaRange.count);
  assert(normal.array.every(Number.isFinite));
  if(i<2){
   assert.equal(data[i].convexity.length,position.count);
   assert(mesaRange.array.some(v=>v>=128)&&mesaRange.array.some(v=>v<122),
    'The surface carries both exposed rock relief and the survey values at the buried boundary');
  }
  triangles+=mesh.geometry.index.count/3;
  for(let i=0;i<position.count;i++){
   const x=position.getX(i),y=position.getY(i),z=position.getZ(i);
   assert(z>133,'keep all Blender faces within the inner valley');
   const rise=y-field.ground(x,z);
   if(rise>1){
    exposed++;
    tallest=Math.max(tallest,rise);
    assert((field.near(x,z)?.d??122)>17.8,'an exposed vertex must stay beyond the road support');
   }else if(rise<-.45)buried++;
  }
 }
 group.updateMatrixWorld(true);
 for(const {bed,eye,at} of contactViews){
  const origin=new T.Vector3(...eye);
  const direction=new T.Vector3(...at).sub(origin).normalize();
  const [contact]=new T.Raycaster(origin,direction).intersectObject(group.children[bed]);
  assert(contact&&contact.normal.y>0,'the camera sees the supported rock face across the old cavity');
 }
 assert(exposed>350&&buried>90&&tallest>6,'the face emerges physically and seats both ends into the slope');
 assert(triangles<27000);
 count.push(triangles);
}
assert(count[1]<count[0]*.42);
console.log('Fruita upper ledges support and high/low Blender triangle tiers',count);
