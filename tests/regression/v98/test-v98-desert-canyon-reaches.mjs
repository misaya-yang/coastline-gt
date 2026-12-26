import {fragments,surface} from './desert-bed-contact.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../../assets/terrain/desert-survey/index.mjs';
import {decodeRiverTerraces,installCanyonReaches} from '../../../assets/terrain/desert-survey/canyon-reaches.mjs';
import {installGrandFloodplains} from '../../../assets/terrain/desert-survey/grand-floodplains.mjs';

const root=new URL('../../../assets/terrain/desert-survey/',import.meta.url);
const read=name=>gunzipSync(readFileSync(new URL(name,root)));
const near=decodeRiverTerraces(read('river-terraces.bin.gz'));
const distant=decodeRiverTerraces(read('river-terraces-low.bin.gz'));
for(const [i,shape] of near.entries()){
 assert(distant[i].idx.length<shape.idx.length*.46,'low quality keeps the modeled terraces with fewer triangles');
 const corners=[];
 for(let n=0;n<shape.p.length;n+=3)corners.push(shape.p[n+1]);
 assert(Math.min(...corners)<-.3&&Math.max(...corners)>1.3,'source contains a buried perimeter and raised rock beds');
}
const bytes=read('red-canyon-height.bin.gz');
const survey=decodeRedCanyon(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
const excluded=new T.Group();
await installCanyonReaches(T,excluded,{track:{layout:'classic'},rockMaterial:new T.MeshStandardMaterial()});
assert.equal(excluded.children.length,0);
const families=['river-terrace','jointed-wall','gully-mouth','caliche-bench','mine-spoil','playa-rim',
 'faulted-escarpment','colluvial-apron'];
const segments=[[130,800],[950,1350],[1420,1740],[1740,2550],[2600,3600],[3770,4080],
 [4200,4950],[5530,6400],[6800,7330],[7530,7900]];
let highTotal=0;
for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'desert',layout:'grand',quickArt:true});
 const terrain=createTerrain(T,scene,track,{low});
 await terrain.scansReady;
 terrain.groundY.setRedCanyon(survey,surveyedRedCanyonHeight,weatherBeds);
 const ground=terrain.renderedGroundY,datum={near(x,z){
  const p=track.project(x,z);
  return {d:Math.hypot(x-p.x,z-p.z)};
 }};
 const group=terrain.group,rockMaterial=new T.MeshStandardMaterial(),env={track,datum,ground,low,rockMaterial};
 const groundReady=installGrandFloodplains(T,group,env);
 await installCanyonReaches(T,group,{...env,floodplain:groundReady});
 const floodplain=await groundReady;
 const meshes=group.getObjectByName('Painted Rim / bedrock reaches and connected deposits').children;
 const collectors=meshes.filter(mesh=>mesh.userData.formation==='runoff-collector');
 const spans=new Map([[3280,520],[4984,365],[5600,500]]);
 assert.equal(collectors.length,spans.size,'all connected runoff reaches load with the terraces');
 for(const collector of collectors){
  const rim=collector.geometry.boundingBox.getSize(new T.Vector3());
  const distance=spans.get(collector.userData.station);
  assert(distance&&Math.hypot(rim.x,rim.z)>distance,`${collector.name} spans its linked gullies`);
 }
 const fans=meshes.filter(mesh=>mesh.userData.formation==='colluvial-apron');
 assert.equal(fans.length,3);
 for(const fan of fans){
  const rim=fan.geometry.boundingBox.getSize(new T.Vector3());
  const extent=fan.userData.station===5395?350:115;
  assert(fan.userData.lift>2.6&&Math.hypot(rim.x,rim.z)>extent,
   `${fan.name} spreads its own graded toe across the survey, beneath multiple cliff faces`);
 }
 for(const [station,side] of [[4980,1],[4994,-1],[5192,-1],[5421,1],[5434,-1],[5684,1]]){
  const scarp=meshes.find(mesh=>mesh.userData.station===station&&mesh.userData.side===side);
  assert(scarp?.userData.formation==='faulted-escarpment'&&scarp.userData.lift>4,
   `${station} keeps an exposed cliff with substantial relief on the driven side`);
 }
 const valley=meshes.filter(mesh=>mesh.userData.formation==='sandstone-valley');
 assert.equal(valley.length,10,'both valley banks span five connected survey segments');
 const edgeVertices=low?27:51;
 const surfaceVertices=edgeVertices*(low?86:172);
 for(const side of [-1,1]){
  const bank=valley.filter(mesh=>mesh.userData.side===side);
  assert.equal(bank.at(-1).userData.range[1]-bank[0].userData.range[0],1428);
  for(const [i,panel] of bank.entries()){
   assert(panel.userData.lift>5,'the valley bank forms raised, visible rock and its own toe');
   const {position,normal,localOcclusion, chalkBeds}=panel.geometry.attributes;
   assert.equal(chalkBeds.count,position.count);
   assert(localOcclusion.normalized&&localOcclusion.array.some(t=>t>0),'scanned rock and channels carry baked occlusion');
   const [bed,...clasts]=fragments(panel);
   assert.equal(bed.length,surfaceVertices);
   assert(clasts.length>0);
   const support=surface(panel,6*(edgeVertices-1)*(surfaceVertices/edgeVertices-1));
   for(const piece of clasts){
    assert(piece.some(k=>{
     const x=position.getX(k),z=position.getZ(k);
     return position.getY(k)<=Math.max(support(x,z),floodplain(x,z));
    }),'detached fragment must be seated after bending the survey at '+panel.name);
   }
   if(i===2){
    // On the mine approach, inspect the actual walls in the near and
    // middle field, not the optional detached fragments or far skyline.
    let exposed=0;
    for(const k of bed){
     const x=position.getX(k),z=position.getZ(k);
     if(Math.abs(normal.getY(k))<.42&&position.getY(k)>floodplain(x,z)+1.6&&datum.near(x,z).d<45)exposed++;
    }
    assert(exposed>(low?25:140),'both banks expose real steep faces within 45 m on the mine approach');
   }
   if(i===0)continue;
   for(const lane of ['normal','localOcclusion']){
    const prior=bank[i-1].geometry.attributes[lane],now=panel.geometry.attributes[lane];
    const width=prior.itemSize;
    assert.deepEqual(prior.array.slice(width*(surfaceVertices-edgeVertices),width*surfaceVertices),
     now.array.slice(0,width*edgeVertices),'the connected survey must have continuous '+lane);
   }
   const west=bank[i-1].geometry.attributes.position.array;
   const east=panel.geometry.attributes.position.array;
   assert.deepEqual(west.slice(3*(surfaceVertices-edgeVertices),3*surfaceVertices),east.slice(0,edgeVertices*3),
    'adjacent editable sections weld to the same survey section');
  }
 }
 let total=0;
 for(const [start,end] of segments)assert(meshes.some(({userData:{station}})=>station>=start&&station<end),`Geology is missing between ${start} and ${end} metres`);
 for(const family of families)assert(meshes.some(o=>o.userData.formation===family),`Missing visible ${family}`);
 for(const mesh of meshes){
  const {position,normal,arroyos}=mesh.geometry.attributes;
  assert.equal(arroyos.count,position.count);
  let embedded=0,raised=0;
  for(let i=0;i<position.count;i+=4){
   const x=position.getX(i),z=position.getZ(i),h=position.getY(i)-floodplain(x,z);
   assert(Number.isFinite(normal.getY(i)));
   embedded+=h<-.25;
   if(h<.25)continue;
   raised++;
   assert(datum.near(x,z).d>track.width+9.9,`${mesh.name} crosses the engineered verge`);
  }
  assert(embedded>9&&raised>60,`${mesh.name} has visible geometry and is tied into the existing terrain`);
  total+=mesh.geometry.index.count/3;
 }
 if(low)assert(total<highTotal*.45);
 else highTotal=total;
}
console.log('Red Mesa connected terrain modules mount across all ten mileage sectors, in both quality tiers.');
