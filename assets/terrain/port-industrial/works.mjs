import {portBrickTextures,portConcreteTextures,portEnamelTextures,portSheetTextures} from '../region-light.mjs';
import {meridianWorksFallback} from './works-sites.mjs';

const files={
 storage:new URL('./works-storage.bin.gz',import.meta.url),shop:new URL('./works-shop.bin.gz',import.meta.url),
 bond:new URL('./works-bond.bin.gz',import.meta.url),cooler:new URL('./works-cooler.bin.gz',import.meta.url),
 forge:new URL('./works-forge.bin.gz',import.meta.url)
};
const kinds=['brick','concrete','sheet','steel','glass','void'];
const header=0x50575231;
const cached=new WeakMap();

export function decodeMeridianWorks(T,bytes){
 const d=new DataView(bytes);
 if(d.byteLength<8||d.getUint32(0)!==header||d.getUint32(4,true)!==kinds.length)
  throw new Error('Unexpected Meridian works mesh header');
 let o=8;
 const assets=[];
 for(const [i,kind] of kinds.entries()){
  if(o+12>d.byteLength||d.getUint32(o,true)!==i)throw new Error('Invalid Meridian works submesh');
  const n=d.getUint32(o+4,true),count=d.getUint32(o+8,true);
  o+=12;
  if(n>65535||count%3||o+12*n+2*count>d.byteLength)throw new Error('Invalid Meridian works mesh counts');
  const p=new Float32Array(n*3),norm=new Int8Array(n*3),c=new Float32Array(n*3);
  const tint=new T.Color();
  for(let j=0;j<n;j++,o+=12){
   const k=j*3;
   tint.setRGB(d.getUint8(o+9)/255,d.getUint8(o+10)/255,d.getUint8(o+11)/255,T.SRGBColorSpace);
   for(let a=0;a<3;a++){
    p[k+a]=d.getInt16(o+a*2,true)/1024;
    norm[k+a]=d.getInt8(o+6+a);
   }
   c[k]=tint.r;c[k+1]=tint.g;c[k+2]=tint.b;
  }
  const index=new Uint16Array(bytes,o,count);
  o+=count*2;
  if(index.some(p=>p>=n))throw new Error('Invalid Meridian works indices');
  if(!count)continue;
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.BufferAttribute(p,3));
  g.setAttribute('normal',new T.BufferAttribute(norm,3,true));
  g.setAttribute('color',new T.BufferAttribute(c,3));
  g.setIndex(new T.BufferAttribute(index,1));
  g.computeBoundingBox();g.computeBoundingSphere();
  assets.push({kind,g});
 }
 if(o!==d.byteLength)throw new Error('Unexpected Meridian works mesh suffix');
 return assets;
}

async function read(T,kind){
 let map=cached.get(T);if(!map)cached.set(T,map=new Map());
 if(map.has(kind))return map.get(kind);
 const run=(async()=>{
  const response=await fetch(files[kind],{signal:AbortSignal.timeout(15000)});
  if(!response.ok)throw new Error('Meridian works mesh HTTP '+response.status);
  let bytes=await response.arrayBuffer();
  if(new DataView(bytes).getUint16(0)===0x1f8b){
   bytes=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }
  return decodeMeridianWorks(T,bytes);
 })().catch(error=>{map.delete(kind);throw error;});
 map.set(kind,run);
 return run;
}

function finishes(T,wet){
 const mat=(name,roughness,metalness,lighting=.68)=>new T.MeshStandardMaterial({
  name:'Meridian works / '+name,vertexColors:true,roughness,metalness,envMapIntensity:lighting
 });
 return {brick:mat('aged clay salts and mortar',wet?.84:.93,0),
  concrete:mat('worn precast support',wet?.78:.92,0),
  sheet:mat('oxidized cold-rolled roof and doors',wet?.66:.83,.24),
  steel:mat('painted iron and rubbed galvanized steel',wet?.57:.72,.32),
  glass:mat('depth-set industrial glass',wet?.27:.38,.24,.86),
  void:mat('enclosed bay and truck bump pads',.96,0,.29)};
}

