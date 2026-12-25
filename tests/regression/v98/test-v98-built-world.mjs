import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {decodeArchitecture,installArchitecturalLandmarks} from '../../../assets/terrain/architecture95.mjs';

const city=new T.Scene();
const route=createTrack(T,city,{circuitId:'city',quickArt:true});
const terrain=createTerrain(T,city,route,{quickArt:true});
await terrain.scansReady;
city.updateMatrixWorld(true);
const matrices=new Map(),sceneBatch=[];
let nearest=Infinity;
const transform=new T.Matrix4(),vertex=new T.Vector3();
city.traverse(mesh=>{
  if(!mesh.isInstancedMesh||!mesh.name.startsWith('Meridian / '))return;
  sceneBatch.push(mesh);
  const rows=matrices.get(mesh.name)||[];
  for(let n=0;n<mesh.count;n++){
    mesh.getMatrixAt(n,transform);
    const p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      vertex.fromBufferAttribute(p,i).applyMatrix4(transform).applyMatrix4(mesh.matrixWorld);
      const q=route.project(vertex.x,vertex.z);
      nearest=Math.min(nearest,Math.hypot(vertex.x-q.x,vertex.z-q.z));
    }
    const s=transform.elements;
    rows.push({x:s[12],z:s[14],height:Math.hypot(s[4],s[5],s[6]),y:s[13]});
  }
  matrices.set(mesh.name,rows);
});
const warehouses=matrices.get('Meridian / sheet-clad warehouses');
assert(warehouses?.length>12,'replace the generic tower on the logistics parcels');
assert(warehouses.every(({x,height})=>x<27&&height>=4&&height<7.5),'working harbor heights');
const workshops=matrices.get('Meridian / workshops and union offices');
assert(workshops?.length>20);
assert(workshops.every(({height})=>height%3.5===0&&height>=7&&height<=17.5),'whole workshop floors');
const offices=matrices.get('Meridian / exchange glazed floors');
const setbacks=matrices.get('Meridian / exchange glazed upper floors');
assert(offices?.length&&setbacks?.length,'both slab and setback profiles');
for(const {x,z,height} of offices.concat(setbacks)){
  assert(Math.hypot((x-250)/254,(z-33)/198)<1.08,'the taller buildings cluster at Exchange');
  assert.equal(height%3.75,0,'consistent office floor heights');
}
assert(matrices.get('Meridian / pitched warehouse sheets')?.length);
const gable=sceneBatch.find(mesh=>mesh.name==='Meridian / gable infill');
assert(gable);
assert.equal(gable.geometry.attributes.position.count/3,8,'closed six-vertex gable prism');
assert(nearest>route.width+5,'all building finishes and canopies remain clear of the playable road');
assert.equal(city.getObjectsByProperty('name','City / patterned curtain walls').length,0);
const southWorkshops=matrices.get('Meridian / south exchange converted workshops');
assert(southWorkshops?.some(({x,z})=>Math.abs(x-104.6)<1.7&&Math.abs(z+260.6)<.6),'the building at the audited corner is rebuilt');
assert(southWorkshops.every(({height})=>height%3.5===0&&height<=14));
const walkway=city.getObjectByName('city / South Exchange service walk / south exchange segmented walkway');
assert(walkway?.geometry.attributes.position.count>100);
const pumpPoint=terrain.landmarks['v93-South Exchange water services'];
const pumpTanks=city.getObjectByName('city / South Exchange water services / drum');
assert(pumpPoint&&pumpTanks?.count>=2,'the inner south bend has a grounded utility yard');
assert(matrices.get('Meridian / freight shed rooftop monitor')?.length);
assert(matrices.get('Meridian / old workshop collector flue')?.length);
function chaseProjection(station,worldPosition){
  const q=route.sample(station);
  const forward=new T.Vector3(Math.sin(q.yaw),0,Math.cos(q.yaw));
  const camera=new T.PerspectiveCamera(53,16/9,.1,900);
  camera.position.set(q.x,q.y+2.53,q.z).addScaledVector(forward,-7.7);
  camera.lookAt(new T.Vector3(q.x,q.y+.75,q.z).addScaledVector(forward,5.8));
  camera.updateMatrixWorld(true);
  return worldPosition.project(camera);
}
const pumpView=chaseProjection(1573,new T.Vector3(pumpPoint.x,pumpPoint.y+2.2,pumpPoint.z));
assert(pumpView.x<-.02&&pumpView.x>-.97&&Math.abs(pumpView.y)<.75&&pumpView.z<1,
  'the utility yard is visible on the inner side of the southern chase shot');
