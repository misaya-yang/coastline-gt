import {routeSuffix} from '../race/route-records.mjs';
import {regionalForks} from '../../assets/track/choices/index.mjs';
import {grandRoute} from '../../assets/track/grand-routes.mjs';
import {weatherSlot} from '../weather/weather-profile.mjs';
// Packaged game content: static data, validated references, and local factories.
// Never load JS or textures from catalogue text. Providers are trusted code
// registered by the game, not paths selected by a save, URL or remote manifest.
import {createCar as buildCar} from '../vehicles/car.mjs';
import {createTrack as buildTrack} from '../world/track.mjs';
import {createRace} from '../race/race.mjs';
import {createPractice} from '../race/practice.mjs';

const owns=(o,k)=>Object.hasOwn(o,k);
const MODES=['time-trial','grid','practice'];
const ID=/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;
const PREVIEW=/^\.\/assets\/cars\/(?:[a-z0-9_-]+\/)+[a-z0-9_-]+\.(?:webp|png|jpg)$/i;
function fail(path,detail){throw new TypeError(`Game catalogue ${path}: ${detail}`);}
function shape(value,path,required,optional=[]){
 if(!value||typeof value!=='object'||Array.isArray(value)||![Object.prototype,null].includes(Object.getPrototypeOf(value)))fail(path,'expected an object');
 for(const key of required)if(!owns(value,key))fail(`${path}.${key}`,'required');
 for(const key of Object.keys(value))if(!required.includes(key)&&!optional.includes(key))fail(`${path}.${key}`,'unknown field');
}
function id(value,path){
 if(typeof value!=='string'||!ID.test(value))fail(path,'expected a lowercase content ID');
 return value;
}
function label(value,path){
 if(typeof value!=='string'||!value.trim()||value.length>96||/[\u0000-\u001f\u007f]/.test(value))fail(path,'expected a short nonempty label');
 return value.trim();
}
function list(items,path,make){
 if(!Array.isArray(items)||!items.length||items.length>64)fail(path,'expected 1–64 content items');
 const used=new Set();
 return Object.freeze(Array.from(items,(value,i)=>{
  const item=make(value,`${path}[${i}]`);
  if(used.has(item.id))fail(`${path}[${i}].id`,`duplicate ID "${item.id}"`);
  used.add(item.id);
  return Object.freeze(item);
 }));
}
const keyed=entries=>new Map(entries.map(entry=>[entry.id,entry]));
function find(map,key,path){
 const value=map.get(key);
 if(!value)throw new RangeError(`Unknown ${path} "${String(key)}"`);
 return value;
}
const ghostKey=({eventId,carId,version})=>`coast-gt-record-${eventId}:${carId}:v${version}`;