function applyFinish(mat,pair,{source,repeat,wet,low}){
 const [base,packed]=pair;
 if(!base)return;
 const textureRelief=packed&&!low;
 const photo=base;
 mat.customProgramCacheKey=()=>`meridian-works-${source}-${textureRelief?1:0}-${wet?1:0}`;
 mat.onBeforeCompile=s=>{
  s.uniforms.worksPhoto={value:photo};
  if(textureRelief)s.uniforms.worksRelief={value:packed};
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
varying vec3 vWorksPhysical,vWorksN;`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
vWorksN=normal;
vWorksPhysical=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vWorksPhysical,vWorksN;uniform sampler2D worksPhoto;
${textureRelief?'uniform sampler2D worksRelief;':''}
float worksHash(vec2 e){
 vec3 p=fract(vec3(e.x,e.y,e.x)*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);
}
float worksNoise(vec2 e){
 vec2 i=floor(e),f=fract(e);f=f*f*(3.-2.*f);
 return mix(mix(worksHash(i),worksHash(i+vec2(1,0)),f.x),mix(worksHash(i+vec2(0,1)),worksHash(i+vec2(1)),f.x),f.y);
}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
vec3 p=vWorksPhysical,wn=abs(normalize(vWorksN));
vec2 wall=vec2(wn.x>wn.z?p.z:p.x,p.y);
vec2 uvWorks=(wn.y>.55?p.xz:wall)*${(1/repeat).toFixed(6)};
vec3 scanned=texture2D(worksPhoto,uvWorks).rgb;
float luma=dot(scanned,vec3(.2126,.7152,.0722));
float runoff=(1.-smoothstep(.13,2.05,p.y))*(.53+.47*worksNoise(vec2(wall.x*.78,.48)));
float wash=worksNoise(wall*vec2(.54,.18))+worksNoise(wall*vec2(2.17,.32))*.28;
${source==='brick'?`
vec3 mud=clamp(scanned*vec3(2.35,4.59,7.47),vec3(.23),vec3(1.36));
float lee=worksNoise(wall*vec2(1.12,.31)+vec2(1.6,4.9));
diffuseColor.rgb*=mud*(.74+.26*wash-.28*runoff-.11*lee);
float repairs=worksNoise(p.xz*.23+6.)*worksNoise(wall*vec2(.5,1.4));
float seal=1.-smoothstep(.02,.83,abs(p.y-2.9));
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.14,1.19,1.18),repairs*.42*seal);
`:source==='steel'?`
float streak=worksNoise(wall*vec2(4.1,.41));
float chips=smoothstep(.13,.35,scanned.r-scanned.g+.056*streak+.058*runoff);
float pitting=clamp(.74+2.96*luma,.63,1.22);
diffuseColor.rgb=mix(diffuseColor.rgb*pitting,scanned*vec3(.79,.62,.45),chips*.68);
diffuseColor.rgb*=1.-.32*runoff-.105*streak;
`:
`float albedo=clamp(.65+luma*${source==='sheet'?'2.05':'1.21'},.55,1.22);
diffuseColor.rgb*=albedo*(.86+.12*wash-${wet?'.35':'.24'}*runoff);`}
${textureRelief?'vec3 worksPacked=texture2D(worksRelief,uvWorks).rgb;':''}
`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
${textureRelief?'roughnessFactor=mix(roughnessFactor,.46+.48*worksPacked.b,.61);':''}
roughnessFactor*=1.-runoff*${wet?'.23':'.08'};
`);
  if(textureRelief)s.fragmentShader=s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
vec2 ux=dFdx(uvWorks),uy=dFdy(uvWorks);
vec3 px=dFdx(-vViewPosition),py=dFdy(-vViewPosition);
vec3 tu=cross(py,normal)*ux.x+cross(normal,px)*uy.x;
vec3 tv=cross(py,normal)*ux.y+cross(normal,px)*uy.y;
float h=ux.x*uy.y-ux.y*uy.x<0.?-1.:1.;
vec2 delta=(worksPacked.rg*2.-1.)*h*(1.-smoothstep(29.,82.,length(vViewPosition)))*.66;
normal=normalize(normal+(tu*delta.x+tv*delta.y)*inversesqrt(max(.000002,max(dot(tu,tu),dot(tv,tv)))));
`);
 };
 mat.needsUpdate=true;
}

function kits(T,wet,low,mats){
 const assign=(key,promise,repeat)=>promise.then(pair=>applyFinish(mats[key],pair,{source:key,repeat,wet,low}));
 return Promise.allSettled([
  assign('brick',portBrickTextures(T,low),3),
  assign('concrete',portConcreteTextures(T),2.12),assign('sheet',portSheetTextures(T),2.0)
 ]);
}

