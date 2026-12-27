/** Lionsharp Studios, 1975 Porsche 911 (930) Turbo. See CREDITS.md.
 * Geometry and textures are local. The 188,959 source triangles retain original
 * UVs & shading normals. Recessed optical parts replace the opaque lamp discs. */
import meta from './meta.mjs';
import {coachwork} from '../surface-finish.mjs';
import {roadCabin930} from '../cabins/porsche-trim.mjs';
import {refit930Headlamps,make930Headlamps} from './headlamps.mjs';
import {remove930Aerial} from './aerial.mjs';
import {cabinSurface,laminatedGlazing,layeredEnamel} from '../optical-materials.mjs';
const BASE=new URL('./',import.meta.url);
const geometryCache=new WeakMap(),textureCache=new WeakMap();
const names=['Green laminated glass','Buffed chrome and stainless','Hood crest','Machined Fuchs / anodised spoke','Pirelli summer tread','Fluted optical cover','Satin rubber / grille / cockpit','Silver metallic enamel','Black recesses','Authored glass light cells','Tail lamp cells','Reverse lamp cells'];
const maps=['glass-base','glass-rm','chrome-base','chrome-rm','crest','rim-normal','rim-orm','rim-base','rubber-normal','rubber-orm','rubber-base','lens-normal','trim-base','trim-rm','paint-cc','paint-normal','paint-orm','lamps-base','lamps-rm'];
const DETAIL_DEADLINE_MS=120000;
// Defer shader flag changes until an initial frame can reach the display. A
// paused / throttled animation clock must not strand a batch indefinitely.
function afterPaint(fn){
 if(typeof requestAnimationFrame!=='function'){setTimeout(fn,0);return;}
 let pending=true,raf=0,timer=0;
 const finish=()=>{if(!pending)return;pending=false;clearTimeout(timer);
  if(raf&&typeof cancelAnimationFrame==='function')cancelAnimationFrame(raf);fn();};
 timer=setTimeout(finish,650);raf=requestAnimationFrame(()=>{if(pending)raf=requestAnimationFrame(finish);});
}
async function geometryBytes(progressive){
 const url=new URL('body-cgt2.bin.gz',BASE);let bytes;
 if(url.protocol==='file:' && typeof process!=='undefined' && process.versions?.node){
  const {readFile}=await import('node:fs/promises');bytes=await readFile(url);
 }else{
  if(progressive)bytes=await fetch930Body(url);
  else{const r=await fetch(url);if(!r.ok)throw new Error('930 body: '+r.status);bytes=new Uint8Array(await r.arrayBuffer());}
 }
 // Some self-hosting servers add Content-Encoding to .gz: fetch may already have decompressed it.
 const raw=bytes[0]===31 && bytes[1]===139 ? await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 return decode930(raw,meta);
}
function geometry(T,progressive) {
 if(geometryCache.has(T))return geometryCache.get(T);
 const pending=geometryBytes(progressive).then(raw=>{
   const groups={};
   for(const e of meta.groups){
    const g=new T.BufferGeometry(),src=new Int16Array(raw,e.v,e.n*8),p=new Float32Array(e.n*3),n=new Int16Array(e.n*3),uv=new Int16Array(e.n*2);
    for(let i=0;i<e.n;i++){for(let j=0;j<3;j++){p[3*i+j]=src[8*i+j]*.0001;n[3*i+j]=src[8*i+3+j];}uv[2*i]=src[8*i+6];uv[2*i+1]=src[8*i+7];}
    g.setAttribute('position',new T.BufferAttribute(p,3));
    g.setAttribute('normal',new T.BufferAttribute(n,3,true));g.setAttribute('uv',new T.BufferAttribute(uv,2,true));
    g.setIndex(new T.BufferAttribute(e.w?new Uint32Array(raw,e.i,e.l):new Uint16Array(raw,e.i,e.l),1));
    if(e.g==='body'&&(e.m===1||e.m===6))remove930Aerial(T,g,e.m===1?'chrome':'cap');
    g.computeBoundingBox();g.computeBoundingSphere();(groups[e.g]??=[]).push({g,m:e.m});
   }
   groups.headlamps=refit930Headlamps(T,groups.body);
   groups.body=groups.headlamps.shell;
   groups.cabin=roadCabin930(T);
   return groups;
  });
 geometryCache.set(T,pending);
 pending.catch(()=>geometryCache.delete(T));
 return pending;
}
export function load930Textures(T,{clock=globalThis,deadlineMs=DETAIL_DEADLINE_MS}={}){
 // Node contact/geometry tests do not create browser textures.
 if(typeof Image==='undefined'||typeof globalThis.document?.createElementNS!=='function')
  return {tx:{},requests:[],done:Promise.resolve([]),browser:false};
 if(textureCache.has(T))return textureCache.get(T);
 const tx={},loader=new T.TextureLoader(),listeners=new Set();
 // Every request has its own hard deadline. Other late atlases can still
 // arrive, upgrade a running vehicle, and stay resident for the garage.
 const requests=maps.map(key=>new Promise((resolve,reject)=>{
  let settled=false;
  const fail=error=>{if(settled)return;settled=true;clock.clearTimeout(timer);reject(new Error('930 texture unavailable: '+key,{cause:error}));};
  const timer=clock.setTimeout(()=>fail(new Error('detail download timed out')),deadlineMs);
  try{
   loader.load(new URL(key+'.webp',BASE).href,tex=>{
    if(settled){tex.dispose();return;}settled=true;clock.clearTimeout(timer);
    tex.name='930 / '+key;
    tex.flipY=false;tex.anisotropy=4;tex.wrapS=tex.wrapT=T.RepeatWrapping;
    if(key.endsWith('-base')||key==='crest')tex.colorSpace=T.SRGBColorSpace;
    tx[key]=tex;resolve(tex);for(const fn of listeners)fn();
   },undefined,fail);
  }catch(error){fail(error);}
 }));
 const done=Promise.allSettled(requests);
 const state={tx,requests,done,browser:true,subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn);}};
 textureCache.set(T,state);
 done.then(results=>{if(results.some(r=>r.status==='rejected')&&textureCache.get(T)===state)textureCache.delete(T);});
 return state;
}
export async function load930(T,{progressive=false}={}) {
 const groupsReady=geometry(T,progressive),fullArt=progressive?null:load930Textures(T);
 const groups=progressive?await groupsReady:(await Promise.all([groupsReady,Promise.all(fullArt.requests)]))[0];
 // Prioritize the losslessly packed body for first drive; launch all cosmetic atlases in
 // parallel only after geometry is usable, leaving the garage path unchanged.
 const art=fullArt??load930Textures(T,{deadlineMs:18000});
 const tx=progressive?{}:art.tx,late=progressive&&art.browser;
 const V=(x,y=x)=>new T.Vector2(x,y),bindings=[];
 const M=(i,s,phys=false,interim=null)=>{
  const opts={name:'930 | '+names[i],...s},slots=[];
  for(const [slot,value] of Object.entries(s)){
   if(slot!=='map'&&!slot.endsWith('Map'))continue;
   slots.push([slot,value]);
   if(tx[value])opts[slot]=tx[value];else delete opts[slot];
  }
  if(progressive&&interim!==null)opts.color=interim;
  if(progressive&&i===2)opts.visible=false;
  const material=phys?new T.MeshPhysicalMaterial(opts):new T.MeshStandardMaterial(opts);
  if(late&&slots.length)bindings.push({material,slots,color:s.color,crest:i===2,tint:interim!==null});
  return material;
 };
 const glass=M(0,{color:0x9bac9d,map:'glass-base',envMapIntensity:1.04,transparent:true,depthWrite:false},true);
 laminatedGlazing(glass,'930-green-laminate',{
  color:0x9bac9d,opacity:.196,rough:.086,weathering:.000059,rearDiffusion:.044
 });
 const chrome=M(1,{color:0xffffff,map:'chrome-base',metalness:1,roughness:.52,roughnessMap:'chrome-rm',metalnessMap:'chrome-rm',envMapIntensity:1.2},false,0xb4b9bb);
 const crest=M(2,{map:'crest',metalness:.53,roughness:.3,transparent:true,alphaTest:.04,polygonOffset:true,polygonOffsetFactor:-1,depthWrite:false});
 const rim=M(3,{color:0xffffff,map:'rim-base',roughness:.72,metalness:.95,metalnessMap:'rim-orm',roughnessMap:'rim-orm',aoMap:'rim-orm',aoMapIntensity:.75,normalMap:'rim-normal',normalScale:V(.73),envMapIntensity:1.28},false,0x8e9699);
 const rubber=M(4,{color:0xffffff,map:'rubber-base',metalness:0,roughness:.99,roughnessMap:'rubber-orm',aoMap:'rubber-orm',aoMapIntensity:.54,normalMap:'rubber-normal',normalScale:V(.80),envMapIntensity:.76},false,0x222226);
 const lens=M(5,{color:0xffffff,metalness:0,roughness:.10,clearcoat:1,clearcoatRoughness:.06,normalMap:'lens-normal',normalScale:V(.38),transparent:true,opacity:.17,depthWrite:false},true);
 const trim=M(6,{color:0xffffff,map:'trim-base',roughness:.96,metalness:.06,roughnessMap:'trim-rm',envMapIntensity:.76},false,0x2e3032);
 cabinSurface(trim,'930-woven-cabin',{nap:.17,scale:148,zone:
  'step(.41,opticPoint.y)*(1.-step(.66,abs(opticPoint.x)))*step(-.95,opticPoint.z)*(1.-step(.63,opticPoint.z))'});
 const body=M(7,{color:0xb7bab7,metalness:.8,roughness:.43,roughnessMap:'paint-orm',aoMap:'paint-orm',aoMapIntensity:.55,clearcoat:.97,clearcoatRoughness:.115,clearcoatRoughnessMap:'paint-cc',clearcoatNormalMap:'paint-normal',clearcoatNormalScale:V(.15),envMapIntensity:1.16},true);
 coachwork(body,'930');
 layeredEnamel(body,'930-silver-enamel',{
  metal:.58,rough:.41,gloss:.122,coat:.94,flop:[.974,.991,1.01],
  peel:.000025,skyKnee:.58,skySpread:1.26
 });
 const cavity=M(8,{color:0x121316,metalness:.15,roughness:.78});
 const optic={color:0xffffff,map:'lamps-base',emissiveMap:'lamps-base',roughness:.43,metalness:.27,roughnessMap:'lamps-rm',normalMap:'lens-normal',normalScale:V(.55),alphaTest:.25,envMapIntensity:.9};
 const lights=M(9,optic,false,0x9d9389),brake=M(10,{...optic,emissive:0xf44e24,emissiveIntensity:.22},false,0x781a17),reverse=M(11,{...optic,emissive:0xf5f0e6,emissiveIntensity:0},false,0xaaa6a2);
 const materials=[glass,chrome,crest,rim,rubber,lens,trim,body,cavity,lights,brake,reverse];
 let visualsReady=Promise.resolve();
 if(late){
  // Coalesce arrivals into one material update per display batch. Do not
  // snapshot once at 8s or wait for all 19 atlases to finish before mounting.
  let queued=false;
  function flush(){
   queued=false;
   for(const {material,slots,color,crest,tint} of bindings){
    let changed=false;
    for(const [slot,key] of slots){const image=art.tx[key];
     if(!image||material[slot]===image)continue;material[slot]=image;changed=true;
     if(slot==='map'&&tint)material.color.setHex(color);
     if(slot==='map'&&crest)material.visible=true;
    }
    if(changed)material.needsUpdate=true;
   }
  }
  function schedule(){if(!queued){queued=true;afterPaint(flush);}}
  const off=art.subscribe(schedule);
  if(Object.keys(art.tx).length)schedule();
  visualsReady=art.done.then(()=>new Promise(resolve=>{off();afterPaint(()=>{flush();resolve();});}));
 }
 function mount(group,parent){
  for(const {g,m} of groups[group]||[]){
   const o=new T.Mesh(g,materials[m]);o.name='930 / '+names[m];o.castShadow=[3,4,6,7].includes(m);o.receiveShadow=m!==0&&m!==5;parent.add(o);
  }
  if(group==='body'){
   const cabin=new T.Mesh(groups.cabin,new T.MeshStandardMaterial({
    name:'930 | Upholstered cabin',vertexColors:true,roughness:.91,envMapIntensity:.46,side:T.DoubleSide
   }));
   cabin.name='930 cabin / passenger cell';
   cabin.receiveShadow=true;
   parent.add(make930Headlamps(T,groups.headlamps),cabin);
  }
 }
 return {visualsReady,corners:meta.corners,brakes:[brake],reverse:[reverse],wheelBase:2.30,halfTrack:.776,footprint:{length:4.35,width:1.93,axles:[{z:1.1503,halfTrack:.767,r:.31835},{z:-1.1503,halfTrack:.786,r:.31835}],model:'930'},mount};
}

