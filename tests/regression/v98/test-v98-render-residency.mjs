import assert from 'node:assert/strict';
import * as T from '../../../vendor/three/build/three.module.js';
import {releaseWorld} from '../../../src/render/lifetime.mjs';
import {prepareEntryPrograms,registerEntryMaterials} from '../../../assets/lighting/launch-frame.mjs';
import {coastalTexture} from '../../../assets/terrain/coastal-scans.mjs';

// An already linked, off-axis material can first become visible far into a
// race. Nothing should ask the GL driver to complete an unfinished program.
{
 const track={},metal=new T.MeshStandardMaterial(),reads=[];
 const make=name=>({getUniforms(){reads.push(name);}});
 const offAxis=make('back slope'),side=make('side panel'),far=make('not ready');
 far.isReady=()=>false;
 const r={info:{programs:[offAxis,far,side,offAxis]},properties:new Map([
  [metal,{programs:new Map([['back',side],['front',make('opaque')]])}]
 ])};
 registerEntryMaterials(track,[metal]);
 prepareEntryPrograms(r,track);
 assert.deepEqual(reads,['back slope','side panel','opaque']);
}

// These uniforms live in WebGLRenderer, not on the source standard material.
// Shared samplers must release once and borrowed render targets never here.
{
 const scene=new T.Scene(),m=new T.MeshStandardMaterial(),g=new T.BufferGeometry();
 const rock=new T.Texture(),leaves=new T.Texture(),target=new T.Texture();
 const counts=[0,0,0];
 [rock,leaves,target].forEach((texture,i)=>texture.addEventListener('dispose',()=>counts[i]++));
 target.isRenderTargetTexture=true;
 m.map=rock;
 scene.add(new T.Mesh(g,m),new T.Mesh(g,m));
 const properties=new Map([[m,{uniforms:{
  extra:{value:leaves},terrain:{value:[rock,leaves]},borrowed:{value:target}
 }}]]);
 m.addEventListener('dispose',()=>properties.delete(m));
 releaseWorld(scene,{properties,dispose(){}});
 assert.deepEqual(counts,[1,1,0]);
 assert.equal(properties.size,0);
}

// One immutable file, three clients and two colour spaces. A material can
// mutate its UVs and be discarded without corrupting the other users.
{
 let loads=0;
 const loader={...T,TextureLoader:class {
  load(url,ok,_progress,error){
   ++loads;
   queueMicrotask(()=>url.endsWith('failure.webp')?error(new Error('fixture failure')):ok(new T.Texture({url})));
  }
 }};
 const read=(color=true,repeat=true)=>coastalTexture(loader,'pine-bark.webp',color,repeat);
 const [a,b]=await Promise.all([read(),read(false,false)]);
 assert.equal(loads,1);
 assert.equal(a.source,b.source);
 assert.notEqual(a,b);
 assert.equal(a.colorSpace,T.SRGBColorSpace);
 assert.equal(b.colorSpace,T.NoColorSpace);
 assert.equal(a.wrapS,T.RepeatWrapping);
 assert.equal(b.wrapS,T.ClampToEdgeWrapping);
 a.repeat.set(7,11);a.flipY=false;
 assert.equal(b.flipY,true);assert.deepEqual(b.repeat.toArray(),[1,1]);
 a.dispose();a.dispose();
 const c=await read();assert.equal(c.source,b.source);
 b.dispose();c.dispose();
 const d=await read();assert.notEqual(d.source,a.source);assert.equal(loads,2);d.dispose();
 for(let i=0;i<2;i++)await assert.rejects(coastalTexture(loader,'failure.webp'),/fixture failure/);
 assert.equal(loads,4,'A transient decode failure must not poison later requests');
}
console.log('Linked program metadata, terrain source sharing and compiled sampler release passed.');
