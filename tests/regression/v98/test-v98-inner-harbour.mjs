import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {innerHarbourBuildings,innerHarbourPack} from '../../../assets/terrain/port-industrial/inner-harbour.mjs';
import {surveyPortFootprint} from '../../../assets/terrain/port-industrial/renewal.mjs';
import {decodeMeridianWorks} from '../../../assets/terrain/port-industrial/works.mjs';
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

for(const kind of ['slip-traveller','slip-launch']){
 const low=await decode(kind,'far'),high=await decode(kind,'near');
 assert(low.triangles<high.triangles);
 for(const {model} of [low,high]){
  const bounds=new T.Box3().setFromObject(model);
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
