import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {innerHarbourBuildings,innerHarbourPack} from '../../../assets/terrain/port-industrial/inner-harbour.mjs';
import {surveyPortFootprint} from '../../../assets/terrain/port-industrial/renewal.mjs';
import {decodeMeridianWorks} from '../../../assets/terrain/port-industrial/works.mjs';
import {eastTender} from '../../../assets/terrain/port-industrial/slipway.mjs';
import {OUTER_HARBOUR} from '../../../assets/terrain/estuary-landform.mjs';
import {decodeCoastalGeometry} from '../../../assets/terrain/coastal-scans.mjs';
import {bankPlanting} from '../../../assets/terrain/port-industrial/embankment.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {createTrack} from '../../../src/world/track.mjs';

const scene=new T.Scene();
const track=createTrack(T,scene,{circuitId:'city',layout:'grand',quickArt:true});
const terrain=createTerrain(T,scene,track,{quickArt:true});
await terrain.scansReady;
const ground=terrain.renderedGroundY,cache=new Map();

async function decode(kind,tier){
 const file=new URL(`../../../assets/terrain/port-industrial/works-${kind}-${tier}.bin.gz`,import.meta.url);
 const compressed=await readFile(file),bytes=gunzipSync(compressed);
 const mesh=decodeMeridianWorks(T,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));
 const model=new T.Group();
 for(const {g,kind:finish} of mesh){
  assert(g.index.count>0&&g.boundingBox&&g.boundingSphere);
  assert(g.getAttribute('normal').count===g.getAttribute('color').count);
  const part=new T.Mesh(g);
  part.name=finish;
  model.add(part);
 }
 return {model,size:compressed.length,triangles:mesh.reduce((sum,{g})=>sum+g.index.count/3,0)};
}

for(const kind of new Set(innerHarbourBuildings.map(innerHarbourPack))){
 const [far,near]=await Promise.all([decode(kind,'far'),decode(kind,'near')]);
 assert(far.triangles<near.triangles*.8,kind+' keeps a smaller low geometry tier');
 assert(far.size<near.size);
 const bounds=model=>model.children.reduce((box,part)=>box.union(part.geometry.boundingBox),new T.Box3());
 const a=bounds(far.model),b=bounds(near.model);
 assert(a.min.distanceTo(b.min)<.45&&a.max.distanceTo(b.max)<.45,kind+' retains structural footprint');
 assert(near.model.children.some(part=>part.name==='glass'),'Glazing uses a separate recessed finish');
 cache.set(kind,[far.model,near.model]);
}
assert(innerHarbourBuildings.some(site=>site.id==='port-authority-release'));
assert(innerHarbourBuildings.some(site=>site.id==='inner-bonded-berth'));
assert.equal(innerHarbourPack(innerHarbourBuildings.find(p=>p.id==='town-side-goods')),'inner-wool-bond');
const dispatch=innerHarbourBuildings.find(p=>p.id==='coastal-outbound');
assert.equal(dispatch.replacesName,'South ship repair reach / provisional rail hall',
 'The loaded exchange must retire the shed in its loading aisle');
