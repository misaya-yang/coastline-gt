// Personal bests for individual, uninterrupted sectors. Lap timing and the
// original complete ghost are deliberately independent of flying splits.
export function sectorBook(storage,slot){
 const key=slot?'coast-gt-sectors-v1:'+slot:null;
 const slots=new Map();
 let from=0,clean=true,sector=null,index=0,posts=0;
 function times(suffix){
  if(slots.has(suffix))return slots.get(suffix);
  let best=[];
  if(key)try{
   const data=JSON.parse(storage?.getItem(key+suffix)??'null');
   if(Array.isArray(data))best=data.slice(0,6).map(t=>Number.isFinite(t)&&t>0?t:null);
  }catch{}
  slots.set(suffix,best);return best;
 }
 times('');
 function reset(){from=0;clean=true;sector=null;index=posts=0;}
 function tick(state,event,clock){
  const hit=state.postHits??0;
  if(state.onCourse===false||state.impact>.12||clock.wrongWay||hit!==posts)clean=false;
  posts=hit;
  if(event!=='checkpoint'&&event!=='finish')return;
  const to=event==='finish'?clock.time:clock.splitTime,seconds=to-from;
  // A split can only be compared with runs having made the same choices so far.
  const suffix=clock.viaSuffix??'',best=times(suffix);
  const prior=best[index]??null,improved=clean&&seconds>0&&(!prior||seconds<prior);
  if(improved){
   best[index]=seconds;
   if(key)try{storage?.setItem(key+suffix,JSON.stringify(best));}catch{}
  }
  sector={number:index+1,clean,seconds,best:best[index]??null,improved,delta:prior===null?null:seconds-prior};
  from=to;index++;clean=true;
 }
 return {get last(){return sector;},tick,reset,relocate(){clean=false;}};
}
