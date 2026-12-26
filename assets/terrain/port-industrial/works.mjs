import {roomSection} from '../port-interior.mjs';
import {portBrickTextures,portConcreteTextures,portEnamelTextures,portSheetTextures} from '../region-light.mjs';
import {meridianWorksFallback} from './works-sites.mjs';

const files={
 'east-link-north-near':new URL('./works-east-link-north-near.bin.gz',import.meta.url),
 'east-link-north-far':new URL('./works-east-link-north-far.bin.gz',import.meta.url),
 'east-link-south-near':new URL('./works-east-link-south-near.bin.gz',import.meta.url),
 'east-link-south-far':new URL('./works-east-link-south-far.bin.gz',import.meta.url),
 'quarter-customs-near':new URL('./works-quarter-customs-near.bin.gz',import.meta.url),
 'quarter-customs-far':new URL('./works-quarter-customs-far.bin.gz',import.meta.url),
 'quarter-maltings-near':new URL('./works-quarter-maltings-near.bin.gz',import.meta.url),
 'quarter-maltings-far':new URL('./works-quarter-maltings-far.bin.gz',import.meta.url),
 'quarter-arcade-near':new URL('./works-quarter-arcade-near.bin.gz',import.meta.url),
 'quarter-arcade-far':new URL('./works-quarter-arcade-far.bin.gz',import.meta.url),
 'inner-ropeworks-near':new URL('./works-inner-ropeworks-near.bin.gz',import.meta.url),
 'inner-ropeworks-far':new URL('./works-inner-ropeworks-far.bin.gz',import.meta.url),
 'inner-wool-bond-near':new URL('./works-inner-wool-bond-near.bin.gz',import.meta.url),
 'inner-wool-bond-far':new URL('./works-inner-wool-bond-far.bin.gz',import.meta.url),
 'slip-tender-near':new URL('./works-slip-tender-near.bin.gz',import.meta.url),
 'slip-tender-far':new URL('./works-slip-tender-far.bin.gz',import.meta.url),
 'slip-traveller-near':new URL('./works-slip-traveller-near.bin.gz',import.meta.url),
 'slip-traveller-far':new URL('./works-slip-traveller-far.bin.gz',import.meta.url),
 'slip-launch-near':new URL('./works-slip-launch-near.bin.gz',import.meta.url),
 'slip-launch-far':new URL('./works-slip-launch-far.bin.gz',import.meta.url),

 'west-city-exchange-far':new URL('./works-west-city-exchange-far.bin.gz',import.meta.url),
 'west-city-exchange-near':new URL('./works-west-city-exchange-near.bin.gz',import.meta.url),
 'west-city-maintenance-far':new URL('./works-west-city-maintenance-far.bin.gz',import.meta.url),
 'west-city-maintenance-near':new URL('./works-west-city-maintenance-near.bin.gz',import.meta.url),
 'east-basin-canal-house-far':new URL('./works-east-basin-canal-house-far.bin.gz',import.meta.url),
 'east-basin-canal-house-near':new URL('./works-east-basin-canal-house-near.bin.gz',import.meta.url),
 'east-basin-dispatch-far':new URL('./works-east-basin-dispatch-far.bin.gz',import.meta.url),
 'east-basin-dispatch-near':new URL('./works-east-basin-dispatch-near.bin.gz',import.meta.url),
 'classic-transfer-wing-far':new URL('./works-classic-transfer-wing-far.bin.gz',import.meta.url),
 'classic-transfer-wing-near':new URL('./works-classic-transfer-wing-near.bin.gz',import.meta.url),
 'classic-iron-span-far':new URL('./works-classic-iron-span-far.bin.gz',import.meta.url),
 'classic-iron-span-near':new URL('./works-classic-iron-span-near.bin.gz',import.meta.url),
 'classic-brick-vault-far':new URL('./works-classic-brick-vault-far.bin.gz',import.meta.url),
 'classic-brick-vault-near':new URL('./works-classic-brick-vault-near.bin.gz',import.meta.url),
 'classic-fitted-vault-far':new URL('./works-classic-fitted-vault-far.bin.gz',import.meta.url),
 'classic-fitted-vault-near':new URL('./works-classic-fitted-vault-near.bin.gz',import.meta.url),
 'classic-goods-head-far':new URL('./works-classic-goods-head-far.bin.gz',import.meta.url),
 'classic-goods-head-near':new URL('./works-classic-goods-head-near.bin.gz',import.meta.url),
 storage:new URL('./works-storage.bin.gz',import.meta.url),shop:new URL('./works-shop.bin.gz',import.meta.url),
 bond:new URL('./works-bond.bin.gz',import.meta.url),cooler:new URL('./works-cooler.bin.gz',import.meta.url),
 forge:new URL('./works-forge.bin.gz',import.meta.url),
 inspection:new URL('./works-inspection.bin.gz',import.meta.url),
 reclamation:new URL('./works-reclamation.bin.gz',import.meta.url),
 pilot:new URL('./works-pilot.bin.gz',import.meta.url),
 'renewal-rail-far':new URL('./works-renewal-rail-far.bin.gz',import.meta.url),
 'renewal-rail-near':new URL('./works-renewal-rail-near.bin.gz',import.meta.url),
 'renewal-tide-far':new URL('./works-renewal-tide-far.bin.gz',import.meta.url),
 'renewal-tide-near':new URL('./works-renewal-tide-near.bin.gz',import.meta.url),
 'renewal-hull-far':new URL('./works-renewal-hull-far.bin.gz',import.meta.url),
 'renewal-hull-near':new URL('./works-renewal-hull-near.bin.gz',import.meta.url),
 'renewal-transit-far':new URL('./works-renewal-transit-far.bin.gz',import.meta.url),
 'renewal-transit-near':new URL('./works-renewal-transit-near.bin.gz',import.meta.url),
 'renewal-hoist-far':new URL('./works-renewal-hoist-far.bin.gz',import.meta.url),
 'renewal-hoist-near':new URL('./works-renewal-hoist-near.bin.gz',import.meta.url),
 'inner-quay-store-far':new URL('./works-inner-quay-store-far.bin.gz',import.meta.url),
 'inner-quay-store-near':new URL('./works-inner-quay-store-near.bin.gz',import.meta.url),
 'inner-open-workshop-far':new URL('./works-inner-open-workshop-far.bin.gz',import.meta.url),
 'inner-open-workshop-near':new URL('./works-inner-open-workshop-near.bin.gz',import.meta.url),
 'inner-pump-exchange-far':new URL('./works-inner-pump-exchange-far.bin.gz',import.meta.url),
 'inner-pump-exchange-near':new URL('./works-inner-pump-exchange-near.bin.gz',import.meta.url),
 'inner-worker-street-far':new URL('./works-inner-worker-street-far.bin.gz',import.meta.url),
 'inner-worker-street-near':new URL('./works-inner-worker-street-near.bin.gz',import.meta.url),
 'inner-market-hall-far':new URL('./works-inner-market-hall-far.bin.gz',import.meta.url),
 'inner-market-hall-near':new URL('./works-inner-market-hall-near.bin.gz',import.meta.url),
 'belt-coastal-mill-far':new URL('./works-belt-coastal-mill-far.bin.gz',import.meta.url),
 'belt-coastal-mill-near':new URL('./works-belt-coastal-mill-near.bin.gz',import.meta.url),
 'belt-freight-exchange-far':new URL('./works-belt-freight-exchange-far.bin.gz',import.meta.url),
 'belt-freight-exchange-near':new URL('./works-belt-freight-exchange-near.bin.gz',import.meta.url),
 'belt-scale-recovery-far':new URL('./works-belt-scale-recovery-far.bin.gz',import.meta.url),
 'belt-scale-recovery-near':new URL('./works-belt-scale-recovery-near.bin.gz',import.meta.url),
 'south-receiving-far':new URL('./works-south-receiving-far.bin.gz',import.meta.url),
 'south-receiving-near':new URL('./works-south-receiving-near.bin.gz',import.meta.url),
 'south-hull-hall-far':new URL('./works-south-hull-hall-far.bin.gz',import.meta.url),
 'south-hull-hall-near':new URL('./works-south-hull-hall-near.bin.gz',import.meta.url),
 'south-dispatch-far':new URL('./works-south-dispatch-far.bin.gz',import.meta.url),
 'south-dispatch-near':new URL('./works-south-dispatch-near.bin.gz',import.meta.url),
 'north-hydraulic-far':new URL('./works-north-hydraulic-far.bin.gz',import.meta.url),
 'north-hydraulic-near':new URL('./works-north-hydraulic-near.bin.gz',import.meta.url),
 'north-bonded-far':new URL('./works-north-bonded-far.bin.gz',import.meta.url),
 'north-bonded-near':new URL('./works-north-bonded-near.bin.gz',import.meta.url),
 'north-coldstore-far':new URL('./works-north-coldstore-far.bin.gz',import.meta.url),
 'north-coldstore-near':new URL('./works-north-coldstore-near.bin.gz',import.meta.url),
 'north-handling-far':new URL('./works-north-handling-far.bin.gz',import.meta.url),
 'north-handling-near':new URL('./works-north-handling-near.bin.gz',import.meta.url)
};
const kinds=['brick','concrete','sheet','steel','glass','void'];
const header=0x50575231;
const cached=new WeakMap();

