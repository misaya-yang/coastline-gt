import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import * as art from '../../../assets/terrain/ginestre-outcoast.mjs';

const width=6.2;
const probe={};
art.ginestreFlysch(287,39,38,width+4,width,probe);
assert.deepEqual(probe,{height:0,exposure:0,scree:0,sandstone:0});
const materials=new Set();
let highest=0,lowest=0,fan=0;
for(let z=-25;z<45;z+=3)for(let x=284;x<338;x+=3){
 art.ginestreFlysch(x,z,(x-272)*.95+24,33,width,probe);
 highest=Math.max(highest,probe.height);
 lowest=Math.min(lowest,probe.height);
 fan=Math.max(fan,probe.scree);
 if(probe.exposure>.35)materials.add(Math.round(probe.sandstone*10));
}
assert(highest>3.4&&lowest<-.8&&fan>.35&&materials.size>3,'the cut has bed relief and apron deposition with distinct rock facies');

for(const [layout,low] of [['classic',false],['grand',true]]){
 const scene=new T.Scene(),track=createTrack(T,null,{circuitId:'ginestre',layout});
 const land=createTerrain(T,scene,track,{quickArt:true,photographicSky:true,coastArt:art,low});
 await land.scansReady;
 const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0));
 const capes=scene.children.flatMap(group=>group.children).filter(o=>o.userData.geography==='survey-coastal-chain-levante');
 assert.equal(capes.length,1);
 for(let s=0;s<track.length;s+=3.5){
  const p=track.sample(s);
  for(const d of [-track.width,0,track.width]){
   const x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   const road=track.surfaceY(s,d);
   assert(land.renderedGroundY(x,z)<road-.075,'Ginestre terrain must remain below the road ribbon');
   if(layout==='grand')assert(road-land.groundY(x,z)>.20,'longer loop retains the graded road clearance');
   if(layout==='grand'&&s>660&&s<1130){
    ray.ray.origin.set(x,180,z);
    const capeHit=ray.intersectObject(capes[0],false)[0];
    assert(!capeHit||capeHit.point.y<road-.075,'Levante bluffs must clear the longer headland road');
   }
  }
 }
 if(layout==='grand'){
  const nearCrest=land.renderedGroundY(690,362),gully=land.renderedGroundY(740,372);
  const farCrest=land.renderedGroundY(799,348);
  assert(nearCrest-gully>9&&farCrest-nearCrest>21,'the arcade frames two elevated ridges separated by a lower catchment');
  const ridgeBeds=scene.getObjectByName('Ginestre / broken arcade ridge beds');
  assert(ridgeBeds?.isMesh&&ridgeBeds.geometry.index.count/3<1500,'low tier keeps the local cliff geometry within its polygon budget');
  const rocks=ridgeBeds.geometry.attributes.position;
  let visibleRock=0,buriedRoots=0;
  for(let i=0;i<rocks.count;i++){
   const x=rocks.getX(i),z=rocks.getZ(i),offset=rocks.getY(i)-land.renderedGroundY(x,z);
   assert(Math.abs(track.project(x,z).lateral)>track.width+10,'arcade exposures stay clear of the road');
   if(offset>1)visibleRock++;
   if(offset<-.12)buriedRoots++;
  }
  assert(visibleRock>160&&buriedRoots>200,'arcade cliffs break the ridge silhouette and return into the ground');
  for(const s of [3312,4232,4692,5152,5612,6072]){
   const route=track.sample(s),dx=Math.cos(route.yaw),dz=-Math.sin(route.yaw);
   for(const d of [-90,-50,50,90]){
    const rise=land.renderedGroundY(route.x+d*dx,route.z+d*dz)-route.y;
    assert(rise<25+Math.abs(d)*.23,'eastern valley slopes recede instead of rising as continuous road-cut walls');
   }
  }
  const bridge=track.sample(3816),along=Math.sin(bridge.yaw),across=Math.cos(bridge.yaw);
  const woods=land.group.children.filter(o=>o.name==='Ginestre / eastern catchment oak and chestnut');
  assert(woods.length>10&&woods.length<46,'separated terrain-bounded forest parcels follow the eastern route');
  for(const stand of woods){
   const positions=stand.geometry.attributes.position;
   for(let i=0;i<positions.count;i+=8){
    const dx=(positions.getX(i)+positions.getX(i+1))*.5-bridge.x;
    const dz=(positions.getZ(i)+positions.getZ(i+1))*.5-bridge.z;
    assert(Math.abs(dx*along+dz*across)>20||Math.abs(dx*across-dz*along)>81,'canopies clear the masonry arcade');
   }
  }
  const fieldSoil=scene.getObjectByName('Ginestre / Vigneto del Vallone / worked soil');
  assert(fieldSoil?.isMesh,'the inland working vineyard has terrain-seated crop strips');
  const furrows=fieldSoil.geometry.attributes.position;
  for(let i=0;i<furrows.count;i+=4){
   const x=furrows.getX(i),z=furrows.getZ(i);
   assert(Math.abs(furrows.getY(i)-land.renderedGroundY(x,z))<.12,'cultivated strips follow the visible contour');
   assert(Math.abs(track.project(x,z).lateral)>width+1.8,'cultivation stays outside the shoulder');
  }
  for(const [x,z] of [[490,386],[492.4,389],[495.4,392],[496,393.2]]){
   assert(Math.abs(land.groundY(x+.5,z)-land.groundY(x,z))<1.1,'overlapping higher and lower roads have a continuous grade');
   assert(Math.abs(land.groundY(x,z+.5)-land.groundY(x,z))<1.1,'nearby roadcuts meet across the upper bend');
  }
  const pines=[];
  art.plantGinestreGrandCape((x,z,key)=>{pines.push({x,z,key});return true;},
   land.renderedGroundY,(x,z,pad)=>Math.abs(track.project(x,z).lateral)>width+pad,{low});
  assert(pines.some(p=>p.z>850&&p.key==='pine')&&pines.some(p=>p.z>790&&p.z<850&&p.key==='scrub'),
   'the north cape places full 3D trunks and coastal scrub on different slopes');
 }
 const ledges=scene.getObjectByName('Ginestre / recessed shale and connected sandstone ledges');
 assert(ledges?.isMesh&&ledges.geometry.index.count/3<3100,'continuous cut faces share a bounded mesh');
 const ledgePositions=ledges.geometry.attributes.position;
 let embedded=0,projecting=0;
 for(let i=0;i<ledgePositions.count;i++){
  const x=ledgePositions.getX(i),y=ledgePositions.getY(i),z=ledgePositions.getZ(i);
  assert(Math.abs(track.project(x,z).lateral)>track.width+8,'the exposed ledges clear the graded shoulder');
  const height=y-land.renderedGroundY(x,z);
  if(height<-.15)embedded++;
  if(height>.41)projecting++;
 }
 assert(embedded>100&&projecting>30,'a recessed edge and protruding bed visibly connect to the slope');
 const names=layout==='classic'?['Vigna di Borgo','Oliveto del Fosso']:
  ['Fasce di Capo Nord','Oliveto di Croce Alta','Poderi del Golfo Sud'];
 for(const name of names){
  const wall=scene.getObjectByName('Ginestre / '+name+' / contour courses');
  assert(wall?.isMesh,'the authored fields follow each location and route variant');
  const p=wall.geometry.attributes.position;
  let seated=0,above=0;
  for(let k=0;k<p.count;k+=3){
   const x=p.getX(k),y=p.getY(k),z=p.getZ(k);
   assert(Math.abs(track.project(x,z).lateral)>track.width+1.3,'field walls clear the driveable shoulder');
   const offset=y-land.renderedGroundY(x,z);
   if(offset<-.06)seated++;
   if(offset>.21)above++;
  }
  assert(seated>0&&above>20,'field courses are embedded and have a raised stone face');
 }
 const grove=land.group.children.find(o=>o.userData.ginestreReturnGrove&&(layout==='classic'||
  o.geometry.boundingSphere.center.x>420));
 assert(grove?.isMesh);
 const p=grove.geometry.attributes.position;
 for(let k=0;k<p.count;k+=low?8:16){
  const x=(p.getX(k)+p.getX(k+1))*.5,z=(p.getZ(k)+p.getZ(k+1))*.5;
  assert(Math.abs(land.renderedGroundY(x,z)-p.getY(k)-.22)<.003,'grove feet use the rasterized slope');
  assert(Math.abs(track.project(x,z).lateral)>track.width+10.0,'woodland is outside the graded roadside envelope');
 }
}
console.log('PASS Ginestre flysch, road and cape clearance in both layouts, terrain-seated farms and woodland');
