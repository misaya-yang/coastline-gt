import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeRedCanyon,surveyedRedCanyonHeight,weatherBeds} from '../../../assets/terrain/desert-survey/index.mjs';
import {installGrandRedMesaCuts} from '../../../assets/terrain/desert-survey/grand-cuts.mjs';
import {installGrandShoulders,visitGrandShoulderPlants} from '../../../assets/terrain/desert-survey/grand-shoulders.mjs';
import {decodeOutcrop} from '../../../assets/terrain/mesa-outcrops/loader.mjs';

const assets=new URL('../../../assets/terrain/',import.meta.url);
function unpack(path){
 const bytes=gunzipSync(readFileSync(new URL(path,assets)));
 return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
const profile=decodeRedCanyon(unpack('desert-survey/red-canyon-height.bin.gz'));
const resources=['cliff-02','cliff-01'].map(id=>({
 geometry:decodeOutcrop(T,unpack('mesa-outcrops/'+id+'-far.geo.gz'))
}));
const material=new T.MeshStandardMaterial();

function verifyGrounding(mesh,ground,datum,width){
 const geom=mesh.geometry,pos=geom.attributes.position;
 let bottom=Infinity,top=-Infinity;
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),z=pos.getZ(i),h=pos.getY(i)-ground(x,z);
  assert(datum.near(x,z).d>width+7.8,mesh.name+' obstructs a playable shoulder');
  bottom=Math.min(bottom,h);top=Math.max(top,h);
 }
 assert(bottom<-.20&&top>.38,mesh.name+' must intersect the drawn terrain');
 if(!mesh.userData.station)return;
 const borders=new Set(),index=geom.index.array;
 for(let i=0;i<index.length;i+=3){
  for(let j=0;j<3;j++){
   const a=index[i+j],b=index[i+(j+1)%3];
   if(!borders.delete(b*pos.count+a))borders.add(a*pos.count+b);
  }
 }
 assert(borders.size>0,'The apron has a perimeter under the survey mesh');
 for(const edge of borders){
  const v=Math.floor(edge/pos.count),x=pos.getX(v),z=pos.getZ(v);
  assert(pos.getY(v)<ground(x,z)-.54,mesh.name+' exposes an open artificial skirt');
 }
}