// Blender exports the two triangles of each glazed face together. Recover
// the pane bounds in metres, leaving the narrow bevels and edges unlit.
// Each LOD can then use one shared material without a separate room atlas.
function paneCoordinates(T,positions,normals,indices){
 const data=new Float32Array(positions.length/3*4);
 for(let k=0;k+5<indices.length;){
  const j=indices[k]*3;
  const u=Math.abs(normals[j])>124?2:Math.abs(normals[j+2])>124?0:-1;
  if(u<0){k+=3;continue;}
  const ids=new Set(indices.subarray(k,k+6));
  if(ids.size!==4){k+=3;continue;}
  const vertices=Array.from(ids,id=>id*3);
  if(vertices.some(i=>Math.abs(positions[i+2-u]-positions[j+2-u])>.008)){k+=3;continue;}
  k+=6;
  const x=vertices.map(i=>positions[i+u]),y=vertices.map(i=>positions[i+1]);
  const a=Math.min(...x),b=Math.min(...y),w=Math.max(...x)-a,h=Math.max(...y)-b;
  if(w<.35||h<.43)continue;
  for(const i of vertices)data.set([positions[i+u]-a,positions[i+1]-b,w,h],i/3*4);
 }
 return new T.BufferAttribute(data,4);
}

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
  if(kind==='glass')g.setAttribute('pane',paneCoordinates(T,p,norm,index));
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

