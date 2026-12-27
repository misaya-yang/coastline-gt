import assert from 'node:assert/strict';
import {createSolidGrid} from '../../../src/world/solid-grid.mjs';
import {createSolidContact} from '../../../src/driving/solid-contact.mjs';
import {createVehicle,VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';
import {createTelemetry} from '../../../src/race/race-telemetry.mjs';

const pose=(x,z,yaw=0,y=0)=>({x,y,z,yaw});
const grid=createSolidGrid(),detector=createSolidContact({worldSolids:grid},{halfWidth:1,halfLength:2});
const near=(actual,expected,margin=.0001)=>assert.ok(Math.abs(actual-expected)<margin,actual+' vs '+expected);
let builds=0;
grid.defer(0,4,.06,()=>{
 builds++;
 grid.circle('pole',0,4,.06,-.2,7,'signal mast');
},1);
assert.equal(detector.sweep(pose(0,-9),pose(0,-8)),null);
assert.equal(builds,0);
const mast=detector.sweep(pose(0,-25),pose(0,35));
near(mast.t,(25+4-2-.06)/60);
near(mast.nz,-1);
assert.equal(builds,1);
assert.equal(detector.sweep(pose(1.061,-25),pose(1.061,35)),null,'no broad circle around a narrow pole');
assert.equal(detector.sweep(pose(0,1.94),pose(0,-3)),null,'reverse away from the pole');
assert.equal(detector.sweep(pose(0,10),pose(0,-10)).nz,1);
assert.equal(builds,1);
assert.equal(detector.sweep(pose(0,4,0,7),pose(0,4,0,7)),null,'no contact when above the pole');
const corner=detector.sweep(pose(-1.55,2.6),pose(-1.55,2.6,Math.PI/2));
assert(corner&&corner.t>0&&corner.t<1,'both end poses clear but rotating bumper hits the pole');

grid.hull('wall',[19,8,18,-2,19,-2,18,8,19,8],-.2,3,'yard wall');
const wall=detector.slide(pose(13,-1),pose(23,6),26,18);
near(wall.x,17,.002);
near(wall.z,6);
near(wall.vx,0);
near(wall.vz,18);
assert.equal(wall.hit.object.kind,'wall');
assert.equal(grid.query({minX:16,minZ:-80,maxX:25,maxZ:80}).length,1,'deduplicate multi-cell rectangle');
assert.equal(detector.sweep(pose(17,0),pose(16,1)),null,'do not stick on a wall');
grid.hull('rock',[31,-2,34,0,31,2],0,1,'triangular toe');
assert.equal(detector.sweep(pose(34.8,4),pose(34.6,3.5)),null,'outside actual rock but inside its rectangular bounds');
const low=pose(33,0);
assert(detector.sweep(low,low));
assert.equal(detector.sweep(pose(30,0,0,1.1),pose(36,0,0,1.1)),null,'pass over the rock');
grid.hull('building',[38,-10,42,-10,42,10,38,10],3.8,4.1,'overhead deck');
assert.equal(detector.sweep(pose(40,-9),pose(40,9)),null);
assert.equal(grid.hull('wall',[1,1,1,1,1,1],0,3,'collapsed'),null);

// A cold re-entry (for instance a reverse run or a rival many bends
// behind) must reconstruct a terrain leaf but never duplicate its parent.
{
 const cells=createSolidGrid(null,{cacheLimit:1});
 let parent=0,leaf=0;
 const visit=x=>cells.query({minX:x-.2,minZ:-1,maxX:x+.2,maxZ:1});
 cells.defer(0,0,36,()=>{
  parent++;
  cells.defer(0,0,1,()=>{
   leaf++;
   cells.hull('rock',[-.1,-2,.1,-2,.1,2,-.1,2],0,1,'cut at cell boundary');
   cells.circle('rock',0,0,.15,0,.6,'toe');
  });
 });
 assert.equal(visit(0).length,2);
 for(let i=0;i<200;i++)assert.equal(visit(100).length,0);
 assert.equal(cells.size,0);
 assert.equal(visit(0).length,2);
 assert.equal(parent,1);assert.equal(leaf,2);
 assert.equal(cells.counts.rock,2);
}
// More than one leaf can enter the swept box in one step. Single-leaf
// retirement would grow unbounded on repeated approaches to large banks.
{
 const cache=createSolidGrid(null,{cacheLimit:64});
 for(let i=0;i<400;i++){
  const x=i*36;
  for(let j=0;j<6;j++)cache.defer(x,j,.2,()=>cache.circle('rock',x,j,.2,0,.9,'bank'));
  assert.equal(cache.query({minX:x-1,maxX:x+1,minZ:-1,maxZ:6}).length,6);
 }
 assert.ok(cache.size<=6*130,'retain only the warm working set above budget');
 assert.equal(cache.query({minX:-1,maxX:1,minZ:-1,maxZ:6}).length,6);
}
// A 10% grade changes clearance at the front and the rear in opposite
// directions. Test the low end of a headwall, and the safe side of it.
{
 const blocks=createSolidGrid(),collision=createSolidContact({worldSolids:blocks},{halfWidth:1,halfLength:2});
 blocks.hull('wall',[-1,2,1,2,1,2.4,-1,2.4],-.9,.10,'downhill toe');
 const start={...pose(0,-.2),roadPitch:Math.atan(-.1)};
 assert.equal(collision.sweep(start,pose(0,.2,0,-.04)).object.kind,'wall');
 assert.equal(collision.sweep({...start,roadPitch:Math.atan(.1)},pose(0,.2,0,.04)),null);
 assert.equal(collision.sweep(pose(0,-.2),pose(0,.2)),null);
}
function straight(){
 return {width:6.2,length:800,sample:s=>pose(0,s),surfaceY:()=>0,hasRail:()=>false,
  project:(x,z)=>({s:z,lateral:x,y:0,yaw:0})};
}
for(const [model,spec] of Object.entries(VEHICLE_DYNAMICS)){
 for(const weather of ['clear','rain']){
  const track=straight(),car=createVehicle(track,{model,weather});
  // As at browser launch, the player can be constructed before the scenery.
  track.worldSolids=createSolidGrid(track);
  const r=.28,first=205-r-spec.span;
  track.worldSolids.circle('trunk',0,205,r,-.1,8,'trunk on the test line');
  const summary=createTelemetry();
  let peak=0,speed=0,contact=null;
  for(let i=0;i<2100;i++){
   const input=contact===null||i<contact+120?{throttle:1,boost:true}:{brake:1};
   const q=car.update(1/120,input);
   summary.tick(q,1/120);
   if(q.solidHits&&contact===null)contact=i;
   assert.ok(q.z<first+.0001,model+' passed through a tree');
   peak=Math.max(peak,q.impact);speed=Math.max(speed,q.speed);
   if(contact&&i>contact+540)break;
  }
  assert.ok(speed>35&&peak>.95);
  assert.equal(car.state.impactMaterial,'trunk');
  assert.equal(car.state.solidHits,1,'holding throttle against a trunk must not count as repeated strikes');
  assert.equal(summary.snapshot().contacts,1);
  assert.equal(summary.snapshot().rail,0);
  assert.ok(car.state.speed<0&&car.state.z<first-4,model+' can back out');
  car.reset();
  assert.equal(car.state.solidHits,0);assert.equal(car.state.lastSolidHit,null);
  const y=car.state.z;
  track.worldSolids.circle('pole',0,y+spec.span+.13,.08,0,4,'test pole');
  car.trafficContact(0,1,.2,0);
  assert.equal(car.state.z,y,'a rival cannot push this car through the post');
 }
}
console.log('Rigid scenery: continuous sweeps, vertical clearance, rotation, scraping, reversal, traffic and all 8 cars dry/wet passed.');
