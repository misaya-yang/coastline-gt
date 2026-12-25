import assert from 'node:assert/strict';
import {GAME_CATALOG as catalog} from '../../../src/catalog/game-catalog.mjs';
import {library,stockBuild,preset,hasTuning,hasWorkshop,cleanBuild,workshopKey} from '../../../src/workshop/build.mjs';
import {donorsFor} from '../../../src/workshop/performance.mjs';
import {driverSettings,installPaddles} from '../../../src/driving/driver-settings.mjs';
import {economyClock,renderTarget,economyRaster} from '../../../src/render/targets.mjs';
import {sectorBook} from '../../../src/race/sector-book.mjs';
const map=new Map([['coast-gt-lap-930-v1','old'],['coast-gt-mute','1']]);
const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)};
for(const {id} of catalog.cars){
 const donors=donorsFor(id),book=library(store,id,donors);
 assert.ok(!hasWorkshop(book.read().current));
 const a=preset('track'),b=preset('rally');
 assert.ok(hasTuning(a)&&hasTuning(b));
 if(donors.length)a.engine=donors[0];
 const paint={body:{color:'#aaccff',finish:'pearl'}};
 const c=cleanBuild({paint,rims:'rally',engine:'impossible',decals:[null]});
 assert.equal(c.engine,'stock');
 assert.deepEqual(c.paint,paint);assert.equal(hasTuning(c),false);
 assert.equal(hasWorkshop(c),true);
 book.save('高山',a);book.save('砂砾',b);
 assert.deepEqual(book.read().current,stockBuild());
 book.apply(a);
 assert.deepEqual(book.read().current,a);
 assert.equal(book.remove('高山').length,1);
 book.save('砂砾',c);assert.equal(book.read().saves.length,1);
 assert.deepEqual(book.read().current,a);
 assert.throws(()=>library({getItem:store.getItem,setItem(){throw Error('quota');}},id,donors).apply(b));
 assert.deepEqual(book.read().current,a);
 book.apply(stockBuild());assert.deepEqual(book.read().saves[0].build,c);
}
assert.equal(map.get('coast-gt-lap-930-v1'),'old');
assert.equal(map.get('coast-gt-mute'),'1');
map.set(workshopKey('930'),'mistyped data');
assert.deepEqual(library(store,'930',[]).read().current,stockBuild());
assert.deepEqual(cleanBuild({tune:{finalDrive:1e6,brakeBias:null,rideHeight:-10}}).tune,
 {...stockBuild().tune,finalDrive:1.35,rideHeight:-4});
assert.equal(driverSettings(new URLSearchParams()),undefined);
assert.deepEqual(driverSettings(new URLSearchParams('manual=1&abs=0')),{abs:false,tcs:true,esp:true,manual:true});
for(const [query,assists] of [['',{abs:true,tcs:true,esp:true,manual:false}],['&abs=0&tcs=0&esp=0&manual=1',{abs:false,tcs:false,esp:false,manual:true}]]){
 assert.deepEqual(driverSettings(new URLSearchParams('grip=wheel'+query)),assists);
 assert.deepEqual(driverSettings(new URLSearchParams('grip=advanced'+query)),assists);
}
assert.deepEqual(renderTarget('2160p'),[3840,2160]);
assert.deepEqual(economyRaster(1920,1080,0),[1280,720]);
assert.equal(installPaddles({},false),null);
for(const hz of [60,90,120]){
 const clock=economyClock();let draws=0;
 for(let i=1;i<=hz*10;i++)if(clock.due(i*1000/hz))draws++;
 assert.equal(draws,300);
 for(let i=0;i<90;i++)clock.observe(.05);
 assert.equal(clock.level,0);
 for(let i=0;i<540;i++)clock.observe(.0334);
 assert.equal(clock.level,1);
}
const book=sectorBook(store,'probe'),clock={splitTime:9,time:23};
book.tick({},'checkpoint',clock);assert.equal(book.last.best,9);
book.tick({postHits:1},'finish',clock);assert.equal(book.last.best,null);
book.reset();book.relocate();
book.tick({},'checkpoint',{splitTime:7});assert.equal(book.last.best,9);
book.tick({},'finish',clock);assert.equal(book.last.best,16);
console.log('PASS independent builds, cosmetic and tuned classes, invalid/denied saves, manual selection, clean sector and paced rendering');

// A GT3 donor gear value must not upgrade a four-speed 930 once the swap is removed.
const {performanceFor}=await import('../../../src/workshop/performance.mjs');
const sixth=stockBuild();
sixth.tune.gears[5]=1.2;
assert.equal(performanceFor('930',sixth).stock,true);
assert.equal(performanceFor('930',{...sixth,engine:'gt3'}).stock,false);

// Simulate losing the body-kit download while the user cancels preview.
const T=await import('../../../vendor/three/build/three.module.js');
const {createCar}=await import('../../../src/vehicles/car.mjs');
const {createRig,restoreShowroomBuild}=await import('../../../src/workshop/rig.mjs');
const car=await createCar(T,new T.Scene(),{model:'f40'});
const rig=createRig(T,car),body=car.root.getObjectByName('f40 | coachwork');
const datum=body.position.y;
const raised=stockBuild();raised.tune.rideHeight=2;await rig.update(raised);
assert.equal(body.position.y,datum+.02);
const original=globalThis.fetch;
try{
 let fail;
 const begun=new Promise(resolve=>{
  globalThis.fetch=()=>new Promise((_,reject)=>{fail=reject;resolve();});
 });
 const preview=rig.update({...raised,aero:'track'});
 await begun;
 const cancel=rig.update(stockBuild());
 fail(Error('connection lost'));
 await assert.rejects(preview,/connection lost/);
 await cancel;assert.equal(body.position.y,datum);
}finally{globalThis.fetch=original;rig.dispose();}

// A previously saved kit can also fail on a fresh page or after switching
// vehicles. Restore all visual parts without replacing the owner's book.
{
 const installed=stockBuild();
 installed.aero='rally';installed.suspension='rally';installed.tune.rideHeight=3;
 const garage=library(store,'f40',donorsFor('f40'));
 garage.apply(installed);
 const key=workshopKey('f40'),prior=store.getItem(key);
 const entry={car,rig:createRig(T,car),build:stockBuild()};
 let requests=0;
 try{
  globalThis.fetch=async()=>{requests++;throw Error('assembly offline');};
  const error=await restoreShowroomBuild(entry,store);
  assert.match(error.message,/assembly offline/);
  assert.equal(body.position.y,datum);
  assert.deepEqual(entry.build,stockBuild());
  assert.equal(entry.performance,null);
  assert.equal(store.getItem(key),prior);
  const {readFile}=await import('node:fs/promises');
  globalThis.fetch=async url=>{requests++;return new Response(await readFile(url));};
  assert.equal(await restoreShowroomBuild(entry,store),undefined);
  assert.deepEqual(entry.build,installed);
  assert.equal(entry.performance.stock,false);
  assert(Math.abs(body.position.y-datum-.061)<1e-7);
  assert.equal(store.getItem(key),prior);
  assert.equal(requests,2);
  garage.apply(stockBuild());
  await restoreShowroomBuild(entry,store);
  assert.equal(body.position.y,datum);
  assert(entry.performance.stock);
 }finally{globalThis.fetch=original;entry.rig.dispose();}
}