function finishes(T,wet,low=false){
 const mat=(name,roughness,metalness,lighting=.68)=>new T.MeshStandardMaterial({
  name:'Meridian works / '+name,vertexColors:true,roughness,metalness,envMapIntensity:lighting
 });
 const glass=mat('depth-set industrial glass',wet?.155:.186,.018,1.11);
 glass.customProgramCacheKey=()=>low?'meridian-base-glazing':'meridian-sectioned-glazing';
 glass.onBeforeCompile=s=>{
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
attribute vec4 pane;
varying vec4 windowFrame;
varying vec2 casementOrigin;
varying vec3 windowEye;`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
windowFrame=pane;
vec3 scaleSq=vec3(dot(modelMatrix[0].xyz,modelMatrix[0].xyz),
 dot(modelMatrix[1].xyz,modelMatrix[1].xyz),dot(modelMatrix[2].xyz,modelMatrix[2].xyz));
vec3 oblique=(cameraPosition-modelMatrix[3].xyz)*mat3(modelMatrix)/scaleSq-position;
windowEye=abs(normal.x)>.92?oblique.zyx:oblique;
casementOrigin=vec2(abs(normal.x)>.92?position.z:position.x,position.y)-pane.xy+modelMatrix[3].xz;`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec4 windowFrame;
varying vec2 casementOrigin;
varying vec3 windowEye;
${low?'':roomSection}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
vec2 paneExtent=max(windowFrame.zw,vec2(.1));
vec2 paneUV=windowFrame.xy/paneExtent;
vec2 pixelPane=fwidth(paneUV);
vec2 viewed=paneUV-windowEye.xy/max(.32,abs(windowEye.z))*.74/paneExtent;
float reveal=step(.35,windowFrame.z)*step(.43,windowFrame.w);
vec2 edgeView=min(viewed,1.-viewed);
float shade=smoothstep(-.07,.07,min(edgeView.x,edgeView.y));
// One contiguous loading floor often has the same blind height. Individual
// panes retain different reflected daylight without a glowing strip in every bay.
vec2 originCell=floor(casementOrigin*3.+.5);
vec3 hash=fract(vec3(originCell.xyy)*vec3(.1053,.0981,.4631));
hash+=dot(hash,hash.yzx+33.33);
float sash=fract((hash.x+hash.y)*hash.z);
float storey=fract(originCell.y*.1333);
float liner=step(.76,sash)*smoothstep(.19+storey*.52,.26+storey*.52,viewed.y)*shade*reveal;
vec2 pitch=windowFrame.xy*vec2(1.31,1.15);
vec2 paneId=floor(pitch);
float replacement=fract(dot(paneId,vec2(.6911,.2127))+sash);
float dew=.5+.5*sin(3.7*pitch.y+4.31*pitch.x+sin(1.37*pitch.x));
float transom=1.-smoothstep(.012,.054+pixelPane.y,abs(viewed.y-.81));
float warm=shade*transom*reveal*smoothstep(.52,.91,sash)*(1.-liner);
// The metric mullions should disappear smoothly when smaller than a pixel.
// Fixed four by three grids made narrow shop doors sparkle on approach.
vec2 subdivisions=max(vec2(1.),floor(paneExtent/vec2(1.22,1.08)+.38));
vec2 bars=abs(fract(paneUV*subdivisions+.5)-.5);
vec2 footprint=max(vec2(.003),pixelPane*subdivisions);
vec2 gauge=.017*subdivisions/paneExtent;
vec2 line=clamp((gauge+.5*footprint-bars)/footprint,0.,1.)
          *min(vec2(1.),gauge*2./footprint)*(1.-smoothstep(vec2(.26),vec2(.57),footprint));
float frame=max(line.x,line.y)*reveal;
diffuseColor.rgb*=mix(vec3(.48,.53,.54),vec3(.064,.10,.11)*(.71+.22*replacement+.12*shade),reveal);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.032,.029,.021),liner*.38);
diffuseColor.rgb*=1.-.56*frame;`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
roughnessFactor=mix(roughnessFactor+(.077*replacement+.056*dew)*reveal,.68,frame);`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
vec3 bounced=vec3(.016,.026,.029)*(.24+.75*sash)*shade*reveal;
${low?'':`
if(reveal>.5&&length(vViewPosition)<167.){
 vec2 inside=(paneUV-.5)*paneExtent;
 vec2 travel=-windowEye.xy/max(.24,abs(windowEye.z));
 vec3 interior=harbourInterior(inside,paneExtent+vec2(.54,.81),travel,sash,storey,pixelPane);
 // Light from a clerestory falls off down the room. Dusty wire glass
 // retains some of the sky, and an opaque shade hides the interior.
 float covered=smoothstep(.0,.25,min(min(paneUV.x,1.-paneUV.x),min(paneUV.y,1.-paneUV.y)));
 bounced=mix(bounced,interior*vec3(.62,.70,.78),(.28+.52*covered)*(1.-liner)
  *(1.-smoothstep(109.,167.,length(vViewPosition))));
}`}
totalEmissiveRadiance+=(bounced+vec3(.043,.034,.021)*warm+vec3(.031,.026,.019)*liner)*(1.-frame);`);
 };
 return {brick:mat('aged clay salts and mortar',wet?.84:.93,0),
  concrete:mat('worn precast support',wet?.78:.92,0),
  sheet:mat('oxidized cold-rolled roof and doors',wet?.66:.83,.24),
  steel:mat('painted iron and rubbed galvanized steel',wet?.57:.72,.32),
  glass,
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
varying vec3 vWorksPhysical,vWorksN; varying vec2 vWorksLot;`)
   .replace('#include <begin_vertex>',`#include <begin_vertex>
vWorksN=normal;vWorksLot=modelMatrix[3].xz;
vWorksPhysical=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vWorksPhysical,vWorksN; varying vec2 vWorksLot;uniform sampler2D worksPhoto;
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
${source==='steel'?`// Keep the measured coating in metres. Warp the transition
// between sample origins, never the flange silhouette or loading gauge.
vec2 panels=uvWorks*.28;
uvWorks+=vec2(worksNoise(panels),worksNoise(panels+15.7))*1.17;`:''}
vec3 scanned=texture2D(worksPhoto,uvWorks).rgb;
float luma=dot(scanned,vec3(.2126,.7152,.0722));
float runoff=(1.-smoothstep(.13,2.05,p.y))*(.53+.47*worksNoise(vec2(wall.x*.78,.48)));
float wash=worksNoise(wall*vec2(.54,.18))+worksNoise(wall*vec2(2.17,.32))*.28;
${source==='brick'?`
vec3 mud=clamp(scanned*vec3(2.35,4.59,7.47),vec3(.23),vec3(1.36));
// Different clay batches and lime repairs are continuous over each plot.
float kiln=worksHash(floor(vWorksLot*.18));
float limewash=smoothstep(.67,.94,kiln);
vec2 lot=fract(vWorksLot*.038)*19.;
float lee=worksNoise(wall*vec2(1.12,.31)+lot+vec2(1.6,4.9));
// Salt leaches unevenly from the brickwork below sills and bonded courses.
float foot=1.-smoothstep(.25,3.25,p.y);
float purlin=worksNoise(wall*vec2(3.32,.27)+5.92);
float efflorescence=smoothstep(.61,.88,lee*.51+.32*purlin+.26*foot);
float soiling=worksNoise(wall*vec2(.22,.12)+vec2(3.86,1.63));
diffuseColor.rgb*=mud*(.55+.24*wash-.24*runoff-.11*lee+.30*soiling);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.192,.166,.127)*mud,.36*efflorescence);
float repairs=worksNoise(p.xz*.23+6.+lot)*worksNoise(wall*vec2(.5,1.4));
float washLoss=worksNoise(.19*wall+lot*.65);
vec3 limeTint=vec3(.258,.249,.208)*(.48+.53*clamp(3.7*luma,.17,1.32));
diffuseColor.rgb*=vec3(.94+.09*kiln,.88+.19*kiln,.87+.24*kiln);
diffuseColor.rgb=mix(diffuseColor.rgb,limeTint,limewash*(.42+.41*washLoss)*(.73+.25*wash));
float seal=1.-smoothstep(.02,.83,abs(p.y-2.9));
diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.14,1.19,1.18),repairs*.42*seal);
`:source==='steel'?`
float streak=worksNoise(wall*vec2(4.1,.41));
float chips=smoothstep(.13,.35,scanned.r-scanned.g+.056*streak+.058*runoff);
// Keep the mill-scale variation at a distance, but remove the rust
// tile from the finish once the camera can see an entire girder.
float ironReach=1.-smoothstep(12.,48.,length(vViewPosition));
float pitting=mix(.988,clamp(.86+1.45*luma,.73,1.18),.19+.81*ironReach);
pitting*=.91+.18*worksNoise(wall*vec2(.19,.11)+4.2);
diffuseColor.rgb=mix(diffuseColor.rgb*pitting,scanned*vec3(.79,.62,.45),chips*(.12+.56*ironReach));
diffuseColor.rgb*=1.-.32*runoff-.105*streak;
`:
`float albedo=clamp(.51+luma*${source==='sheet'?'11.2':'2.02'},.46,1.28);
${source==='sheet'?`float stain=worksNoise(wall*vec2(1.1,.17))*.54+worksNoise(wall*vec2(.25,.15))*.46;
float seamDist=abs(fract(wall.x*.814+.5)-.5);
float panel=worksHash(vec2(floor(wall.x*.814+.5),1.2));
float seam=(1.-smoothstep(.009,.022+.45*fwidth(wall.x),seamDist))*(1.-smoothstep(.068,.31,fwidth(wall.x)));
albedo*=.83+.19*panel-.21*seam;
diffuseColor.rgb=mix(diffuseColor.rgb,scanned*.97,smoothstep(.57,.93,stain+.24*runoff)*.69);
albedo*=1.22-.36*stain;`:''}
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
float h=sign(ux.x*uy.y-ux.y*uy.x);
vec2 delta=(worksPacked.rg*2.-1.)*h*(1.-smoothstep(29.,82.,length(vViewPosition)))*.66;
normal=normalize(normal+(tu*delta.x+tv*delta.y)*inversesqrt(max(1e-12,max(dot(tu,tu),dot(tv,tv)))));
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

