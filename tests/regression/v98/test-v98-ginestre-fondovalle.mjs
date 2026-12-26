import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import * as coastArt from '../../../assets/terrain/ginestre-outcoast.mjs';
import {coastalBeds,bedGinestreScan,blendGinestreCuttings,divideSections} from '../../../assets/terrain/ginestre-cuttings.mjs';
import {coastalSections} from '../../../assets/terrain/scanned-outcrops/catalog.mjs';
import {decodeOutcrop} from '../../../assets/terrain/mesa-outcrops/loader.mjs';
import {decodeGinestreTour} from '../../../assets/terrain/ginestre-tour-mesh.mjs';
import {ginestreValleyRise} from '../../../assets/terrain/ginestre-fondovalle.mjs';
import {coastForms} from '../../../assets/terrain/ginestre-biome-models.mjs';

function read(name){
 return Uint8Array.from(gunzipSync(readFileSync(new URL('../../../assets/terrain/'+name,import.meta.url)))).buffer;
}

assert.equal(ginestreValleyRise(317,176,58,6.2),0,'keep the Vallone farmhouse datum');
assert.equal(ginestreValleyRise(297,141,12,6.2),0,'preserve the graded shoulder');
assert.ok(Math.abs(ginestreValleyRise(241,136,62,6.2))>2,'the valley has physical relief');
for(const kind of ['pine','olive'])for(const packet of coastForms[kind]){
 const h=packet.p.filter((_,i)=>i%3===1);
 assert.ok(Math.min(...h)<-.15&&Math.max(...h)>.68,'shoots arch over and below a fork in both detail tiers');
}

const pose=new T.Matrix4(),p=new T.Vector3(),mat=new T.MeshStandardMaterial();
const track=createTrack(T,null,{circuitId:'ginestre',layout:'grand',quickArt:true});
for(const low of [false,true]){
 const world=createTerrain(T,new T.Scene(),track,{coastArt,low,quickArt:true});
 await world.scansReady;
 const bed=world.renderedGroundY;
 const distance=(x,z)=>Math.abs(track.project(x,z).lateral);
 const spurs=divideSections(bed,distance,{grand:true,low});
 assert.ok(spurs.length>=3,'the eastern ridge, headwater valley and south flank have exposed beds');
 const groundMat=world.group.getObjectByName('Stratified coastal escarpment / green terraces').material;
 for(const [,rock] of spurs)for(const [name,sites] of Object.entries(rock)){
  const source=coastalSections.find(o=>o.id===name);
  const g=decodeOutcrop(T,read('scanned-outcrops/'+source.far));
  const size=Math.max(source.sourceSize[0],source.sourceSize[2]);
  const batch=bedGinestreScan(T,g.scale(size,size,size),sites,mat,bed,{low:true});
  const face=blendGinestreCuttings(T,batch,bed,{groundMat,groundVertexAt:world.groundVertexAt});
  assert.equal(face.material,groundMat,'the cut and mountain share the same projected rock finish');
  const {position,coastalHabitat,color}=face.geometry.attributes;
  assert.equal(position.count,coastalHabitat.count);
  assert.equal(position.count,color.count);
  let min=Infinity,max=-Infinity;
  for(let k=0;k<position.count;k+=5){
   p.fromBufferAttribute(position,k);
   const relief=p.y-bed(p.x,p.z);
   assert.ok(distance(p.x,p.z)>track.width+40,'far mesh stays beyond the field margins');
   min=Math.min(min,relief);max=Math.max(max,relief);
  }
  assert.ok(min<-.3&&max>.6,'the scan projects above ground with a buried seam');
 }
 for(const name of ['Vigne del Frantoio','Vigna delle Sorgenti','Orti del Fosso']){
  const field=world.group.getObjectByName('Ginestre / '+name+' / contour courses');
  const a=field.geometry.attributes.position;
  for(let i=0;i<a.count;i+=9){
   assert.ok(distance(a.getX(i),a.getZ(i))>track.width+1.2,'new retaining course is outside the road');
  }
 }
 const homes=[];
 world.group.traverse(o=>{
  if(!o.isInstancedMesh||o.name!=='Plaster / fieldstone dwellings')return;
  for(let i=0;i<o.count;i++){
   o.getMatrixAt(i,pose);p.setFromMatrixPosition(pose);
   homes.push([p.x,p.z]);
  }
 });
 assert.ok(homes.length>20,'existing houses survive outside the worked valley');
 assert.ok(!homes.some(([x,z])=>x>245&&x<413&&z>76&&z<235),'no duplicate seed cottages in the authored settlement');
 assert.ok(homes.some(([x,z])=>Math.hypot(x-218,z+387)<2),'grading does not move the later Foce farm');

 for(const source of coastalSections){
  const g=decodeOutcrop(T,read('scanned-outcrops/'+(low?source.far:source.near)));
  const size=Math.max(source.sourceSize[0],source.sourceSize[2]);
  g.scale(size,size,size);
  const sites=coastalBeds.flatMap(([,beds])=>beds[source.id]||[]);
  const batch=bedGinestreScan(T,g,sites,mat,bed,{low});
  const vertices=g.attributes.position;
  for(let k=0;k<batch.count;k++){
   batch.getMatrixAt(k,pose);
   let top=-Infinity,base=-Infinity;
   for(let i=0;i<vertices.count;i++){
    p.fromBufferAttribute(vertices,i).applyMatrix4(pose);
    const rise=p.y-bed(p.x,p.z);
    top=Math.max(top,rise);
    if(vertices.getY(i)<=.17)base=Math.max(base,rise);
    if(i%31===0)assert.ok(Math.abs(track.project(p.x,p.z).lateral)>track.width+7);
   }
   assert.ok(top>1&&base<-.14,'the exposed face retains its relief and embeds its whole foot');
  }
 }

 // Test the live cell path without needing the browser's photo loader.
 const tree=new T.BoxGeometry(1,1,1),parts=[{geometry:tree,material:mat}];
 const district=decodeGinestreTour(T,read('ginestre-tour-cala'+(low?'-low':'')+'.bin.gz'),
  undefined,flags=>flags&32?parts:[...parts,...parts],{root:new T.Group(),ground:bed,low});
 district.updateMatrixWorld(true);
 const cells=district.children.filter(o=>o.isLOD&&o.name.startsWith('Fondo di Vallone'));
 assert.ok(cells.length>=3,'independent woodland cells on both sides of the valley');
 for(const cell of cells){
  const [near,far]=cell.levels;
  assert.ok(far.distance>(low?98:157)&&far.hysteresis>0);
  for(const o of near.object.children){
   for(let i=0;i<o.count;i++){
    o.getMatrixAt(i,pose);p.setFromMatrixPosition(pose.premultiply(o.matrixWorld));
    assert.ok(Math.abs(p.y-bed(p.x,p.z)+.13)<.001,'trees meet the visible triangles');
   }
  }
 }
}
console.log('PASS Ginestre reserved farms, canopy relief, grounded scans and live woodland levels');
