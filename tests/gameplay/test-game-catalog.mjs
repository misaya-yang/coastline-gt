import { archivePath, archiveURL } from '../support/archive-paths.mjs';
// Real built-in content and a fixture proving extension needs no game-loop edits.
// Run: node test-game-catalog.mjs [dist]
import assert from 'node:assert/strict';
import {access,cp,mkdtemp,rm,symlink} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
const root=process.argv[2]?pathToFileURL(resolve(process.argv[2])+'/'):new URL('../../',import.meta.url);
const [T,{createCatalog,createProviders,GAME_CATALOG:c,GAME_PROVIDERS:p},{createVehicle},{createRace}]=await Promise.all([
 import(archiveURL('vendor/three/build/three.module.js',root)),import(archiveURL('src/catalog/game-catalog.mjs',root)),
 import(archiveURL('src/driving/physics.mjs',root)),import(archiveURL('src/race/race.mjs',root))
]);
assert.equal(c.cars.length,8);assert.equal(c.circuits.length,8);assert.equal(c.events.length,24);
assert.deepEqual(c.circuits.map(({id})=>id),['ginestre','alpine','desert','city','forest','akina','bayin','yunling']);
for(const {id} of c.circuits.slice(1)){
 for(const {id:carId} of c.cars){
  const version=id!=='yunling'&&['930','svj'].includes(carId)?1:2;
  assert.equal(c.recordKey({eventId:id+'-solo',carId}),'coast-gt-record-'+id+'-solo:'+carId+':v'+version);
 }
}
assert.equal(c.defaultCar.id,'930');assert.equal(c.fallbackCar.id,'svj');
assert.equal(c.defaultCircuit.id,'ginestre');assert.equal(c.defaultEvent.id,'solo');
assert.ok(Object.isFrozen(c.cars)&&Object.isFrozen(c.car('930').preview)&&Object.isFrozen(c.event('solo').legacyRecords));
assert.deepEqual(c.events.filter(e=>e.circuitId==='ginestre').map(e=>[e.id,e.mode,e.countdown]),[['solo','time-trial',2.8],['rivals','grid',2.8],['practice','practice',1.1]]);
for(const src of Object.values(c.car('930').preview))await access(archiveURL(src,root));
assert.equal(c.recordKey(),'coast-gt-lap-930-v1');
assert.equal(c.recordKey({carId:'svj'}),'coast-gt-lap-v1');
for(const handling of ['legacy','foundation','unrecognized'])assert.equal(c.recordKey({handling}),undefined);
for(const eventId of ['practice','rivals'])assert.equal(c.recordKey({eventId}),undefined);
assert.throws(()=>c.car('unregistered'),/Unknown car/);
assert.throws(()=>c.recordKey({eventId:'unregistered'}),/Unknown event/);

const fixture=()=>({
 defaultCarId:'comet',fallbackCarId:'comet',defaultCircuitId:'airfield',defaultEventId:'air-test',
 cars:[{id:'comet',label:'Comet 220',shortLabel:'Comet',provider:'scratch-car',physicsModel:'svj'}],
 circuits:[{id:'airfield',name:'Airfield',localName:'试车场',provider:'scratch-track'}],
 events:[{id:'air-test',label:'试车计时',mode:'time-trial',circuitId:'airfield',countdown:3,recordVersion:2}]
});
for(const [edit,error] of [
 [d=>d.cars.push({...d.cars[0]}),/duplicate ID/],
 [d=>d.cars[0].id='../../outside',/lowercase content ID/],
 [d=>d.cars[0].physicsMode='svj',/unknown field/],
 [d=>d.cars[0].label='  ',/short nonempty label/],
 [d=>d.cars[0].preview={front:'https://example.com/front.png',rear:'./assets/cars/a/rear.webp'},/packaged/],
 [d=>d.cars[0].preview={front:'./assets/cars/a/front.webp',rear:'./assets/cars/../rear.webp'},/packaged/],
 [d=>d.defaultCarId='nonexistent',/missing reference/],
 [d=>d.defaultEventId='nonexistent',/missing reference/],
 [d=>d.events[0].circuitId='nonexistent',/missing reference/],
 [d=>d.events[0].mode='download',/unsupported race mode/],
 [d=>d.events[0].countdown=Infinity,/0–12 seconds/],
 [d=>d.events[0].recordVersion=-1,/schema version/],
 [d=>d.events[0].legacyRecords=null,/expected an object/],
 [d=>d.events[0].legacyRecords={comet:'coast-gt-mute'},/reserved/],
 [d=>d.events[0].legacyRecords={svj:'coast-gt-lap-v1'},/unknown field/],
 [d=>d.events[0].mode='grid',/only a time trial/],
 [d=>{d.cars.push({...d.cars[0],id:'rocket'});d.events[0].legacyRecords={comet:'coast-gt-lap-v1',rocket:'coast-gt-lap-v1'};},/duplicate save slot/],
 [d=>{d.circuits.push({...d.circuits[0],id:'ridge'});d.defaultCircuitId='ridge';},/default circuit/],
 [d=>d.cars=Array(1),/expected an object/]
]){
 const bad=fixture();edit(bad);assert.throws(()=>createCatalog(bad),error);
}
const intended=fixture();
intended.cars.push({id:'shale',label:'Shale',shortLabel:'Shale',provider:'second-car',physicsModel:'930'});
intended.circuits.push({id:'basin',name:'Dry Basin',localName:'盆地',provider:'scratch-track'});
intended.events.push({id:'basin-test',label:'盆地计时',mode:'time-trial',circuitId:'basin',countdown:4,recordVersion:1});
const extension=createCatalog(intended);
assert.equal(extension.recordKey({eventId:'basin-test',carId:'shale'}),'coast-gt-record-basin-test:shale:v1');
assert.notEqual(extension.recordKey(),extension.recordKey({eventId:'basin-test'}),'no cross-course ghost');
intended.cars[0].label='mutated';
assert.equal(extension.car().label,'Comet 220','validated detached copy');

