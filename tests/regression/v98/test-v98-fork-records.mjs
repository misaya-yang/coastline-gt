// Save integrity uses projected poses on the actual survey. Input, braking
// and rendered ghost playback are separate tests in browser/junction-drive.py.
import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {GAME_CATALOG as catalog,GAME_PROVIDERS as providers} from '../../../src/catalog/game-catalog.mjs';
import {sectorBook} from '../../../src/race/sector-book.mjs';
import {roadSupport} from '../../../src/world/road-network.mjs';

for(const [circuitId,layout,count] of [['alpine','classic',2],['desert','grand',1],['city','grand',1]]){
 const track=providers.createTrack(T,null,{circuitId,layout});
 assert.equal(track.branches.length,count);
 const other=providers.createTrack(T,null,{circuitId,layout:layout==='grand'?'classic':'grand'});
 assert.equal(other.branches,undefined);
 const eventId=circuitId+'-solo',opts={eventId,carId:'930',layout};
 const base=catalog.recordKey(opts);
 assert.equal(base,'coast-gt-record-'+eventId+':930:v1'+(layout==='grand'?':grand-v1':''));
 const sectorKey='coast-gt-sectors-v1:'+base;
 const old=JSON.stringify({time:1,frames:[[0,1,2,3,4],[1,2,3,4,5]]});
 const saved=new Map([[base,old],[sectorKey,'[1,1,1,1,1,1]']]);
 const storage={getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)};
 const make=()=>providers.createEvent(track,{...opts,storage});
 const stale=base+':via-'+track.branches[0].id;
 saved.set(stale,JSON.stringify({time:121,frames:Array.from({length:12001},(_,i)=>[i/100,0,0,0,0])}));
 const isolated=providers.createEvent(track,{...opts,storage:{getItem:k=>k===base?null:saved.get(k)}});
 assert.equal(isolated.best,null,'reject oversized ghost data in any slot');
 saved.delete(stale);
 function drive(race,book,road,a,b,speed=25){
  const n=Math.ceil(Math.abs(b-a)),dt=Math.abs(b-a)/n/speed;
  for(let i=1;i<=n&&!race.state.done;i++){
   const p=road.sample(a+(b-a)*i/n),hit=track.project(p.x,p.z);
   const car={...hit,x:p.x,y:roadSupport(track,hit),z:p.z,yaw:p.yaw,roadWidth:hit.width,speed};
   const event=race.update(dt,car);
   book?.tick(car,event,race.state);
   assert.equal(race.state.routeBlocked,false,'valid movement at '+hit.s);
  }
 }
 function lap(taken,speed){
  const race=make(),book=sectorBook(storage,base);
  assert.equal(race.best,1);
  let s=race.start;
  for(const road of taken){
   drive(race,book,track,s,road.start,speed);
   drive(race,book,road,0,road.length,speed);
   s=road.end;
  }
  drive(race,book,track,s,track.length+1,speed);
  assert.equal(race.state.next,5);
  assert.ok(race.state.done);
  assert.equal(saved.get(base),old);
  assert.equal(saved.get(sectorKey),'[1,1,1,1,1,1]');
  return race;
 }
 assert.equal(lap([],25).state.newBest,false);
 for(let mask=1;mask<(1<<count);mask++){
  const roads=track.branches.filter((_,i)=>mask&(1<<i));
  const via=roads.map(r=>r.id),suffix=':via-'+via.join('+');
  const key=catalog.recordKey({...opts,via:via.slice().reverse()});
  assert.equal(key,base+suffix);
  for(const variant of [{weather:'rain'},{weather:'dynamic',weatherSeed:7},{tuned:true},{wheelDynamics:true},{advanced:true}]){
   const group=catalog.recordKey({...opts,...variant});
   assert.notEqual(group,base);
   assert.equal(catalog.recordKey({...opts,...variant,via}),group+suffix);
  }
  const first=lap(roads,25);
  assert.equal(first.state.viaSuffix,suffix);
  assert.equal(first.state.lapPreviousBest,null);
  assert.equal(first.state.newBest,true);
  const file=saved.get(key),record=JSON.parse(file);
  assert.equal(record.time,first.state.time);
  assert.equal(record.splits.length,5);
  assert.ok(JSON.parse(saved.get(sectorKey+suffix))[5]>0);
  const again=lap(roads,20);
  assert.equal(again.state.lapPreviousBest,record.time);
  assert.equal(again.state.newBest,false);
  assert.equal(saved.get(key),file);
  const rerun=make();
  drive(rerun,null,track,rerun.start,roads[0].start);
  for(const [i,b] of roads.entries()){
   if(i)drive(rerun,null,track,roads[i-1].end,b.start);
   drive(rerun,null,b,0,b.length);
  }
  for(const b of roads){
   const p=b.sample(b.length*.5),f=record.frames.find(([,x,,z])=>Math.hypot(x-p.x,z-p.z)<1.5);
   assert.ok(f,'recorded physical branch, not equivalent main station');
   const pose=rerun.ghost(f[0]);
   assert.ok(pose&&Math.hypot(pose.x-p.x,pose.z-p.z)<1.5);
  }
  const reset=make(),road=roads[0];
  drive(reset,null,track,reset.start,road.start);
  drive(reset,null,road,0,road.length*.6);
  assert.equal(reset.state.viaSuffix,':via-'+road.id);
  assert.equal(reset.relocate(road.end+1),false);
  reset.relocate(reset.state.resetS);
  assert.equal(reset.state.viaSuffix,'');
  assert.equal(reset.best,1);
  assert.throws(()=>catalog.recordKey({...opts,via:[via[0],via[0]]}),RangeError);
  assert.throws(()=>catalog.recordKey({...opts,via:['foreign']}),RangeError);
 }
 console.log(circuitId,layout,'legacy lap, six splits, recovery and',2**count-1,'independent side-road ghosts');
}
