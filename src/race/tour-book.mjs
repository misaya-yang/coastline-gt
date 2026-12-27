// A medal is evidence of one drive. No currency, unlock requirement or change
// to the underlying competition, lap keys, practice splits or ghost data.
const stops=[
 ['ginestre','coastal','海岸左弯',
  {title:'沿岸计时',clean:2},
  {title:'双湾巡航',carId:'930',clean:3,score:130}],
 ['desert','hairpin','南坡盲弯',
  {title:'台地冲刺',peak:145},
  {title:'风穿矿谷',carId:'f40',weather:'clear',peak:180,score:325}],
 ['city','ridge','仓库直角弯',
  {title:'港区争先',mode:'rivals',podium:true},
  {title:'雨夜码头',mode:'rivals',carId:'amggt',weather:'rain',podium:true}],
 ['forest','ridge','溪谷转向',
  {title:'穿林薄雾',weather:'fog',clean:2},
  {title:'杉溪阵雨',carId:'gt3',weather:'dynamic',clean:4}],
 ['alpine','coastal','北坡折返',
  {title:'收放自如',noBoost:true,clean:2},
  {title:'翻过雪线',carId:'chiron',noBoost:true,clean:4}],
 ['bayin','ridge','碎石双弯',
  {title:'走稳碎石',gravel:1},
  {title:'草原拉力',carId:'r8',weather:'dynamic',gravel:2}],
 ['akina','hairpin','东岭回山',
  {title:'夜下五连弯',time:'night',clean:3},
  {title:'双岭穿行',carId:'gtr',time:'day',branches:1,clean:3}],
 ['yunling','coastal','江滩双弯',
  {title:'另辟蹊径',branches:1},
  {title:'翻越风垭',carId:'svj',weather:'dynamic',branches:2,clean:2}]
];
export const TOUR_STOPS=Object.freeze(stops.map(([circuitId,section,title,classic,signature])=>{
 const jobs=[{title,section,mode:'practice'},classic,signature].map((job,i)=>Object.freeze({
  id:circuitId+'-'+i,circuitId,tier:i,mode:'solo',
  layout:i===2&&circuitId!=='yunling'?'grand':'classic',...job
 }));
 return Object.freeze({circuitId,jobs:Object.freeze(jobs)});
}));
const all=TOUR_STOPS.flatMap(stop=>stop.jobs);
export const TOUR_KEY='coast-gt-tour-v1';
const grades=[
 ['新秀',0,0],['公路车手',3,0],['巡游健将',8,260],['巡游精英',16,780],['巡游大师',24,1560]
].map(([title,medals,score])=>Object.freeze({title,medals,score}));
const courseKey=({circuitId,layout})=>circuitId+':'+(layout??'classic');
const layouts=[...new Set(all.map(courseKey))];
const integer=(n,max)=>Number.isInteger(n)&&n>=0&&n<=max;
const validScore=n=>integer(n,1_000_000);
const record=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const validPractice=new Set(['baseline','matched','improved','repeat']);

export function matchesTour(job,choice){
 return choice.circuitId===job.circuitId&&(choice.layout??'classic')===job.layout&&
  (!job.carId||choice.carId===job.carId)&&(!job.time||job.time===(choice.time??'night'))&&
  (!job.weather||job.weather===(choice.weather??'clear'));
}
export function tourTarget(job,choice){
 const target={...choice,circuitId:job.circuitId,carId:job.carId??choice.carId};
 if(job.layout==='grand')target.layout='grand';else delete target.layout;
 if(job.circuitId!=='desert'||job.layout==='grand')delete target.scene;
 if(job.circuitId!=='akina')delete target.time;else if(job.time)target.time=job.time;
 if(job.weather)target.weather=job.weather;
 if(target.weather==='dynamic')target.weatherSeed??=1;else delete target.weatherSeed;
 return target;
}
function qualifies(job,fact){
 if(!matchesTour(job,fact)||fact.mode!==job.mode)return false;
 if(job.section)return fact.section===job.section&&validPractice.has(fact.status);
 return (!job.podium||integer(fact.rank,3)&&fact.rank>0&&['club','sport','pro'].includes(fact.pace))&&
  (!job.clean||fact.clean>=job.clean)&&(!job.gravel||fact.gravel>=job.gravel)&&
  (!job.score||fact.score>=job.score)&&(!job.peak||fact.peak>=job.peak)&&
  (!job.branches||fact.branches>=job.branches)&&(!job.noBoost||fact.boost===false);
}
function validFact(job,fact,catalog){
 if(!record(fact)||!catalog.cars.some(c=>c.id===fact.carId)||!Number.isFinite(fact.seconds)||fact.seconds<=0||
    !['clear','rain','fog','dynamic'].includes(fact.weather)||
    fact.weather==='dynamic'&&(!integer(fact.seed,9)||!fact.seed)||
    fact.circuitId==='akina'&&!['day','night'].includes(fact.time))return false;
 if(job.mode!=='practice'&&(!integer(fact.clean,6)||!integer(fact.gravel,fact.clean)||
    !integer(fact.branches,3)||!integer(fact.peak,700)||!validScore(fact.score)))return false;
 return qualifies(job,fact);
}

