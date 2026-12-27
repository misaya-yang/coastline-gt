import assert from 'node:assert/strict';
import {CatmullRomCurve3,Vector3} from '../../../vendor/three/build/three.module.js';
import {GAME_CATALOG as catalog,GAME_PROVIDERS as providers} from '../../../src/catalog/game-catalog.mjs';
import {selectionHref,readSelection} from '../../../src/app/selection.mjs';
import {PRACTICE_SECTIONS} from '../../../src/race/practice.mjs';
import {createSkillChain} from '../../../src/race/skill-chain.mjs';
import {createTelemetry} from '../../../src/race/race-telemetry.mjs';
import {sectorBook} from '../../../src/race/sector-book.mjs';
import {TOUR_STOPS,TOUR_KEY,createTourBook,matchesTour,tourTarget} from '../../../src/race/tour-book.mjs';

const T={CatmullRomCurve3,Vector3};
const archive=new Map([['coast-gt-lap-930-v1','untouched']]);
let writes=0;
const storage={getItem:key=>archive.get(key)??null,setItem(key,raw){assert.equal(key,TOUR_KEY);archive.set(key,raw);writes++;}};
const tracks=new Map();
const home={carId:'930',circuitId:'ginestre',quality:'high',grip:'advanced',manual:true};
// The road wraps through ±pi. Holding the wheel through one hairpin,
// re-driving it or oscillating on a straight must not create extra awards.
function trace(hz,alter=()=>{},speed=20){
 const skill=createSkillChain(),h=1/hz;
 let road=2.8,x=0,z=0;
 function drive(){
  for(let i=0;i<=5*hz;i++){
   const s=i*speed*h;
   if(i>0&&i<=4*hz)road+=.65*h;
   x+=Math.sin(road)*speed*h;z+=Math.cos(road)*speed*h;
   const yaw=Math.atan2(Math.sin(road),Math.cos(road));
   const pose={x,z,yaw,s,speed,roadYaw:yaw,onCourse:true};
   alter(pose,i/hz);
   skill.tick(pose,h);
  }
 }
 drive();
 const first=skill.snapshot();skill.bank();drive();skill.bank();
 return {first,score:skill.snapshot().total};
}
for(const hz of [15,30,60,120]){
 const {first,score}=trace(hz);
 assert.equal(first.last,'line');
 assert.equal(first.serial,1);
 assert.equal(score,55,'re-tracing an old arc at '+hz+' Hz');
}
for(const change of [
 (p,t)=>{if(t===2)p.onCourse=false;},
 (p,t)=>{if(t===2)p.impact=.13;},
 (p,t)=>{if(t>=2)p.postHits=1;},
 (p,t)=>{if(t===2)p.drifting=true;},
 p=>{p.speed*=-1;},p=>{p.yaw+=.4;},p=>{p.roadYaw=0;},
 p=>{p.x=p.z=0;}
])assert.equal(trace(120,change).score,0);
assert.equal(trace(120,undefined,8).score,0);

function visit(job,changes={},save=storage){
 const proposed=tourTarget(job,{...home,...changes});
 const choice=readSelection(catalog,selectionHref(catalog,proposed).split('?')[1]);
 assert.equal(choice.grip,'advanced');
 assert.equal(choice.quality,'high');
 assert.equal(choice.manual,true);
 assert.ok(matchesTour(job,choice),job.id+' is reachable after normalising its actual URL');
 const key=choice.circuitId+':'+(choice.layout??'classic');
 if(!tracks.has(key))tracks.set(key,providers.createTrack(T,null,choice));
 const track=tracks.get(key);
 const book=createTourBook({track,storage:save,getSelection:()=>choice,catalog});
 return {book,choice,track};
}