const dispatchTyres=city.getObjectsByProperty('name','city / South Exchange truck marshalling / drum')
  .find(o=>o.material.name.endsWith(' / rubber'));
assert.equal(dispatchTyres?.count,16,'two complete four-axle lorries are staged');
const truckCab=city.getObjectByName('city / South Exchange truck marshalling / dispatch contoured sleeper cab');
const truckWindows=city.getObjectByName('city / South Exchange truck marshalling / dispatch sloped glazing');
const truckArches=city.getObjectByName('city / South Exchange truck marshalling / dispatch gasket and wheel arch');
assert.equal(truckCab?.count,2);
assert(truckCab.geometry.index.count>600,'the sampled roof and cab corners are a continuous moulded shape');
assert(truckWindows?.geometry.index.count===18,'windscreen and both door windows use separate slopes');
assert(truckArches?.geometry.index.count>150,'arch liners follow the round front wheels');
const bits=city.getObjectsByProperty('name','city / South Exchange truck marshalling / rod')
  .find(o=>o.material.name.endsWith(' / iron'));
assert(bits?.count>=128,'the staged trucks have eight studs per wheel plus axle and mirror hardware');
for(let i=0;i<dispatchTyres.count;i++){
  dispatchTyres.getMatrixAt(i,transform);
  vertex.setFromMatrixPosition(transform);
  const grade=terrain.renderedGroundY(vertex.x,vertex.z);
  assert(Math.abs(vertex.y-.51-grade)<.033,'each staged tyre sits on the drawn yard surface');
}
for(const [x,z] of [[56.2,-251.1],[46.8,-319.8]]){
  const q=chaseProjection(1574,new T.Vector3(x,3.6,z));
  assert(q.x<-.12&&q.x>-.99&&Math.abs(q.y)<.75&&q.z<1,'dispatch lorry enters the audited curve view');
}
assert(city.getObjectByName('city / South Exchange truck marshalling / south dispatch painted turns'));
assert(city.getObjectByName('Meridian / south dispatch office annex')?.count===1,'the detached office has a connected low annex');
const parcelSignViews=[];
for(const [name,label,minX,maxX] of [
  ['receiving main headboard','RECEIVING',-.94,-.27],
  ['south exchange north dispatch sign','DISPATCH',.29,.94]
]){
  const mesh=city.getObjectByName('Meridian / '+name);
  assert.equal(mesh?.count,1,'one sign at the audited facade');
  assert.equal(mesh.material.map.name,'Meridian depot sign / '+label);
  mesh.getMatrixAt(0,transform);
  const q=new T.Vector3().setFromMatrixPosition(transform);
  const visible=chaseProjection(1543,q);
  assert(visible.x>minX&&visible.x<maxX&&Math.abs(visible.y)<.72&&visible.z<1,'sign and entrance face the audited approach');
  parcelSignViews.push(+visible.x.toFixed(2));
}
const transferYard=city.getObjectByName('city / Transfer lane and covered dispatch / transfer yard lines');
assert(transferYard?.geometry.attributes.position.count>40,'the bays have road-independent markings and wheel paths');
assert(city.getObjectByName('city / Transfer lane and covered dispatch / drum')?.count>=4,'the covered trailer has roadable axles');
const lofts=city.getObjectsByProperty('name','Meridian / tideworks transfer roofs');
assert(lofts.length>0&&lofts.length<=6);
assert.equal(new Set(lofts.map(o=>o.material)).size,1,'warehouse finishes stay in the original batches');
for(const loft of lofts){
  const finish=loft.geometry.getAttribute('dockFinish');
  assert(finish?.array.includes(0)&&finish.array.includes(1),'concrete and metal are distinct within a batch');
}

