import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../../assets/terrain/desert-survey/index.mjs';
import {decodeNorthernFans,decodeReturnFans,buildNorthernFans,buildReturnFans} from '../../../assets/terrain/desert-survey/northern-beds.mjs';

const assets=new URL('../../../assets/terrain/desert-survey/',import.meta.url);
const read=name=>gunzipSync(readFileSync(new URL(name,assets)));
const bytes=read('red-canyon-height.bin.gz');
const survey=decodeRedCanyon(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
let highTriangles=0;
for(const low of [false,true]){
 const scene=new T.Scene();
 const track=createTrack(T,scene,{circuitId:'desert',layout:'grand',quickArt:true});
 const terrain=createTerrain(T,scene,track,{low});
 await terrain.scansReady;
 terrain.groundY.setRedCanyon(survey,surveyedRedCanyonHeight,weatherBeds);
 const ground=terrain.renderedGroundY;
 const datum={near(x,z){
  const hit=track.project(x,z);
  return {d:Math.hypot(x-hit.x,z-hit.z)};
 }};
 const tiles=decodeNorthernFans(read('north-beds/fans'+(low?'-low':'')+'.bin.gz'));
 const group=new T.Group();
 const meshes=buildNorthernFans(T,group,{track,datum,ground,material:new T.MeshStandardMaterial()},tiles);
 assert.equal(meshes.length,7);
 const juniperFans=buildNorthernFans(T,new T.Group(),{
  track,datum,ground,material:meshes[0].material,juniper:true,
 },tiles);
 assert.deepEqual(juniperFans.map(mesh=>mesh.userData.range),[[874,1225],[1038,1480]],
  'the baked Juniper cuts replace the old till above their scarp and preserve the approaches');
 assert(meshes.at(-1).userData.range[1]-meshes[0].userData.range[0]>1250);
 for(const side of [-1,1]){
  const chain=meshes.filter(mesh=>mesh.userData.side===side);
  for(let i=1;i<chain.length;i++){
   assert(chain[i-1].userData.range[1]>=chain[i].userData.range[0],'adjacent gravel beds overlap around the bend');
  }
 }
 let triangles=0;
 for(const mesh of meshes){
  const {position,sedimentCover,arroyos}=mesh.geometry.attributes;
  assert.equal(position.count,sedimentCover.count);
  assert(sedimentCover.array.some(v=>v>.60)&&sedimentCover.array.some(v=>v===0),
   'photographed surfaces taper into the existing ground at the buried toe');
  assert(arroyos.array.some((v,i)=>i%2&&v>.47),'stone-rich sediment retains its authored material weight');
  let buried=0,raised=0;
  for(let i=0;i<position.count;i++){
   const x=position.getX(i),z=position.getZ(i),height=position.getY(i)-ground(x,z);
   buried+=height<-.30;
   if(height<.32)continue;
   raised++;
   assert(datum.near(x,z).d>track.width+10,'raised scree leaves the original road envelope clear');
  }
  assert(buried>50&&raised>300,'the terraced mesh remains grounded and exposes volume on either tier');
  triangles+=mesh.geometry.index.count/3;
 }
 if(low)assert(triangles<highTriangles*.43,'low quality retains all bed sections with bounded geometry');
 else highTriangles=triangles;
 const returning=decodeReturnFans(read('return-beds/fans'+(low?'-low':'')+'.bin.gz'));
 const banks=buildReturnFans(T,new T.Group(),{track,datum,ground,material:new T.MeshStandardMaterial()},returning);
 const ray=new T.Raycaster(),down=new T.Vector3(0,-1,0),origin=new T.Vector3();
 function apronHeight(station,offset){
  const road=track.sample(station);
  const x=road.x+offset*Math.cos(road.yaw),z=road.z-offset*Math.sin(road.yaw);
  const soil=ground(x,z);
  ray.set(origin.set(x,soil+32,z),down);
  const panels=banks.filter(mesh=>mesh.userData.side===Math.sign(offset));
  const surface=Math.max(soil,ray.intersectObjects(panels,false)[0]?.point.y??soil);
  return {relief:surface-soil,aboveRoad:surface-road.y};
 }
 assert(apronHeight(7022,26).relief>5.4,'western wash has an exposed coarse gravel lobe');
 assert(apronHeight(7050,-24).relief>3.6,'opposite wash has a distinct near-bank cross section');
 assert(apronHeight(7520,26).relief>2.6,'eastern outwash has a second set of low fans');
 const playa=apronHeight(7485,-28);
 assert(playa.relief>2.6&&playa.aboveRoad<-.8,'the playa toe has relief below the existing road overlook');
 assert.equal(banks.length,10);
 for(const side of [-1,1]){
  const bank=banks.filter(mesh=>mesh.userData.side===side);
  assert(bank.at(-1).userData.range[1]-bank[0].userData.range[0]>1800,'both return banks span Dry Creek and the playa');
  for(let i=1;i<bank.length;i++)assert(bank[i-1].userData.range[1]>=bank[i].userData.range[0]);
 }
 for(const bank of banks){
  assert(bank.userData.lift>3,`${bank.name} has a physical erosion section`);
  const p=bank.geometry.attributes.position;
  const begin=bank.userData.range[0],protectedSetback=begin===6819?7.4:10;
  for(let i=0;i<p.count;i+=4){
   const x=p.getX(i),z=p.getZ(i);
   if(p.getY(i)>ground(x,z)+.25)assert(datum.near(x,z).d>track.width+protectedSetback,'return preserves the road envelope');
  }
 }
}
console.log('Red Mesa gravel and return strata retain continuous banks and protected shoulders in both tiers.');
