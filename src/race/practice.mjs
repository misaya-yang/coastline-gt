import {wrap,movingWrongWay} from './race.mjs';
export const PRACTICE_SECTIONS=Object.freeze([
 Object.freeze({id:'coastal',name:'海岸左弯',start:518,apex:632,end:705}),
 Object.freeze({id:'ridge',name:'山脊右弯',start:1070,apex:1160,end:1238}),
 Object.freeze({id:'hairpin',name:'峭壁发卡左弯',start:923,apex:1044,end:1106})
]);
export function createPractice(track,{storage,key}={}){
 const records=new Map();
 // A clean run has two comparable sectors: entry -> apex and apex -> exit.
 // Save only the fastest complete run, never a stitched-together ideal time.
 const valid=r=>r&&Number.isFinite(r.time)&&Number.isFinite(r.apex)&&r.apex>0&&r.time>r.apex;
 function record(id){
  if(!records.has(id)){
   let old=null;if(key)try{old=JSON.parse(storage?.getItem(key+':'+id)||'null');}catch{}
   records.set(id,valid(old)?old:null);
  }
  return records.get(id);
 }
 function finish(){
  const prior=record(section.id);
  if(reason||apexTime===null)return {status:'unranked',reason:reason||'skip',best:prior?.time??null,delta:null,exitDelta:null};
  const run={time:state.time,apex:apexTime}, faster=!prior||run.time<prior.time;
  if(faster){records.set(section.id,run);if(key)try{storage?.setItem(key+':'+section.id,JSON.stringify(run));}catch{}}
  const delta=prior?run.time-prior.time:null,exitDelta=prior?(run.time-run.apex)-(prior.time-prior.apex):null;
  return {status:!prior?'baseline':Math.abs(delta)<.0005?'matched':faster?'improved':'repeat',best:faster?run.time:prior.time,delta,exitDelta};
 }
 const sections=track.practiceSections?.length?track.practiceSections:PRACTICE_SECTIONS;
 let section=sections[0],previous=section.start,maxSpeed=0,apexDistance=Infinity,apexTime=null,reason='';
 const state={};
 const reset=()=>{
  previous=section.start;maxSpeed=0;apexDistance=Infinity;apexTime=null;reason='';
  Object.assign(state,{time:0,progress:section.start,lapProgress:0,done:false,missedGate:null,best:null,newBest:false,next:0,resetS:section.start,wrongWay:false,impact:false,maxSlip:0,peakSpeed:0,apexKmh:null,result:null});
 };
 reset();
 return {
  state,get start(){return section.start},get section(){return section},get marks(){return [section.end]},
  choose(id){section=sections.find(x=>x.id===id)??sections[0];reset();},
  reset,
  relocate(s){previous=wrap(s,track.length);state.missedGate=null;reason='skip';},
  ghost(){return null},
  update(dt,car){
   if(state.done||!Number.isFinite(dt)||dt<=0)return;
   const s=wrap(car.s,track.length),ds=wrap(s-previous+track.length*.5,track.length)-track.length*.5;
   // Use the course edge, not the material name: the designated gravel
   // and chip-seal sections of Bayin are valid racing surfaces.
   if(!reason&&Math.abs(ds)>Math.max(4,Math.abs(car.speed||0)*dt*2+.5))reason='skip';
   // A breakaway post never reaches the hard-impact threshold. Its discrete
   // contact still disqualifies a clean run, just as in the timed sectors.
   const contact=car.impact>.12||car.postHits>0;
   if(!reason&&contact)reason='contact';
   // Practice times are for this specific surveyed corner, never the bypass.
   if(!reason&&car.branchId)reason='skip';
   if(!reason&&Math.abs(car.lateral)>track.width+.2)reason='offroad';
   if(apexTime===null&&ds>0&&ds<5&&previous<section.apex&&s>=section.apex)
    apexTime=state.time+dt*(section.apex-previous)/ds;
   const reached=ds>0&&ds<5&&previous<section.end&&s>=section.end;
   const crossing=reached&&!car.branchId&&Math.abs(car.lateral)<=track.width;
   // Crossing outside the gate is not a completed drill. Tell the player
   // how to retry instead of silently timing the rest of the circuit.
   if(s<section.end||crossing)state.missedGate=null;
   else if(reached){state.missedGate=section.end;reason||='offroad';}
   const fraction=crossing?(section.end-previous)/ds:1;
   state.wrongWay=movingWrongWay(ds,dt,car.speed);previous=s;
   state.time+=dt*fraction;state.progress=s;
   state.lapProgress=Math.max(0,Math.min(state.missedGate==null?1:.99,(s-section.start)/(section.end-section.start)));
   if(contact)state.impact=true;
   const fromApex=Math.abs(s-section.apex);
   if(fromApex<22&&Math.abs(car.lateral)<=track.width){
    const kmh=Math.abs(car.speed)*3.6;maxSpeed=Math.max(maxSpeed,kmh);
    if(fromApex<apexDistance){apexDistance=fromApex;state.apexKmh=kmh;}
   }
   state.peakSpeed=maxSpeed;state.maxSlip=Math.max(state.maxSlip,Math.abs(car.driftAngle||0)*180/Math.PI);
   if(crossing){state.done=true;state.next=1;state.result=finish();return 'finish';}
  }
 };
}