let outcome='ordinary',observed;
const factories={
 cars:{
  'scratch-car':async(T,scene,opts)=>{observed=opts;const root=new T.Group();scene.add(root);
   return {model:outcome==='ordinary'?opts.model:outcome,fallback:outcome==='comet',root,update(){},setTrack(){}};
  },
  'second-car':async(T,scene,opts)=>factories.cars['scratch-car'](T,scene,opts)
 },
 circuits:{'scratch-track':()=>({length:98,width:3,checkpoints:[27,52,73],sample:s=>({x:0,y:0,z:s,yaw:0}),
  surfaceY:()=>0,project:(x,z)=>({s:z,lateral:x,yaw:0})})},
 timing:{lap:createRace,practice:()=>null}
};
assert.throws(()=>createProviders(extension,{...factories,cars:{'scratch-car':factories.cars['scratch-car']}}),/no local "second-car"/);
assert.throws(()=>createProviders(extension,{...factories,circuits:{}}),/no local "scratch-track"/);
assert.throws(()=>createProviders(extension,{...factories,timing:{}}),/timing/);
const ex=createProviders(extension,factories),t1=ex.createTrack(T),t2=ex.createTrack(T,undefined,{circuitId:'basin'});
assert.throws(()=>ex.createEvent(t1,{eventId:'basin-test'}),/needs track "basin"/);
assert.throws(()=>ex.createEvent({length:98,width:3}),/unregistered/);
assert.equal(ex.createEvent(t2,{eventId:'basin-test'}).marks.length,3);
const exScene=new T.Scene();
assert.equal((await ex.createCar(T,exScene,{carId:'shale',track:t1,progressive:true})).model,'shale');
assert.deepEqual(observed,{model:'shale',track:t1,progressive:true});
outcome='comet';
assert.equal((await ex.createCar(T,exScene,{carId:'shale'})).fallback,true);
outcome='shale'; // an undeclared or unmarked fallback cannot silently select different handling
const before=exScene.children.length;
await assert.rejects(ex.createCar(T,exScene,{carId:'comet'}),/did not supply "comet"/);
assert.equal(exScene.children.length,before,'rejecting a fallback also detaches the wrong scene object');
const brokenGeometry=createProviders(extension,{...factories,circuits:{'scratch-track':()=>({length:NaN,width:3})}});
assert.throws(()=>brokenGeometry.createTrack(T),/as a playable track/);
const reusedTrack=factories.circuits['scratch-track']();
const crossCourse=createProviders(extension,{...factories,circuits:{'scratch-track':()=>reusedTrack}});
crossCourse.createTrack(T);
assert.throws(()=>crossCourse.createTrack(T,undefined,{circuitId:'basin'}),/cannot share the same track object/);