assert.deepEqual(dispatch.replaces,[435,-848]);
assert(innerHarbourBuildings.some(site=>site.id==='machine-foundry'));
assert(innerHarbourBuildings.some(site=>site.id==='civic-return'));
assert.deepEqual(innerHarbourBuildings.find(site=>site.id==='coastal-plate-mill').replaces,[482,-755]);
assert(innerHarbourBuildings.some(site=>site.id==='coastal-scale-recovery'));
assert.deepEqual(innerHarbourBuildings.find(site=>site.id==='south-hull-repair').replaces,[352,-997]);
assert.deepEqual(innerHarbourBuildings.find(site=>site.id==='western-breakbulk').replaces,[-179,-927]);
assert.equal(innerHarbourBuildings.find(site=>site.id==='north-customs-receipt').replacesName,'North terminal / customs transit shed');
const customs=innerHarbourBuildings.find(site=>site.id==='north-customs-receipt');
assert.equal(innerHarbourPack(customs),'west-city-exchange');
for(const [id,point] of [['north-established-receipt',[766,686]],['north-platform-cold-dispatch',[840,793]],
 ['north-fairway-grain-mill',[944,853]],['north-hinterland-carriage-hall',[924,663]]]){
 assert.deepEqual(innerHarbourBuildings.find(site=>site.id===id)?.replaces,point,
  'North quay model replaces its surveyed transit or silo parcel: '+id);
}
assert.equal(innerHarbourBuildings.find(site=>site.id==='north-dispatch-plant').replacesName,'North terminal / truck sorting bay');
assert.equal(innerHarbourPack(innerHarbourBuildings.find(site=>site.id==='tank-metering-house')),'east-basin-dispatch');
assert.deepEqual(innerHarbourBuildings.find(site=>site.id==='east-basin-bonded-frontage').replaces,[943,-315]);
assert.deepEqual(innerHarbourBuildings.find(site=>site.id==='east-basin-hull-release').replaces,[960,-404]);
for(const [id,seed] of [
 ['old-return-maintenance-works','South dyke / maintenance depot'],
 ['old-return-exchange-house','South dyke / municipal service hall'],
 ['return-civic-vehicle-check','Access court / security and vehicle processing'],
 ['return-grain-finishing-works','Outer industrial lots / separate silo and transfer galleries']
]){
 assert.equal(innerHarbourBuildings.find(site=>site.id===id)?.replacesName,seed,
  'Model replaces the surveyed seed parcel: '+id);
}
for(const [kind,bay,pier] of [['west-city-exchange',.34,5.50],['west-city-maintenance',-5.25,0]])
 for(const model of cache.get(kind)){
  model.updateMatrixWorld(true);
  const cast=x=>new T.Raycaster(new T.Vector3(x,2.73,18),new T.Vector3(0,0,-1),0,22)
   .intersectObject(model,true)[0]?.distance;
  assert(cast(bay)>13&&cast(pier)<6,kind+' keeps a real loading bay behind its brick piers in both LODs');
 }
for(const model of cache.get('north-bonded')){
 model.updateMatrixWorld(true);
 const cast=x=>new T.Raycaster(new T.Vector3(x,2.45,26),new T.Vector3(0,0,-1),0,17)
   .intersectObject(model,true)[0];
 assert(!cast(-9.27)||cast(-9.27).distance>14,'Bonded bay has real floor depth behind its opening');
 assert(cast(-14.83)?.distance<11,'The free opening sits next to a physical load-bearing pier');
}
for(const site of innerHarbourBuildings){
 const [x,z]=site.point;
 const tiers=cache.get(innerHarbourPack(site));
 for(const models of [tiers.slice(0,1),tiers]){
  const {min,max,clearance}=surveyPortFootprint(T,track,ground,models,x,z,site.yaw);
  assert(min>=.72&&max-min<=1.34,site.id+' has a dry footing within its retained skirt '+JSON.stringify({min,max}));
  assert(clearance>=track.width+4.4,site.id+' clears the actual course '+clearance);
 }
}