const classic=new T.Group();
installGrandRedMesaCuts(T,classic,{track:{layout:'classic'},rockMaterial:material});
installGrandShoulders(T,classic,{track:{layout:'classic'},rockMaterial:material});
assert.equal(classic.children.length,0,'Extended outcrops belong to the long road');
let highTriangles,highShoulderTriangles,highShoulderPlants;
for(const low of [false,true]){
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'desert',layout:'grand',quickArt:true});
 const terrain=createTerrain(T,scene,track,{low});
 await terrain.scansReady;
 terrain.groundY.setRedCanyon(profile,surveyedRedCanyonHeight,weatherBeds);
 const ground=terrain.renderedGroundY,datum={near(x,z){
  const p=track.project(x,z);
  return {d:Math.hypot(x-p.x,z-p.z)};
 }};
 const group=new T.Group();
 installGrandRedMesaCuts(T,group,{
  track,datum,ground,low,rockMaterial:material,resources,materials:[material,material]
 });
 const names=new Set(group.children.map(o=>o.name));
 for(const formation of [
  'Claron gate','East varnish cut','Chalk apron','South rim front','Dry creek bench',
  'Middle Flat divided caprock','Salt Pan north remnant'
 ])assert(names.has('Painted Rim / '+formation),formation+' resolves on the actual long alignment');
 for(const {name,point,direction,thisCrest} of [
  {name:'Middle Flat divided caprock',point:[270,96,950],direction:1,thisCrest:106},
  {name:'Salt Pan north remnant',point:[-310,20,-630],direction:-1,thisCrest:35}
 ]){
  const cut=group.getObjectByName('Painted Rim / '+name);
  const {geometry:shape}=cut;
  assert(shape.boundingBox.max.y<thisCrest,`${name} should retain the surrounding skyline`);
  const ray=new T.Raycaster(new T.Vector3(...point),new T.Vector3(0,0,direction));
  const hit=ray.intersectObject(cut,false)[0];
  assert(hit&&hit.point.y-ground(hit.point.x,hit.point.z)>1,`${name} presents a solid fault face`);
  const {position,normal}=shape.attributes;
  let vertical=0,toes=0;
  for(let i=0;i<position.count;i++){
   const h=position.getY(i)-ground(position.getX(i),position.getZ(i));
   if(h>2&&Math.abs(normal.getY(i))<.3)vertical++;
   if(h>.30&&h<2.6)toes++;
  }
  assert(vertical>30&&toes>20,`${name} extends from resistant outcrops into a graded apron`);
 }
 assert(group.children.some(o=>o.name.startsWith('Painted Rim / fallen bed ')));
 assert(names.has('Painted Rim / detached rockfall 5413')||names.has('Painted Rim / detached rockfall 5442'),
  'The surveyed inside bend retains a grounded CC0 fragment at the foot of the new fault face');
 let triangles=0;
 for(const mesh of group.children){
  verifyGrounding(mesh,ground,datum,track.width);
  triangles+=mesh.geometry.index.count/3;
 }
 if(low)assert(triangles<highTriangles*.6,'The low tier should preserve the major beds at lower geometric cost');
 else highTriangles=triangles;
 const shoulder=new T.Group();
 installGrandShoulders(T,shoulder,{
  track,datum,ground,low,rockMaterial:material,resources,materials:[material,material]
 });
 shoulder.updateMatrixWorld(true);
 let shoulderTriangles=0;
 for(const mesh of shoulder.children){
  const count=mesh.geometry.index.count/3;
  shoulderTriangles+=count*(mesh.isInstancedMesh?mesh.count:1);
  if(mesh.isInstancedMesh)continue;
  const pos=mesh.geometry.attributes.position,point=new T.Vector3();
  let buried=false,exposed=false;
  for(let i=0;i<pos.count;i++){
   point.fromBufferAttribute(pos,i).applyMatrix4(mesh.matrixWorld);
   const relative=point.y-ground(point.x,point.z);
   if(relative<-.075)buried=true;
   if(relative>.18){
    exposed=true;
    assert(datum.near(point.x,point.z).d>track.width+3.5,`${mesh.name} crosses the guarded verge`);
   }
  }
  assert(buried&&exposed,`${mesh.name} should extend through its supporting ground`);
 }
 const layerNames=shoulder.children.map(o=>o.name);
 assert(layerNames.includes('Painted Rim / Chalk-cut talus'));
 assert(layerNames.includes('Painted Rim / Dry Creek outer terrace'));
 let planted=0;
 const plantedBeds=shoulder.children.filter(mesh=>mesh.geometry.hasAttribute('arroyos'));
 const cast=new T.Raycaster(),down=new T.Vector3(0,-1,0);
 visitGrandShoulderPlants(track,ground,datum,low,(x,z,_species,_loose,_outer,foot)=>{
  assert(datum.near(x,z).d>track.width+4.4);
  const natural=ground(x,z);
  cast.set(new T.Vector3(x,natural+12,z),down);
  const top=Math.max(natural,cast.intersectObjects(plantedBeds,false)[0]?.point.y??natural);
  assert(Math.abs(foot-top)<.37,`Canopy root must bed into the triangulated fan, got ${(foot-top).toFixed(3)} m`);
  planted++;
 });
 assert(planted>12,'The two reaches both retain isolated roots on deposited sediment');
 if(low){
  assert(shoulderTriangles<highShoulderTriangles*.60);
  assert(planted<highShoulderPlants);
 }else{
  highShoulderTriangles=shoulderTriangles;
  highShoulderPlants=planted;
 }
}
console.log('Painted Rim extends the surveyed relief, with buried skirts and clear shoulders on both tiers.');