// CGT2 is a lossless transfer transform for the existing quantized 930 mesh.
// The geometry data, face order, materials and render buffers do not change.
// Byte planes and signed first differences compress much better than an
// interleaved GPU upload. Decoding requires no network decoder or WASM.
const bodyMagic=[67,71,84,50]; // CGT2
const BODY_HEADER=8;
function decode930Block(src,dst,offset,rows,columns,width){
 const size=rows*width*columns;
 if(!Number.isSafeInteger(rows)||rows<0||offset<0||offset%width||offset+size>dst.byteLength)throw new Error('Invalid 930 block bounds');
 const out=width===2?new Uint16Array(dst.buffer,offset,rows*columns):new Uint32Array(dst.buffer,offset,rows*columns);
 for(let c=0;c<columns;c++){
  const low=offset+c*width*rows;let prev=0;
  if(width===2){
   for(let r=0,i=c;r<rows;r++,i+=columns){const d=src[low+r]|(src[low+rows+r]<<8);prev=(prev+(d>>>1^-(d&1)))&65535;out[i]=prev;}
  }else{
   for(let r=0,i=c;r<rows;r++,i+=columns){const d=(src[low+r]|(src[low+rows+r]<<8)|(src[low+2*rows+r]<<16)|(src[low+3*rows+r]<<24))>>>0;prev=(prev+(d>>>1^-(d&1)))>>>0;out[i]=prev;}
  }
 }
}
export function decode930(bytes,meta){
 const all=ArrayBuffer.isView(bytes)?new Uint8Array(bytes.buffer,bytes.byteOffset,bytes.byteLength):new Uint8Array(bytes);
 if(all.length!==meta.raw+BODY_HEADER||bodyMagic.some((v,i)=>all[i]!==v)||new DataView(all.buffer,all.byteOffset,all.byteLength).getUint32(4,true)!==meta.raw)throw new Error('Incomplete or incompatible CGT2 930 geometry');
 const src=all.subarray(BODY_HEADER),dst=new Uint8Array(meta.raw);
 for(const e of meta.groups){decode930Block(src,dst,e.v,e.n,8,2);decode930Block(src,dst,e.i,e.l,1,e.w?4:2);}
 return dst.buffer;
}

