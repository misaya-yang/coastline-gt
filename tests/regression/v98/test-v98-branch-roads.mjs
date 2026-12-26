// Topology and physical mesh checks. The browser pilot exercises actual
// steering and throttle separately (tests/browser/junction-drive.py).
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {offsetPoint,roadSupport,roadAhead} from '../../../src/world/road-network.mjs';
import {createBarrierContact} from '../../../src/driving/barrier-contact.mjs';
import {createRace} from '../../../src/race/race.mjs';
import {createRivals} from '../../../src/race/rivals.mjs';

const scene=new T.Scene(),track=createTrack(T,scene,{circuitId:'yunling',quickArt:true});
const roads=track.branches,through=roads.filter(b=>!b.deadEnd),spur=roads.find(b=>b.deadEnd);
assert.equal(through.length,3);
assert.ok(spur&&!spur.end);
assert.equal(new Set(through.map(b=>b.width)).size,3);
assert.equal(new Set(through.map(b=>b.surface)).size,3);
assert.equal(track.checkpoints.length,5);
for(const id of ['bayin','akina']){
 const old=createTrack(T,null,{circuitId:id});
 assert.equal(old.branches,undefined);
 assert.equal(old.projectMain,undefined);
}

scene.updateMatrixWorld(true);
const decks=[],toes=[];
scene.traverse(o=>{
 if(o.userData.drivingSurface)decks.push(o);
 if(o.userData.verge||o.name.startsWith('Branch embankment /'))toes.push(o);
});
const contact=createBarrierContact(track,{halfLength:2.35,halfWidth:1.05});
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,8);
for(const b of roads){
 const deck=decks.find(o=>o.userData.branchId===b.id);
 assert.equal(deck?.userData.drivingSurface,b.surface);
 assert.ok(b.halfWidth<track.width);
 if(!b.deadEnd)assert.ok(b.end-b.start>b.length+80);
 assert.ok(track.checkpoints.every(s=>s<b.start||s>(b.end??b.start)));
 for(const m of b.mouths){
  assert.equal(track.hasRail(m.at,m.side),false,'do not close the junction');
  assert.ok(!track.barrierFaces(m.at).some(f=>f.side===m.side));
 }
 for(let d=0;d<b.length-3;d+=1.7){
  const p=b.sample(d),q=track.project(p.x,p.z);
  assert.ok(Math.abs(q.lateral)<q.width-.2,'junction counts as a continuous legal road');
  assert.ok(!contact.intersectsBody(p.x,p.z,p.yaw),b.id+' centreline blocked at '+d);
  if(!b.atMouth(d)){
   assert.equal(q.branchId,b.id);assert.ok(Math.abs(q.branchS-d)<.005);
   assert.ok(Math.abs(roadSupport(track,q)-p.y)<.005);
   assert.ok(Math.abs(q.s-b.progressAt(d))<.005);
  }
 }
 // Surface queries agree with the rendered triangles at the angled cut.
 // A raised lip or left-over piece of the main shoulder must fail here.
 for(const m of b.mouths)for(let k=6;k<m.d;k+=4)for(const side of [-.94,0,.94]){
  const d=m.atEnd?b.length-k:k;
  const {x,z}=offsetPoint(b.sample(d),side*b.halfWidth);
  const p=track.project(x,z),y=roadSupport(track,p);
  ray.ray.origin.set(x,y+3,z);
  const slab=ray.intersectObjects(decks)[0],toe=ray.intersectObjects(toes)[0];
  assert.ok(slab&&Math.abs(slab.point.y-y)<.026,b.id+' lip mismatch at '+d);
  assert.ok(!toe||toe.point.y<slab.point.y+.003,b.id+' shoulder overlaps the driving surface at '+d);
 }
 const mid=b.sample(b.length/2),side=offsetPoint(mid,b.halfWidth+3);
 assert.ok(contact.sweep(mid,{...side,yaw:mid.yaw})?.contacts.some(c=>c.id==='branch:'+b.id+':1'));
 const q=track.project(mid.x,mid.z);
 assert.deepEqual(roadAhead(track,q,4),b.sample(q.branchS+4));
}
const end=spur.sample(spur.length),approach=spur.sample(spur.length-10);
assert.ok(spur.halfWidthAt(spur.length-12)>=10);
assert.ok(contact.sweep(approach,end)?.contacts.some(c=>c.id==='end:'+spur.id),'physical end beam');
assert.ok(!contact.intersectsBody(approach.x,approach.z,approach.yaw+Math.PI/2),'turning space');

