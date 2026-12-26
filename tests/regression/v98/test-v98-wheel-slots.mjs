import assert from 'node:assert/strict';
import {GAME_CATALOG as catalog,createProviders} from '../../../src/catalog/game-catalog.mjs';

import {grandRoute} from '../../../assets/track/grand-routes.mjs';

const table=(list,f)=>Object.fromEntries(list.map(e=>[e.provider,f]));
const providers=createProviders(catalog,{
 cars:table(catalog.cars,()=>{}),
 circuits:table(catalog.circuits,(_t,_s,{layout})=>({layout,length:5,width:2,sample(){},project(){},surfaceY(){}})),
 timing:{lap:(_t,_box,k)=>k,practice:(_t,{key})=>key}
});
const slots=new Set(),originals=new Set();
for(const {id:circuitId} of catalog.circuits){
 for(const layout of grandRoute(circuitId)?['classic','grand']:['classic']){
  const track=providers.createTrack(null,null,{circuitId,layout});
  for(const {id:eventId,mode} of catalog.events.filter(e=>e.circuitId===circuitId)){
   for(const {id:carId} of catalog.cars)for(const weather of ['clear','rain','fog'])for(const tuned of [false,true]){
    const opts={eventId,carId,weather,handling:'grip-v96',tuned};
    const slot=providers.createEvent(track,{...opts,wheelDynamics:true,advanced:true});
    if(mode==='grid'){
     assert.equal(slot,undefined);continue;
    }
    assert.ok(slot?.includes(':wheel-v1'));
    assert.equal(slot.includes(':grand-v1'),layout==='grand');
    assert.equal(slot.includes(':workshop-v1'),tuned);
    assert.equal(slot,providers.createEvent(track,{...opts,wheelDynamics:true}));
    assert.ok(!slots.has(slot),slot);slots.add(slot);
    if(circuitId!=='yunling'&&!(circuitId==='akina'&&layout==='grand'))originals.add(slot);
    for(const advanced of [true,false]){
     const old=providers.createEvent(track,{...opts,advanced});
     assert.notEqual(slot,old);
     assert.equal(old.includes(':grip-advanced'),advanced);
     assert.equal(old,providers.createEvent(track,{...opts,advanced,wheelDynamics:false}));
    }
   }
  }
 }
}
assert.equal(originals.size,1248,'the original 13 layouts retain every wheel key');
assert.equal(slots.size,1440);
console.log('Wheel dynamics records and practice storage retain 1,440 distinct keys.');