/** Validate and freeze a plain-data catalogue. Does not load assets or touch storage. */
export function createCatalog(data){
 shape(data,'root',['defaultCarId','fallbackCarId','defaultCircuitId','defaultEventId','cars','circuits','events']);
 const cars=list(data.cars,'cars',(value,path)=>{
  shape(value,path,['id','label','shortLabel','provider','physicsModel'],['preview']);
  let preview;
  if(value.preview!==undefined){
   shape(value.preview,`${path}.preview`,['front','rear']);
   for(const key of ['front','rear'])if(typeof value.preview[key]!=='string'||!PREVIEW.test(value.preview[key]))
    fail(`${path}.preview.${key}`,'expected a packaged ./assets/cars/ image path');
   preview=Object.freeze({front:value.preview.front,rear:value.preview.rear});
  }
  return {id:id(value.id,`${path}.id`),label:label(value.label,`${path}.label`),shortLabel:label(value.shortLabel,`${path}.shortLabel`),
   provider:id(value.provider,`${path}.provider`),physicsModel:id(value.physicsModel,`${path}.physicsModel`),preview};
 });
 const circuits=list(data.circuits,'circuits',(value,path)=>{
  shape(value,path,['id','name','localName','provider']);
  return {id:id(value.id,`${path}.id`),name:label(value.name,`${path}.name`),localName:label(value.localName,`${path}.localName`),
   provider:id(value.provider,`${path}.provider`)};
 });
 const byCar=keyed(cars),byCircuit=keyed(circuits),persistedKeys=new Map(),recordKeys=new Set();
 function reference(map,value,path){
  const key=id(value,path);
  if(!map.has(key))fail(path,`missing reference "${key}"`);
  return key;
 }
 const events=list(data.events,'events',(value,path)=>{
  shape(value,path,['id','label','mode','circuitId','countdown'],['recordVersion','legacyRecords']);
  const eventId=id(value.id,`${path}.id`), circuitId=reference(byCircuit,value.circuitId,`${path}.circuitId`);
  if(!MODES.includes(value.mode))fail(`${path}.mode`,'unsupported race mode');
  if(!Number.isFinite(value.countdown)||value.countdown<0||value.countdown>12)fail(`${path}.countdown`,'expected 0–12 seconds');
  let legacyRecords,recordVersion;
  if(value.mode==='time-trial'){
   recordVersion=value.recordVersion;
   if(!Number.isInteger(recordVersion)||recordVersion<1||recordVersion>9999)fail(`${path}.recordVersion`,'expected a positive schema version');
   const overrides=owns(value,'legacyRecords')?value.legacyRecords:{};
   shape(overrides,`${path}.legacyRecords`,[],cars.map(entry=>entry.id));
   const keys=new Map(),keep=Object.create(null);
   for(const car of cars){
    const legacy=owns(overrides,car.id);
    const key=legacy?overrides[car.id]:ghostKey({eventId,carId:car.id,version:recordVersion});
    if(typeof key!=='string'||!/^coast-gt-(?:lap|record)-[a-z0-9:-]+$/.test(key)||key.length>128)
     fail(`${path}.legacyRecords.${car.id}`,'expected a reserved Coastline GT lap/record key');
    if(recordKeys.has(key))fail(`${path}.legacyRecords.${car.id}`,'duplicate save slot');
    recordKeys.add(key);keys.set(car.id,key);
    if(legacy)keep[car.id]=key;
   }
   persistedKeys.set(eventId,keys);
   legacyRecords=Object.freeze(keep);
  }else if(owns(value,'recordVersion')||owns(value,'legacyRecords'))fail(path,'only a time trial may have a persisted lap');
  return {id:eventId,label:label(value.label,`${path}.label`),mode:value.mode,circuitId,countdown:value.countdown,recordVersion,legacyRecords};
 });
 const byEvent=keyed(events);
 const defaultCarId=reference(byCar,data.defaultCarId,'defaultCarId'),fallbackCarId=reference(byCar,data.fallbackCarId,'fallbackCarId');
 const defaultCircuitId=reference(byCircuit,data.defaultCircuitId,'defaultCircuitId'),defaultEventId=reference(byEvent,data.defaultEventId,'defaultEventId');
 if(byEvent.get(defaultEventId).circuitId!==defaultCircuitId)fail('defaultEventId','must use the default circuit');
 return Object.freeze({
  cars,circuits,events,defaultCarId,fallbackCarId,defaultCircuitId,defaultEventId,
  defaultCar:byCar.get(defaultCarId),fallbackCar:byCar.get(fallbackCarId),defaultCircuit:byCircuit.get(defaultCircuitId),defaultEvent:byEvent.get(defaultEventId),
  car(value=defaultCarId){return find(byCar,value,'car');},
  circuit(value=defaultCircuitId){return find(byCircuit,value,'circuit');},
  event(value=defaultEventId){return find(byEvent,value,'event');},
  recordKey({eventId=defaultEventId,carId=defaultCarId,handling='polished',weather='clear',weatherSeed,layout,via,tuned=false,advanced=false,wheelDynamics=false}={}){
   const car=find(byCar,carId,'car'),event=find(byEvent,eventId,'event');
   const original=['polished','grip-v96'].includes(handling)&&event.mode==='time-trial'?persistedKeys.get(event.id).get(car.id):undefined;
   const base=original&&handling==='grip-v96'?original+':grip-v96':original;
   const route=base&&layout==='grand'&&grandRoute(event.circuitId)?base+':grand-v1':base;
   const equipped=route&&tuned?route+':workshop-v1':route;
   const slot=equipped&&wheelDynamics?equipped+':wheel-v1':equipped&&advanced?equipped+':grip-advanced':equipped;
   const climate=weatherSlot(weather,weatherSeed),baseKey=slot&&climate!=='clear'?slot+':'+climate:slot;
   return baseKey&&via?.length?baseKey+routeSuffix(regionalForks(event.circuitId,layout),via):baseKey;
  }
 });
}

