import * as T from '../../../vendor/three/build/three.module.js';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {GAME_CATALOG as catalog,GAME_PROVIDERS as providers} from '../../../src/catalog/game-catalog.mjs';
import {grandRoute} from '../../../assets/track/grand-routes.mjs';
import {decodeDivide} from '../../../assets/terrain/grand/divide.mjs';
import {erectCleavage,readCleavage} from '../../../assets/terrain/alpine-schist/cleavage.mjs';
import {createTerrain} from '../../../src/world/terrain.mjs';
import {buildGrandPlace} from '../../../assets/terrain/grand/places.mjs';
import {station} from '../../../assets/terrain/grand/fabrication.mjs';
import {postRegistry} from '../../../src/world/roadside-posts.mjs';

const classic={ginestre:2457.218,alpine:2341.755,desert:2431.182,city:2013.065,forest:2088.557,akina:4126.472,bayin:2767.588,yunling:6941.110};
const lengths={ginestre:6773.645,alpine:8499.009,forest:7343.745,desert:7986.804,city:6169.364,bayin:7825.551,akina:8639.526};
assert.deepEqual(catalog.circuits.map(c=>c.id),Object.keys(classic));
const originals=new Set();
const packed=name=>Uint8Array.from(gunzipSync(readFileSync(new URL('../../../assets/terrain/'+name,import.meta.url)))).buffer;
const divide=decodeDivide(packed('grand/alder-divide.bin.gz'));
assert.throws(()=>decodeDivide(new ArrayBuffer(36)));
const kit=readCleavage(T,packed('alpine-schist/jointed-limestone.bin.gz'));
assert.equal(kit.length,8);
for(const g of kit)assert.ok(g.attributes.position.array.every(Number.isFinite));
const keys=new Set(),data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
globalThis.window={};globalThis.requestAnimationFrame=()=>0;
for(const {id} of catalog.circuits){
 const old=providers.createTrack(T,null,{circuitId:id});
 assert.equal(old.layout,'classic');
 assert.equal(Number(old.length.toFixed(3)),classic[id]);
 const scene=new T.Scene();
 const t=providers.createTrack(T,scene,{circuitId:id,layout:'grand',quickArt:true});
 const eventId=catalog.events.find(e=>e.circuitId===id&&e.mode==='time-trial').id;
 for(const {id:carId} of catalog.cars)for(const weather of ['clear','rain','fog']){
  for(const layout of Object.hasOwn(lengths,id)?['classic','grand']:['classic'])for(const advanced of [true,false])for(const tuned of [true,false]){
   const key=catalog.recordKey({eventId,carId,weather,layout,advanced,tuned,handling:'grip-v96'});
   assert.ok(key&&!keys.has(key));keys.add(key);
   if(id!=='yunling'&&!(id==='akina'&&layout==='grand')){
    const v1=carId==='930'||carId==='svj';
    const coast=id==='ginestre'&&v1;
    const slot=coast?(carId==='930'?'coast-gt-lap-930-v1':'coast-gt-lap-v1'):
      'coast-gt-record-'+(id==='ginestre'?'solo':id+'-solo')+':'+carId+(v1?':v1':':v2');
    const historical=slot+':grip-v96'+(layout==='grand'?':grand-v1':'')+(tuned?':workshop-v1':'')+
      (advanced?':grip-advanced':'')+(weather==='clear'?'':':'+weather);
    assert.equal(key,historical,'an original lap or ghost key changed');
    originals.add(key);
   }
   assert.equal(key.includes(':grand-v1'),layout==='grand');
   assert.equal(key.includes(':workshop-v1'),tuned);
   assert.equal(key.includes(':grip-advanced'),advanced);
  }
 }
 if(!Object.hasOwn(lengths,id)){
  assert.equal(grandRoute(id),null);assert.equal(t.length,old.length);continue;
 }
 assert.equal(t.layout,'grand');
 assert.equal(Number(t.length.toFixed(3)),lengths[id]);
 if(id==='akina'){
  assert.ok(t.length>old.length*2.08);
  assert.equal(t.branches.length,2);
  const centre=t.points.map(p=>p.y),bottom=Math.min(...centre);
  assert.ok(centre[0]-bottom>330&&Math.max(...centre)-bottom>340);
  assert.equal(old.branches,undefined);
  assert.equal(old.gutterRanges.length,5);
 }else assert.ok(t.length>old.length*2.5);
 assert.equal(t.checkpoints.length,5);
 assert.deepEqual(t.sample(0),t.sample(t.length));
 assert.ok(Object.isFrozen(grandRoute(id).points[0]));
 if(id==='forest')t.divideElevation=divide;
 const land=createTerrain(T,scene,t,{quickArt:true});
 if(id==='akina')await land.groundReady;
 const place=await buildGrandPlace(T,land,t);
 const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,1,0),0,6);
 scene.updateMatrixWorld(true);
 let newLength=0,grade=0,lat=0,offset=0,cover=Infinity;
 const ground=land.renderedGroundY||land.groundY;
 for(let s=1;s<t.length;s+=4){
  const p=t.sample(s),prev=old.project(p.x,p.z);
  if(Math.hypot(prev.x-p.x,prev.z-p.z)>55)newLength+=4;
  grade=Math.max(grade,Math.abs(t.sample(s-1).y-t.sample(s+1).y)/2);
  for(const d of [-5.95,-3,0,3,5.95]){
   const [x,,z]=station(t,s,d),hit=t.project(x,z);
   const ds=Math.abs(hit.s-s),y=t.surfaceY(s,d);
   offset=Math.max(offset,Math.min(ds,t.length-ds));lat=Math.max(lat,Math.abs(d-hit.lateral));
   cover=Math.min(cover,y-ground(x,z));
   if(place&&Math.abs(s-({forest:4384,ginestre:3816,alpine:4666,bayin:4158,desert:3872}[id]))<65){
    ray.ray.origin.set(x,y+.02,z);
    assert.equal(ray.intersectObject(place.root,true).length,0,id+' overhead clearance at '+s+', '+d);
   }
  }
 }
 console.log(id,Math.round(old.length),Math.round(t.length),{newLength,grade,lat,offset,cover});
 assert.ok(newLength>4000&&newLength>.65*t.length);
 assert.ok(grade<.18&&lat<.04&&offset<.6);
 assert.ok(cover>.03,id+' terrain intrusion');
 for(const section of t.practiceSections){
  assert.ok(section.start<section.apex&&section.apex<section.end);
  const dy=t.sample(section.apex+16).yaw-t.sample(section.apex-16).yaw;
  assert.ok(Math.abs(Math.atan2(Math.sin(dy),Math.cos(dy)))>.20,id+' '+section.id);
 }
 const practiceId=catalog.events.find(e=>e.circuitId===id&&e.mode==='practice').id;
 for(const mode of [old,t])for(const tuned of [false,true]){
  const q=providers.createEvent(mode,{eventId:practiceId,storage,tuned});
  q.choose('ridge');const n=data.size;
  for(let s=q.start;s<=q.section.end+2;s+=1)q.update(.05,{s,lateral:0,speed:20});
  assert.equal(q.state.result.status,'baseline');
  assert.equal(data.size,n+1);
 }
 const post=t.postContactsIn({minX:-1100,minZ:-1100,maxX:1100,maxZ:1100}).find(p=>p.kind==='sign');
 const faces=scene.getObjectByName('Direction plaques and curve chevrons').geometry.attributes.position;
 const before=faces.array.slice();
 assert.ok(t.hitPost(post.id,{speed:20,dirX:0,dirZ:1}));
 assert.ok(!t.hitPost(post.id,{speed:20,dirX:0,dirZ:1}));
 postRegistry(t).tick(.6);assert.ok(before.some((n,i)=>Math.abs(n-faces.array[i])>.2));
 postRegistry(t).reset();assert.deepEqual(faces.array,before);
 if(id==='alpine'){
  const parts=new T.Group(),rockMaterial=new T.MeshStandardMaterial({map:new T.Texture(),normalMap:new T.Texture()});
  erectCleavage(T,parts,{track:t,datum:{near(x,z){return {d:Math.abs(t.project(x,z).lateral)};}},groundY:land.groundY,kit,low:false,rockMaterial});
  assert.ok(parts.children.length>0);
  for(const part of parts.children){
   assert.equal(part.material.map,rockMaterial.map);
   assert.equal(part.material.normalMap,rockMaterial.normalMap);
  }
  assert.ok(parts.children.every(m=>m.count&&m.instanceMatrix.array.every(Number.isFinite)));
 }
}
assert.equal(originals.size,1248,'the original 13 layouts retain every prior slot');
assert.equal(keys.size,1440);
