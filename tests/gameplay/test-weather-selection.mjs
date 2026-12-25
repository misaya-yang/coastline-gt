import assert from 'node:assert/strict';
import {GAME_CATALOG as catalog} from '../../src/catalog/game-catalog.mjs';
import {WEATHER,weatherId} from '../../src/weather/weather-profile.mjs';
import {selectionHref,readSelection} from '../../src/app/selection.mjs';
import {createCornerCoach} from '../../src/race/corner-coach.mjs';
const keys=new Set();
for(const circuit of catalog.circuits)for(const car of catalog.cars)for(const w of WEATHER){
 const ids={carId:car.id,circuitId:circuit.id,weather:w.id};
 const eventId=circuit.id===catalog.defaultCircuitId?'solo':circuit.id+'-solo';
 const key=catalog.recordKey({eventId,carId:car.id,weather:w.id});assert.ok(!keys.has(key));keys.add(key);
 const q=selectionHref(catalog,ids,'garage'),a=readSelection(catalog,new URL(q,'https://race.example/').search);
 assert.equal(a.carId,car.id);assert.equal(a.circuitId,circuit.id);assert.equal(a.weather??'clear',w.id);
 if(w.id==='clear')assert.equal(key,catalog.recordKey({eventId,carId:car.id}));
 else assert.ok(key.endsWith(':'+w.id));
}
assert.equal(keys.size,168);
assert.equal(weatherId('__proto__'),'clear');
assert.deepEqual(readSelection(catalog,'?weather=javascript:test'),readSelection(catalog,''));
for(const quality of ['low','high']){
 const input=readSelection(catalog,'?scene=mesa&quality='+quality+'&weather=rain&unrelated=discard');
 const garage=new URL(selectionHref(catalog,input,'garage'),'https://race.example/build/');
 const back=readSelection(catalog,garage.search);
 back.carId='r8';
 const url=new URL(selectionHref(catalog,back),'https://race.example/build/');
 assert.deepEqual(Object.fromEntries(url.searchParams),{car:'r8',circuit:'desert',weather:'rain',scene:'mesa',quality},
  'changing cars in the garage must keep the selected Fruita scene, weather and quality');
 assert(!selectionHref(catalog,{...back,circuitId:'city'}).includes('scene='));
}
assert.equal(selectionHref(catalog,readSelection(catalog,'?circuit=forest&quality=low&resolution=native')),
 './?car=930&circuit=forest&quality=low&resolution=native');
assert.deepEqual(readSelection(catalog,'?quality=ultra&resolution=javascript:test&scene=bad'),readSelection(catalog,''));
const t={length:3000,sample(s){return {yaw:s*.02}}};const c=createCornerCoach(t),r=createCornerCoach(t,{weather:'rain'});
const input={s:280,speed:30};const dry=c.update(input),wet=r.update(input);
assert.ok(wet.recommended<dry.recommended);
console.log('168 isolated weather/course/car records, both URL directions, clear defaults, lower wet coaching speed PASS');
for (const time of ['day','night']) {
 const race = {carId:'gtr',circuitId:'akina',weather:'rain',time};
 const garage = new URL(selectionHref(catalog,race,'garage'),'https://race.example/');
 assert.deepEqual(readSelection(catalog,garage.search),race);
 assert(!selectionHref(catalog,{...race,circuitId:'forest'}).includes('time='));
}
assert(!readSelection(catalog,'?circuit=akina&time=unknown').time);
assert(!readSelection(catalog,'?circuit=city&time=day').time);