/** Bind validated IDs to code supplied explicitly by the game. */
export function createProviders(catalog,{cars,circuits,timing}){
 function registered(entries,table,kind){
  const result=new Map();
  for(const entry of entries){
   if(!table||!owns(table,entry.provider)||typeof table[entry.provider]!=='function')
    fail(`${kind}.${entry.id}.provider`,`no local "${entry.provider}" implementation`);
   result.set(entry.id,table[entry.provider]);
  }
  return result;
 }
 const carFactories=registered(catalog.cars,cars,'cars'),trackFactories=registered(catalog.circuits,circuits,'circuits');
 if(typeof timing?.lap!=='function'||typeof timing?.practice!=='function')fail('timing','lap and practice factories required');
 const makeLap=timing.lap,makePractice=timing.practice,trackIds=new WeakMap();
 function knownTrack(track,circuitId){
  const trackId=trackIds.get(track);
  if(trackId!==circuitId)
   throw new Error(`Event needs track "${circuitId}", not "${trackId??'unregistered'}"`);
 }
 return Object.freeze({
  async createCar(T,scene,{carId=catalog.defaultCarId,track=null,progressive=false}={}){
   const entry=catalog.car(carId);
   const car=await carFactories.get(entry.id)(T,scene,{model:entry.id,track,progressive});
   const accepted=car?.model===entry.id||car?.fallback===true&&car.model===catalog.fallbackCarId;
   if(!accepted||!car?.root||typeof car.update!=='function'||typeof car.setTrack!=='function'){
    car?.root?.removeFromParent?.();
    throw new Error(`Car provider "${entry.provider}" did not supply "${entry.id}" or its declared fallback`);
   }
   return car;
  },
  createTrack(T,scene,{circuitId=catalog.defaultCircuitId,quickArt=false,layout}={}){
   const entry=catalog.circuit(circuitId),track=trackFactories.get(entry.id)(T,scene,layout==='grand'&&grandRoute(entry.id)?{quickArt,layout}:{quickArt});
   if(!Number.isFinite(track?.length)||!(track.length>0)||!Number.isFinite(track.width)||!(track.width>0)||
      typeof track.sample!=='function'||typeof track.project!=='function'||typeof track.surfaceY!=='function')
    throw new Error(`Circuit provider "${entry.provider}" did not supply "${entry.id}" as a playable track`);
   const reused=trackIds.get(track);
   if(reused&&reused!==entry.id)throw new Error(`Circuit provider cannot share the same track object between "${reused}" and "${entry.id}"`);
   trackIds.set(track,entry.id);
   return track;
  },
  createEvent(track,{eventId=catalog.defaultEventId,carId=catalog.defaultCarId,storage,handling='polished',weather='clear',weatherSeed,tuned=false,advanced=false,wheelDynamics=false}={}){
   const event=catalog.event(eventId);
   knownTrack(track,event.circuitId);
   const key=catalog.recordKey({eventId,carId,handling,weather,weatherSeed,layout:track.layout,tuned,advanced,wheelDynamics});
   // Practice has a small, separate clean-sector book; it never opens the
   // time-trial record or ghost. Read only after a player completes a bend.
   return event.mode==='practice'
    ?makePractice(track,{storage,key:`coast-gt-practice-v1:${event.id}:${carId}:${handling}:${weatherSlot(weather,weatherSeed)}${track.layout==='grand'?':grand-v1':''}${tuned?':workshop-v1':''}${wheelDynamics?':wheel-v1':advanced?':grip-advanced':''}`})
    :makeLap(track,key?storage:null,key);
  }
 });
}

