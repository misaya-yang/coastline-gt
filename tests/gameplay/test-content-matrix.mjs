import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import { GAME_CATALOG as catalog, GAME_PROVIDERS as providers } from '../../src/catalog/game-catalog.mjs';
const keys=[];
for(const course of catalog.circuits){
 const track=providers.createTrack(T,undefined,{circuitId:course.id});
 const modes=catalog.events.filter(e=>e.circuitId===course.id);
 assert.equal(modes.length,3);
 for(const c of catalog.cars){
  const records=[];
  const storage={getItem(k){records.push(k);return null;},setItem(k){records.push(k);}};
  const solo=modes.find(e=>e.mode==='time-trial');
  const race=providers.createEvent(track,{eventId:solo.id,carId:c.id,storage});
  keys.push(catalog.recordKey({eventId:solo.id,carId:c.id}));
  for(const mode of modes.filter(e=>e!==solo)){
   const v=providers.createEvent(track,{eventId:mode.id,carId:c.id,storage});
   if(mode.mode==='practice'){
    assert.ok(typeof v.choose==='function' && v.section.end<=track.length);
    for(const q of track.practiceSections??[]){v.choose(q.id);assert.deepEqual(v.section,q);}
   }
  }
  assert.deepEqual(records,[keys.at(-1)]);
  assert.ok(race.marks.length>=3);
 }
}
assert.equal(keys.length,64);assert.equal(new Set(keys).size,64);
console.log('64 unique route/car records, 24 events, practice selection and no cross-course ghost writes PASS');