// A valid low-bandwidth download can take much longer than the old, fixed 8s
// timeout. Only stalled streams fail early; an absolute cap still bounds a
// server that indefinitely trickles data. Does not defer/retry other assets.
export async function fetch930Body(url,{fetchFn=fetch,idleMs=8000,totalMs=90000,clock=globalThis,maxBytes=4*1024*1024}={}){
 const controller=typeof AbortController==='function'?new AbortController():null;
 let idle,cap,rejectDeadline;
 const deadline=new Promise((_,reject)=>{rejectDeadline=reject;});
 function fail(message){rejectDeadline(new Error('930 body: '+message));controller?.abort();}
 const arm=()=>{clock.clearTimeout(idle);idle=clock.setTimeout(()=>fail('download stalled'),idleMs);};
 const data=(async()=>{
  const r=await fetchFn(url,controller?{signal:controller.signal}:undefined);
  if(!r.ok)throw new Error('930 body: HTTP '+r.status);
  if(!r.body?.getReader){ // Older fetch implementations provide no progress events.
   clock.clearTimeout(idle);const a=new Uint8Array(await r.arrayBuffer());
   if(a.byteLength>maxBytes)throw new Error('930 body: oversized payload');return a;
  }
  const reader=r.body.getReader(),chunks=[];let n=0;
  try{
   arm();
   for(;;){const {done,value}=await reader.read();if(done)break;
    if(!value?.length)continue;n+=value.length;
    if(n>maxBytes){controller?.abort();throw new Error('930 body: oversized payload');}
    chunks.push(value);arm();
   }
  }finally{reader.releaseLock();}
  if(chunks.length===1)return chunks[0];
  const out=new Uint8Array(n);let i=0;for(const chunk of chunks){out.set(chunk,i);i+=chunk.length;}return out;
 })();
 try{arm();cap=clock.setTimeout(()=>fail('total download deadline exceeded'),totalMs);return await Promise.race([deadline,data]);}
 finally{clock.clearTimeout(idle);clock.clearTimeout(cap);}
}