const carRows=[
 ['930','1975 Porsche 911 Turbo · Lionsharp','911 Turbo · 930'],
 ['svj','海岸 GT · 原创 SVJ 风格','Coastline GT · SVJ'],
 ['f40','Ferrari F40 · 设计复刻','F40'],
 ['gt3','2013 Porsche 911 GT3 (991)','911 GT3 (991)'],
 ['chiron','Bugatti Chiron','Chiron'],
 ['r8','Audi R8','R8 V10'],
 ['amggt','Mercedes-AMG GT','AMG GT'],
 ['gtr','Nissan GT-R (R35)','GT-R']
];
const circuitRows=[
 ['ginestre','Costa delle Ginestre','金雀花海岸'],
 ['alpine','Col des Aiguilles','针峰山口'],
 ['desert','Red Mesa Run','赤岩台地'],
 ['city','Port Meridian','子午港区'],
 ['forest','Alder Mill','桤木林场'],
 ['akina','Akina Touge','秋名山 · 夜峠'],
 ['bayin','Bayanbulak Rally','巴音布鲁克 · 拉力'],
 ['yunling','Yunling Gorge Traverse','云岭峡谷穿越']
];
// Only previously shipped routes have v1 solo ghosts. New route IDs use
// the event's declared version for the entire fleet.
function legacySlots(circuitId,eventId){
 if(circuitId==='ginestre')return {'930':'coast-gt-lap-930-v1',svj:'coast-gt-lap-v1'};
 if(!['alpine','desert','city','forest','akina','bayin'].includes(circuitId))return {};
 return Object.fromEntries(['930','svj'].map(carId=>[carId,ghostKey({eventId,carId,version:1})]));
}
export const GAME_CATALOG=createCatalog({
 defaultCarId:'930',fallbackCarId:'svj',defaultCircuitId:'ginestre',defaultEventId:'solo',
 cars:carRows.map(([id,label,shortLabel])=>({id,label,shortLabel,provider:'local-car',physicsModel:id,
   preview:{front:'./assets/cars/'+id+'/garage-front.webp',rear:'./assets/cars/'+id+'/garage-rear.webp'}})),
 circuits:circuitRows.map(([id,name,localName])=>({id,name,localName,provider:id})),
 events:circuitRows.flatMap(([circuitId])=>{
   const baseId=mode=>circuitId==='ginestre'?mode:circuitId+'-'+mode;
   return [
     {id:baseId('solo'),label:'单圈计时',mode:'time-trial',circuitId,countdown:2.8,recordVersion:2,
      legacyRecords:legacySlots(circuitId,baseId('solo'))},
     {id:baseId('rivals'),label:'四车对抗',mode:'grid',circuitId,countdown:2.8},
     {id:baseId('practice'),label:'弯道练习',mode:'practice',circuitId,countdown:1.1}
   ];
 })
});
export const GAME_PROVIDERS=createProviders(GAME_CATALOG,{
 cars:{'local-car':buildCar},
 circuits:Object.fromEntries(circuitRows.map(([circuitId])=>[circuitId,(T,scene,options)=>buildTrack(T,scene,{...options,circuitId})])),
 timing:{lap:createRace,practice:createPractice}
});
