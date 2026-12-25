// No live network, GPU or slow real-time sleeps. Exercise real production
// material bindings and delivery rules with the declared assets and a test clock.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import * as actual from '../../vendor/three/build/three.module.js';
import {load930,load930Textures} from '../../assets/cars/930/loader.mjs';
import {loadEquirectCapture} from '../../assets/lighting/automotive-light.mjs';
const later=()=>new Promise(resolve=>setTimeout(resolve,5));
function testClock(){
 let t=0,id=0;const jobs=new Map();
 return {setTimeout(f,ms){const i=++id;jobs.set(i,[t+ms,f]);return i;},clearTimeout(i){jobs.delete(i);},
  advance(ms){const next=t+ms;for(;;){const job=[...jobs].filter(([,v])=>v[0]<=next).sort((a,b)=>a[1][0]-b[1][0])[0];if(!job)break;
   jobs.delete(job[0]);t=job[1][0];job[1][1]();}t=next;},get size(){return jobs.size;}};
}
function harness(){
 const pending=new Map();
 class Loader{load(url,ready,progress,error){pending.set(url.split('/').pop(),{ready,error});}}
 return {T:{...actual,TextureLoader:Loader},pending,ok(key){
  const texture=new actual.Texture();let disposals=0;texture.addEventListener('dispose',()=>disposals++);
  assert.ok(pending.has(key),'real texture request exists: '+key);pending.get(key).ready(texture);return {texture,get disposals(){return disposals;}};
 }};
}
globalThis.Image=class{};
globalThis.document={createElementNS(){}};
const clock=testClock(),{T,pending,ok}=harness();
const art=load930Textures(T,{clock});assert.equal(pending.size,19);
const kit=await load930(T,{progressive:true});const body=new actual.Group();kit.mount('body',body);
const paint=body.getObjectByName('930 / Silver metallic enamel')?.material;assert.ok(paint);assert.equal(paint.roughnessMap,null);
clock.advance(14000);assert.equal(clock.size,19);const atlas=ok('paint-orm.webp');await later();
assert.equal(paint.roughnessMap,atlas.texture,'first real paint atlas updates at 14s while other 18 are still pending');
assert.equal(paint.aoMap,atlas.texture);
const crest=ok('crest.webp');await later();const badge=body.getObjectByName('930 / Hood crest').material;
assert.equal(badge.map,crest.texture);assert.equal(badge.visible,true);
clock.advance(106001);assert.equal(clock.size,0);const results=await art.done;
assert.equal(results.filter(x=>x.status==='rejected').length,17,'optional downloads have final finite deadline');
assert.equal(ok('rubber-orm.webp').disposals,1);assert.equal(art.tx['rubber-orm'],undefined,'timed-out late callback was discarded and GPU allocation released');
let giveProbe;const gzip=await fs.readFile(new URL('../../assets/lighting/kloppenheim06-cubeuv.rgb9e5.gz',import.meta.url));
const h=harness(),pclock=testClock();
const env=loadEquirectCapture(h.T,{isWebGLRenderer:true},{clock:pclock,fetchFn:()=>new Promise(resolve=>giveProbe=resolve)});
pclock.advance(33000);const plate=h.ok('kloppenheim06-sky.webp');giveProbe(new Response(gzip));
const capture=await env;assert.equal(capture.plate,plate.texture);assert.equal(capture.probe.image.data.length,384*512);assert.equal(capture.probe.mapping,actual.CubeUVReflectionMapping);assert(capture.probe.isDataTexture);assert.equal(pclock.size,0);
const waiting=harness(),t=testClock();let unblock,signal;
const stuck=loadEquirectCapture(waiting.T,{isWebGLRenderer:true},{clock:t,fetchFn:(url,opts)=>{signal=opts.signal;return new Promise(res=>{unblock=res;});}});
t.advance(120001);assert.equal(await stuck,null);assert.equal(signal.aborted,true);assert.equal(t.size,0);
assert.equal(waiting.ok('kloppenheim06-sky.webp').disposals,1);unblock(new Response(gzip));await later();
const partial=harness(),t2=testClock();let stop;
const part=loadEquirectCapture(partial.T,{isWebGLRenderer:true},{clock:t2,fetchFn:()=>new Promise((_,rej)=>stop=rej)});
const p=partial.ok('kloppenheim06-sky.webp');stop(new Error('fixture: probe 404'));
assert.equal(await part,null);assert.equal(p.disposals,1);assert.equal(t2.size,0);
console.log('PASS: all 19 maps start independently, 14s late WebP binds while 18 remain unresolved; 33s HDR upgrades; partial/hung loads release/abort at finite deadline.');
