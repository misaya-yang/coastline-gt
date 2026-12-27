import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {GAME_CATALOG} from '../../../src/catalog/game-catalog.mjs';
import {grandRoute} from '../../../assets/track/grand-routes.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {hinge,postRegistry} from '../../../src/world/roadside-posts.mjs';
import {makeTimingPosts} from '../../../src/render/timing-posts.mjs';
import {createSkillProps} from '../../../src/render/skill-props.mjs';
import {createPostContact} from '../../../src/driving/post-contact.mjs';
import {VEHICLE_DYNAMICS} from '../../../src/driving/vehicle-specs.mjs';
import {mountHarunaMirrors} from '../../../assets/terrain/haruna-mirrors.mjs';
import {addJunctionSigns} from '../../../assets/track/junction-signs.mjs';
import {dressCanyonRoad} from '../../../assets/track/mesa-metal/roadside.mjs';

function solver(track,model='gt3'){
 const {half,span,kg}=VEHICLE_DYNAMICS[model];
 return createPostContact(track,{halfWidth:half,halfLength:span,mass:kg});
}
const near=(track,{x,z},r=.01)=>track.postContactsIn({minX:x-r,maxX:x+r,minZ:z-r,maxZ:z+r});
const sweep=(car,p,yaw,speed=68)=>{
 const dx=Math.sin(yaw),dz=Math.cos(yaw);
 const pose=d=>({x:p.x+dx*d,y:p.y,z:p.z+dz*d,yaw});
 return car.apply(pose(-5),pose(5),speed*dx,speed*dz,10/speed);
};
const matrix=new T.Matrix4();
const upY=node=>node.matrix.elements[5];

// These solid black-base, amber-and-white sleeves differ from the short
// skill bollards. The race moves on while the rear axle is still crossing.
let layouts=0,legs=0,branchLegs=0;
for(const {id:circuitId} of GAME_CATALOG.circuits)for(const layout of ['classic','grand']){
 if(layout==='grand'&&!grandRoute(circuitId))continue;
 const track=createTrack(T,null,{circuitId,layout});
 const gate=makeTimingPosts(T,track),rack=postRegistry(track),rival=solver(track,'chiron');
 const marks=[...track.checkpoints,0];
 const player=solver(track,GAME_CATALOG.cars[layouts++%GAME_CATALOG.cars.length].physicsModel);
 for(const [index,mark] of marks.entries()){
  const p=track.sample(mark),next=marks[index+1]??marks[0];
  const leg=side=>{
   const d=side*(track.width+.34);
   return {x:p.x+Math.cos(p.yaw)*d,z:p.z-Math.sin(p.yaw)*d,y:track.surfaceY(mark,d)};
  };
  const a=leg(-1),b=leg(1);
  gate.setTarget(mark,true,mark-125);
  assert(!gate.visible&&!near(track,a).length,'no contact with an absent checkpoint');
  gate.setTarget(mark,true,mark-42);
  assert(gate.visible);
  assert.equal(near(track,a).length,1);
  assert.equal(near(track,b).length,1);
  assert.ok(gate.children[0].position.distanceTo(new T.Vector3(a.x,a.y+1.05,a.z))<1e-6);
  assert.equal(sweep(player,p,p.yaw),null,'no barrier between timing legs');
  const hit=sweep(player,a,p.yaw+.31);
  assert.equal(hit.count,1);
  assert.ok(hit.last.impulse>0&&hit.last.impulse<390);
  assert.equal(sweep(rival,a,p.yaw),null,'one release across all cars');
  rack.tick(.09);
  assert(gate.children.slice(0,5).every(m=>upY(m)<.2),'the pole and all its sleeves fold under the bumper');
  assert(gate.children.slice(5).every(m=>upY(m)===1),'the opposite post remains upright');
  gate.setTarget(next,false,mark+1);
  assert(!gate.visible&&!near(track,b).length,'paused gate cannot collide');
  gate.setTarget(next,true,mark+1);
  assert(gate.visible&&upY(gate.children[0])<.2,'resume at the same folded assembly');
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
  const tail=d=>({x:b.x+2.1*s+d*c,z:b.z+2.1*c-d*s,y:b.y,yaw:p.yaw});
  assert.equal(rival.apply(tail(-1.4),tail(-.92),c*3,-s*3,.16).count,1,
    'the rear quarter can still sweep into the opposite leg after the car centre passed');
  gate.setTarget(next,true,mark+15);
  assert(!gate.visible);
  rack.reset();
  gate.setTarget(next,true,mark+8);
  assert(!gate.visible,'reset or car change cannot reactivate the previous pair');
  legs+=2;
 }
 if(track.branches?.length){
  const scene=new T.Scene();
  addJunctionSigns(T,scene,track);
  const supports=scene.getObjectByName('Junctions / galvanized posts and backed panels');
  for(let i=0;i<supports.count;i+=5)for(const slot of [i,i+1]){
   supports.getMatrixAt(slot,matrix);
   const e=matrix.elements,p={x:e[12],z:e[14],y:e[13]-e[5]*.5+.04};
   const [post]=near(track,p);
   assert(post.id.startsWith('junction:'));
   assert(Math.abs(post.minY-(p.y-.04))<.001,'registered shaft extends to its visible lower end');
   const hit=sweep(player,p,Math.atan2(e[8],e[10]));
   assert.equal(hit.count,1,'a pair of linked supports only releases once');
   assert.equal(hit.last.id.split(':').slice(0,-1).join(':'),post.id.split(':').slice(0,-1).join(':'));
   rack.tick(.3);supports.getMatrixAt(i+4,matrix);
   assert(Math.abs(matrix.elements[5])<.5,'the branch panel goes down with its supports');
   rack.reset();branchLegs++;
  }
 }
}
assert.equal(layouts,15);
assert.equal(branchLegs,78);

