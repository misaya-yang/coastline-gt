// Display-only pace notes: no throttle, brake or steering assistance. On the
// coast, preserve the hand-authored calls; on regional roads, survey the same
// centerline that the car drives, once at load (not in the physics tick).
import {ROAD_MATERIALS} from '../driving/physics.mjs';
const ZONES=Object.freeze([
 [336,'缓弯'],[484,'中速弯'],[652,'紧弯'],
 [836,'连续弯'],[1044,'发卡弯'],[1176,'紧弯'],
 [1432,'连续弯'],[1556,'中速弯'],[1740,'中速弯'],
 [2128,'缓弯'],[2336,'缓弯']
]);
const angle=n=>Math.atan2(Math.sin(n),Math.cos(n));
const forward=(a,b,l)=>((b-a)%l+l)%l;
const clip=(v,a,b)=>Math.max(a,Math.min(b,v));
const curvature=(track,s,h=8)=>angle(track.sample(s+h).yaw-track.sample(s-h).yaw)/(2*h);
const label=k=>k>.043?'发卡弯':k>.024?'紧弯':k>.012?'中速弯':'缓弯';
function regionalNotes(track){
 const L=track.length,sections=track.practiceSections??[];if(!sections.length)return [];
 const step=4,candidates=[];let passage=null;
 // Scan an extra turn either side of the seam. The rotating horizon must not
 // split a real turn merely because the finish line happens to be inside it.
 function flush(){
  if(passage&&passage.turn>=.24&&passage.peak>=.007&&passage.s>=0&&passage.s<L)
   candidates.push({s:passage.s,k:passage.peak*passage.sign});
  passage=null;
 }
 for(let s=-160;s<L+160;s+=step){
  const k=curvature(track,s,10),abs=Math.abs(k),sign=Math.sign(k);
  if(passage&&(s-passage.last>16||abs>=.004&&sign!==passage.sign))flush();
  if(abs<.004)continue;
  if(!passage)passage={turn:0,last:s,s,peak:abs,sign};
  passage.turn+=step*abs;passage.last=s;
  if(abs>passage.peak){passage.peak=abs;passage.s=s;}
 }
 flush();
 // Keep the named practice apex and merge in full-route calls rather than
 // calling the same corner twice. Opposite-hand S curves stay separate.
 const notes=sections.map(({apex:s,name})=>[s,name,curvature(track,s)]);
 for(const {s,k} of candidates.sort((a,b)=>Math.abs(b.k)-Math.abs(a.k))){
  if(!notes.some(([t,,v])=>Math.sign(k)===Math.sign(v)&&Math.min(forward(s,t,L),forward(t,s,L))<50))
   notes.push([s,label(Math.abs(k)),k]);
 }
 return notes.sort((a,b)=>a[0]-b[0]);
}
export function createCornerCoach(track,{circuitId='ginestre',weather='clear'}={}){
 const authored=circuitId==='ginestre'&&track?.layout!=='grand'&&track?.length>2345;
 const zones=authored?ZONES:regionalNotes(track);
 const L=track.length;
 const notes=zones.map(([s,name,surveyK])=>{
  const k=surveyK??curvature(track,s);
  const material=ROAD_MATERIALS[track.surfaceType?.(s)]??ROAD_MATERIALS.asphalt;
  // Recommended speeds are conservative targets, not an optimal lap solver.
  const speed=3.6*Math.sqrt(7*material.lateral/Math.max(.004,Math.abs(k)));
  return {s,direction:k>0?'left':'right',name,speed,material};
 });
 let warning=null;
 function reset(){warning=null;}
 function update({s,speed,direction=1,active=true,section=null,brake=0,wetness=0,brakingOnly=false}={}){
  if(!active||direction<0||!Number.isFinite(s)||!Number.isFinite(speed)||speed<7||!notes.length){reset();return null;}
  const scoped=section&&Number.isFinite(section.start)&&Number.isFinite(section.end);
  const water=weather==='dynamic'?wetness:weather==='rain'?1:0;
  const wet=1-.28*water,adjust=Math.sqrt(wet);
  let chosen=null,recommended,bestSlack=Infinity,chosenD=Infinity,urgent=false;
  for(const note of notes){
   if(scoped&&(note.s<section.start+12||note.s>=section.end-8))continue;
   const d=forward(s,note.s,L);
   // Bound the preview to the next section, including very fast approaches;
   // do not let a severe hairpin call hide an even nearer turn-in.
   if(d>Math.min(430,L*.45))continue;
   const kph=5*Math.round(note.speed*adjust/5),target=kph/3.6;
   let need=0;
   if(speed>target+2.3){
    const grade=clip((track.sample(s+Math.min(d,65)).y-track.sample(s).y)/Math.max(1,Math.min(d,65))||0,-.18,.18);
    const entryGrip=(ROAD_MATERIALS[track.surfaceType?.(s)]??ROAD_MATERIALS.asphalt).longitudinal;
    const decel=Math.max(2.5,4.9*wet*Math.min(entryGrip,note.material.longitudinal)+9.81*grade);
    need=(speed*speed-target*target)/(2*decel)+speed*.45+4;
   }
   const preview=Math.max(70,speed*(3.17+.83*water),need+speed*.45);
   if(d>preview)continue;
   const due=need>0&&d<=need;
   const slack=d-need;
   const close=chosenD<23,near=d<23;
   // Across a linked pair, keep the immediate apex on the display until
   // crossed; otherwise prefer a due braking point over an easy preview.
   const priority=near?2:due?1:0,selectedPriority=close?2:urgent?1:0;
   const winsTie=priority===1?slack<bestSlack:d<chosenD;
   if(!chosen||priority>selectedPriority||(priority===selectedPriority&&winsTie)){
    chosen=note;recommended=kph;bestSlack=slack;chosenD=d;urgent=due;
   }
  }
  if(!chosen){reset();return null;}
  // In a race, make the default call only for a meaningful speed excess.
  // Keep the target visible as the driver starts braking, then clear it.
  if(brakingOnly){
   const excess=speed*3.6-recommended;
   if(chosen!==warning||excess<5)reset();
   if(urgent&&excess>=15)warning=chosen;
   if(!warning)return null;
  }else reset();
  const phase=urgent&&brake<.32?'brake':chosenD<23?'turn':'preview';
  return {label:chosen.name,direction:chosen.direction,recommended,distance:Math.round(chosenD),phase};
 }
 return {update,reset};
}
