import { archiveURL } from '../support/archive-paths.mjs';
// Robot strategy only: real track + shared dynamics, no renderer or snap-to-track.
// Run: node test-rival-foundation.mjs [dist]
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const base=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../',import.meta.url);
const [T,{createTrack},{createRivals,RIVAL_PACES}]=await Promise.all([
 import(archiveURL('vendor/three/build/three.module.js',base)),
 import(archiveURL('src/world/track.mjs',base)),import(archiveURL('src/race/rivals.mjs',base))]);
const real=createTrack(T),h=1/120,wrap=(x,n)=>((x%n)+n)%n;
const dist=(a,b,n)=>wrap(a-b+n/2,n)-n/2;
const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
const rounded=x=>Math.round(x*1000)/1000;
const straight={length:3000,width:6.2,checkpoints:[380,780,1200,1600,2000],
 sample:s=>({x:0,y:0,z:wrap(s,3000),yaw:0}),surfaceY:()=>0,
 project:(x,z)=>({s:wrap(z,3000),lateral:x,y:0,yaw:0,x:0,z}),hasRail:()=>false};
function pose(track,s,lateral,speed=0,yawOffset=0){
 const p=track.sample(s),si=Math.sin(p.yaw),co=Math.cos(p.yaw);
 return {s:wrap(s,track.length),x:p.x+co*lateral,z:p.z-si*lateral,y:track.surfaceY(s,lateral),
  roadYaw:p.yaw,yaw:p.yaw+yawOffset,lateral,speed,vx:speed*si,vz:speed*co};
}
function position(r){const {s,x,y,z,lateral,yaw,speed}=r.state;return {s,x,y,z,lateral,yaw,speed};}
function lap(pace,model,partition=[h],distantPlayer=false){
 const grid=createRivals(real,{pace,model}),notes=grid.rivals.map(r=>({id:r.id,at:null,highest:0,impact:0,off:0,move:0,mark:0}));
 const player=distantPlayer?Object.freeze(pose(real,45,41,22)):undefined;
 let count=0;
 for(;count<14400&&notes.some(e=>e.at===null);){
  for(const dt of partition){
   const old=grid.rivals.map(position);grid.update(dt,player);count+=dt/h;
   for(const [i,r] of grid.rivals.entries()){
    const q=r.state,now=r.race.state,n=notes[i];
    if(n.at!==null){assert.equal(now.time,n.at,'frozen finish time');continue;}
    assert.ok([q.x,q.y,q.z,q.speed,q.s,q.lateral,q.yaw].every(Number.isFinite));
    assert.ok(now.next>=n.mark&&now.next<=n.mark+1,'no skipped or lost gate');
    n.mark=now.next;n.highest=Math.max(n.highest,q.speed);n.impact=Math.max(n.impact,q.impact);
    n.move=Math.max(n.move,Math.hypot(q.x-old[i].x,q.z-old[i].z)/Math.max(h,dt));
    if(Math.abs(q.lateral)>real.width)n.off+=dt;
    if(now.done){assert.equal(now.next,5);n.at=now.time;}
   }
  }
 }
 assert.ok(notes.every(n=>n.at>65&&n.at<120&&n.impact<.13&&n.off<.45&&n.move<70),JSON.stringify({pace,model,notes}));
 return {all:notes.map(n=>rounded(n.at)),exact:notes.map(n=>n.at),last:grid.rivals.map(position)};
}
const timings={};
for(const model of ['930','svj']){
 timings[model]={};
 const results=RIVAL_PACES.map(pace=>lap(pace,model).all.sort((a,b)=>a-b));
 for(const [i,tier] of RIVAL_PACES.entries())timings[model][tier]=results[i];
 assert.ok(results[0][0]>results[1][2]+3&&results[1][0]>results[2][2]+1.0,'non-overlapping pace tiers: '+JSON.stringify(results));
}
const baseline=lap('sport','930');
assert.deepEqual(lap('sport','930',[h/2,h/2],true),baseline,'fixed-step deterministic lap, with no distance-to-player multiplier');
assert.equal(createRivals(real).pace,'sport');assert.equal(createRivals(real,{pace:'unexpected'}).pace,'sport');
// The original grid held Nina indefinitely when the user stayed on the line.
const idleGrid={};
for(const pace of RIVAL_PACES){
 const grid=createRivals(real,{pace}),player=Object.freeze(pose(real,8,0)),before={...player};
 let clear=null,minSide=Infinity;const nina=grid.rivals.find(r=>r.id==='nina');
 for(let i=0;i<120*21;i++){
  grid.update(h,player);
  for(const r of grid.rivals){
   const {s,lateral}=r.state;
   if(Math.abs(dist(s,player.s,real.length))<4.20)minSide=Math.min(minSide,Math.abs(lateral-player.lateral));
  }
  if(nina.state.s>14&&nina.state.s<50&&clear===null)clear=i*h;
 }
 assert.deepEqual(player,before);
 assert.ok(clear>5&&clear<17&&minSide>1.98&&grid.rivals.every(r=>r.state.s>180),
  'stationary grid bypass without contact: '+JSON.stringify({pace,clear,minSide,nina:nina.state.s}));
 idleGrid[pace]={bypassSecond:rounded(clear),minimumLateralM:rounded(minSide)};
}

