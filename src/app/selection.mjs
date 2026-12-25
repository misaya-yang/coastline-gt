import {weatherId} from '../weather/weather-profile.mjs';
// Only IDs known to the local catalogue travel in either direction. Never
// persist or forward arbitrary URL parameters to other pages or save slots.
const choose=(list,id,fallback)=>list.some(entry=>entry.id===id)?id:fallback;
const validTime=(circuit,time)=>circuit==='akina'&&(time==='day'||time==='night');
export function readSelection(catalog,input=''){
 const q=new URLSearchParams(input),weather=weatherId(q.get('weather'));
 const sample=q.get('scene')==='mesa',quality=q.get('quality');
 const selection={carId:choose(catalog.cars,q.get('car')??(sample?'f40':null),catalog.defaultCarId),
         circuitId:choose(catalog.circuits,q.get('circuit')??(sample?'desert':null),catalog.defaultCircuitId)};
 if(validTime(selection.circuitId,q.get('time')))selection.time=q.get('time');
 if(weather!=='clear')selection.weather=weather;
 if(sample&&selection.circuitId==='desert')selection.scene='mesa';
 if(quality==='high'||quality==='low')selection.quality=quality;
 if(q.get('resolution')==='native')selection.resolution='native';
 return selection;
}
export function selectionHref(catalog,selection={},destination='race'){
 const q=new URLSearchParams({car:choose(catalog.cars,selection.carId,catalog.defaultCarId),
                             circuit:choose(catalog.circuits,selection.circuitId,catalog.defaultCircuitId)});
 const weather=weatherId(selection.weather);if(weather!=='clear')q.set('weather',weather);
 if(validTime(q.get('circuit'),selection.time))q.set('time',selection.time);
 if(selection.scene==='mesa'&&q.get('circuit')==='desert')q.set('scene','mesa');
 if(selection.quality==='high'||selection.quality==='low')q.set('quality',selection.quality);
 if(selection.resolution==='native')q.set('resolution','native');
 return (destination==='garage'?'./garage.html':'./')+'?'+q;
}
export function fillOptions(doc,control,entries,getLabel,current){
 if(!control)return;
 control.textContent='';
 for(const [i,entry] of entries.entries()){
   const opt=doc.createElement('option');opt.value=entry.id;opt.textContent=getLabel(entry,i);
   control.appendChild(opt);
 }
 control.value=current;
}
