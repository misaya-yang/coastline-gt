// Real SVJ source module + unchanged binary on disk. Inject one recoverable read
// failure without renaming assets: the showroom must not cache a substitute under the real catalogue ID.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {registerHooks} from 'node:module';
import * as T from '../../../vendor/three/build/three.module.js';
import {GAME_PROVIDERS as providers} from '../../../src/catalog/game-catalog.mjs';
import {createShowroomCache,requireShowroomCar as admit} from '../../../assets/lighting/garage-cache.mjs';
const real='node:fs/promises', v='file:///virtual/coast-svj-buffer.mjs',stage=new T.Scene(),cache=createShowroomCache(2);
let primary=0,fallback=0,noisy=console.warn,recoveries=0;
registerHooks({
 resolve(s,ctx,next){if(s===real&&ctx.parentURL?.endsWith('/assets/cars/geometry-stream.mjs'))return {url:v,shortCircuit:true};return next(s,ctx);},
 load(url,ctx,next){if(url===v)return {format:'module',shortCircuit:true,source:'export const readFile=(...a)=>globalThis.__readSVJ(...a)'};return next(url,ctx);}
});
globalThis.__readSVJ=(u,...a)=>{if(u.pathname.endsWith('/assets/cars/svj/model.bin.gz')&&++primary===1)throw Error('test: transient SVJ read');if(u.pathname.endsWith('/assets/cars/svj-model.bin.gz'))fallback++;return fs.readFile(u,...a);};
const q=id=>cache.get(id,async()=>{
 const car=await providers.createCar(T,stage,{carId:id});return admit({id},car);
},()=>{},()=>true);
try{
 console.warn=(...a)=>{if(String(a[0]).includes('external mesh unavailable'))recoveries++;else noisy(...a);};
 await assert.rejects(q('svj'),/showroom model unavailable/);
 assert.equal(primary,1);assert.equal(fallback,1);assert.equal(recoveries,1);assert.equal(cache.retained,0);assert.equal(stage.children.length,0,'detached failed vehicle');
 const actual=await q('svj');assert.equal(primary,2);assert.equal(cache.retained,1);assert.equal(stage.children.length,1);assert.equal(await q('svj'),actual);assert.equal(primary,2,'valid rig reused');
 const root=new T.Group();stage.add(root);assert.throws(()=>admit({id:'930'},{model:'svj',root,fallback:true}),/showroom model unavailable/);assert(!root.parent);
 console.log('PASS garage real-asset retry: failed SVJ -> same-id fallback excluded/unmounted -> true SVJ on retry, retained once; mismatched Porsche replacement forbidden.');
}finally{console.warn=noisy;delete globalThis.__readSVJ;}
