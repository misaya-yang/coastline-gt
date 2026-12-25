import assert from 'node:assert/strict';
import fs from 'node:fs/promises';import {fileURLToPath} from 'node:url';
const root=new URL('../../',import.meta.url).href;
const T=await import(root+'vendor/three/build/three.module.js');const {createTrack}=await import(root+'src/world/track.mjs');const {createTerrain}=await import(root+'src/world/terrain.mjs');
// Supply disk bytes to Three's asynchronous loaders; this does NOT render or bind to
// any browser, URL or server. This gate checks actual mesh loads + shader substitution.
let requests=0;globalThis.location={protocol:'http:'};globalThis.Image=class{};globalThis.document={createElementNS:()=>{const callbacks={};return {naturalWidth:1024,naturalHeight:1024,complete:true,addEventListener(n,f){callbacks[n]=f;},removeEventListener(){},set src(val){fs.access(fileURLToPath(val)).then(()=>{requests++;callbacks.load?.call(this,{type:'load'})}).catch(e=>callbacks.error?.call(this,{type:'error',error:e}));}};}};
globalThis.fetch=async(u)=>{const b=await fs.readFile(fileURLToPath(u));requests++;return {ok:true,arrayBuffer:async()=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)};};
const scene=new T.Scene(),track=createTrack(T),t=createTerrain(T,scene,track,{photographicSky:true});await Promise.all([t.scansReady,t.flora.photoReady]);const s=t.group.userData.scans;console.log({status:s,requests});assert(s.ground.startsWith('CC0'));assert(s.rockShelves>10&&s.grassTufts>600);assert.equal(t.sky,null);
const target=t.group.children.find(o=>o.name.startsWith('Stratified coastal')), shader={uniforms:{}, vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};let habitat=target.geometry.getAttribute('coastalHabitat');assert.equal(habitat.count,target.geometry.attributes.position.count);assert(habitat.array.every(x=>x>=0&&x<=1));target.material.onBeforeCompile(shader);assert(shader.uniforms.pathColor.value.isTexture);assert(shader.fragmentShader.includes('pathNR.rg')&&shader.fragmentShader.includes('roughnessFactor=mix')&&shader.fragmentShader.includes('mix(pathNR.b,rockNR.b,cliffs)'),'ground normal RG and blended path/rock roughness B channels');assert(!shader.fragmentShader.includes('#include <map_fragment>'));
function expand(src){return src.replace(/^[ \t]*#include +<([\w\d./]+)>/gm,(_,k)=>{assert(k in T.ShaderChunk,k);return expand(T.ShaderChunk[k]);});}
for(let src of [shader.vertexShader,shader.fragmentShader]){const whole=expand(src);assert(!whole.includes('#include <'));let levels=0;for(const l of whole.split('\n')){if(l.trim().match(/^#\s*(if|ifdef|ifndef)\b/))levels++;if(l.trim().match(/^#\s*endif\b/))levels--;assert(levels>=0);}assert.equal(levels,0);}
const camb=new T.PerspectiveCamera(55,1.6,.12,2000);let maxHi=0,maxGrass=0,hadDetail=false,hadRocks=false;
const pause={x:track.sample(43).x,z:track.sample(43).z};
for(let s=0;s<track.length;s+=35){const p=track.sample(s);camb.position.set(p.x,p.y+2.5,p.z);camb.lookAt(p.x+22*Math.sin(p.yaw),p.y+1,p.z+22*Math.cos(p.yaw));camb.updateMatrixWorld(true);t.update(0,camb);scene.updateMatrixWorld(true);const f=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camb.projectionMatrix,camb.matrixWorldInverse));let hi=0,gr=0;for(const o of t.group.children){if(!o.isInstancedMesh)continue;if(!o.visible||!f.intersectsObject(o))continue;
 if(o.name.includes('scanned rock')){hadRocks=true;if(o.name.startsWith('Detailed'))hi+=o.count;}
 if(o.name.startsWith('Roadside grass'))gr+=o.count;
}maxHi=Math.max(hi,maxHi);maxGrass=Math.max(gr,maxGrass);}
assert(hadRocks&&maxHi>0&&maxGrass>0);
console.log('No-render gate: exact terrain PBR shader substitutions, includes and encodings verified; frustum/LOD resident in lap sample: '+maxHi+' hi rocks + '+maxGrass+' scanned grass tufts max.');