// The original articulated fallback uses a city-prefixed name. Its suspended
// parts must leave the visible layer along with their original support legs.
const fallbackHoists=[];
terrain.group.traverse(mesh=>{
  if(mesh.name.startsWith('city / Quay crane revolving hoist '))fallbackHoists.push(mesh);
});
assert(fallbackHoists.length>=3,'the authored fallback hoist fixture is actually present');
assert(fallbackHoists.every(o=>o.layers.isEnabled(0)));
const craneFixture={
  parts:[{g:new T.BoxGeometry(),part:'body',mat:new T.MeshStandardMaterial()}],
  bounds:[[-2,0,-3],[2,20,3]],source:'crane fixture',pivots:{},tri:12,images:0
};
const originalBitmap=globalThis.createImageBitmap;
let replacement;
try{
  // Decode the local packed mesh so the chassis regression uses real ISO
  // dimensions. Only the browser image decoding is stubbed.
  globalThis.createImageBitmap=async()=>({width:1,height:1});
  const file=new URL('../../../assets/terrain/architecture95/container-stack-40-ft-two-high-lod2.ar.gz',import.meta.url);
  const buffer=await readFile(file);
  const realContainer=await decodeArchitecture(T,buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength));
  replacement=installArchitecturalLandmarks(T,terrain.group,{
    id:'city',track:route,groundY:terrain.renderedGroundY
  },{
    loader:(_three,id)=>{
      if(id.startsWith('harbour-crane'))return craneFixture;
      if(id==='container-stack-40-ft-two-high-lod2')return realContainer;
      return Promise.reject(Error('omitted from crane fixture'));
    }
  });
  await replacement.ready;
}finally{
  if(originalBitmap)globalThis.createImageBitmap=originalBitmap;
  else delete globalThis.createImageBitmap;
}
city.updateMatrixWorld(true);
assert(fallbackHoists.every(o=>!o.layers.isEnabled(0)),'the live cranes have no detached fallback rigging');
replacement.setEnabled(false);
assert(fallbackHoists.every(o=>o.layers.isEnabled(0)),'the unmodified fallback returns with its rigging');
replacement.setEnabled(true);
const pier=city.getObjectByName('Pile supported working pier');
assert(pier?.material.userData.setConcreteMaps,'pier has an independent PBR surface');
const pierY=pier.position.y+pier.geometry.parameters.height*.5;
assert(Math.abs(pierY-1.435)<.001,'deck remains under the unchanged gantry wheels');
const rails=city.getObjectsByProperty('name','Pier / embedded gantry rails and service curb / cube').find(o=>o.count===2);
assert(rails,'two separate rails support the gantry bogies');
for(let i=0;i<2;i++){
  rails.getMatrixAt(i,transform);
  assert(Math.abs(transform.elements[12]-(-299+(i===0?-1:1)*.82*15.24))<.001);
  assert(Math.abs(transform.elements[13]+transform.elements[5]/2-pierY-.024)<.001);
}
let load=null;
city.traverse(o=>{if(o.isInstancedMesh&&o.name.startsWith('Outbound / loaded chassis container / '))load=o;});
assert(load?.count===1,'the outgoing load reuses the ISO model independently of stacks');
load.getMatrixAt(0,transform);
assert(Math.abs(transform.elements[13]+load.geometry.boundingBox.min.y-pierY-.84)<.001,'the ISO base matches the chassis frame');
const tyres=city.getObjectsByProperty('name','Pier / outbound container chassis and wheel stops / pole').find(o=>o.count===4);
assert(tyres,'the chassis has two axles');
for(let i=0;i<4;i++){
  tyres.getMatrixAt(i,transform);
  transform.premultiply(tyres.matrixWorld);
  assert(Math.abs(transform.elements[13]-.425-pierY)<.004,'tyres reach the working deck');
}
const booth=city.getObjectByName('V96 / Pier / inspection canopy and operator cabin');
assert(booth?.children.length>=2,'the berth inspection building is mounted with the working pier');
const boothBed=booth.getWorldPosition(new T.Vector3());
assert(Math.abs(boothBed.y-pierY)<.001,'inspection building rests on the same working pier');
const boothView=chaseProjection(283,boothBed.add(new T.Vector3(0,2.2,0)));
assert(boothView.x>.02&&boothView.x<.97&&Math.abs(boothView.y)<.75&&boothView.z<1,
  'the inspection building is visible on the pier side at the audited bend');