// Each slot contributes its best banked total, never a sum of attempts. The
// saved counters are derived, not trusted. A corrupt/foreign version is left
// intact and this page continues in memory. Re-read before writing so a
// second open track cannot silently erase an earlier medal.
function progressStore(storage,catalog){
 const medals={},scores={};
 let persistent=!!storage?.getItem&&!!storage?.setItem;
 function read(){
  if(!persistent)return;
  try{
   const raw=storage.getItem(TOUR_KEY);
   if(raw==null)return;
   const book=JSON.parse(raw);
   if(book?.version!==1||!record(book.medals)||!record(book.scores)){persistent=false;return;}
   for(const job of all){
    const fact=book.medals[job.id];
    if(validFact(job,fact,catalog))medals[job.id]=fact;
   }
   for(const key of layouts){
    const n=book.scores[key];
    if(validScore(n)&&n>(scores[key]??0))scores[key]=n;
   }
  }catch{persistent=false;}
 }
 function save(){
  if(!persistent)return;
  try{storage.setItem(TOUR_KEY,JSON.stringify({version:1,medals,scores}));}
  catch{persistent=false;}
 }
 read();
 return {read,save,medals,scores,get persistent(){return persistent;}};
}

export function createTourBook({catalog,track,storage,getSelection}){
 const book=progressStore(storage,catalog);
 const {medals,scores}=book;
 const stop=TOUR_STOPS.find(s=>s.circuitId===track.circuitId);
 const gates=track.checkpoints?.length??5;
 let run=null,last=null;
 function start(){
  const choice=getSelection();
  run={choice:{...choice,layout:track.layout??'classic'},clean:0,gravel:0,inGravel:false,
   gates:0,finish:0,peak:0,shortcut:null,branches:new Set(),invalid:'',furthest:0,retraced:false};
  last=null;
 }
 function invalidate(reason='复位后需重开'){
  if(run&&!run.invalid)run.invalid=reason;
 }
 // Read existing physics/route verdicts in the same fixed step as the race.
 // No projection, new timers, DOM or storage work in the driving loop.
 function observe(car,clock,event,sector){
  if(!run||run.invalid)return;
  if(clock.routeBlocked){invalidate('路线中断');return;}
  if(clock.progress>run.furthest)run.furthest=clock.progress;
  if(clock.progress<run.furthest-45)run.retraced=true;
  if(car.onCourse&&car.speed>0){
   const kmh=car.speed*3.6;
   if(kmh>run.peak)run.peak=kmh;
   if(car.roadSurface==='gravel'||car.roadSurface==='packedGravel')run.inGravel=true;
  }
  // Traversal has already checked physical continuity. Require entry at
  // the start mouth, travel through the branch, then a real forward merge.
  // Turning back from a fork, visiting a spur or reusing a fork earns none.
  if(car.branchId){
   const edge=track.branchById?.get(car.branchId);
   if(edge&&!edge.deadEnd&&car.branchS<edge.length*.25)run.shortcut=edge;
   if(run.shortcut===edge&&edge)run.atExit=car.branchS>edge.length*.75;
  }else if(run.shortcut){
   if(run.atExit&&car.s>run.shortcut.start+(run.shortcut.end-run.shortcut.start)*.75)run.branches.add(run.shortcut.id);
   run.shortcut=null;
  }
  if(event!=='checkpoint'&&event!=='finish')return;
  if(event==='checkpoint'){
   run.gates++;
   if(clock.next!==run.gates){invalidate('检查点顺序异常');return;}
  }else if(clock.done)run.finish=clock.time;
  if(sector?.clean&&sector.number===run.gates+(event==='finish'?1:0)){
   run.clean++;if(run.inGravel)run.gravel++;
  }
  run.inGravel=false;
 }
 function suggestion(choice=getSelection(),prefer){
  const here=TOUR_STOPS.find(s=>s.circuitId===choice.circuitId)??stop??TOUR_STOPS[0];
  if(prefer&&!medals[prefer.id])return prefer;
  const missing=job=>!medals[job.id];
  const local=here.jobs.filter(missing);
  if(local.length)return local.find(j=>matchesTour(j,choice))??local.find(j=>j.layout===(choice.layout??'classic'))??local[0];
  for(let i=1;i<TOUR_STOPS.length;i++){
   const job=TOUR_STOPS[(TOUR_STOPS.indexOf(here)+i)%TOUR_STOPS.length].jobs.find(missing);
   if(job)return job;
  }
  return here.jobs.find(j=>j.tier>0&&matchesTour(j,choice))??here.jobs[2];
 }
 function snapshot(){
  const count=Object.keys(medals).length,score=Object.values(scores).reduce((a,b)=>a+b,0);
  const next=grades.find(g=>count<g.medals||score<g.score);
  const grade=next?grades[grades.indexOf(next)-1]:grades.at(-1);
  return {count,total:all.length,grade:grade.title,next,score,persistent:book.persistent,
   goal:suggestion().id,medals:{...medals},scores:{...scores},last,
   active:!!run,invalid:run?.invalid??'',clean:run?.clean??0,gravel:run?.gravel??0,branches:run?.branches.size??0};
 }
 function settle(d,finished){
  if(!run)return last;
  const r=run;
  run=null;
  const {choice}=r;
  const practice=d.raceMode==='practice',slot=courseKey(choice);
  let reason=r.invalid;
  const complete=finished&&r.finish>0&&r.finish===d.time&&d.checkpoint===d.checkpointTotal&&
   (practice?d.checkpoint===1:r.gates===gates&&d.checkpoint===gates&&d.lapProgress===1);
  if(!stop||choice.circuitId!==stop.circuitId||!layouts.includes(slot)||d.routeBlocked||
    !['solo','rivals','practice'].includes(d.raceMode)||!Number.isFinite(d.time)||d.time<=0||
    (finished?!complete:!d.paused||practice||!r.gates||d.checkpoint!==r.gates))reason||='未完成有效赛段';
  if(practice&&!validPractice.has(d.practice?.result?.status))reason||='练习未计时';
  const standings=d.standings;
  if(finished&&d.raceMode==='rivals'&&(!Array.isArray(standings)||standings.length<2||
     !Number.isInteger(d.rank)||d.rank<1||standings[d.rank-1]?.id!=='player'||!standings[d.rank-1].done))
    reason||='名次未确认';
  const distance=d.telemetry?.distance;
  if(!Number.isFinite(distance)||distance<=0||!Number.isFinite(d.telemetry?.usedBoost)||
     d.weather!==(choice.weather??'clear')||d.weather==='dynamic'&&d.weatherSeed!==(choice.weatherSeed??1))
   reason||='驾驶记录不完整';
  // A long retrace or repeated circles in one sector must not turn into
  // an unbounded technique score. Clock and medal rules stay independent.
  const cleanScore=!reason&&!practice&&!r.retraced&&distance<1.25*r.furthest+50&&validScore(d.skill?.total);
  const score=cleanScore?d.skill.total:0;
  const fact={circuitId:choice.circuitId,carId:choice.carId,layout:choice.layout,mode:d.raceMode,
   seconds:d.time,weather:d.weather,...(d.weather==='dynamic'?{seed:d.weatherSeed}:{}),
   ...(choice.circuitId==='akina'?{time:choice.time??'night'}:{}),
   ...(practice?{section:d.practice?.id,status:d.practice?.result?.status}:
    {clean:r.clean,gravel:r.gravel,boost:d.telemetry?.usedBoost>0,peak:Math.floor(r.peak),branches:r.branches.size,score}),
   ...(d.raceMode==='rivals'?{rank:d.rank,pace:d.rivalPace}:{})};
  book.read();
  const earned=[];
  if(!reason&&complete)for(const job of stop.jobs){
   if(!medals[job.id]&&validFact(job,fact,catalog)){
    medals[job.id]=fact;earned.push(job.id);
   }
  }
  const gain=Math.max(0,score-(scores[slot]??0));
  if(gain)scores[slot]=score;
  if(gain||earned.length)book.save();
  last={earned,gain,reason,fact,finished,scoreEligible:cleanScore};
  return last;
 }
 return {start,invalidate,observe,suggestion,snapshot,refresh:book.read,
  finish:d=>settle(d,true),leave:d=>settle(d,false)};
}
