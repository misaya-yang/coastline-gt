// Geometric checks for Haruna's independent east/west alignment. Actual
// input-driven full laps live in tests/browser/junction-drive.py.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {decodeTraverse} from '../../../assets/terrain/haruna-traverse/land.mjs';
import {decodeHarunaHardware,mountHarunaHardware} from '../../../assets/track/haruna/road-hardware.mjs';
import * as T from '../../../vendor/three/build/three.module.js';
import {createTrack} from '../../../src/world/track.mjs';
import {offsetPoint,roadSupport} from '../../../src/world/road-network.mjs';
import {createBarrierContact} from '../../../src/driving/barrier-contact.mjs';
import {createVehicle} from '../../../src/driving/physics.mjs';

const classic=createTrack(T,null,{circuitId:'akina'});
assert.deepEqual(classic.gutterRanges.map(q=>[Math.round(q.apex*1000),q.side,q.maxDepth]),[
 [480902,1,.108],[826032,-1,.119],[1153238,1,.112],[1484047,-1,.127],[1830540,1,.117]
]);
assert.equal(classic.gradeBoards,undefined);
const scene=new T.Scene();
const road=createTrack(T,scene,{circuitId:'akina',layout:'grand',quickArt:true});
const bytes=file=>readFileSync(new URL('../../../assets/'+file,import.meta.url));
const terrain=decodeTraverse(T,gunzipSync(bytes('terrain/haruna-traverse/ridge-low.bin.gz')));
road.conformShoulderToGround(terrain.ground,{groundVertexAt:terrain.vertexAt});
const parts=decodeHarunaHardware(T,Uint8Array.from(bytes('track/haruna/hardware.bin')).buffer);
mountHarunaHardware(T,road.root,road,parts);
assert.equal(road.harunaHardware.grates.length,18);
for(const {s,d,y,roll} of road.harunaHardware.reflectors){
 const rail=road.barrierFaces(s).find(f=>f.side===Math.sign(d));
 assert.ok(rail&&Math.abs(rail.mid-Math.abs(d)-.057)<.002);
 assert.equal(roll,Math.PI);
 assert.ok(Math.abs(y-.071-road.sample(s).y-.56)<.002);
}
const decks=[],toes=[];
scene.updateMatrixWorld(true);
scene.traverse(o=>{
 if(o.userData.drivingSurface)decks.push(o);
 if(o.userData.verge||o.name.startsWith('Branch embankment /'))toes.push(o);
});
const banks=toes.filter(o=>o.userData.branchId);
assert.equal(banks.length,2);
for(const o of banks){
 const {position:p,vergeContact:contact}=o.geometry.attributes;
 let outer=0;
 for(let i=0;i<p.count;i++)if(contact.getX(i)===1){
  assert.ok(p.getY(i)<terrain.ground(p.getX(i),p.getZ(i)),'bank ends above the terrain');
  outer++;
 }
 assert.ok(outer>500);
}
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0),0,6);
function slabAt(p,expected){
 ray.ray.origin.set(p.x,expected+2,p.z);
 const top=ray.intersectObjects(decks)[0],toe=ray.intersectObjects(toes)[0];
 assert.ok(top&&Math.abs(top.point.y-expected)<.026,'wheel support must follow the actual road mesh');
 assert.ok(!toe||toe.point.y<top.point.y+.003,'shoulder protrudes through asphalt');
 return top.object.userData.drivingSurface;
}

// Distinguish a sustained descent and return from an isolated tall peak.
let down=0,up=0;
for(let s=0;s<road.length-10;s+=10){
 const a=road.sample(s),b=road.sample(s+10),slope=(b.y-a.y)/Math.hypot(b.x-a.x,b.z-a.z);
 if(s<4210&&slope<-.05)down+=10;
 if(s>4210&&slope>.05)up+=10;
 assert.ok(Math.abs(slope)<.14);
}
assert.ok(down>3700&&up>3700);
assert.deepEqual(road.gradeBoards.map(b=>b.grade),[-7,-11,10]);
assert.deepEqual(road.gutterRanges.map(g=>g.side),[-1,1,-1,1,-1,-1,1,1,-1]);
for(const q of road.gutterRanges){
 const p=road.sample(q.apex),y=road.surfaceY(q.apex,q.center);
 assert.ok(road.surfaceY(q.apex,-q.center)-y>.10);
 assert.equal(slabAt(offsetPoint(p,q.center),y),'channel');
}
const body=createBarrierContact(road,{halfWidth:1.05,halfLength:2.35});
assert.deepEqual(road.branches.map(b=>b.surface),['wornAsphalt','packedGravel']);
for(const b of road.branches){
 assert.ok(b.end-b.start>b.length+300);
 assert.ok(road.checkpoints.every(s=>s<b.start||s>b.end));
 assert.ok(road.practiceSections.every(p=>p.end<b.start||p.start>b.end));
 for(const m of b.mouths){
  assert.ok(!road.hasRail(m.at,m.side));
  for(let k=5;k<m.d;k+=5)for(const side of [-.95,0,.95]){
   const pos=offsetPoint(b.sample(m.atEnd?b.length-k:k),side*b.halfWidth);
   slabAt(pos,roadSupport(road,road.project(pos.x,pos.z)));
  }
 }
 let previous=b.surfaceY(0);
 for(let d=1;d<b.length;d++){
  const p=b.sample(d),q=road.project(p.x,p.z),height=roadSupport(road,q);
  assert.ok(Math.abs(height-previous)<.16,'vertical lip at '+b.id+' '+d);
  previous=height;
  assert.ok(Math.abs(q.lateral)<q.width-.2);
  assert.ok(!body.intersectsBody(p.x,p.z,p.yaw),'blocked '+b.id+' '+d);
  if(!b.atMouth(d))assert.equal(q.branchId,b.id);
 }
 const mid=b.sample(b.length/2);
 assert.equal(slabAt(mid,mid.y),b.surface);
}

// The forest road shares race progress, but no physical channels, with
// the tight pair of main-road hairpins. Place a car on its gravel edge.
const ridge=road.branchById.get('ridge');
const point=offsetPoint(ridge.sample(220),3.02),q=road.project(point.x,point.z);
assert.ok(road.gutterAt(q.s));
const vehicle=createVehicle({...road,gutterAt(){assert.fail('sampled the other road’s channel');}},{model:'gtr'});
vehicle.reset(q.s);
Object.assign(vehicle.state,q,point,{y:roadSupport(road,q),roadYaw:q.yaw,roadWidth:q.width});
vehicle.update(1/60);
assert.equal(vehicle.state.roadSurface,'packedGravel');
assert.equal(vehicle.state.gutterContact,false);
console.log('Twin Ridges slopes, grade plates, surveyed channels, open forks and separate tyre contacts passed.');