const pierShader={
  uniforms:{},
  vertexShader:'#include <common>\n#include <begin_vertex>',
  fragmentShader:'#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>'
};
pier.material.onBeforeCompile(pierShader);
assert.match(pierShader.fragmentShader,/joinGrid=p\/vec2\(4.80,5.55\)/);
assert.match(pierShader.fragmentShader,/roughnessFactor=mix\(roughnessFactor,.38,wetMix\)/);

const coast=new T.Scene();
const coastTrack=createTrack(T,coast,{circuitId:'ginestre',quickArt:true});
const coastTerrain=createTerrain(T,coast,coastTrack,{quickArt:true});
await coastTerrain.scansReady;
const plaster=coast.getObjectsByProperty('name','Lime plaster wall panels').flatMap(mesh=>mesh.material||[]);
assert(plaster.length,'plaster on the actual track');
for(const mat of plaster){
  const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>'};
  mat.onBeforeCompile(shader);
  assert.match(shader.vertexShader,/vPlasterSpan=vec2\(mix\(span\.x,span\.z,face\),span\.y\)/);
  assert.match(shader.fragmentShader,/wetFoot/);
  assert.match(shader.fragmentShader,/roofDamp/);
}
assert(coast.getObjectsByProperty('name','Four-slope Mediterranean ceramic hip roofs').some(o=>o.material.bumpMap));