function place(track,s,lateral,yawOff=0){
 const grid=createRivals(track);grid.reset(s+20);const r=grid.rivals[0];
 // Test fixture places a stunned car before observing controller updates.
 r.vehicle.reset(s);Object.assign(r.state,pose(track,s,lateral,0,yawOff));r.race.reset(s);
 return {grid,r};
}
function observe(track,{grid,r},seconds,obstacles=()=>[],player=()=>undefined){
 const seen=new Set(),first={},data={maxStep:0,maxTurn:0,impact:0,contacts:0,wallCrossings:[],early:null,before:null,rejoined:null};
 for(let i=0;i<Math.round(seconds/h);i++){
  const time=i*h,old=position(r),acts=obstacles(time),playerState=player(time);
  grid.update(h,playerState,acts);
  const q=r.state,mode=r.plan.mode;seen.add(mode);if(first[mode]===undefined)first[mode]=time;
  data.maxStep=Math.max(data.maxStep,Math.hypot(q.x-old.x,q.z-old.z));
  data.maxTurn=Math.max(data.maxTurn,Math.abs(angle(q.yaw,old.yaw)));
  data.impact=Math.max(data.impact,q.impact);
  if(i===3*120)data.early=position(r);
  if(i===5.5*120)data.before=position(r);
  if(r.plan.rejoins&&data.rejoined===null)data.rejoined=time;
  else if(data.rejoined===null)assert.equal(q.boostActive,false,'do not boost while waiting/turning across traffic');
  if(track===real){
   const prior=track.barrierFaces(old.s);
   for(const f of track.barrierFaces(q.s)){
    const before=prior.find(k=>k.id===f.id);
    if(before&&(f.side*old.lateral>before.mid)!==(f.side*q.lateral>f.mid))
     data.wallCrossings.push({s:q.s,from:old.lateral,to:q.lateral});
   }
  }
  for(const e of [...acts,...(playerState?[{state:playerState}]:[])]){
   const p=e.state??e,d=angle(q.yaw,q.roadYaw),ql=Math.abs(Math.cos(d))*2.00+Math.abs(Math.sin(d))*.79,qw=Math.abs(Math.cos(d))*.79+Math.abs(Math.sin(d))*2.00;
   if(Math.abs(dist(p.s,q.s,track.length))<(e.halfLength??2.03)+ql&&Math.abs(q.lateral-p.lateral)<(e.halfWidth??.85)+qw)data.contacts++;
  }
 }
 assert.ok(data.maxStep<.72,'no teleport: '+JSON.stringify(data));
 assert.ok(data.maxTurn<.09,'no snapped facing: '+JSON.stringify(data));
 return {...data,modes:[...seen],first,end:position(r),plan:{...r.plan}};
}
const fixed=(track,id,s,d,halfWidth)=>Object.freeze({id,halfWidth,fixed:true,state:Object.freeze(pose(track,s,d))});
const bar=fixed(straight,'blocked-all-lanes',77,0,5.9);
const hold=observe(straight,place(straight,62,0),19,t=>t<8?[bar]:[]);
assert.equal(hold.contacts,0);assert.ok(hold.before.s<71&&hold.before.speed<.8&&hold.before.speed>=0&&hold.end.s>139);
assert.ok(hold.modes.includes('follow'),'wait until real space opens, do not shoulder-hop a full road blockage');
const noShoulderHop=observe(straight,place(straight,62,0),23,()=>[bar]);
assert.ok(noShoulderHop.end.s<71&&noShoulderHop.end.speed<.1&&Math.abs(noShoulderHop.end.lateral)<straight.width);
assert.equal(noShoulderHop.contacts,0);
const waiting=observe(straight,place(straight,48,7.1,.1),20,t=>t<6?[fixed(straight,'merge-corridor',52,4,1.6)]:[]);
assert.ok(waiting.rejoined>6&&waiting.rejoined<16&&waiting.contacts===0&&waiting.modes.includes('rejoin-wait'));
assert.ok(waiting.before.lateral>6.7&&Math.abs(waiting.before.speed)<.15,'does not enter blocked lane while waiting');
const fromField=observe(straight,place(straight,48,34,.1),22);
// Exact regression at 3s exercises the original 1.9s auto-recover threshold.
// A 5.5s minimum would penalize a physically *faster* return; the every-tick
// translational/rotation continuity gate above still rejects any teleport.
assert.ok(fromField.early.lateral>27&&fromField.rejoined>7&&fromField.rejoined<22,'leave deep outfield through normal pedals, not auto reset');
const spin=observe(straight,place(straight,48,4.5,2.88),22);
assert.ok(spin.rejoined>2&&spin.rejoined<17&&Math.abs(spin.end.lateral)<4.5&&spin.plan.recoveries>=1,'spin recovery drives a bounded arc');
const rail=observe(real,place(real,270,9.6),24);
assert.ok(rail.modes.includes('rejoin-skirt')&&rail.rejoined>4&&rail.rejoined<22&&rail.impact<.12);
assert.equal(rail.wallCrossings.length,0,'cannot cut inside through an active guardrail');
const summary=r=>({rejoin:r.rejoined==null?null:rounded(r.rejoined),modes:r.modes,maxStep:rounded(r.maxStep),
 contacts:r.contacts,peakImpact:rounded(r.impact),lastRoadM:rounded(r.end.s)});
console.log(JSON.stringify({speedTiersSeconds:timings,sameFixedStep:true,idleGrid,
 allLanesTemporary:summary(hold),allLanesPermanent:summary(noShoulderHop),shoulderYield:summary(waiting),
 openField:summary(fromField),spin:summary(spin),activeRail:summary(rail)},null,2));
