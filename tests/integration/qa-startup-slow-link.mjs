import { archivePath } from '../support/archive-paths.mjs';
/** Optional transport integration check (~13s):
 *   node tests/integration/qa-startup-slow-link.mjs .
 *   node tests/integration/qa-startup-slow-link.mjs /path/to/original-polish --expect-old-timeout
 * Loads the unmodified production module with its browser URL form, but reads
 * modules/geometry exclusively from the selected local checkout. This runs in
 * Node: it is a controlled transfer with real meshes, not a browser/FPS test.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {resolve} from 'node:path';
import {performance} from 'node:perf_hooks';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]||'.'),expectOld=process.argv.includes('--expect-old-timeout');
const origin='https://coast-qa.invalid',cars='/'+archivePath('assets/cars/',root);
const prefix='/'+archivePath('assets/cars/930/',root),interval=250,chunk=24*1024;
registerHooks({
 resolve(spec,ctx,next){
  if(spec.startsWith(origin+'/')||(ctx.parentURL?.startsWith(origin+'/')&&/^\.{1,2}\//.test(spec)))
   return {url:new URL(spec,ctx.parentURL).href,shortCircuit:true};
  return next(spec,ctx);
 },
 load(url,ctx,next){
  if(!url.startsWith(origin+'/'))return next(url,ctx);
  const file=new URL(url).pathname;
  // The production 930 loader now shares vehicle materials one directory up.
  // Accept real local car modules, but never fall through to HTTPS or anywhere else.
  assert.ok(file.startsWith(cars));assert.match(file.slice(cars.length),/^(?:[\w-]+\/)*[\w-]+\.mjs$/);
  return {source:readFileSync(resolve(root,'.'+file)),format:'module',shortCircuit:true};
 }
});
const T=await import(pathToFileURL(resolve(root,'vendor/three/build/three.module.js')).href);
const {load930}=await import(origin+prefix+'loader.mjs');
let transferred=0,total=0,file;
globalThis.fetch=async function(url,{signal}={}){
 const u=new URL(url);
 assert.equal(u.origin,origin);assert.ok(u.pathname.startsWith(prefix));assert.match(u.pathname.slice(prefix.length),/^body(?:-cgt2)?\.bin\.gz$/);
 file=u.pathname.split('/').pop();const bytes=readFileSync(resolve(root,'.'+u.pathname));total=bytes.length;
 const stream=new ReadableStream({start(c){
  const timer=setInterval(()=>{const next=Math.min(bytes.length,transferred+chunk);c.enqueue(bytes.subarray(transferred,next));transferred=next;
   if(next===bytes.length){clearInterval(timer);c.close();}},interval);
  signal?.addEventListener('abort',()=>{clearInterval(timer);c.error(new Error('mock request aborted'));},{once:true});
 }});return new Response(stream);
};
let triangles=0,error=null;const start=performance.now();
try{
 const kit=await load930(T,{progressive:true}),body=new T.Group();kit.mount('body',body);
 body.traverse(m=>{
  if(m.isMesh&&m.name.startsWith('930 / '))triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;
 });
}
catch(e){error=e.message;}
console.log(JSON.stringify({file,transferred,total,trianglesBodyOnly:triangles,error,seconds:+((performance.now()-start)/1000).toFixed(2),KiBPerSecond:chunk*1000/interval/1024}));
if(expectOld){assert.match(error||'',/network timed out/);assert.ok(transferred>0&&transferred<total);}
else{assert.equal(error,null);assert.equal(triangles,148719-1232+5116-912-108);assert.equal(transferred,total);}