assert.equal(innerHarbourPack(innerHarbourBuildings.find(p=>p.id==='north-inlet-repair-street')),'inner-ropeworks');
for(const model of cache.get('inner-ropeworks')){
 model.updateMatrixWorld(true);
 const throughWall=(y,z)=>new T.Raycaster(new T.Vector3(-20,y,z),new T.Vector3(1,0,0),0,15)
  .intersectObject(model,true)[0];
 const window=throughWall(8.22,2.21);
 assert.equal(window.object.name,'glass','Street facade has its own glazed upper floor');
 assert(window.point.x> -16.02,'A solid masonry return shelters the industrial sash');
 assert(throughWall(2.3,2.71).distance>7.8,'Ground floor is open for crane access');
 assert(throughWall(2.3,0).distance<4,'Brick bearing remains between openings');
 const roof=x=>new T.Raycaster(new T.Vector3(x,24,2.13),new T.Vector3(0,-1,0),0,16)
  .intersectObject(model,true)[0]?.point.y;
 assert(roof(-15)-roof(-7)>2.6&&roof(-4)-roof(5)>2.6,'Two north-light teeth survive both tiers');
}
for(const model of cache.get('inner-open-workshop')){
 assert(new T.Box3().setFromObject(model).max.y>19.8,'Frame-supported extraction plant rises above the shop roof');
}
for(const model of cache.get('inner-wool-bond')){
 model.updateMatrixWorld(true);
 const cast=(x,y)=>new T.Raycaster(new T.Vector3(x,y,19),new T.Vector3(0,0,-1),0,31)
  .intersectObject(model,true)[0];
 assert(cast(-12.75,3).distance>11,'Wagon doors reveal a multi-metre loading bay');
 assert(cast(-9.98,3).distance<8,'Masonry bears on the pier between two wagon doors');
 // Aim between the steel mullions. The former 9 mm glass-to-liner
 // clearance produced diagonal depth interference on the long approach.
 const pane=cast(8.48,16.94);
 assert.equal(pane.object.name,'glass','Top sorting floor survives at distance');
 assert(pane.point.z<11.1,'Glass is recessed inside the outer wall');
 const backing=new T.Raycaster(new T.Vector3(8.48,16.94,19),new T.Vector3(0,0,-1),0,31)
  .intersectObject(model.getObjectByName('steel'),false)[0];
 assert(backing.distance-pane.distance>.11,'The full glass cavity survives both distance tiers');
 assert(new T.Box3().setFromObject(model).max.y>30,'Tank clears the windings and full loft');
 assert.equal(cast(.36,21.09).object.name,'glass','Winding loft has a recessed front opening');
}
for(const model of cache.get('belt-scale-recovery')){
 model.updateMatrixWorld(true);
 const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,32);
 for(const x of [-7.41,-2.39,2.40]){
  ray.ray.origin.set(x+1.55,27,-2.94);
  assert(ray.intersectObject(model,true)[0]?.point.y>16,'Separated dust collectors sit over the hopper line');
 }
}
for(const kind of ['slip-traveller','slip-launch','slip-tender']){
 const low=await decode(kind,'far'),high=await decode(kind,'near');
 assert(low.triangles<high.triangles);
 for(const {model} of [low,high]){
  const bounds=new T.Box3().setFromObject(model);
  if(kind==='slip-tender'){
   assert.equal(eastTender.y,OUTER_HARBOUR.tide);
   assert(bounds.min.y< -2.4&&bounds.max.y>24,'The floating tender has a keel and radar mast');
   const p=new T.Vector3(),up=new T.Vector3(0,1,0);
   for(const mesh of model.children){
    const stream=mesh.geometry.attributes.position;
    for(let i=0;i<stream.count;i++){
     p.fromBufferAttribute(stream,i);
     if(p.y>0)continue;
     p.applyAxisAngle(up,eastTender.yaw);
     const bed=ground(p.x+eastTender.point[0],p.z+eastTender.point[1]);
     assert(eastTender.y+p.y-bed>.72,'Actual deployed keel clears the bed of the slip');
    }
   }
   continue;
  }
  assert(Math.abs(bounds.min.y)<.001,kind+' sits at the rail or the apron datum');
  if(kind==='slip-traveller'){
   assert(bounds.max.y>29&&bounds.max.y<32);
   for(const x of [-25,25]){
    const ray=new T.Raycaster(new T.Vector3(x,-.5,4.3+1.46),new T.Vector3(0,1,0),0,1.5);
    assert(ray.intersectObject(model,true)[0]?.distance<.71,'wheel under each foot in both tiers');
   }
  }else assert(bounds.max.z-bounds.min.z>33,'entire hull and the keel support are retained');
 }
}
for(const part of ['wood','sprigs']){
 const bytes=await readFile(new URL('../../../assets/terrain/port-industrial/shore-tree-'+part+'.geo',import.meta.url));
 const geom=decodeCoastalGeometry(T,bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength));
 assert(geom.boundingBox.max.y>3.2&&geom.boundingBox.max.y<6);
 assert.equal(geom.attributes.uv.count,geom.attributes.position.count);
}
for(const strip of bankPlanting(T,track,ground).filter(o=>o.reserve)){
 const [a,b,c]=strip.origin;
 for(const p of strip.plants){
  const x=p.x+a,z=p.z+c,foot=ground(x,z)-p.y-b,q=track.project(x,z);
  assert(foot>.1&&foot<.16,'reclaimed planting intersects the actual ground');
  assert(Math.hypot(q.x-x,q.z-z)>track.width+12);
 }
}
const planted=bankPlanting(T,track,ground).filter(({model})=>model.name.startsWith('Dock streets /'));
assert.equal(planted.length,2);
for(const {plants,origin} of planted){
 for(const {x,y,z} of plants){
  const [px,py,pz]=[x+origin[0],y+origin[1],z+origin[2]];
  assert(Math.abs(ground(px,pz)-py-.12)<.001,'Roots follow the actual ground');
  const q=track.project(px,pz);
  assert(Math.hypot(q.x-px,q.z-pz)>track.width+7.5,'Civic trees stay off the road');
 }
}
console.log('Port inner quay and linked districts: packed geometry, quality tiers, landings, road clearances and rooted landscaping');