function pose(road,d){
 const p=road.sample(d),q=track.project(p.x,p.z);
 return {...q,x:p.x,y:roadSupport(track,q),z:p.z,yaw:p.yaw,roadWidth:q.width,speed:24};
}
function follow(race,road,start,end){
 const n=Math.ceil(Math.abs(end-start)/1.2);
 for(let i=1;i<=n&&!race.state.done;i++){
  const car=pose(road,start+(end-start)*i/n);
  race.update(.05,car);
  assert.ok(!race.state.routeBlocked,'legal traversal denied at '+car.s);
  if(road.deadEnd&&car.branchId){assert.ok(!race.state.wrongWay);assert.ok(car.s<=road.start+.01);}
 }
}
function lap(chosen){
 const saved=new Map(),storage={setItem:(k,v)=>saved.set(k,v),getItem:k=>saved.get(k)};
 const race=createRace(track,storage,'route');
 let from=race.start;
 for(const b of chosen){
  follow(race,track,from,b.start);
  const before=race.state.next;
  if(b.deadEnd){
   follow(race,b,0,b.length-12);follow(race,b,b.length-12,0);
  }else follow(race,b,0,b.length);
  assert.equal(race.state.next,before,'no common gate should be awarded on a branch');
  from=b.end??b.start;
 }
 follow(race,track,from,track.length+1);
 assert.equal(race.state.next,track.checkpoints.length);
 assert.ok(race.state.done);
 const record=JSON.parse(saved.get('route'));
 assert.equal(record.splits.length,track.checkpoints.length);
 for(const b of chosen){
  const p=b.sample(b.length/2);
  assert.ok(record.frames.some(f=>Math.hypot(f[1]-p.x,f[3]-p.z)<2),'ghost retains physical path');
 }
 return race.state.time;
}
const baseline=lap([]),short=lap(through);
assert.ok(short<baseline);
assert.ok(lap([spur])>baseline);

// A real coordinate but an invented equivalent station cannot earn a gate.
// Jumping to another road at the same race progress, or resetting to the
// shortcut exit before driving there, must not produce a valid time either.
const trial=createRace(track),b=through[0];
follow(trial,track,trial.start,b.start);follow(trial,b,0,b.length/2);
const middle=pose(b,b.length/2);
trial.update(.05,pose(track,middle.s));
assert.ok(trial.state.routeBlocked);
assert.equal(trial.relocate(b.end),false);
for(const s of [...track.checkpoints,track.length]){
 trial.update(.05,pose(track,s-.3));trial.update(.05,pose(track,s+.3));
}
assert.equal(trial.state.next,0);assert.equal(trial.state.done,false);assert.equal(trial.best,null);
const elapsed=trial.state.time;
trial.relocate(b.start-8);
// R followed by immediate pause must not show race position or completion
// from the middle of a shortcut until the next simulation tick.
assert.ok(Math.abs(trial.state.progress-(b.start-8))<1e-7);
assert.ok(Math.abs(trial.state.lapProgress-(b.start-8-trial.start)/(track.length-trial.start))<1e-7);
assert.equal(trial.state.time,elapsed);
follow(trial,track,b.start-8,track.checkpoints[0]-1);
trial.update(.05,{...pose(track,track.checkpoints[0]+.1),x:middle.x,z:middle.z});
assert.ok(trial.state.routeBlocked);assert.equal(trial.state.next,0);
trial.relocate(trial.state.resetS);
assert.equal(trial.state.routeBlocked,false);

const grid=createRivals(track,{model:'gtr',weather:'rain'});
for(let i=0;i<360*30&&!grid.rivals.every(r=>r.race.state.done);i++){
 grid.update(1/30);
 for(const r of grid.rivals){
  assert.ok(!r.state.branchId&&!r.race.state.routeBlocked);
 }
}
assert.ok(grid.rivals.every(r=>r.race.state.done&&r.race.state.next===track.checkpoints.length));
console.log('Branch deck, swept barriers, common gates, return spur, route validation, ghost and wet grid passed.');
