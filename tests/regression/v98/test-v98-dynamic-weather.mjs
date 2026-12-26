import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {GAME_CATALOG as catalog,GAME_PROVIDERS as providers} from '../../../src/catalog/game-catalog.mjs';
import {createVehicle} from '../../../src/driving/physics.mjs';
import {createNightLighting} from '../../../src/render/night-lighting.mjs';
import {createRivals} from '../../../src/race/rivals.mjs';
import {createCornerCoach} from '../../../src/race/corner-coach.mjs';
import {selectionHref,readSelection} from '../../../src/app/selection.mjs';
import {createFront} from '../../../src/weather/dynamic-weather.mjs';
import {installWaterFilm} from '../../../src/weather/water-film.mjs';
import {grandRoute} from '../../../assets/track/grand-routes.mjs';

const h=1/120;
const conditions=['cloudCover','precipitation','fogBank','wetness','roadFilm','puddles','bodyWater'];
const url=q=>new URL(q,'https://coast.example/');
const sample=(track,seed)=>{
 const state={},front=createFront(track,seed);
 front.reset(state);
 const readings=[];
 for(let tick=1;tick<=120*140;tick++){
  front.step(state,h);
  if(tick%60===0)readings.push({...state});
 }
 return readings;
};
const keys=new Set(),fronts=new Set();
for(const {id:circuitId} of catalog.circuits){
 const eventId=circuitId===catalog.defaultCircuitId?'solo':circuitId+'-solo';
 for(const layout of grandRoute(circuitId)?['classic','grand']:['classic']){
  const track={circuitId,layout};
  const forecast=sample(track,1);
  assert.deepEqual(forecast,sample(track,1));
  assert.notDeepEqual(forecast,sample(track,2));
  const signature=forecast.map(s=>s.precipitation.toFixed(4)).join(',');
  assert(!fronts.has(signature),'each region and layout has its own front');fronts.add(signature);
  assert(forecast.every(s=>conditions.every(key=>s[key]>=0&&s[key]<=1)));
  assert(forecast.some(s=>s.cloudCover>.25&&!s.precipitation&&!s.wetness));
  assert(forecast.some(s=>s.precipitation>.06&&s.roadFilm>0&&s.puddles===0),'pores fill first');
  assert(forecast.some(s=>s.precipitation>.55&&s.puddles>.5&&s.wetness>.8));
  const stopped=forecast.findIndex(s=>!s.precipitation&&s.puddles>.25);
  assert(stopped>0,'standing water persists after the shower');
  assert(forecast.slice(stopped).some(s=>s.wetness<.05&&s.fogBank===0),'evaporation restores grip');
  for(const {id:carId} of catalog.cars){
   const entry={eventId,carId,layout,handling:'grip-v96'};
   for(const fixed of ['clear','rain','fog']){
    const old=catalog.recordKey({...entry,weather:fixed});
    assert.equal(catalog.recordKey({...entry,weather:fixed,weatherSeed:7}),old,'fixed slots ignore forecast');
    assert(!keys.has(old));keys.add(old);
   }
   for(const weatherSeed of [1,4,9]){
    const selection={carId,circuitId,weather:'dynamic',weatherSeed,...(layout==='grand'?{layout}:{})};
    const garage=readSelection(catalog,url(selectionHref(catalog,selection,'garage')).search);
    assert.deepEqual(garage,selection);
    assert.deepEqual(readSelection(catalog,url(selectionHref(catalog,garage)).search),selection);
    const key=catalog.recordKey({...entry,weather:'dynamic',weatherSeed});
    assert(!keys.has(key));keys.add(key);
    assert(key.endsWith(':dynamic-v1-'+weatherSeed));
    assert.notEqual(key,catalog.recordKey({...entry,weather:'dynamic',weatherSeed,tuned:true}));
    assert.notEqual(key,catalog.recordKey({...entry,weather:'dynamic',weatherSeed,wheelDynamics:true}));
   }
  }
 }
}
assert.equal(readSelection(catalog,'?weather=dynamic&forecast=../../9').weatherSeed,1);
assert(!('weatherSeed' in readSelection(catalog,'?weather=fog&forecast=9')));

const flat={circuitId:'ginestre',layout:'classic',length:1e7,width:1e3,
 sample:s=>({s,x:0,y:0,z:s,yaw:0}),project:(x,z)=>({s:z,lateral:x,y:0,yaw:0}),hasRail:()=>false};