export function meridianRoadsideArt(T,wet,{low=false,scan=true}={}){
 const materials=finishes(T,wet,low);
 const ready=Promise.allSettled(low||!scan?[]:[
  kits(T,wet,false,materials),
  portEnamelTextures(T).then(pair=>applyFinish(materials.steel,pair,{source:'steel',repeat:2,wet,low:false}))
 ]);
 return {
  ready,materials,
  async load(kind){
   return assemble(T,await read(T,kind),kind,materials,low);
  }
 };
}

// One spatial LOD per plot keeps whole streets from switching simultaneously.
// A failed optional close tier must not remove a usable far model.
export async function railwayBuilding(T,art,site,origin,track,low){
 const {kind,id,yaw}=site;
 const [x,,z]=origin,road=track.project(x,z);
 const close=!low&&Math.hypot(x-road.x,z-road.z)<93;
 const [far,near]=await Promise.all([
  art.load(kind+'-far'),
  close?art.load(kind+'-near').catch(error=>{console.warn('Meridian detail unavailable',id,error);return null;}):null
 ]);
 const block=new T.LOD();
 block.name='Meridian / Railway Quarter / '+id;
 block.userData.railwayParcel=id;
 block.position.fromArray(origin);
 // The rail edge rises towards the road. Set the loading canopies back to
 // the graded apron, preserving the surveyed land parcel and track alignment.
 block.position.x+=site.shift??0;
 block.rotation.y=yaw;
 if(near)block.addLevel(near,0);
 if(low)for(const part of far.children)part.castShadow=false;
 block.addLevel(far,near?91:0,.15);
 block.addLevel(new T.Group(),site.range??(low?368:488),.19);
 return block;
}

