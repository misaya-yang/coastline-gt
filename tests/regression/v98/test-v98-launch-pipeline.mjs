import assert from 'node:assert/strict';
import {createLaunchFrame,registerEntryTextures,uploadEntryTextures,registerEntryMaterials,prepareEntryPrograms} from '../../../assets/lighting/launch-frame.mjs';
import {createShowroomCache,retireShowroomCar} from '../../../assets/lighting/garage-cache.mjs';
import {vehicleFallbackCopy} from '../../../src/presentation/ui.mjs';
import * as T from '../../../vendor/three/build/three.module.js';
{
 const course={},other={},received=[];
 const gpu={initTexture(t){received.push(t);}};
 const colour=new T.Texture(),normal=new T.Texture(),arm=new T.Texture();
 registerEntryTextures(course,[colour,normal,arm,arm,null]);
 registerEntryTextures(course,[arm]);
 uploadEntryTextures(gpu,other);
 assert.equal(received.length,0,'An unrelated route must not upload the gorge scans');
 uploadEntryTextures(gpu,course);
 assert.deepEqual(received,[colour,normal,arm]);
 received.length=0;
 normal.dispose();
 uploadEntryTextures(gpu,course);
 assert.deepEqual(received,[colour,arm],'Restore only live maps on a new WebGL context');
}
{
 const city={},elsewhere={},reads=[];
 const paint=new T.MeshStandardMaterial({side:T.DoubleSide,transparent:true});
 const steel=new T.MeshStandardMaterial(),retired=new T.MeshStandardMaterial();
 const program=(key,ready=true)=>({isReady:()=>ready,getUniforms(){reads.push(key);}});
 const back=program('back'),shared=program('shared');
 const gpu={properties:new Map([
  [paint,{programs:new Map([['back',back],['front',shared]])}],
  [steel,{programs:new Map([['main',shared],['incomplete',program('late',false)]])}],
  [retired,{programs:new Map([['old',program('retired')]])}]
 ])};
 registerEntryMaterials(city,[paint,steel,paint,retired,null]);
 retired.dispose();
 prepareEntryPrograms(gpu,elsewhere);
 prepareEntryPrograms({},city);
 assert.deepEqual(reads,[],'Unrelated tracks and unsupported renderers skip link inspection');
 prepareEntryPrograms(gpu,city);
 assert.deepEqual(reads,['back','shared'],'Resolve both paint passes without waiting for unfinished programs');
 const restored={properties:new Map([[paint,{programs:new Map([['front',program('new context')]])}]])};
 prepareEntryPrograms(restored,city);
 assert.equal(reads.at(-1),'new context','Do not retain stale programs from the lost context');
}
const tick=()=>new Promise(r=>setImmediate(r)),gate=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b});return{resolve,reject,promise}};
function fixture(){
 const assets=gate(),compiles=[],frames=[],acts=[];let failure=false;
 const f=createLaunchFrame({assets:assets.promise,prepare(){acts.push('prepare')},compile(){const c=gate();compiles.push(c);acts.push('compile');return c.promise},
 nextPaint(){const p=gate();frames.push(p);return p.promise},paint(){acts.push('paint');if(failure)throw Error('GPU unavailable')},commit(){acts.push('drive enabled')},onError(e){acts.push('recover '+e.message)}});
 return {assets,f,frames,compiles,acts,fail(){failure=true}};
}
{
 const {assets,f,frames,compiles,acts}=fixture(),done=f.warm();
 await tick();assert.deepEqual(acts,[]);assets.resolve();await tick();assert.deepEqual(acts,['prepare','compile']);
 compiles[0].resolve();await tick();assert.equal(frames.length,1);assert(!acts.includes('paint'));
 frames[0].resolve();await tick();assert.deepEqual(acts,['prepare','compile','paint']);
 frames[1].resolve();await done;assert.equal(acts.at(-1),'drive enabled');
}
for(const phase of ['assets','compile','before paint','before commit']){
 const {assets,f,frames,compiles,acts}=fixture(),old=f.warm();
 if(phase!=='assets'){assets.resolve();await tick();}
 if(phase==='before paint'||phase==='before commit'){compiles[0].resolve();await tick();}
 if(phase==='before commit'){frames[0].resolve();await tick();}
 f.lose();assets.resolve();for(const c of compiles)c.resolve();for(const p of frames)p.resolve();await old;
 assert.equal(acts.includes('drive enabled'),false,'no stale commit after loss during '+phase);
 const restored=f.restore();await tick();compiles.at(-1).resolve();await tick();frames.at(-1).resolve();await tick();frames.at(-1).resolve();await restored;
 assert.equal(acts.filter(a=>a==='drive enabled').length,1,'exactly one start after restore during '+phase);
}
{
 const {f,assets,acts,compiles,frames,fail}=fixture(),done=f.warm();assets.resolve();await tick();compiles[0].resolve();await tick();fail();frames[0].resolve();await done;
 assert(acts.includes('recover GPU unavailable'));assert(!acts.includes('drive enabled'));
}
{
 // Seven asynchronous switches followed by a return to B; some complete after B appears.
 const cache=createShowroomCache(2),removed=[],jobs=new Map();let selected='B';
 const q=id=>cache.get(id,()=>{const pending=gate();jobs.set(id,pending);return pending.promise},r=>removed.push(r.id),k=>k===selected);
 const pending=['A','B','C','D','E','F','G','B'].map(q);await tick();assert.equal(jobs.size,7,'join in-flight B without reloading');
 for(const id of ['G','B','F','A','C','D','E']){jobs.get(id).resolve({id});await tick();assert(cache.retained<=2);}
 await Promise.all(pending);assert(!removed.includes('B'));assert.equal(removed.length,5);assert.equal((await q('B')).id,'B');
 selected='Z';const bad=q('Z');await tick();jobs.get('Z').reject(Error('503'));await assert.rejects(bad,/503/);
 const retry=q('Z');await tick();jobs.get('Z').resolve({id:'Z'});assert.equal((await retry).id,'Z');
}
{
 const scene=new T.Scene(),tex=new T.Texture(),shared=new T.BoxGeometry(),local=new T.PlaneGeometry(),localMat=new T.MeshStandardMaterial({map:tex});
 const a=new T.Group(),b=new T.Group();scene.add(a,b);a.add(new T.Mesh(shared,localMat),new T.Mesh(local,localMat));b.add(new T.Mesh(shared,new T.MeshBasicMaterial({map:tex})));
 const gone=new Set();for(const x of [tex,shared,local,localMat])x.addEventListener('dispose',()=>gone.add(x));
 retireShowroomCar(a,[b]);assert.equal(a.parent,null);assert.equal(b.parent,scene);assert.deepEqual(gone,new Set([local,localMat]));
}
{
 const car=(id,shortLabel)=>({id,shortLabel}),svj=car('svj','SVJ'),p=car('930','Porsche 930');
 assert.equal(vehicleFallbackCopy(p,p),'');
 assert.equal(vehicleFallbackCopy(p,svj,true),'Porsche 930 未能载入，本次使用 SVJ 的基础外观。');
 assert.equal(vehicleFallbackCopy(svj,svj,true),'SVJ 的精细车模未能载入，本次使用同车型的基础外观。');
}
{
 const front=new T.Mesh(),rear=new T.Mesh(),retained=new T.Mesh();
 const tyre=new T.MeshDepthMaterial(),shared=new T.MeshDistanceMaterial();
 front.customDepthMaterial=rear.customDepthMaterial=tyre;
 rear.customDistanceMaterial=retained.customDistanceMaterial=shared;
 let tyreReleases=0,sharedReleases=0;
 tyre.addEventListener('dispose',()=>tyreReleases++);
 shared.addEventListener('dispose',()=>sharedReleases++);
 retireShowroomCar(new T.Group().add(front,rear),[retained]);
 assert.equal(tyreReleases,1,'retire a multi-wheel depth material exactly once');
 assert.equal(sharedReleases,0,'another parked car still uses this shadow material');
 retireShowroomCar(retained,[]);
 assert.equal(sharedReleases,1);
}
console.log('PASS: one final-quality frame before play; device loss at all four gate phases, explicit draw failure, gallery races/retry/LRU=2 plus shared-resource ownership.');
