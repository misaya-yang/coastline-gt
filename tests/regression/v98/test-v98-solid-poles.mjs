// Real installation transforms: no walls between posts, under cables or
// beneath a portal. Geometry tests here do not measure browser performance.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {createSolidGrid} from '../../../src/world/solid-grid.mjs';
import {createSolidContact} from '../../../src/driving/solid-contact.mjs';
import {createVehicle} from '../../../src/driving/physics.mjs';
import {GAME_CATALOG} from '../../../src/catalog/game-catalog.mjs';
import {collectPoles} from '../../../src/world/solid-poles.mjs';
import {harunaMasts,installPracticals} from '../../../src/render/practical-light.mjs';
import {readHarunaStructures} from '../../../assets/terrain/haruna-architecture/structures.mjs';
import {feederSites,seatFeeder} from '../../../assets/terrain/haruna-architecture/feeder.mjs';
import {createPortGantry,QUAY_RAIL_HALF_GAUGE} from '../../../assets/terrain/port-gantry.mjs';
import {gantryLegStations} from '../../../assets/terrain/port-industrial/gantry-travel.mjs';
import {buildGrandPlace} from '../../../assets/terrain/grand/places.mjs';

const all={minX:-1500,maxX:1500,minZ:-1500,maxZ:1500};
function contacts(track,terrain){
 const grid=track.worldSolids=createSolidGrid(track);
 collectPoles(T,track,terrain,grid);
 const {sweep}=createSolidContact(track,{halfWidth:.94,halfLength:2.18,height:1.18});
 return {objects:grid.query(all),sweep};
}
const pose=(p,u,v,yaw=p.yaw??0)=>({
 x:p.x+u*Math.cos(yaw)+v*Math.sin(yaw),z:p.z-u*Math.sin(yaw)+v*Math.cos(yaw),y:p.y,yaw
});
const close=(n,want,eps=.001)=>assert(Math.abs(n-want)<eps,`${n} != ${want}`);

for(const low of [true,false]){
 const scene=new T.Scene(),track=createTrack(T,null,{circuitId:'akina',layout:'grand'});
 const terrain={group:new T.Group(),groundY:(x,z)=>track.project(x,z).y-.25};
 scene.add(terrain.group);
 const source=new URL('../../../assets/terrain/haruna-architecture/feeder-'+(low?'low':'high')+'.bin.gz',import.meta.url);
 const parts=readHarunaStructures(T,Uint8Array.from(gunzipSync(readFileSync(source))).buffer);
 const update=seatFeeder(T,terrain.group,parts,track,terrain.groundY,Array.from({length:8},()=>new T.MeshStandardMaterial()),low);
 update({position:{x:8000,z:8000}});
 const bases=feederSites(track,terrain.groundY).flat();
 const concrete='Haruna / concrete feeder poles';
 const original=contacts(track,terrain);
 assert.equal(original.objects.length,bases.length,'only the concrete, even in distance-culled groups');
 for(const p of bases){
  const body=original.objects.find(o=>Math.hypot(o.x-p.x,o.z-p.z)<.001);
  assert.equal(body?.source,concrete);
  close(body.radius,.184);close(body.minY,p.y-.92*p.scale);close(body.maxY,p.y+10.78*p.scale);
  const hit=original.sweep(pose(p,0,-7),pose(p,0,7));
  assert.equal(hit?.object,body);close(hit.t,(7-2.18-body.radius)/14);
  assert.equal(original.sweep(pose(p,1.15,-7),pose(p,1.15,7)),null,'pass beneath the cantilever');
 }
 installPracticals(T,scene,terrain,track,{},'clear',{day:true});
 const {objects,sweep}=contacts(track,terrain),lights=harunaMasts(T,track,terrain);
 assert.equal(objects.length,bases.length+2*lights.length,'shaft and collar only');
 for(const p of lights){
  const lamp=objects.find(o=>Math.hypot(o.x-p.x,o.z-p.z)<.001&&o.radius<.1);
  close(lamp.radius,.086);close(lamp.minY,p.y);close(lamp.maxY,p.y+p.rise);
  const road=track.sample(p.s);
  assert.equal(sweep(road,road),null);
 }
}

{
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'city',layout:'grand',quickArt:true});
 const terrain={group:new T.Group()};
 const {objects,sweep}=contacts(track,terrain);
 assert.equal(objects.length,2*track.approachLightFeet.length);
 assert.ok(objects.length>20);
 const lights=track.root.getObjectByName('Meridian / cantilever luminaires on the tidal cut');
 const p=lights.geometry.attributes.position;
 for(const [shoe] of track.approachLightFeet){
  const centre=new T.Vector3();
  for(const index of shoe)centre.add(new T.Vector3().fromBufferAttribute(p,index));
  centre.divideScalar(shoe.length);
  const {yaw}=track.project(centre.x,centre.z);
  const foot=sweep(pose(centre,0,-6,yaw),pose(centre,0,6,yaw));
  assert.equal(foot?.object.source,lights.name);
  assert.equal(sweep(pose(centre,1.15,-6,yaw),pose(centre,1.15,6,yaw)),null,'no projection from the raised arm');
 }
}

