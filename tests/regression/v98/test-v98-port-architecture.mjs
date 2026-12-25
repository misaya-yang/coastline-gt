import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {brickWarehouseMasonry,emitRecessedOffice,warehouseWindows} from '../../../assets/terrain/port-facades.mjs';
import {createPortGantry,QUAY_RAIL_HALF_GAUGE} from '../../../assets/terrain/port-gantry.mjs';
import {createPortSkyline} from '../../../assets/terrain/port-skyline.mjs';

for(const face of [-1,1]){
  const shell=new T.Mesh(brickWarehouseMasonry(T,face),new T.MeshBasicMaterial());
  const hits=(y,z)=>new T.Raycaster(new T.Vector3(face*6,y,z),new T.Vector3(-face,0,0),0,2).intersectObject(shell);
  for(let bay=0;bay<3;bay++){
    const z=(bay-1)*10.7;
    for(const sash of warehouseWindows[bay])assert.equal(hits(sash.y,z+sash.u).length,0);
    assert.equal(hits(1.06,z).length,0,'the loading bay has a physical opening before any shutter is placed');
    assert(hits(5.92,z).length>0,'the masonry above the opening is present');
  }
  shell.geometry.dispose();
  shell.material.dispose();
}

for(const style of [1,2]){
  const facade=new T.MeshBasicMaterial(),iron=facade.clone(),glass=facade.clone(),collection=new T.Group();
  function piece(name,material,x,y,z,w,h,d){
    const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.name=name;m.position.set(x,y,z);collection.add(m);
  }
  emitRecessedOffice(piece,{stone:facade,iron,glass,warmGlazing:glass},{y:4.16,w:13.6,d:16,stories:3,floor:3.5,facade,wall:0x8a8272,style});
  collection.updateMatrixWorld(true);
  const windows=collection.getObjectsByProperty('name','glazing within opening').filter(o=>o.position.x>6.1);
  for(const window of windows){
    const p=window.position.clone().add(new T.Vector3(1.4,.11,.26));
    const ray=new T.Raycaster(p,new T.Vector3(-1,0,0),0,2);
    assert.equal(ray.intersectObject(collection,true)[0]?.object,window,'opaque liners sit behind visible glass');
  }
  assert(windows.length>=9);
  assert(collection.getObjectByName('solid services and stair bays'));
}

const bounds=[];
for(let slot=0;slot<3;slot++)for(const close of [false,true]){
  const model=createPortGantry(T,slot,{close}),box=new T.Box3().setFromObject(model);
  const {gantry}=model.userData;
  assert(Math.abs(box.min.y)<1e-6,'both LODs touch the rail head');
  assert(model.children.length<=3,'gantry remains batched by material');
  assert.equal(gantry.spreader===null,slot===0);
  for(const rail of [-QUAY_RAIL_HALF_GAUGE,QUAY_RAIL_HALF_GAUGE]){
    const axles=new Set();
    const p=model.children.find(m=>m.material.name==='worn gantry rail and winch steel').geometry.attributes.position;
    for(let i=0;i<p.count;i++){
      if(Math.abs(p.getY(i))<1e-5&&Math.abs(p.getX(i)-rail)<.24)axles.add(p.getZ(i).toFixed(2));
    }
    assert.equal(axles.size,6,'two bogies on each rail, three wheels to each bogie');
  }
  if(!close)bounds[slot]=box;
  else{
    assert(Math.abs(bounds[slot].max.y-box.max.y)<.01);
    assert(Math.abs(bounds[slot].min.x-box.min.x)<.001);
  }
}
assert(bounds[0].max.y>bounds[1].max.y+12,'standby boom has a raised outline');
assert(bounds[1].min.x<bounds[2].min.x-3.5,'the two loaded berths have different outreach');

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'city',quickArt:true});
const terrain=createTerrain(T,scene,track,{quickArt:true});
await terrain.scansReady;
const config={
  groundY:terrain.renderedGroundY,width:track.width,
  clearance(x,z){const p=track.project(x,z);return Math.hypot(p.x-x,p.z-z);}
};
const full=createPortSkyline(T,config),low=createPortSkyline(T,{...config,low:true});
assert.equal(full.length,2);
assert.equal(low.length,2);
const boiler=full.find(o=>o.userData.portSkyline.kind==='steam');
const boilerBounds=new T.Box3().setFromObject(boiler);
assert(boilerBounds.max.y-boiler.position.y>31,'the boiler hall has its own raised stack instead of the shorter pair');
assert(boilerBounds.max.z-boiler.position.z>13.4,'the open access gallery projects from the building');
const lenses=[
  {camera:[-254.278,5.491,-151.114],look:[-254.40,3.48,-135.15],fov:52.1,height:9.0},
  {camera:[66.99,4.08,-266.54],look:[58.68,4.59,-285.68],fov:51,height:14.5}
];
for(const [i,node] of full.entries()){
  const {camera,look,fov,height}=lenses[i];
  const lens=new T.PerspectiveCamera(fov,16/9,.12,3100);
  lens.position.fromArray(camera);lens.lookAt(...look);lens.updateMatrixWorld(true);
  const p=node.position.clone().add(new T.Vector3(0,height,0)).project(lens);
  assert(Math.abs(p.x)<.75&&Math.abs(p.y)<.65&&p.z>0&&p.z<1,'the roof volume projects into the photographed lens');
  assert(node.userData.portSkyline.margin>18);
  assert(node.children.length<=2);
  const bounds=new T.Box3().setFromObject(node);
  assert(bounds.min.y<node.position.y-.15);
  assert(bounds.max.y>node.position.y+height);
  const triangles=o=>o.children.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0);
  assert(triangles(low[i])<triangles(node));
}

console.log('Meridian architecture: actual wall apertures, rail contacts in both LODs and grounded skyline in the recorded lenses');

const {meridianBuildingMaterials}=await import('../../../assets/terrain/port-buildings.mjs');
const glazing=meridianBuildingMaterials(T),lowGlass=meridianBuildingMaterials(T,true);
const fullShader={...T.ShaderLib.standard,uniforms:{}},baseShader={...T.ShaderLib.standard,uniforms:{}};
glazing.office.onBeforeCompile(fullShader);
lowGlass.office.onBeforeCompile(baseShader);
assert.match(fullShader.fragmentShader,/outgoingLight\+=roomLight/);
assert.match(fullShader.fragmentShader,/reflectBlocks\(here,reflection\)/);
assert.doesNotMatch(baseShader.fragmentShader,/portRoofs|harbourInterior/);
assert.equal(lowGlass.blocks,null);
const image=fullShader.uniforms.portRoofs.value.image;
glazing.blocks.add(0,29.5,0,10,12,0xb38179);
glazing.blocks.add(0,3.8,0,14,15,0x8c8169);
const centre=4*(image.width/2+image.width*image.height/2);
assert.equal(image.data[centre+3],59,'the mezzanine cannot erase upper floors from reflected glass');
assert.equal(image.data[centre+20*4+3],0,'opposite views between parcels must remain clear');
assert(citySkylinePresent(terrain.group));
for(const title of ['south freight inner rolling gate','dispatch exposed concrete capital','south exchange backlot shifted upper storeys']){
 assert(terrain.group.getObjectByName('Meridian / '+title),title+' is installed on its dedicated South Exchange footprint');
}
function citySkylinePresent(root){
 return !!root.getObjectByName('Meridian / projecting facade drip ledges')&&
        !!root.getObjectByName('Meridian / penthouse perimeter rail');
}
