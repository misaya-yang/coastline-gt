import assert from 'node:assert/strict';
import fs from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {buildField} from '../../../src/world/mesa/field.mjs';
import {cutStations} from '../../../src/world/mesa/outcrops.mjs';
import {decodeSurvey} from '../../../assets/terrain/mesa-survey/survey.mjs';
import {decodeOutcrop} from '../../../assets/terrain/mesa-outcrops/loader.mjs';
import {installRanch} from '../../../assets/terrain/fruita-ranch/index.mjs';

function unpack(path){
 const blob=gunzipSync(fs.readFileSync(new URL('../../../assets/terrain/'+path,import.meta.url)));
 return blob.buffer.slice(blob.byteOffset,blob.byteOffset+blob.byteLength);
}

const track=createTrack(T,new T.Scene(),{circuitId:'desert',quickArt:true,artSample:true});
const dem=decodeSurvey(unpack('mesa-survey/fruita-dem.bin.gz'));
const scans=['cliff-01','cliff-02'].map(id=>({id,kind:'cliff',
 geometry:decodeOutcrop(T,unpack('mesa-outcrops/'+id+'-near.geo.gz'))}));
const cuts=cutStations(track,scans),daylight=new T.Vector3(.707,.48,.707).normalize();
let highTriangles;
for(const low of [false,true]){
 const parent=new T.Group(),field=buildField(T,track,dem,daylight,cuts,{low});
 const ranch=await installRanch(T,parent,{track,field,low,wet:low});
 parent.updateMatrixWorld(true);
 assert.equal(ranch.sites.length,1);
 const [site]=ranch.sites;
 assert(site.station>track.length*.90&&site.relief<2&&site.setback>27);
 assert(ranch.rows.length>=10);
 assert(ranch.rows.every(r=>Math.abs(r.y+.07-field.ground(r.x,r.z))<.0001&&r.height>2.9&&r.height<4.5));
 const [sod,barn,store,fenced]=ranch.group.children;
 assert.equal(sod.geometry.attributes.color.itemSize,4);
 const yard=sod.geometry.attributes.position,vertex=new T.Vector3();
 for(let i=0;i<yard.count;i++){
  vertex.fromBufferAttribute(yard,i).applyMatrix4(sod.matrixWorld);
  assert(Math.abs(vertex.y-field.ground(vertex.x,vertex.z)-.064)<.0001);
 }
 let triangles=0,minRoad=Infinity;
 for(const group of [barn,store,fenced]){
  group.traverse(m=>{
   if(!m.isMesh)return;
   assert(m.receiveShadow);
   const p=m.geometry.attributes.position;
   triangles+=(m.geometry.index?.count??p.count)/3;
   for(let i=0;i<p.count;i++){
    vertex.fromBufferAttribute(p,i).applyMatrix4(m.matrixWorld);
    minRoad=Math.min(minRoad,field.near(vertex.x,vertex.z).d);
   }
  });
 }
 assert(minRoad>16,'the gate, orchard and farm buildings all stand outside the road corridor');
 const roof=barn.getObjectByName(barn.name+' / roof');
 assert(roof.castShadow);
 const roofBox=new T.Box3().setFromObject(roof);
 assert(roofBox.max.y-site.sill>5);
 // Measured from the normal chase camera while driving the return at 2251
 // and 2291 m. Test the standing walls against the same DEM as the view.
 const facade=barn.localToWorld(new T.Vector3(3.82,2.0,0));
 for(const eye of [new T.Vector3(-192.33,12.38,-298.16),new T.Vector3(-228.49,12.22,-281.57)]){
  for(let d=1;d<40;d++){
   vertex.copy(eye).lerp(facade,d/40);
   assert(vertex.y-field.ground(vertex.x,vertex.z)>.20,'the return berm leaves the barn visible');
  }
 }
 const ray=new T.Raycaster(barn.localToWorld(new T.Vector3(-.4,1.1,-7.1)),
  new T.Vector3(0,0,1).transformDirection(barn.matrixWorld),0,4);
 assert.equal(ray.intersectObject(barn,true).length,0,'the sliding leaves expose a physical doorway');
 triangles+=sod.geometry.index.count/3;
 if(low)assert(triangles<highTriangles*.64);
 else highTriangles=triangles;
 ranch.update({position:new T.Vector3(site.x+250,site.sill,site.z)});
 assert.equal(ranch.group.visible,false);
 ranch.update({position:new T.Vector3(site.x+40,site.sill,site.z)});
 assert.equal(ranch.group.visible,true);
}
console.log('Fruita farm: route clearance, native DEM contacts, true doorway, canopy rows, shadow casters and distance detail');
