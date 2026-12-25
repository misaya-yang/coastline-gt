import { archiveURL } from '../support/archive-paths.mjs';
// Deterministic regression for the optional AI grid. Uses the production
// route, vehicle integrator and gate tracker; no browser nor renderer needed.
// `node test-rivals.mjs [dist]` runs the same checks against a built package.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const base=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../',import.meta.url);
const [T,{createTrack},{createRivals},{createVehicle},{settleGrid,freeRecovery}]=await Promise.all([
 import(archiveURL('vendor/three/build/three.module.js',base)),
 import(archiveURL('src/world/track.mjs',base)),import(archiveURL('src/race/rivals.mjs',base)),
 import(archiveURL('src/driving/physics.mjs',base)),import(archiveURL('src/driving/grid-contact.mjs',base))
]);
const seconds=(frames)=>frames/120,dt=1/120;
const modulo=(s,n)=>(s%n+n)%n;
const along=(to,from,n)=>modulo(to-from+n/2,n)-n/2;
const round=(n,k=3)=>+n.toFixed(k);
const ids=(list)=>list.map(r=>r.id);
const crash=(a,b,track)=>Math.abs(along(a.s,b.s,track.length))<3.6&&Math.abs(a.lateral-b.lateral)<1.55;
const around=(tr,s,lateral,speed=0)=>{
 const p=tr.sample(s),sy=Math.sin(p.yaw),cy=Math.cos(p.yaw);
 return {id:'player',s:modulo(s,tr.length),lateral,speed,yaw:p.yaw,x:p.x+cy*lateral,y:tr.surfaceY(s,lateral),z:p.z-sy*lateral,vx:sy*speed,vz:cy*speed};
};
const coords=grid=>grid.rivals.map(({id,state:q})=>({id,s:q.s,lateral:q.lateral,speed:q.speed,x:q.x,y:q.y,z:q.z}));
const spot=(start,track)=>{
 const grid=createRivals(track,{model:'930'});grid.reset(start);
 const positions=coords(grid);
 assert.equal(positions.length,3,'exactly three rivals for the optional four-car grid');
 assert.equal(new Set(positions.map(r=>r.id)).size,3,'stable and distinct rival IDs');
 assert.equal(new Set(grid.rivals.map(r=>r.name)).size,3,'distinct race names');
 for(const [i,r] of positions.entries()){
  assert.ok(Object.values(r).slice(1).every(Number.isFinite),'valid grid position');
  assert.ok(Math.abs(r.lateral)<track.width-1.0&&Math.abs(along(r.s,start,track.length))<25&&r.speed===0,'grid places a stationary car close to start on asphalt');
  assert.ok(!crash(r,around(track,start,0),track),'no initial player spawn overlap');
  for(const other of positions.slice(i+1))assert.ok(!crash(r,other,track),'no initial rival overlap');
 }
 return {grid,positions};
};

const route=createTrack(T);
function lap(){
 const {grid,positions}=spot(8,route);
 const stats=grid.rivals.map(r=>({id:r.id,next:0,marks:[],peak:0,off:0,rail:0,reversal:0,teleportFrames:0,doneAt:null}));
 const parked=Object.freeze(around(route,8,route.width+12));
 assert.ok(stats.every((e,i)=>grid.rivals[i].race.state.time===0),'new grid has zero elapsed time');
 let frame=0;
 for(;frame<120*200&&stats.some(s=>s.doneAt===null);frame++){
  const before=coords(grid);
  grid.update(dt,parked);
  for(const [i,r] of grid.rivals.entries()){
   const q=r.state,race=r.race.state,s=stats[i];
   assert.ok([q.x,q.y,q.z,q.speed,q.s,q.lateral,q.yaw,q.rpm,race.time].every(Number.isFinite),'finite state all lap for '+r.id);
   if(s.doneAt!==null){assert.equal(race.time,s.doneAt,'finish time stays frozen when other cars are still racing');continue;}
   const travel=along(q.s,before[i].s,route.length),move=Math.hypot(q.x-before[i].x,q.z-before[i].z);
   if(move>1.50&&frame>1)s.teleportFrames++;
   if(travel<-.17)s.reversal++;
   if(race.next!==s.next){
    assert.equal(race.next,s.next+1,r.id+' cannot skip or undo a gate');
    const gate=route.checkpoints[s.next];
    assert.ok(before[i].s<=gate+.18&&q.s>=gate-.18&&Math.abs(q.lateral)<route.width+2,r.id+' must actually cross the next gate on road');
    s.marks.push(s.next+1);s.next=race.next;
   }
   s.peak=Math.max(s.peak,q.speed*3.6);
   s.off+=Math.abs(q.lateral)>route.width?.008333333333:0;
   s.rail=Math.max(s.rail,q.impact);
   if(race.done){
    assert.deepEqual(s.marks,[1,2,3,4,5],'finish consumes all real route gates');
    assert.ok(before[i].s>route.length-2&&q.s<2,r.id+' finish records physical return through line');
    s.doneAt=race.time;
   }
  }
 }
 for(const s of stats){
  assert.ok(s.doneAt>60&&s.doneAt<150,'drivers finish a credible lap: '+JSON.stringify(s));
  assert.ok(s.peak>125&&s.peak<255,'credible speeds with the same vehicle: '+JSON.stringify(s));
  assert.ok(s.teleportFrames===0&&s.reversal<5&&s.off<.7&&s.rail<.25,'clean lap without rubber-banding or repeatedly bouncing along a rail: '+JSON.stringify(s));
 }
 const finish=stats.map(s=>s.doneAt).sort((a,b)=>a-b);
 assert.ok(finish[2]-finish[0]>1&&finish[2]-finish[0]<40,'three competitive paces, not a cloned procession');
 assert.deepEqual(ids(grid.rivals),positions.map(p=>p.id),'order/identity of controller array stable through finish');
 grid.reset(8);
 assert.deepEqual(coords(grid),positions,'reset returns identical stationary grid');
 assert.ok(grid.rivals.every(r=>!r.race.state.done&&r.race.state.time===0&&r.race.state.next===0&&r.plan.passAttempts===0),'reset clears progress, finishes, and tactics');
 return {seconds:seconds(frame),stats:stats.map(s=>({...s,doneAt:round(s.doneAt),peak:round(s.peak,1),off:round(s.off),rail:round(s.rail)}))};
}