// Sample centreline and real branch projections to exercise the same race,
// practice, sector and technique verdicts as the game. This is an event
// integration test, not a driving-difficulty, pace or performance benchmark.
function follow(job,visit,options={}){
 const {track,choice,book}=visit;
 const practice=job.mode==='practice',grid=job.mode==='rivals';
 const event=catalog.events.find(e=>e.circuitId===choice.circuitId&&e.mode===(practice?'practice':grid?'grid':'time-trial'));
 const race=providers.createEvent(track,{...choice,eventId:event.id});
 if(practice)race.choose(job.section);
 const skill=createSkillChain(),sectors=sectorBook(),telemetry=createTelemetry();
 book.start();
 const travel=(road,from,to)=>{
  const count=Math.ceil(Math.abs(to-from)/2);
  for(let i=1;i<=count&&!race.state.done;i++){
   const at=from+(to-from)*i/count,p=road.sample(at),q=track.project(p.x,p.z);
   const speed=options.coast&&at>120?20:options.speed??50,dt=2/speed;
   const car={...q,x:p.x,y:p.y,z:p.z,yaw:p.yaw,roadYaw:q.yaw,speed,roadWidth:q.width,
    roadSurface:track.surfaceType?.(q.s)??'asphalt',onCourse:true,impact:options.hit?.(q.s)??0,
    boostActive:options.boost,postHits:0};
   telemetry.tick(car,dt);
   if(!practice)skill.tick(car,dt);
   const verdict=race.update(dt,car);
   assert.ok(!race.state.routeBlocked,job.id+' unexpected cut at '+q.s);
   if(!practice&&!grid)sectors.tick(car,verdict,race.state);
   book.observe(car,race.state,verdict,sectors.last);
  }
 };
 if(options.reset)book.invalidate();
 const through=track.branches?.filter(road=>!road.deadEnd)??[];
 let at=race.start;
 for(const road of through.slice(0,options.branches??job.branches??0)){
  travel(track,at,road.start);
  travel(road,0,road.length);
  at=road.end;
 }
 if(options.partial)travel(track,at,track.checkpoints[0]+12);
 else if(practice)travel(track,at,race.section.end+2);
 else travel(track,at,track.length+2);
 assert.equal(race.state.done,!options.partial,job.id);
 if(!options.partial)skill.bank();
 const d={time:race.state.time,lapProgress:race.state.lapProgress,raceMode:job.mode,
  checkpoint:race.state.next,checkpointTotal:race.marks.length,weather:choice.weather??'clear',
  weatherSeed:choice.weatherSeed,skill:skill.snapshot(),telemetry:telemetry.snapshot(),paused:!!options.partial};
 if(practice)d.practice={id:race.section.id,result:race.state.result};
 if(grid)Object.assign(d,{rank:options.rank??2,rivalPace:'sport',
  standings:['one','player','three','four'].map(id=>({id,done:true}))});
 return options.partial?book.leave(d):book.finish(d);
}

assert.deepEqual(TOUR_STOPS.map(s=>s.circuitId).sort(),catalog.circuits.map(s=>s.id).sort());
assert.deepEqual(TOUR_STOPS.map(s=>s.jobs[2].carId).sort(),catalog.cars.map(s=>s.id).sort());
const [coast,mesa,port,woods,alpine,bayin,akina,yunling]=TOUR_STOPS.map(s=>s.jobs);
const intro=visit(coast[0]);
assert.equal(intro.book.snapshot().goal,coast[0].id);
assert.deepEqual(follow(coast[0],intro,{hit:()=>.3}).earned,[]);
assert.deepEqual(follow(coast[1],intro,{reset:true}).earned,[]);
assert.deepEqual(follow(coast[1],intro,{hit:()=>.3,speed:20}).earned,[]);
assert.equal(writes,0);
const earned=follow(coast[0],intro);
assert.deepEqual(earned.earned,[coast[0].id]);
assert.equal(intro.book.snapshot().goal,coast[1].id);
assert.equal(intro.book.finish({}),earned,'one verdict, even on replayed finish events');
assert.deepEqual(follow(coast[0],intro).earned,[]);
assert.equal(writes,1,'no repeated credit or writes');
const other=visit(woods[0]);
assert.equal(other.book.snapshot().count,1,'restored in a fresh scene');
assert.equal(follow(coast[1],intro).earned.length,1);
assert.equal(follow(woods[0],other).earned.length,1);
assert.equal(other.book.snapshot().count,3,'a stale open track merged existing progress');
const firstScore=other.book.snapshot().score;
assert.ok(firstScore>0);
assert.equal(follow(coast[1],intro).gain,0);
assert.equal(follow(coast[1],intro,{speed:22}).gain,0);
assert.equal(intro.book.snapshot().score,firstScore);
assert.equal(archive.get('coast-gt-lap-930-v1'),'untouched');

