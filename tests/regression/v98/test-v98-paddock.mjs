import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {GAME_CATALOG as catalog} from '../../../src/catalog/game-catalog.mjs';
import {planSelection} from '../../../src/app/paddock.mjs';
import {stageDriver} from '../../../src/app/driver-session.mjs';
import {readSelection} from '../../../src/app/selection.mjs';
import {rosterFor} from '../../../assets/rivals/loader.mjs';
import {createTrack} from '../../../src/world/track.mjs';
import {createRivals} from '../../../src/race/rivals.mjs';
import {settleGrid} from '../../../src/driving/grid-contact.mjs';
import {VEHICLE_DYNAMICS} from '../../../src/driving/physics.mjs';

const base=readSelection(catalog,'?circuit=akina&car=930&layout=grand&weather=dynamic&forecast=7&quality=standard');
const plan=changes=>planSelection(catalog,base,{...base,...changes});
for(const car of catalog.cars){
 const {local,next}=plan({carId:car.id,time:'night',manual:true,tcs:false,grip:'wheel'});
 assert.equal(local,true);
 assert.equal(next.carId,car.id);
 assert.equal(next.weatherSeed,7);
 assert.equal(next.grip,'wheel');
 assert.equal(next.tcs,false);
}
for(const change of [{circuitId:'city'},{time:'day'},{layout:'classic'},{weather:'fog'},
 {weatherSeed:8},{quality:'high'},{resolution:'720p'},{lighting:'ultra'}])assert.equal(plan(change).local,false);
const mesa=readSelection(catalog,'?scene=mesa&car=930&weather=rain');
assert.ok(planSelection(catalog,mesa,{...mesa,carId:'f40'}).local);
assert.ok(!planSelection(catalog,mesa,{...mesa,scene:null}).local);

// Both a visual substitute and a failed progressive upload must leave the
// playable rig and shared car geometry intact. Every private resource retires.
const old={root:new T.Group()},shared=new T.BoxGeometry(),retired=[];
shared.addEventListener('dispose',()=>assert.fail('freed a live wheel'));
old.root.add(new T.Mesh(shared,new T.MeshStandardMaterial()));
for(const stage of ['substitute','upload','parts']){
 const resource=new T.MeshStandardMaterial();
 resource.addEventListener('dispose',()=>retired.push(stage));
 const providers={async createCar(T,group){
  const root=new T.Group();group.add(root);root.add(new T.Mesh(shared,resource));
  return {model:'gtr',fallback:stage==='substitute',root,
   visualsReady:stage==='upload'?Promise.reject(Error('upload')):Promise.resolve()};
 }};
 const prepare=async(car,build,options)=>{
  assert.equal(stage,'parts');
  assert.deepEqual(options.retained,[old.root]);
  assert.equal(car.root.parent,null);
  resource.dispose();throw Error('parts');
 };
 await assert.rejects(stageDriver(T,providers,prepare,'gtr',null,old),stage==='substitute'?/unavailable/:new RegExp(stage));
}
assert.deepEqual(retired,['substitute','upload','parts']);

// Use the real roster, storm clock and contact solver. Different paints on
// copies of the player's powertrain must fail even if all of them finish.
const track=createTrack(T,null,{circuitId:'city'});
const field=rosterFor(track.circuitId,'930');
const race=createRivals(track,{field,model:'930',handling:'grip-v96',weather:'dynamic',weatherSeed:6});
assert.deepEqual(race.rivals.map(r=>r.state.model),field);
assert.equal(new Set(field).size,3);
for(const {state:q} of race.rivals){
 const spec=VEHICLE_DYNAMICS[q.model];
 assert.equal(q.redline,spec.red);
 assert.equal(q.halfLength,spec.span);
 assert.equal(q.driveLayout,spec.layout);
}
let maxWet=0;
for(let i=0;i<180*120&&race.rivals.some(r=>!r.race.state.done);i++){
 race.update(1/120);
 const active=race.rivals.filter(r=>!r.race.state.done);
 settleGrid(active.map(r=>r.vehicle));
 for(const r of active){
  assert.equal(r.state.weatherTime,active[0].state.weatherTime);
  assert.equal(r.state.wetness,active[0].state.wetness);
  maxWet=Math.max(maxWet,r.state.wetness);
 }
}
assert.ok(maxWet>.35);
for(const {race:r} of race.rivals)assert.ok(r.state.done&&r.state.next===track.checkpoints.length);
console.log('Paddock handoff, shared resource ownership and mixed-chassis wet city grid PASS');
