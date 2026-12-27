import {weatherId,forecastSeed} from '../weather/weather-profile.mjs';
import {grandRoute} from '../../assets/track/grand-routes.mjs';
// Only IDs known to the local catalogue travel in either direction. Never
// persist or forward arbitrary URL parameters to other pages or save slots.
const choose=(list,id,fallback)=>list.some(entry=>entry.id===id)?id:fallback;
const validTime=(circuit,time)=>circuit==='akina'&&(time==='day'||time==='night');
// Keep old low-budget replay links intact, even though the setup panel
// now groups low and eco in the same device class.
const qualityOptions=['high','standard','low','eco'];
const resolutionOptions=['native','720p','1080p','1440p','2160p'];
const assistKeys=['abs','tcs','esp'];
export function selectedGrip(selection){
 if(selection.grip==='advanced'||selection.grip==='wheel')return selection.grip;
 if(selection.manual===true||assistKeys.some(key=>selection[key]===false))return 'advanced';
}
export function routeLayout(circuitId,layout,scene){
 if(layout==='grand'&&!(circuitId==='desert'&&scene==='mesa')&&grandRoute(circuitId))return 'grand';
}
export function readSelection(catalog,input=''){
 const q=new URLSearchParams(input),weather=weatherId(q.get('weather'));
 const sample=q.get('scene')==='mesa',quality=q.get('quality');
 const selection={carId:choose(catalog.cars,q.get('car')??(sample?'f40':null),catalog.defaultCarId),
         circuitId:choose(catalog.circuits,q.get('circuit')??(sample?'desert':null),catalog.defaultCircuitId)};
 if(validTime(selection.circuitId,q.get('time')))selection.time=q.get('time');
 if(weather!=='clear')selection.weather=weather;
 if(weather==='dynamic')selection.weatherSeed=forecastSeed(q.get('forecast'));
 if(sample&&selection.circuitId==='desert')selection.scene='mesa';
 const layout=routeLayout(selection.circuitId,q.get('layout'),selection.scene);
 if(layout)selection.layout=layout;
 if(qualityOptions.includes(quality))selection.quality=quality;
 if(q.get('lighting')==='ultra')selection.lighting='ultra';
 if(resolutionOptions.includes(q.get('resolution')))selection.resolution=q.get('resolution');
 for(const key of assistKeys)if(q.get(key)==='0')selection[key]=false;
 if(q.get('manual')==='1')selection.manual=true;
 const grip=selectedGrip({...selection,grip:q.get('grip')});
 if(grip)selection.grip=grip;
 return selection;
}
export function selectionHref(catalog,selection={},destination='race'){
 const q=new URLSearchParams({car:choose(catalog.cars,selection.carId,catalog.defaultCarId),
                             circuit:choose(catalog.circuits,selection.circuitId,catalog.defaultCircuitId)});
 const weather=weatherId(selection.weather);if(weather!=='clear')q.set('weather',weather);
 if(weather==='dynamic')q.set('forecast',forecastSeed(selection.weatherSeed));
 if(validTime(q.get('circuit'),selection.time))q.set('time',selection.time);
 if(selection.scene==='mesa'&&q.get('circuit')==='desert')q.set('scene','mesa');
 const layout=routeLayout(q.get('circuit'),selection.layout,q.get('scene'));
 if(layout)q.set('layout',layout);
 if(qualityOptions.includes(selection.quality))q.set('quality',selection.quality);
 if(selection.lighting==='ultra')q.set('lighting','ultra');
 if(resolutionOptions.includes(selection.resolution))q.set('resolution',selection.resolution);
 for(const key of assistKeys)if(selection[key]===false)q.set(key,'0');
 if(selection.manual===true)q.set('manual','1');
 const grip=selectedGrip(selection);
 if(grip)q.set('grip',grip);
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