const isolated=(j,change)=>visit(j,change,null);
const sample={...home,scene:'mesa',circuitId:'desert',weather:'dynamic',weatherSeed:9};
assert.equal(tourTarget(mesa[2],sample).scene,undefined);
assert.equal(tourTarget(mesa[2],sample).weatherSeed,undefined);
assert.equal(tourTarget(yunling[2],sample).weatherSeed,9);
assert.equal(tourTarget(yunling[2],sample).layout,undefined);
assert.equal(follow(port[1],isolated(port[1]),{rank:1}).reason,'名次未确认');
assert.equal(follow(alpine[2],isolated(alpine[2]),{boost:true}).earned.length,0);
assert.equal(follow(bayin[2],isolated(bayin[2]),{hit:s=>s>1500&&s<6500?.4:0}).earned.length,0);
assert.equal(follow(mesa[2],isolated(mesa[2]),{speed:40}).earned.length,0);
assert.equal(follow(akina[2],isolated(akina[2]),{branches:0}).earned.length,0);
const junction=isolated(yunling[2]);
assert.deepEqual(follow(yunling[2],junction,{branches:1}).earned,[yunling[1].id]);
assert.ok(!junction.book.snapshot().persistent);
const wet=isolated(woods[2]);
wet.choice.weather='clear';
assert.equal(follow(woods[2],wet).earned.length,0);
const wrongCar=isolated(coast[2]);
wrongCar.choice.carId='chiron';
assert.equal(follow(coast[2],wrongCar).earned.length,0);
const weekend=isolated(akina[1]);
weekend.choice.time='day';
assert.equal(follow(akina[1],weekend).earned.length,0);
const interrupted=isolated(mesa[1]);
interrupted.book.start();
interrupted.book.observe({},{routeBlocked:true});
assert.equal(interrupted.book.snapshot().invalid,'路线中断');
assert.equal(interrupted.book.finish({}).gain,0);
interrupted.book.start();
assert.equal(interrupted.book.leave({skill:{total:5000}}).gain,0);
assert.equal(follow(mesa[1],interrupted,{partial:true}).gain,0,'do not bank a live chain on quit');
assert.ok(follow(mesa[1],interrupted,{partial:true,coast:true}).gain>0,'retain banked techniques after a gate');
assert.equal(follow(mesa[1],interrupted,{partial:true,coast:true}).gain,0);
assert.equal(interrupted.book.snapshot().count,0);
for(const {jobs} of TOUR_STOPS)for(const job of jobs){
 const leg=visit(job);
 if(job.section){
  const corner=(leg.track.practiceSections??PRACTICE_SECTIONS).find(s=>s.id===job.section);
  assert.equal(corner.name,job.title);
 }
 follow(job,leg);
 assert.ok(leg.book.snapshot().medals[job.id],job.id);
}
const restored=visit(coast[0]).book.snapshot();
assert.equal(tracks.size,15);
assert.equal(restored.count,24);
assert.equal(Object.keys(restored.scores).length,15);
assert.equal(restored.grade,'巡游大师');
for(const bad of ['{',JSON.stringify({version:3,medals:{},scores:{}})]){
 archive.set(TOUR_KEY,bad);
 const local=visit(coast[0]);
 assert.equal(local.book.snapshot().count,0);
 follow(coast[0],local);
 assert.equal(local.book.snapshot().count,1);
 assert.equal(local.book.snapshot().persistent,false);
 assert.equal(archive.get(TOUR_KEY),bad);
}
archive.set(TOUR_KEY,JSON.stringify({version:1,medals:{...restored.medals,'ginestre-0':{status:'baseline'},fake:true},
 scores:{'ginestre:grand':999999999,'ginestre:classic':-4,'test':500},score:8000,count:9999}));
const filtered=visit(coast[0]).book.snapshot();
assert.equal(filtered.count,23);
assert.equal(filtered.score,0);
const full=visit(coast[0],{}, {getItem:()=>null,setItem(){throw new Error('quota');}});
follow(coast[0],full);
assert.equal(full.book.snapshot().persistent,false);
assert.equal(full.book.snapshot().count,1);
console.log('Driver tour: 24 goals, 15 layouts, 8 signatures, real gates, shortcuts, scores and isolated local saves passed.');
