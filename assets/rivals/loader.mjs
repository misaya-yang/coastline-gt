// LOD1 created offline from the licensed playable bodies, not silhouette boxes.
// See CREDITS.md. Fetch only a three-model grid in opponents mode, never in solo.
import META from './manifest.mjs';
import {remove930Aerial} from '../cars/930/aerial.mjs';
const cache=new WeakMap(),surfaceCache=new WeakMap();
const palettes={'930':0xa6adb0,f40:0xbf2e23,gtr:0x275788,svj:0xc97724,r8:0xa2adb2,amggt:0x517765,gt3:0x227966,chiron:0x35668a};
const grids={ginestre:['f40','gtr','gt3','930'],desert:['chiron','r8','gtr','svj'],alpine:['gt3','amggt','930','r8'],coast:['f40','gtr','930','svj'],akina:['gtr','930','r8','gt3'],city:['svj','chiron','r8','amggt'],forest:['gt3','amggt','r8','930']};
export function rosterFor(course,player){const chosen=new Set(),pool=[...(grids[course]??grids.coast),...Object.keys(META)];for(const id of pool){if(id!==player)chosen.add(id);if(chosen.size===3)break}return [...chosen];}
async function read(id){const u=new URL('./'+id+'.bin.gz',import.meta.url),a=u.protocol==='file:'&&typeof process!=='undefined'?await(await import('node:fs/promises')).readFile(u):await fetch(u,{signal:AbortSignal.timeout(8500)}).then(r=>{if(!r.ok)throw Error('rival geometry: '+r.status);return r.arrayBuffer()});
 const b=new Uint8Array(a);return b[0]===31&&b[1]===139?new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()):b;}
const lin=Float32Array.from({length:256},(_,n)=>{const x=n/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4;});
function fields(src,at,n,stride,bytes,Type){const out=new Type(n*stride);for(let c=0;c<stride;c++){const off=at+c*n*bytes;let a=0;for(let i=0;i<n;i++){const v=bytes===1?src[off+i]:(src[off+i]|src[off+n+i]<<8);a+=(v>>>1)^-(v&1);out[i*stride+c]=a;}}return out;}
async function unpack(T,id){const m=META[id];if(!m)throw Error('unknown rival model');const data=await read(id);if(data.length!==m.bytes)throw Error('rival asset size');
 const gs={};for(const [key,[n,j,po,no,co,mo,io]] of Object.entries(m.parts)){const g=new T.BufferGeometry(),q=fields(data,po,n,3,2,Int16Array),norm=fields(data,no,n,3,1,Int8Array),t=fields(data,co,n,3,1,Uint8Array),mtr=fields(data,mo,n,2,1,Uint8Array),idx=fields(data,io,j,1,2,Uint16Array);
 const color=Float32Array.from(t,k=>lin[k]),p=Float32Array.from(q,k=>k/6000);g.setAttribute('position',new T.BufferAttribute(p,3));g.setAttribute('normal',new T.BufferAttribute(norm,3,true));g.setAttribute('color',new T.BufferAttribute(color,3));g.setAttribute('surfaceMR',new T.BufferAttribute(mtr,2,true));g.setIndex(new T.BufferAttribute(idx,1));
 if(id==='930'&&key==='trim')remove930Aerial(T,g,'rival');
 g.computeBoundingSphere();g.computeBoundingBox();gs[key]=g;}return {id,gs,axle:m.axle};}
export async function loadRival(T,id){let models=cache.get(T);if(!models){models=new Map();cache.set(T,models)}if(!models.has(id))models.set(id,unpack(T,id).catch(e=>{models.delete(id);throw e}));return models.get(id);}
function useMR(m){m.onBeforeCompile=s=>{s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec2 surfaceMR; varying vec2 vSurfaceMR;').replace('#include <begin_vertex>','#include <begin_vertex>\nvSurfaceMR=surfaceMR;');s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying vec2 vSurfaceMR;').replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(vSurfaceMR.y,0.055,1.0);').replace('#include <metalnessmap_fragment>','#include <metalnessmap_fragment>\nmetalnessFactor=clamp(vSurfaceMR.x,0.0,1.0);');};m.customProgramCacheKey=()=>'atlas-MR-v1';return m;}
function common(T){if(surfaceCache.has(T))return surfaceCache.get(T);const mat=useMR(new T.MeshStandardMaterial({name:'Rivals / baked multi-metal trim',vertexColors:true,roughness:.54,metalness:.3})), glass=useMR(new T.MeshPhysicalMaterial({name:'Rivals / optical grey glass',vertexColors:true,roughness:.14,metalness:.2,clearcoat:.72,clearcoatRoughness:.085,envMapIntensity:1.15}));const a={mat,glass};surfaceCache.set(T,a);return a;}
export function mountRival(T,{id,gs,axle},{finish=null,night=false}={}){
 const fidelity=!!finish;
 const origin=new T.Group(),body=new T.Group(),{mat,glass}=common(T);origin.name='Rival / near authentic '+id;origin.add(body);const wheels=[],paint=useMR(new T.MeshPhysicalMaterial({name:id+' / rival coachwork',color:palettes[id],vertexColors:true,clearcoat:.91,clearcoatRoughness:.12,envMapIntensity:1.04})), brake=new T.MeshStandardMaterial({name:id+' / stop circuit',vertexColors:true,emissive:0xff2715,emissiveIntensity:.16,roughness:.26,metalness:.16});
 const owned=[paint,brake];
 const bodyTrim=fidelity?mat.clone():mat,glazing=fidelity?glass.clone():glass,alloy=fidelity?mat.clone():mat;
 if(fidelity){
  for(const surface of [bodyTrim,glazing,alloy])useMR(surface);
  finish.refineRivalEnamel(paint,id);
  finish.refineRivalBrake(brake,id);
  finish.markRivalTrim(T,bodyTrim,id);
  finish.refineRivalGlazing(glazing);
  finish.refineRivalWheel(alloy);
  owned.push(bodyTrim,glazing,alloy);
 }
 const mesh=(g,m,parent,n,cast=false,sign=1)=>{const o=new T.Mesh(g,m);o.name=id+' / '+n;o.scale.x=sign;o.castShadow=cast;o.receiveShadow=true;parent.add(o);return o};
 for(const [bin,m] of [['skin',paint],['trim',bodyTrim],['glass',glazing],['brake',brake]])if(gs[bin])mesh(gs[bin],m,body,bin,bin==='skin');
 for(const [i,bin] of ['front','rear'].entries())for(const sign of [1,-1]){const pivot=new T.Group();pivot.position.set(sign*axle[i][0],axle[i][1],axle[i][2]);origin.add(pivot);wheels.push({pivot,wheel:mesh(gs[bin],alloy,pivot,bin+' wheel',false,sign),front:i===0,r:axle[i][1]});}
 const running=fidelity&&night?(id==='gtr'?.76:.42):.16;
 return {id,origin,body,wheels,brake,fidelity,night,dispose(){for(const material of owned)material.dispose();},
  update(pitch,roll,spin,turn,pedal){body.rotation.set(pitch,0,roll);brake.emissiveIntensity=running+(2.28-running)*pedal;for(const a of wheels){if(a.front)a.pivot.rotation.y=turn;a.wheel.rotation.x=spin/a.r;}}};
}
