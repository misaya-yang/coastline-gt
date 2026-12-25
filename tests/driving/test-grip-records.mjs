import assert from 'node:assert/strict';
import {GAME_CATALOG as catalog} from '../../src/catalog/game-catalog.mjs';
const all=new Set();
for(const event of catalog.events.filter(e=>e.mode==='time-trial'))for(const car of catalog.cars)for(const weather of ['clear','rain','fog']){
 const old=catalog.recordKey({eventId:event.id,carId:car.id,weather,handling:'polished'}),now=catalog.recordKey({eventId:event.id,carId:car.id,weather,handling:'grip-v96'});assert(old&&now);assert.notEqual(old,now);assert(!all.has(old));all.add(old);assert(!all.has(now));all.add(now);
}
assert.equal(all.size,336);console.log('336 isolated legacy/V96 route-car-weather lap keys');