function assemble(T,asset,id,mats,low){
 const group=new T.Group();group.name='Port Meridian / fabricated '+id;
 for(const {g,kind} of asset){
  const mesh=new T.Mesh(g,mats[kind]);
  mesh.name=group.name+' / '+kind;
  mesh.receiveShadow=kind!=='void';
  mesh.castShadow=kind==='brick'||kind==='concrete'||kind==='sheet'||(!low&&kind==='steel');
  group.add(mesh);
 }
 group.userData.meridianWorks=id;
 return group;
}

export function createMeridianWork(T,asset,plan,mats,low=false){
 const {site,origin,width,depth}=plan;
 const group=assemble(T,asset,site.id,mats,low);
 group.position.fromArray(origin.slice(0,3));group.rotation.y=site.yaw;
 group.scale.set(width/site.width,1,depth/site.depth);
 return group;
}

// Replacements are in lot-local metres. The layout code remains the
// authority for surveying the footings, distance culling and clearance.
export async function loadDockHouses(T,wet){
 const mats=finishes(T,wet);
 // White opal diffusers and amber lenses share the glass draw. The rest
 // of the glazing is cool and never crosses the red/blue threshold.
 mats.glass.customProgramCacheKey=()=>'meridian-sheltered-glazing';
 mats.glass.onBeforeCompile=s=>{
  s.fragmentShader=s.fragmentShader.replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
   float lens=smoothstep(.17,.34,vColor.r-vColor.b);
   totalEmissiveRadiance+=lens*vec3(3.15,2.33,1.39);`);
 };
 const rust=portEnamelTextures(T)
  .then(pair=>applyFinish(mats.steel,pair,{source:'steel',repeat:2,wet,low:false}));
 const models={};
 const load=async kind=>{
  try{
   const model=assemble(T,await read(T,kind),kind,mats,false);
   // Surveyed in the same lot-local frame as the louvres in docks.py.
   // One broad source per working bay covers the adjacent opal strips.
   const lights={
    bond:()=>[-10.7,0,10.7].map(z=>({position:[-8.49,3.48,z],normal:[.42,-1,0],color:0xffd093,power:52})),
    cooler:()=>[-5.73,0,5.73].map(x=>({position:[x,4.74,1.78],normal:[0,-1,-.60],color:0xffe2af,power:85})),
    forge:()=>[{position:[-12.66,4.68,-1.69],normal:[.53,-1,0],color:0xffd7a3,power:78}]
   };
   model.userData.loadingLights=lights[kind]();
   models[kind]=model;
  }
  catch(e){console.warn('Retained original loading facility',kind,e);}
 };
 await Promise.allSettled([rust,kits(T,wet,false,mats),load('bond'),load('cooler'),load('forge')]);
 return models;
}

export async function installMeridianWorks(T,parent,track,plans,{wet=false,low=false}={}){
 const mats=finishes(T,wet);
 const textures=kits(T,wet,low,mats);
 const center=new T.Vector3();
 const installed=await Promise.allSettled(plans.map(async plan=>{
  const model=createMeridianWork(T,await read(T,plan.site.kind),plan,mats,low);
  // Reject accidental overlap with the driving corridor even after scale
  // and rotation. Elevation and footprint are inherited from the old lot.
  const bounds=new T.Box3().setFromObject(model);
  for(let x=bounds.min.x;x<=bounds.max.x+.01;x+=Math.max(.1,(bounds.max.x-bounds.min.x)/8))
   for(let z=bounds.min.z;z<=bounds.max.z+.01;z+=Math.max(.1,(bounds.max.z-bounds.min.z)/8)){
    const q=track.sample(track.project(x,z).s);center.set(q.x-x,0,q.z-z);
    if(center.length()<track.width+2.8)throw new Error('Meridian works clearance '+plan.site.id);
   }
  parent.add(model);
  const fallback=meridianWorksFallback(plan.site.id);
  for(const prior of parent.children)if(prior.name.startsWith(fallback))prior.visible=false;
  return model;
 }));
 for(const r of installed)if(r.status==='rejected')console.warn('Meridian works model unavailable',r.reason);
 await textures;
 return installed.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);
}
