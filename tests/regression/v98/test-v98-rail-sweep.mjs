import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {GAME_CATALOG} from '../../../src/catalog/game-catalog.mjs';
import {grandRoute} from '../../../assets/track/grand-routes.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createBarrierContact} from '../../../src/driving/barrier-contact.mjs';
import {createVehicle,VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';

// A diagonal door scrape on a flared end. The driver moves away from the
// long face but INTO its last vertex. Begin 5 mm off the physical hull,
// inside the 25 mm sweep margin. At 120 Hz the step is about 174 km/h.
let attempts=0,checked=0,branches=0,layouts=0;
function scrape(track,p,k,f,{half,span,hull,model}){
 const cap=p.edges[k],face=p.edges[f];
 const vertex=p.vertices[f===0?(k===1?1:0):(k===1?2:3)];
 const x=.82*face.nx+.6*cap.nx,z=.82*face.nz+.6*cap.nz;
 const nx=x/Math.hypot(x,z),nz=z/Math.hypot(x,z);
 const sign=Math.sign(-nz*face.nx+nx*face.nz),fx=-nz*sign,fz=nx*sign;
 attempts++;
 const pose=(off,along,turn=0)=>({
  x:vertex.x+nx*(half+off)+fx*along,z:vertex.z+nz*(half+off)+fz*along,
  yaw:Math.atan2(fx,fz)+sign*turn
 });
 const a=pose(.005,-.48),b=pose(-.04,-.08),out=pose(.07,-.88);
 const overlaps=q=>hull.intersectsBody(q.x,q.z,q.yaw,0);
 // Some caps meet another run in a closed corner. Don't start inside it
 // or require the vehicle to back out through the second beam.
 if(overlaps(a)||overlaps(out))return;
 const id=[track.circuitId,track.layout,p.id,cap.kind,face.kind,model].join('/');
 assert.ok(overlaps(b),id+' fixture must enter the beam');
 const hit=hull.slide(a,b);
 assert.ok(hit&&!overlaps(hit),id+' corner missed the moving car side');
 assert.ok((hit.x-vertex.x)*nx+(hit.z-vertex.z)*nz>=half-1e-6,id+' vertex in door');
 // A second cap may enter the sweep margin at a merge. Only that other
 // beam is allowed to oppose a movement away from this one.
 const release=hull.sweep(a,out);
 assert.ok(!release?.contacts.some(c=>c.id===p.id),id+' release caught by the wrong face');
 const inward=pose(.005,-.48,-.025);
 assert.ok(overlaps(inward),id+' rotation fixture');
 const stop=hull.slide(a,inward);
 assert.ok(stop&&!overlaps(stop),id+' corner entered during rotation');
 const r=Math.hypot(half,span)+.5;
 const others=track.barrierSegmentsIn({minX:a.x-r,maxX:a.x+r,minZ:a.z-r,maxZ:a.z+r});
 if(others.every(other=>other.id===p.id)){
  assert.equal(hull.slide(a,out),null,id+' blocked release');
  assert.equal(hull.slide(a,pose(.005,-.48,.025)),null,id+' cannot rotate away');
 }
 checked++;
}

function keyboard(track){
 // Actual inputs. A shallow side scrape at the start of the right-hand
 // steel at 2118 m used to consume almost an entire step of forward
 // movement, leaving the HUD at 44 km/h with no impact or scrape cue.
 const car=createVehicle(track,{model:'930',autoRecover:false}),q=car.reset(2098.4);
 let contact=false;
 for(let tick=0;tick<435;tick++){
  const {x,z}=q;
  car.update(1/120,{digitalSteer:true,roadSteering:true,throttle:tick<410?1:0,
   steer:tick<28?0:tick<174?-1:tick<390?1:0,brake:tick>=410?1:0});
  if(tick>360){
   const measured=Math.hypot(q.x-x,q.z-z)*120;
   assert.ok(Math.abs(measured-q.speed)<1,'scrape swallowed the tangent step');
   if(q.railContact===1&&q.impactMaterial==='rail')contact=true;
  }
 }
 assert.ok(contact&&q.speed>10&&q.lateral<5,'right scrape followed by driver recovery');
}

function quayBacks(track,hull){
 // Sample the actual outside corners of every nine-vertex concrete
 // section. The ordinary steel contact ends 33 cm short of these.
 const curb=track.root.getObjectByName('Meridian / freight viaduct edge beams');
 const pos=curb.geometry.attributes.position;
 for(let i=7;i<pos.count;i+=9){
  const x=pos.getX(i),z=pos.getZ(i);
  const near=track.barrierSegmentsIn({minX:x-.001,maxX:x+.001,minZ:z-.001,maxZ:z+.001});
  assert.ok(near.some(p=>p.type==='wall'&&p.vertices.some(v=>Math.hypot(x-v.x,z-v.z)<.0001)),
   'concrete back missing from the world hull');
 }
 for(const side of [-1,1]){
  const p=track.sample(80);
  const at=d=>({x:p.x+side*d*Math.cos(p.yaw),z:p.z-side*d*Math.sin(p.yaw),yaw:p.yaw});
  const hit=hull.slide(at(9.87),at(9.4));
  assert.ok(hit?.planes.some(n=>n.type==='wall'),'back of concrete must stop the car before steel');
 }
}

for(const {id:circuitId} of GAME_CATALOG.circuits){
 for(const layout of grandRoute(circuitId)?['classic','grand']:['classic']){
  const t=createTrack(T,circuitId==='city'?new T.Scene():null,{circuitId,layout,quickArt:true});
  const pieces=t.barrierSegmentsIn({minX:-1e5,minZ:-1e5,maxX:1e5,maxZ:1e5});
  const cars=GAME_CATALOG.cars.map(({physicsModel:model})=>{
   const {half,span}=VEHICLE_DYNAMICS[model];
   return {model,half,span,hull:createBarrierContact(t,{halfWidth:half,halfLength:span})};
  });
  const before=checked;
  for(const p of pieces){
   if(p.id.startsWith('quay:'))continue; // continuous steel on the inside, tested from the back below
   for(const k of [1,3])if(p.edges[k].exposed){
    for(const f of [0,2])for(const car of cars)scrape(t,p,k,f,car);
   }
  }
  assert.ok(checked>before,'no tested guardrail ends on '+circuitId+'/'+layout);
  const {hull}=cars.find(c=>c.model==='svj');
  if(circuitId==='city')quayBacks(t,hull);
  for(const b of t.branches??[]){
   for(const m of b.mouths){
    const at=d=>b.sample(m.atEnd?b.length-d:d);
    for(let d=0;d<m.d+5;d+=.85){
     const a=at(d),z=at(d+.85);
     assert.equal(hull.slide(a,z),null,b.id+' blocked fork');
     assert.equal(hull.slide(z,a),null,b.id+' blocked return');
    }
   }
   branches++;
  }
  if(circuitId==='desert'&&layout==='grand')keyboard(t);
  layouts++;
 }
}
assert.ok(checked>attempts*.85&&branches>=10);
console.log(`${checked} car and rail corner sweeps across ${layouts} layouts, ${branches} branch roads clear in both directions.`);
