import assert from 'node:assert/strict';
import {GAME_CATALOG as catalog} from '../../src/catalog/game-catalog.mjs';
import {WEATHER,weatherId} from '../../src/weather/weather-profile.mjs';
import {selectionHref,readSelection} from '../../src/app/selection.mjs';
import {createCornerCoach} from '../../src/race/corner-coach.mjs';
import {grandRoute} from '../../assets/track/grand-routes.mjs';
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
assert.equal(keys.size,192);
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
console.log('192 isolated weather/course/car records, both URL directions, clear defaults, lower wet coaching speed PASS');
for (const time of ['day','night']) {
 const race = {carId:'gtr',circuitId:'akina',weather:'rain',time};
 const garage = new URL(selectionHref(catalog,race,'garage'),'https://race.example/');
 assert.deepEqual(readSelection(catalog,garage.search),race);
 assert(!selectionHref(catalog,{...race,circuitId:'forest'}).includes('time='));
}
const akinaSlots=new Set();
for(const {id:carId} of catalog.cars)for(const {id:weather} of WEATHER){
 const version=['930','svj'].includes(carId)?1:2;
 const prior='coast-gt-record-akina-solo:'+carId+':v'+version+':grip-v96';
 const suffix=weather==='clear'?'':':'+weather;
 for(const layout of ['classic','grand']){
  const expected=prior+(layout==='grand'?':grand-v1':'')+suffix;
  for(const time of ['day','night']){
   const race={carId,circuitId:'akina',weather,time,layout};
   for(const destination of ['race','garage']){
    const link=selectionHref(catalog,race,destination);
    const restored=readSelection(catalog,new URL(link,'https://race.example/').search);
    assert.equal(restored.time,time);
    assert.equal(restored.layout??'classic',layout);
    assert.equal(restored.weather??'clear',weather);
    assert.equal(catalog.recordKey({...restored,eventId:'akina-solo',handling:'grip-v96'}),expected);
   }
  }
  assert.ok(!akinaSlots.has(expected));
  akinaSlots.add(expected);
 }
}
assert.equal(akinaSlots.size,48,'two Akina alignments, eight vehicles and three weather groups');
assert(!readSelection(catalog,'?circuit=akina&time=unknown').time);
assert(!readSelection(catalog,'?circuit=city&time=day').time);
for(const circuit of catalog.circuits){
 const selected=readSelection(catalog,`?circuit=${circuit.id}&layout=grand&car=f40&weather=fog&quality=low&resolution=native`);
 assert.equal(selected.layout,grandRoute(circuit.id)?'grand':undefined);
 for(const destination of ['race','garage']){
  const url=new URL(selectionHref(catalog,selected,destination),'https://race.example/build/');
  assert.deepEqual(readSelection(catalog,url.search),selected);
 }
 const classic=readSelection(catalog,`?circuit=${circuit.id}&layout=classic`);
 assert(!selectionHref(catalog,classic).includes('layout='),'classic links keep their original shape');
}
assert.equal(readSelection(catalog,'?scene=mesa&circuit=desert&layout=grand').layout,undefined);
assert(!selectionHref(catalog,{circuitId:'desert',scene:'mesa',layout:'grand'},'garage').includes('layout='));
assert.equal(readSelection(catalog,'?circuit=ginestre&layout=../../invalid').layout,undefined);
for(const grip of ['advanced','wheel'])for(const quality of ['high','low','eco'])for(const resolution of ['native','1080p','1440p','2160p']){
 const requested={carId:'r8',circuitId:'forest',layout:'grand',quality,resolution,weather:'rain',abs:false,tcs:false,esp:false,manual:true,grip};
 const toGarage=new URL(selectionHref(catalog,requested,'garage'),'https://race.example');
 const inGarage=readSelection(catalog,toGarage.search);
 assert.deepEqual(inGarage,requested);
 const back=new URL(selectionHref(catalog,{...inGarage,carId:'gt3',circuitId:'city'}),'https://race.example');
 assert.deepEqual(readSelection(catalog,back.search),{...requested,carId:'gt3',circuitId:'city'});
}
assert.deepEqual(readSelection(catalog,'?manual=0&abs=1&tcs=1&esp=1&grip=classic'),readSelection(catalog,''));
assert.deepEqual(readSelection(catalog,'?manual=1'),{...readSelection(catalog,''),manual:true,grip:'advanced'});
assert.deepEqual(readSelection(catalog,'?esp=0'),{...readSelection(catalog,''),esp:false,grip:'advanced'});
assert.deepEqual(readSelection(catalog,'?grip=advanced'),{...readSelection(catalog,''),grip:'advanced'});
assert.deepEqual(readSelection(catalog,'?grip=wheel'),{...readSelection(catalog,''),grip:'wheel'});
assert.deepEqual(readSelection(catalog,'?grip=secret'),readSelection(catalog,''));
