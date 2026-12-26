import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import * as coastal from '../../../assets/terrain/ginestre-outcoast.mjs';
import {ginestreTreeSet,growGinestreCrown} from '../../../assets/terrain/ginestre-crowns.mjs';
import {ginestreWatershedRelief} from '../../../assets/terrain/ginestre-biomes.mjs';

for(const species of ['pine','olive','cypress','oak','chestnut']){
 const {near,far}=growGinestreCrown(T,{kind:species,variant:0});
 // Folded leaves and terminal shoots replace per-sprig flat authoring.
 assert.ok(near[1].index.count > (species==='cypress'?1:2)*far[1].index.count);
 for(const leaf of [near[1],far[1]]){
  assert.ok(leaf.attributes.color.count===leaf.attributes.position.count);
  assert.ok(leaf.attributes.sprigCover.count===leaf.attributes.position.count);
  assert.ok(leaf.attributes.sprigCover.array.some((v,i)=>i%3===2&&v>0));
  assert.ok(leaf.attributes.normal.array.every(Number.isFinite));
  assert.ok(leaf.boundingBox.max.y-leaf.boundingBox.min.y>.25);
 }
 if(species==='cypress'){
  const bounds=near[1].boundingBox.getSize(new T.Vector3());
  assert.ok(bounds.y>.78 && Math.max(bounds.x,bounds.z)<.49);
 }
}

const grove=ginestreTreeSet(T,new T.Group(),false);
for(const form of [0,1,2]){
 const close=grove.lentisk(form,false),mid=grove.lentisk(form,true);
 assert.equal(close.material,mid.material);
 assert.ok(mid.geometry.index.count<close.geometry.index.count*.40);
 for(const {geometry} of [close,mid]){
  const {position,sprigCover}=geometry.attributes;
  const forks=new Set();
  for(let i=0;i<position.count;i++){
   assert.ok(Math.hypot(position.getX(i),position.getZ(i))*1.07<.88,
    'branch reach must fit the planting reserve in the live instance transform');
   if(sprigCover.getZ(i))forks.add(Math.floor(sprigCover.getX(i)*4));
  }
  assert.equal(forks.size,4,'the shrub uses all four photo forks in either tier');
  assert.ok(geometry.boundingBox.min.y<0&&geometry.boundingBox.max.y>.33);
 }
}

assert.equal(ginestreWatershedRelief(-52,485,9,5),0);
assert.equal(ginestreWatershedRelief(790,-490,12,5,true),0);
assert.ok(ginestreWatershedRelief(-29,514,70,5)<-.8);
assert.ok(ginestreWatershedRelief(746,-451,105,5,true)<-2);

const totals=[];
for(const low of [false,true]){
 const scene=new T.Scene();
 const track=createTrack(T,scene,{circuitId:'ginestre',layout:'grand',quickArt:true});
 const terrain=createTerrain(T,scene,track,{quickArt:true,coastArt:coastal,low});
 await terrain.scansReady;
 scene.updateMatrixWorld(true);
 const sites=terrain.group.userData.ginestreBiomeSites;
 assert.ok(sites.length>=12,'separate modelled plant communities extend from the port to the final descent');
 assert.ok(sites.some(a=>a.station<200)&&sites.some(a=>a.station>6300));
 const shrubs=sites.reduce((n,a)=>n+a.shrubs,0);
 const rocks=sites.reduce((n,a)=>n+a.stone,0);
 assert.ok(shrubs>140&&rocks>27);
 const local=new T.Matrix4(),point=new T.Vector3(),position=new T.Vector3();
 let nearCount=0,grounded=0,roadClearance=Infinity,tileInstances=0;
 const reusable=new Set();
 terrain.group.traverse(o=>{
  if(o.name==='Ginestre / curved clay roof eaves')tileInstances+=o.count;
  if(!o.isLOD||!/^Ginestre \/ (Molo|First bay|Faro|Northern|Balze|Arches|Fasce east|Costa lunga|Final descent)/.test(o.name))return;
  assert.equal(o.levels.length,low?1:2);
  if(!low)assert.ok(o.levels[1].distance>=80&&o.levels[1].hysteresis>.05);
  for(const item of o.levels[0].object.children){
   assert.ok(item.isInstancedMesh);
   reusable.add(item.geometry);
   nearCount+=item.geometry.index.count/3*item.count;
   assert.equal(item.castShadow,!low);
   for(let i=0;i<item.count;i++){
    item.getMatrixAt(i,local);
    local.premultiply(item.matrixWorld);
    position.setFromMatrixPosition(local);
    assert.ok(position.y <= terrain.renderedGroundY(position.x,position.z)+.052);
    const attribute=item.geometry.attributes.position;
    for(let j=0;j<attribute.count;j+=7){
     point.fromBufferAttribute(attribute,j).applyMatrix4(local);
     roadClearance=Math.min(roadClearance,Math.abs(track.project(point.x,point.z).lateral)-track.width);
    }
    grounded++;
   }
  }
 });
 assert.ok(tileInstances>=350,'the house eaves consume the authored clay-tile geometry');
 assert.ok(reusable.size<=4,'habitats share geometry and keep their per-family instancing');
 assert.ok(roadClearance>2&&grounded===shrubs+rocks,'visible natural assets stay behind the playable road');
 totals.push(nearCount);
}
assert.ok(totals[1]<totals[0]*.35,'low quality uses fewer placements and reduced geometry');
console.log('PASS Ginestre modelled vegetation/roof, twelve-plus communities, terrain contact, clearance and low geometry');