{
 const track={circuitId:'city'},terrain={group:new T.Group()},crane=new T.Group();
 terrain.group.add(crane);
 crane.position.set(20,11,-17);crane.rotation.y=.67;
 for(const close of [false,true])crane.add(createPortGantry(T,1,{close}));
 crane.children[0].visible=false;
 const {objects,sweep}=contacts(track,terrain);
 const at=(x,z)=>pose(crane.position,x,z,crane.rotation.y);
 assert.equal(objects.filter(o=>o.source.endsWith('wheel truck')).length,4,'one copy per foot across both LODs');
 assert.equal(sweep(at(0,-19),at(0,19)),null,'open portal');
 for(const x of [-QUAY_RAIL_HALF_GAUGE,QUAY_RAIL_HALF_GAUGE]){
  assert.equal(sweep(at(x,-3),at(x,3)),null,'each truck has its own support');
  for(const z of gantryLegStations){
   const q=at(x,z);
   assert(sweep(q,q)?.object.source.endsWith('wheel truck'));
   q.y+=1.65;
   assert(sweep(q,q)?.object.source.endsWith('leg'));
  }
 }
}

{
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'desert',layout:'grand',quickArt:true});
 const terrain=createTerrain(T,scene,track,{quickArt:true,low:true});
 await terrain.scansReady;
 const {objects,sweep}=contacts(track,terrain);
 const name='Distribution feeder / tapered treated wood',wood=terrain.group.getObjectByName(name);
 const poles=objects.filter(o=>o.source===name);
 assert.equal(poles.length,wood.count);
 const matrix=new T.Matrix4();
 for(let i=0;i<wood.count;i++){
  wood.getMatrixAt(i,matrix);
  const p=new T.Vector3().setFromMatrixPosition(matrix);
  const pole=poles.find(o=>Math.hypot(o.x-p.x,o.z-p.z)<.001);
  close(pole.radius,new T.Vector3().setFromMatrixColumn(matrix,0).length()*.5);
  p.y=terrain.renderedGroundY(p.x,p.z);p.yaw=0;
  assert.equal(sweep(p,p)?.object,pole);
  assert.equal(sweep(pose(p,1.16,-5),pose(p,1.16,5)),null,'the service span and stays carry no collision');
 }
 // The normal road tangent at 1894.76 m leads through the opening in
 // the steel and into the pole at 1996.76 m. Starting two metres farther
 // around the same bend clears it. Both runs are full throttle only.
 track.groundY=terrain.renderedGroundY;
 const input={throttle:1,digitalSteer:true,roadSteering:true};
 for(const {id:model} of GAME_CATALOG.cars){
  const car=createVehicle(track,{model,handling:'grip-v96',roadsidePosts:true});
  for(const [start,hit] of [[1894.76,true],[1896.76,false]]){
   const q=car.reset(start);
   for(let i=0;i<1080&&q.s<2010;i++)car.update(1/120,input);
   assert.equal(q.postHits,0);
   assert.equal(q.solidHits,hit?1:0,model+' repeated or missing pole impact');
   if(hit){
    assert.equal(q.lastSolidHit.source,name);
    assert(q.lastSolidHit.speed>20&&q.speed<1&&Math.abs(q.s-1995)<1,model);
   }else assert(q.s>=2010&&q.speed>20,model+' blocked by empty space beside pole');
  }
 }
}

{
 // The four raked legs close in near the pulleys. Projecting an entire
 // leg onto the ground would make the car hit the top of the tower.
 const scene=new T.Scene(),track=createTrack(T,null,{circuitId:'alpine'});
 const terrain=createTerrain(T,scene,track,{quickArt:true,low:true});
 await terrain.scansReady;
 const {sweep}=contacts(track,terrain);
 for(const [name,site] of [['pendulumGondola',.338],['gondolaPylon',.407]]){
  const {x,y,z}=terrain.landmarks[name];
  const tower={x,y:y-.6,z,yaw:track.sample(site*track.length).yaw};
  const cross=u=>sweep(pose(tower,u,-8),pose(tower,u,8));
  for(const u of [-1,0,1])assert.equal(cross(u),null);
  for(const u of [-2.6,2.6])assert.equal(cross(u)?.object.source,name+' / box');
 }
}

for(const [circuitId,s] of [['forest',4384],['alpine',4666],['ginestre',3816],['bayin',4158]]){
 const track=createTrack(T,null,{circuitId,layout:'grand'});
 const terrain={group:new T.Group(),groundY:()=>track.sample(s).y-.6};
 await buildGrandPlace(T,terrain,track,{low:true});
 const {objects,sweep}=contacts(track,terrain);
 assert(objects.length>0,circuitId+' support geometry absent');
 for(let step=s-65;step<s+65;step+=2){
  const a=track.sample(step),b=track.sample(step+2);
  for(const side of [-5,0,5])assert.equal(sweep(pose(a,side,0),pose(b,side,0)),null,circuitId+' blocked a live lane');
 }
}
console.log('Transformed feeder shafts, lamp arms, crane trucks and grade-separated civil supports');