const track=p.createTrack(T);
assert.equal(track.name,c.circuit().name);
assert.equal(track.checkpoints.length,5);
const data=new Map(c.cars.map((car,i)=>[c.recordKey({carId:car.id}),JSON.stringify({time:112+i,frames:[[0,0,0,0,0],[1,0,0,1,0]]})]));
const reads=[],writes=[],storage={getItem(key){reads.push(key);return data.get(key);},setItem(key,value){writes.push(key);data.set(key,value);}};
for(const [i,entry] of c.cars.entries()){
 const race=p.createEvent(track,{carId:entry.id,storage});
 assert.equal(race.best,112+i);assert.ok(race.ghost(.5));
 const car=await p.createCar(T,new T.Scene(),{carId:entry.id,track,progressive:true});
 assert.equal(car.model,entry.id);assert.equal(car.fallback,false);
 const vehicle=createVehicle(track,{model:entry.physicsModel});vehicle.reset(race.start);
 for(let step=0;step<140;step++){const q=vehicle.update(1/120,{throttle:1});race.update(1/120,q);car.update(q,1/120);}
 assert.ok(vehicle.state.speed>3&&race.state.time>1&&car.root.isObject3D);
}
assert.deepEqual(reads,c.cars.map(e=>c.recordKey({carId:e.id})));
// Exercise the real asset fallback without touching release files, HTTP,
// browser globals, or the existing loader caches.
const brokenPack=await mkdtemp(resolve(tmpdir(),'coast-catalog-fallback-'));
let warned=false;
try{
 for(const f of ['src/world/stand-transition.mjs','src/render/sun-shadow.mjs',
    'assets/terrain/coastal-scans.mjs','src/vehicles/car.mjs','src/vehicles/tyre-flex.mjs','src/driving/vehicle-specs.mjs','src/race/race.mjs','src/race/route-traversal.mjs','src/race/route-records.mjs','assets/track/choices/index.mjs','assets/track/choices/alpine.mjs','assets/track/choices/desert.mjs','assets/track/choices/city.mjs','src/race/practice.mjs','src/world/track.mjs','src/world/branch-roads.mjs','src/world/fork-pavement.mjs','src/world/road-network.mjs','src/world/roadside-posts.mjs','src/catalog/game-catalog.mjs','src/weather/weather-profile.mjs','src/world/road-scans.mjs','src/driving/barrier-contact.mjs'])
  await cp(archiveURL(f,root),resolve(brokenPack,archivePath(f,root)));
 await symlink(fileURLToPath(archiveURL('vendor',root)),resolve(brokenPack,'vendor'),'dir');
 await cp(archiveURL('assets/track',root),resolve(brokenPack,archivePath('assets/track',root)),{recursive:true});
 await cp(archiveURL('assets/cars',root),resolve(brokenPack,archivePath('assets/cars',root)),{recursive:true,filter:src=>!/\/930\/body(?:-cgt2)?\.bin\.gz$/.test(src)});
 const {GAME_PROVIDERS:broken}=await import(pathToFileURL(resolve(brokenPack,archivePath('src/catalog/game-catalog.mjs',root))));
 const warn=console.warn;
 try{
  console.warn=(...args)=>{if(String(args[0]).includes('930 asset unavailable'))warned=true;else warn(...args);};
  const car=await broken.createCar(T,new T.Scene(),{progressive:true});
  assert.equal(car.model,'svj');assert.equal(car.fallback,true);
  const route=broken.createTrack(T),loaded=broken.createEvent(route,{carId:car.model,storage});
  assert.equal(loaded.best,113);
  assert.equal(reads.pop(),'coast-gt-lap-v1','the missing Porsche must not select its ghost for fallback geometry');
 }finally{console.warn=warn;}
 assert.ok(warned);
}finally{await rm(brokenPack,{recursive:true,force:true});}
function crossGates(race,dt){
 for(let s=race.start+1;s<=track.length+2;s++){
  const wrapped=s%track.length,pt=track.sample(wrapped);
  race.update(dt,{...pt,s:wrapped,y:track.surfaceY(wrapped),lateral:0,speed:20});
 }
 assert.equal(race.state.done,true);
}
for(const options of [{eventId:'rivals'},{eventId:'practice'},{handling:'legacy'},{handling:'foundation'}]){
 const race=p.createEvent(track,{storage,...options});assert.equal(race.state.best,null);assert.equal(race.ghost(.5),null);
 if(options.eventId==='practice')assert.equal(typeof race.choose,'function');
 else crossGates(race,.02);
}
assert.equal(reads.length,8,'comparison and alternate modes cannot read the active solo ghost');
assert.deepEqual(writes,[],'comparison and alternate modes cannot write the active record');
crossGates(p.createEvent(track,{storage}),.03);
assert.deepEqual(writes,['coast-gt-lap-930-v1']);
console.log('Game catalogue: eight packaged cars + eight routes; strict IDs, references, local providers, fixture extension, bad fallback, and isolated records PASS.');
