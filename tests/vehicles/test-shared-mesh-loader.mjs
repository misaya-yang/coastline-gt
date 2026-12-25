import assert from 'node:assert/strict';
import * as T from '../../vendor/three/build/three.module.js';
import {loadCar as loadR8} from '../../assets/cars/r8/loader.mjs';
import {loadCar as loadAMG} from '../../assets/cars/amggt/loader.mjs';
// Concurrent loads must dedupe geometry within one model, never across models.
const [r1,a1,r2,a2]=await Promise.all([loadR8(T),loadAMG(T),loadR8(T),loadAMG(T)]);
assert.equal(r1.footprint.model,'r8');
assert.equal(a1.footprint.model,'amggt');
function meshes(kit){
 const root=new T.Group();
 for(const key of ['body','shell','chassis','interior','wheelFL','wheelFR','wheelRL','wheelRR','fl','fr','rl','rr'])kit.mount(key,root);
 const result=[];root.traverse(o=>{if(o.isMesh)result.push(o);});return result;
}
const a=meshes(r1),b=meshes(r2),c=meshes(a1),d=meshes(a2);
assert(a.length>0&&c.length>0);
assert.equal(a.length,b.length);assert.equal(c.length,d.length);
for(let i=0;i<a.length;i++){assert.equal(a[i].geometry,b[i].geometry);assert.notEqual(a[i].material,b[i].material);}
for(let i=0;i<c.length;i++){assert.equal(c[i].geometry,d[i].geometry);assert.notEqual(c[i].material,d[i].material);}
assert(!a.some(x=>c.some(y=>x.geometry===y.geometry)),'model caches must remain separate');
console.log('Shared mesh loader: both model IDs, per-model concurrency/cache and per-instance materials PASS.');