const alpine=new T.Scene();
const alpineTrack=createTrack(T,alpine,{circuitId:'alpine',quickArt:true});
const alpineTerrain=createTerrain(T,alpine,alpineTrack,{quickArt:true});
await alpineTerrain.scansReady;
const foundations=alpine.getObjectsByProperty('name','Alpine lodges / slope-set stone foundations');
let foundationCount=0,groundedCorners=0;
for(const mesh of foundations){
  for(let i=0;i<mesh.count;i++){
    foundationCount++;
    mesh.getMatrixAt(i,transform);
    for(const x of [-.5,.5])for(const z of [-.5,.5]){
      vertex.set(x,-.5,z).applyMatrix4(transform);
      const grade=alpineTerrain.renderedGroundY(vertex.x,vertex.z);
      assert(vertex.y<=grade-.02,'low corner of the foundation reaches visible terrain');
      vertex.set(x,.5,z).applyMatrix4(transform);
      assert(vertex.y>grade+.05,'upper sill clears the grass at the highest corners');
      groundedCorners++;
    }
  }
}
assert(foundationCount>=4,'refuge and other slope-set buildings are present');
assert.equal(alpine.getObjectByName('Alpine lodges / stair handrail')?.count,foundationCount);
const access=alpine.getObjectByName('Alpine lodges / entry steps and landings');
const doors=alpine.getObjectByName('Alpine lodges / board entrance doors');
const center=new T.Vector3(),rotation=new T.Quaternion(),scale=new T.Vector3();
const flights=[];
for(let i=0;i<access.count;i++){
  access.getMatrixAt(i,transform);
  transform.decompose(center,rotation,scale);
  const top=center.y+scale.y*.5;
  if(scale.z>1){
    // A broad landing starts each row of smaller steps, in insertion order.
    const grade=alpineTerrain.renderedGroundY(center.x,center.z);
    assert(top>grade+.06,'entrance landing clears the slope beside the door');
    doors.getMatrixAt(flights.length,transform);
    const sill=transform.elements[13]-Math.hypot(...transform.elements.slice(4,7))*.5;
    assert(Math.abs(top-sill)<.07,'door threshold and landing are on the same step');
    flights.push({steps:0,top});
  }else{
    const f=flights.at(-1);
    assert(Math.abs(f.top-top)<.38,'step run has no inaccessible gap');
    f.top=top;f.steps++;
    f.lastStep=top-alpineTerrain.renderedGroundY(center.x,center.z);
  }
}
assert.equal(flights.length,foundationCount);
assert(flights[0].steps>=14,'the roadside refuge has a full exterior stair');
assert(flights.every(({lastStep})=>lastStep>=0&&lastStep<.56),'every stair meets its actual slope');
assert(alpine.getObjectByName('Alpine lodges / aged pine shutters')?.count>2);
const desert=new T.Scene();
const desertTrack=createTrack(T,desert,{circuitId:'desert',quickArt:true});
const desertTerrain=createTerrain(T,desert,desertTrack,{quickArt:true});
await desertTerrain.scansReady;
desert.updateMatrixWorld(true);
const formation=desert.getObjectByName('Red Mesa / bedded sandstone window');
assert(formation?.isMesh&&!formation.isInstancedMesh,'a connected formation replaces repeated boulders');
assert.equal(desert.getObjectsByProperty('name','redRockArch / boulder').length,0);
const edges=new Map();
const ids=formation.geometry.index.array;
for(let i=0;i<ids.length;i+=3)for(let k=0;k<3;k++){
  const u=ids[i+k],v=ids[i+(k+1)%3],key=[Math.min(u,v),Math.max(u,v)].join('/');
  const prev=edges.get(key)||[0,0];
  edges.set(key,[prev[0]+1,prev[1]+Math.sign(v-u)]);
}
assert([...edges.values()].every(([n,w])=>n===2&&w===0),'the formation has a closed, consistently wound surface');
const position=formation.geometry.attributes.position;
for(let i=0;i<position.count;i+=position.count-18){
  let submerged=0;
  for(let j=i;j<i+18;j++){
    vertex.fromBufferAttribute(position,j).applyMatrix4(formation.matrixWorld);
    if(vertex.y<desertTerrain.renderedGroundY(vertex.x,vertex.z)-.12)submerged++;
  }
  assert.equal(submerged,18,'both full abutment caps embed in the drawn hillside');
}
function windowRay(x,y){
  const p=formation.localToWorld(new T.Vector3(x,y,20));
  const towards=formation.localToWorld(new T.Vector3(x,y,-20)).sub(p).normalize();
  return new T.Raycaster(p,towards,.01,40).intersectObject(formation).length;
}
assert.equal(windowRay(0,8),0,'the erosion window remains open');
assert(windowRay(0,14)>0,'the arch crown remains solid');
const shed=desert.getObjectByName('Red Mesa pump shed / embedded foundation');
assert(shed?.count===1);
shed.getMatrixAt(0,transform);
for(const x of [-.5,.5])for(const z of [-.5,.5]){
  vertex.set(x,-.5,z).applyMatrix4(transform);
  const grade=desertTerrain.renderedGroundY(vertex.x,vertex.z);
  assert(vertex.y<grade-.09,'the pump shed base embeds on every corner');
  vertex.set(x,.5,z).applyMatrix4(transform);
  assert(vertex.y>grade,'the pump shed walls start above the slope');
}
assert(desert.getObjectByName('Red Mesa pump shed / horizontal shutter slats')?.count>=10);
console.log(JSON.stringify({
  warehouses:warehouses.length,workshops:workshops.length,offices:offices.length,setbacks:setbacks.length,
  buildingBatches:sceneBatch.length,clearanceFromRoadCenterM:+nearest.toFixed(2),
  plasterBatches:plaster.length,detachedFallbackBatchesRemoved:fallbackHoists.length,
  foundationCount,groundedCorners,stairTreads:flights.map(f=>f.steps),archTriangles:ids.length/3,
  southWorkshops:southWorkshops.length,
  harborScreenX:[+pumpView.x.toFixed(2),+boothView.x.toFixed(2)],parcelSignViews
}));

// The city ground material projects very short contact shadows anchored
// to the actual two four-axle rigs, independently of the looser sky field.
const apron=city.getObjectByName('Harbour apron and dredged basin').material;
const yard={...T.ShaderLib.standard,uniforms:{}};
apron.onBeforeCompile(yard);
const {yardPose,yardAxles}=yard.uniforms;
assert.equal(yardPose.value.length,2);
assert(yard.fragmentShader.includes('outgoingLight*=1.-min(.94'));
for(let i=0;i<16;i++){
 dispatchTyres.getMatrixAt(i,transform);
 vertex.setFromMatrixPosition(transform);
 const k=i>>3,pose=yardPose.value[k];
 const dx=vertex.x-pose.x,dz=vertex.z-pose.y;
 assert(Math.abs(Math.abs(dx*pose.w-dz*pose.z)-1.06)<1e-4);
 assert(Math.abs(dx*pose.z+dz*pose.w-yardAxles.value[k].getComponent((i>>1)%4))<1e-4);
}