export async function installMeridianWorks(T,parent,track,plans,{wet=false,low=false}={}){
 const mats=finishes(T,wet,low);
 const textures=Promise.allSettled([
  kits(T,wet,low,mats),
  low?null:portEnamelTextures(T).then(pair=>applyFinish(mats.steel,pair,{source:'steel',repeat:2,wet,low}))
 ]);
 const art={async load(kind){return assemble(T,await read(T,kind),kind,mats,low);}};
 const center=new T.Vector3();
 const installed=await Promise.allSettled(plans.map(async plan=>{
  const model=plan.site.tiered?await railwayBuilding(T,art,plan.site,plan.origin,track,low):
   createMeridianWork(T,await read(T,plan.site.kind),plan,mats,low);
  // Reject accidental overlap with the driving corridor even after scale
  // and rotation, including the loading stages outside the old wall line.
  const bounds=new T.Box3().setFromObject(model);
  for(let x=bounds.min.x;x<=bounds.max.x+.01;x+=Math.max(.1,(bounds.max.x-bounds.min.x)/8))
   for(let z=bounds.min.z;z<=bounds.max.z+.01;z+=Math.max(.1,(bounds.max.z-bounds.min.z)/8)){
    const q=track.sample(track.project(x,z).s);center.set(q.x-x,0,q.z-z);
    if(center.length()<track.width+2.8)throw new Error('Meridian works clearance '+plan.site.id);
   }
  parent.add(model);
  const fallback=meridianWorksFallback(plan.site.id);
  // A static depth survey walks the graph independently of camera
  // visibility. Retire provisional instances but keep shared kit buffers.
  for(const prior of [...parent.children])if(prior.name.startsWith(fallback)){
   parent.remove(prior);
   prior.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
  }
  return model;
 }));
 for(const r of installed)if(r.status==='rejected')console.warn('Meridian works model unavailable',r.reason);
 await textures;
 return installed.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);
}