function stop(model,opts,weather,delay){
 const v=createVehicle(flat,{model,weather,...opts}),s=v.state;
 for(let i=0;i<delay*120;i++)v.update(h);
 for(let i=0;i<1800&&s.speed<100/3.6;i++)v.update(h,{throttle:1});
 assert(s.speed>=100/3.6);
 const at=s.z;let maximum=0;
 for(let i=0;i<1300&&s.speed>.08;i++){
  v.update(h,{brake:1});
  maximum=Math.max(maximum,-s.longitudinalAccel);
 }
 assert(s.speed<=.08&&Math.abs(s.yaw)<.00001,'straight braking cannot trigger a scripted spin');
 return {metres:s.z-at,maximum};
}
for(const {id} of catalog.cars)for(const opts of [{},{assists:{}},{wheelDynamics:true}]){
 const dry=stop(id,opts,'clear',0),storm=stop(id,opts,'rain',0),front=stop(id,opts,'dynamic',21);
 assert.deepEqual(stop(id,opts,'dynamic',0),dry,'dry launch matches original');
 assert(front.metres>dry.metres*1.06&&front.metres<storm.metres,'intermediate friction '+id);
 assert(front.maximum<dry.maximum&&front.maximum>storm.maximum);
}
const damp=stop('f40',{},'dynamic',35),drying=stop('f40',{},'dynamic',58);
assert(damp.metres>drying.metres*1.08);
const t=providers.createTrack(T,new T.Scene(),{circuitId:'ginestre',quickArt:true});
const selection={weather:'dynamic',weatherSeed:1,model:'f40'};
const v=createVehicle(t,selection),grid=createRivals(t,selection),s=v.state;
for(let i=0;i<193;i++){
 v.update(1/8,{throttle:i<5?.8:0,steer:.1});
 grid.update(1/8,s);
 for(const {state} of grid.rivals)for(const k of conditions)assert.equal(state[k],s[k],'AI and player '+k);
}
assert(s.wetness>.84);
const retained=s.wetness;
v.reset(52,{refillBoost:false});
assert.equal(s.wetness,retained,'on-route recovery cannot dry the road');
const coach=createCornerCoach(t,selection);
assert(coach.update({s:565,speed:32,wetness:s.wetness}).recommended<coach.update({s:565,speed:32,wetness:0}).recommended);
const film=installWaterFilm(T,t,{low:true,regional:true});
film.update(24,s);
assert(t.roadWetness(150,.86)>0);
v.reset(8);
assert.equal(s.weatherTime,0);assert.equal(s.wetness,0);
film.update(0,s);
assert.equal(t.roadWetness(150,.86),0);
film.dispose();

// A completed lap and practice sector should load only in the same group.
const entries=new Map(),storage={getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v)};
const event=(eventId,weather,weatherSeed)=>providers.createEvent(t,{eventId,weather,weatherSeed,storage,carId:'f40',handling:'grip-v96'});
const lap=event('solo','dynamic',1);
for(let i=9;i<=Math.ceil(t.length);i++)lap.update(.05,{...t.sample(i),s:i,speed:20,lateral:0});
assert(lap.state.done&&lap.best);
assert(event('solo','dynamic',1).ghost(1));
for(const w of ['clear','rain','fog','dynamic'])assert.equal(event('solo',w,2).ghost(1),null);
const practice=event('practice','dynamic',1);
for(let i=practice.start+1;i<=practice.section.end;i++)practice.update(.05,{s:i,lateral:0,speed:20});
assert([...entries.keys()].some(k=>k.includes('practice')&&k.includes(':dynamic-v1-1:')));
// Both city and the night pass initialize the light rig with the track
// sample before they receive a driver state. Never flash a wet projector
// at full strength while the seeded weather is still clear.
for(const circuitId of ['akina','city']){
 const road=providers.createTrack(T,null,{circuitId,quickArt:true});
 const rig=createNightLighting(T,new T.Scene(),road,{weather:'dynamic'});
 assert(rig.stats().active);
 if(circuitId==='akina'){
  const flux=rig.rainProjectors.flux;
  assert.equal(flux.value,0);
  const pose=road.sample(24);
  rig.update({...pose,precipitation:.7,fogBank:.4,wetness:.8});
  assert(flux.value>.2);
  rig.update({...pose,precipitation:0,fogBank:0,wetness:.3});
  assert.equal(flux.value,0,'damp road after rain no longer scatters light in the air');
 }
 rig.dispose();
}
console.log('Dynamic weather PASS',fronts.size,'layouts, eight cars, three handling modes, wet stops, seeded AI, garage, ghosts and practice');