// Same-lane slower vehicle on a flat wide track. It is an independent test
// fixture and keeps a steady lawful pace; that makes the passing gap measurable.
const strip={length:3000,width:6.2,checkpoints:[380,780,1200,1600,2000],
 sample:s=>({x:0,y:0,z:modulo(s,3000),yaw:0}),surfaceY:()=>0,
 project:(x,z)=>({s:modulo(z,3000),lateral:x,y:0,yaw:0,x:0,z}),hasRail:()=>false};
function traffic(track,start,{speed,delta,limit}){
 const {grid}=spot(start,track);
 const r=[...grid.rivals].sort((a,b)=>along(b.state.s,start,track.length)-along(a.state.s,start,track.length))[0];
 const initial={...r.state};
 const playerBase=initial.s+delta;
 const stats={driver:r.id,clearAt:null,peakOffset:0,targetOffset:0,minGap:Infinity,minSideWhenAbeam:Infinity,overlaps:0,reverse:0,
  modes:new Set(),passAttempts:0,passes:0,yields:0,reacting:0,minClosing:Infinity,bendChecks:0,bendYieldChecks:0,pairOverlaps:0,maxRail:0};
 for(let i=0;i<120*limit;i++){
  const obstacle=Object.freeze(around(track,playerBase+seconds(i)*speed,initial.lateral,speed));
  const old={...obstacle};
  grid.update(dt,obstacle);
  assert.deepEqual(obstacle,old,'AI must never mutate player pose, controls, or clock');
  const q=r.state,p=r.plan,long=along(obstacle.s,q.s,track.length),lat=Math.abs(q.lateral-obstacle.lateral);
  stats.modes.add(p.mode);
  stats.peakOffset=Math.max(stats.peakOffset,lat);
  stats.targetOffset=Math.max(stats.targetOffset,Math.abs(p.targetOffset-initial.lateral));
  stats.minGap=Math.min(stats.minGap,Math.hypot(q.x-obstacle.x,q.z-obstacle.z));
  if(Math.abs(long)<3.6)stats.minSideWhenAbeam=Math.min(stats.minSideWhenAbeam,lat);
  if(crash(q,obstacle,track))stats.overlaps++;
  if(q.speed<-.1)stats.reverse++;
  // No collision resolver in this fixture. Count actual physical avoidance,
  // including among the three opponents, not just behind the designated lead.
  for(let a=0;a<grid.rivals.length;a++)for(let b=a+1;b<grid.rivals.length;b++){
   if(crash(grid.rivals[a].state,grid.rivals[b].state,track))stats.pairOverlaps++;
  }
  stats.maxRail=Math.max(stats.maxRail,...grid.rivals.map(e=>e.state.impact));
  if(q.s>=633&&q.s<=662&&long>0&&long<16){
   stats.bendChecks++;
   if(p.mode==='follow'||p.mode==='yield')stats.bendYieldChecks++;
  }
  if(p.leaderId==='player'||p.mode==='yield'||p.mode==='follow')stats.reacting++;
  if(lat<1.5&&long>0&&long<17)stats.minClosing=Math.min(stats.minClosing,q.speed-obstacle.speed);
  if(long< -6&&stats.clearAt===null)stats.clearAt=seconds(i);
  stats.passAttempts=Math.max(stats.passAttempts,p.passAttempts||0);
  stats.passes=Math.max(stats.passes,p.passes||0);stats.yields=Math.max(stats.yields,p.yields||0);
 }
 return {...stats,modes:[...stats.modes],clearAt:stats.clearAt===null?null:round(stats.clearAt),
  minSideWhenAbeam:Number.isFinite(stats.minSideWhenAbeam)?round(stats.minSideWhenAbeam):null,
  minClosing:Number.isFinite(stats.minClosing)?round(stats.minClosing):null,peakOffset:round(stats.peakOffset),targetOffset:round(stats.targetOffset),minGap:round(stats.minGap),maxRail:round(stats.maxRail)};
}
function contact(){
 const make=(s)=>{const c=createVehicle(strip,{model:'930'});c.reset(s);return c;};
 const player=make(100),bot=make(118),separated=make(118);
 let hit=null;
 for(let i=0;i<120*8&&!hit;i++){
  player.update(dt,{throttle:1});bot.update(dt);separated.update(dt);
  hit=settleGrid([player,bot]);
 }
 assert.ok(hit?.impulse>1&&hit.impulse<=6.5,'same-lane rear contact produces bounded physical impulse');
 assert.ok(player.state.impact>0&&player.state.speed>0&&bot.state.speed>0,'contact transfers speed and updates real telemetry');
 assert.equal(separated.state.speed,0,'uncontacted control did not move');
 const botBump=bot.state.speed;
 const left=make(100),right=make(100);left.state.x=-1.30;right.state.x=1.30;
 for(let i=0;i<120*3;i++){
  left.update(dt,{throttle:.6});right.update(dt,{throttle:.8});
  assert.equal(settleGrid([left,right]),null,'safe 2.6m side-by-side pass is not mistaken for a collision');
 }
 const near=381,blocked=Object.freeze(around(route,near,0)),lo=380.35,hi=392;
 const safe=freeRecovery(route,near,lo,hi,[blocked]);
 assert.ok(safe>=lo&&safe<=hi&&Math.abs(safe-near)>=4.0&&Math.abs(safe-near)<=12,'nearby recovery chooses a safe slot within the legal segment');
 assert.equal(freeRecovery(route,near,lo,hi,[]),near);
 return {impulse:round(hit.impulse),rivalSpeedAfterContact:round(botBump),sideBySide:'no contact',recoveryM:[near,safe]};
}
const freeLap=lap();
const replay=lap();assert.deepEqual(replay,freeLap,'same initial conditions and inputs reproduce every finishing time');
const pass=traffic(strip,20,{speed:4.5,delta:13,limit:17});
const tighter=traffic({...strip,width:3.2},20,{speed:3.5,delta:11,limit:9});
const openingRoad=traffic(route,45,{speed:10,delta:16,limit:18});
const hairpin=traffic(route,570,{speed:5.5,delta:16,limit:24});
const result={freeLap,wideStraight:pass,narrowStraight:tighter,openingRoad,hairpin,contact:contact()};
console.log('AI driver QA (actual integrator / road and gate sequence):',JSON.stringify(result,null,2));
assert.ok(pass.modes.includes('pass')&&pass.passAttempts>0&&pass.clearAt>2&&pass.clearAt<15&&pass.minSideWhenAbeam>=1.55&&pass.overlaps===0&&pass.reverse===0,
 'wide gap should result in a physical pass, using lateral space rather than driving through the other car');
assert.ok(tighter.reacting>20&&tighter.reverse===0&&tighter.overlaps===0&&tighter.minGap>2.8,
 'when space is constrained, the driver must yield/follow or pass with physical clearance, never run through the slower car');
assert.ok(openingRoad.modes.includes('pass')&&openingRoad.clearAt>2&&openingRoad.clearAt<16&&openingRoad.minSideWhenAbeam>1.6&&openingRoad.overlaps===0&&openingRoad.pairOverlaps<5,
 'pack also passes a slower player on the real road, not just a synthetic straight');
assert.ok(hairpin.bendChecks>=40&&hairpin.bendYieldChecks/hairpin.bendChecks>.85&&hairpin.overlaps===0&&hairpin.maxRail<.22,
 'tight hairpin delays risky side-by-side before the next passing window');