// Shared state can reset without rebuilding every vehicle solver. A loose
// post that arrives after the hit must inherit the existing hinge transform.
{
 const track={},rack=postRegistry(track),car=solver(track),p={x:14,y:3,z:21};
 const joint=hinge(T,track,'late',[14,3,21],1.5,[[14,21,.04]]);
 const batch=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),2);
 const at=new T.Matrix4().makeTranslation(14,4,21);
 batch.setMatrixAt(0,at);batch.setMatrixAt(1,at);
 assert.equal(sweep(car,p,0).count,1);
 rack.tick(1);joint.mount(batch,0);joint.mount(batch,1,true);
 batch.getMatrixAt(0,matrix);assert(matrix.elements[5]<.15);
 batch.getMatrixAt(1,matrix);assert(matrix.equals(at),'concrete foot stays seated');
 rack.reset();batch.getMatrixAt(0,matrix);assert(matrix.equals(at));
 assert.equal(sweep(car,p,0).count,1,'same solver sees the rearmed pole');
 joint.dispose();rack.tick(.2);rack.reset();
 assert(!near(track,p).length);
 batch.getMatrixAt(1,matrix);assert.equal(matrix.elements[5],0,'replaced footing stays retired');
}

{
 const track={length:400,width:6.2,sample:s=>({x:0,y:0,z:s,yaw:0}),surfaceY:()=>0};
 const props=createSkillProps(T,null,track,{placements:[{s:80,side:1,kind:'cone'}]});
 const p=props.markers[0],car=solver(track),other=solver(track,'f40');
 const state={speed:0,postHits:0,lastPostHit:null};
 let points=0;
 const tick=()=>props.update(state,1/120,()=>points++);
 assert(sweep(other,p,0,31));
 tick();assert.equal(points,0,'a rival cannot earn player destruction points');
 assert.equal(props.hitCount,1);
 props.reset(state);
 const above={x:p.x,y:.68,z:p.z,yaw:0};
 const landing=car.apply(above,{...above,y:.48},0,0,.05);
 assert.equal(landing.count,1,'vertical landing on a cone');
 state.lastPostHit=landing.last;state.postHits++;
 tick();tick();assert.equal(points,1);
 props.dispose();
 assert(!near(track,p).length);
}

// Optional local art must not leave both the old and new poles in the grid.
{
 const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'desert',quickArt:true,mesaSample:true});
 await track.furnitureReady;
 const start=track.sample(track.length*.016);
 const old=near(track,start,11).filter(p=>p.id.startsWith('sign:0:'));
 assert.equal(old.length,2);
 const field={ground(x,z){return track.project(x,z).y-.42;}};
 const {root}=dressCanyonRoad(T,scene,{track,field,low:true});
 for(const pole of old)assert(!near(track,pole).some(p=>p.id===pole.id));
 const markers=track.postContactsIn({minX:-600,maxX:600,minZ:-600,maxZ:600}).filter(p=>p.id.startsWith('fruita:'));
 assert.equal(markers.length,5);
 const shield=root.getObjectByName('Fruita / SR-24 Utah beehive route marker');
 const pole=markers.find(p=>p.id.startsWith('fruita:sr24:'));
 assert(sweep(solver(track),{...pole,y:pole.minY},start.yaw));
 postRegistry(track).tick(1);assert(upY(shield)<.2);
 postRegistry(track).reset();assert.equal(upY(shield),1);
}

{
 const track=createTrack(T,null,{circuitId:'akina'}),scene=new T.Scene(),station=81;
 const site={...track.sample(station),key:'hairpin'};
 mountHarunaMirrors(T,scene,track,[{site,station}],true);
 const assembly=scene.getObjectByName('hairpin / pole and convex mirror');
 assert.equal(near(track,site).length,1);
 assert.equal(sweep(solver(track),site,site.yaw).count,1);
 postRegistry(track).tick(1);assert(upY(assembly)<.2);
 postRegistry(track).reset();assert.equal(upY(assembly),1);
}
{
 const track=createTrack(T,null,{circuitId:'bayin',layout:'grand',quickArt:true}),scene=new T.Scene();
 await createTerrain(T,new T.Scene(),track,{low:false}).scansReady;
 const terrain=createTerrain(T,scene,track,{low:true});
 await terrain.scansReady;
 for(let i=0;i<8;i++){
  const parts=scene.getObjectsByProperty('name','gravelSurvey'+i+' / box');
  assert.equal(parts.length,2);
  const p=new T.Vector3();
  parts[0].getMatrixAt(0,matrix);p.setFromMatrixPosition(matrix);
  const [post]=near(track,p);
  assert.equal(post.kind,'stake');
  assert(sweep(solver(track),{x:p.x,y:post.minY,z:p.z},0));
  postRegistry(track).tick(.5);
  for(const part of parts){
   part.getMatrixAt(0,matrix);assert(matrix.elements[5]<.15,'board and stake share the pivot');
  }
 }
}
console.log('Flexible scenery:',legs,'timing legs on',layouts,'layouts,',branchLegs,'junction supports, two-car releases, resets, landings and streamed signs');
