// Only the retrofitted circuits have pre-existing single-road records.
// Keep those keys byte-for-byte and allocate a slot for each actual choice.
// Neither the URL nor a user-entered label can manufacture a storage key.
export const MAX_FRAMES=12000;

export function routeSuffix(roads,via){
 if(!via?.length)return '';
 if(!roads?.length)throw new RangeError('No separate records on this course');
 if(!Array.isArray(via)||new Set(via).size!==via.length)throw new RangeError('Invalid route selection');
 const taken=roads.filter(b=>via.includes(b.id)).sort((a,b)=>a.start-b.start);
 if(taken.length!==via.length)throw new RangeError('Unknown road on this course');
 return ':via-'+taken.map(b=>b.id).join('+');
}

export function readLap(storage,key){
 try{
  const lap=JSON.parse(storage?.getItem(key)??'null');
  if(!Number.isFinite(lap?.time)||lap.time<=0||!Array.isArray(lap.frames)||!lap.frames.length||lap.frames.length>MAX_FRAMES)return null;
  return lap.frames.every((f,i,a)=>Array.isArray(f)&&(f.length===5||f.length===6)&&
   f.every(Number.isFinite)&&f[0]>=0&&f[0]<=lap.time+.002&&(!i||f[0]>a[i-1][0]))?lap:null;
 }catch{return null;}
}

export function routeRecords(track,storage,key){
 if(!track.routeChoices||!key||key.includes(':via-'))return null;
 const roads=track.branches.slice().sort((a,b)=>a.start-b.start);
 // The cross section is past the open flare, before either road can merge.
 // Crossing it backwards clears the decision. Merely grazing the Y cannot
 // replace the driver's old time with a shortcut time.
 const cuts=roads.map(b=>b.start+b.mouths[0].d+5);
 const classes=[{via:[],mask:0}];
 for(const [i,b] of roads.entries()){
  for(const item of classes.slice()){
   classes.push({via:[...item.via,b.id],mask:item.mask|(1<<i)});
  }
 }
 for(const entry of classes){
  entry.suffix=routeSuffix(roads,entry.via);
  entry.lap=readLap(storage,key+entry.suffix);
  entry.label=roads.filter(b=>entry.via.includes(b.id)).map(b=>b.name).join(' · ')||'主路';
 }
 let decided=0,taken=0;
 function current(){
  // Prefer a compatible main-road ghost until a different road is chosen.
  // A player with only a shortcut lap can still see it when re-entering.
  if(classes[taken].lap)return classes[taken];
  let best;
  for(const item of classes){
   if(item.lap&&(item.mask&decided)===taken&&(!best||item.lap.time<best.lap.time))best=item;
  }
  return best??classes[taken];
 }
 function reset(s){
  taken=decided=0;
  for(let i=0;i<cuts.length;i++)if(s>=cuts[i])decided|=1<<i;
  return current();
 }
 function recover(s){
  for(let i=0;i<cuts.length;i++)if(s<cuts[i]){decided&=~(1<<i);taken&=~(1<<i);}
  return current();
 }
 function cross(s,d,car){
  for(let i=0;i<cuts.length;i++){
   const bit=1<<i;
   if(s<cuts[i]&&s+d>=cuts[i]){
    decided|=bit;
    if(car.branchId===roads[i].id)taken|=bit;
    return current();
   }
   if(s>=cuts[i]&&s+d<cuts[i]){
    decided&=~bit;taken&=~bit;
    return current();
   }
  }
 }
 return {current,reset,recover,cross,get active(){return classes[taken];}};
}
