import {assembly} from './geometry.mjs';
import {canLoadCoastal} from '../coastal-scans.mjs';
import {portSheetTextures} from '../region-light.mjs';

export const ISO40=Object.freeze({width:2.438,length:12.192,height:2.591});
const {width,length,height}=ISO40;
const W=width/2,L=length/2;
const paint=[
 {side:0x65787c,edge:0x5b6c70,roof:0x748381,primer:0x876c55},
 {side:0x996052,edge:0x825346,roof:0xa17260,primer:0x6e6958},
 {side:0xb9b4a4,edge:0xaaa796,roof:0xbfbba9,primer:0x927a63},
 {side:0x698477,edge:0x567168,roof:0x819487,primer:0x95745c}
];
const satin=0x84877a,black=0x4c4f46,seal=0x3f4740;
const assets=new WeakMap();

function metalwork(T,i){
 const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.77,metalness:.16,name:'Meridian steel container / fleet '+(i+1),
  envMapIntensity:.58});
 let wear;
 if(canLoadCoastal())portSheetTextures(T).then(maps=>{wear=maps;m.needsUpdate=true;}).catch(()=>{});
 m.customProgramCacheKey=()=>`meridian-corrugated-iso-${i}-${!!wear}`;
 m.onBeforeCompile=s=>{
  if(wear){s.uniforms.boxPigment={value:wear[0]};s.uniforms.boxSurface={value:wear[1]};}
  s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nvarying vec3 vBoxP,vBoxN;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvBoxP=position;vBoxN=normal;');
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
varying vec3 vBoxP,vBoxN;
${wear?'uniform sampler2D boxPigment,boxSurface;':''}
float boxHash(vec2 p) {
 vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);
}
float boxNoise(vec2 p) {
 vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(boxHash(i),boxHash(i+vec2(1,0)),f.x),mix(boxHash(i+vec2(0,1)),boxHash(i+vec2(1)),f.x),f.y);
}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
vec3 boxP=vBoxP,nBox=abs(normalize(vBoxN));
vec2 uvBox=nBox.y>.66?boxP.xz:vec2(nBox.x>nBox.z?boxP.z:boxP.x,boxP.y);
float boxWash=boxNoise(uvBox*vec2(1.82,.56)+${(i*2.13+14.09).toFixed(3)});
float boxEave=smoothstep(.34,.83,boxNoise(uvBox*vec2(6.36,.75)))*(1.-smoothstep(.42,1.3,boxP.y));
float oxideStain=smoothstep(.58,.87,boxWash+boxEave*.29);
float oxideFoot=(1.-smoothstep(.08,.53,boxP.y))*(.34+.44*boxEave);
float ding=1.-smoothstep(.10,.32,abs(uvBox.y-1.12));
float faded=(.55*boxWash+.19*ding)*(1.-.72*oxideFoot);
diffuseColor.rgb*=.88+.23*faded-.23*oxideFoot;
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.208,.124,.077),.39*oxideStain+.40*oxideFoot);
${wear?`vec3 painted=texture2D(boxPigment,uvBox*vec2(.67,.56)).rgb;
float scanY=dot(painted,vec3(.213,.715,.072));
diffuseColor.rgb*=mix(.83,1.18,smoothstep(.033,.33,scanY));`:''}
`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
${wear?'roughnessFactor=mix(roughnessFactor,.52+.45*texture2D(boxSurface,uvBox*vec2(.67,.56)).b,.43);':''}
roughnessFactor=min(.96,roughnessFactor+.118*oxideStain);`)
   .replace('#include <aomap_fragment>',`#include <aomap_fragment>
// The open quay illuminates the shaded sides of a parked stack.
reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.084,.092,.094)*(.52+.48*nBox.x);
`);
 };
 return m;
}

function cornerCasting(k,p,x,z,y,side,end,close){
 const outerX=x+side*.073,outerZ=z+end*.093;
 const a=.149,b=.171;
 if(!close){k.slab('structure',p,[x,y,z],[a,.158,b]);return;}
 for(const q of [-1,1]){
  k.slab('structure',p,[x,y+q*.052,z],[a,.052,b]);
  k.slab('structure',p,[x+q*.047,y,z],[.054,.078,b]);
 }
 k.slab('structure',seal,[x+side*.012,y,z+end*.058],[.092,.067,.035]);
 k.slab('structure',black,[x+side*.042,y,outerZ],[.063,.050,.013]);
 k.slab('structure',black,[outerX,y,z],[.009,.055,.086]);
}

function makeBox(T,i,close,material,reefer=false){
 const p=paint[i], root=assembly(T,{structure:material},{segments:close?9:6});
 const box=(c,x,y,z,w,h,d)=>root.slab('structure',c,[x,y,z],[w,h,d]);
 const face=(c,a)=>root.face('structure',c,a,.5);
 const round=(c,a,b,r)=>root.round('structure',c,a,b,r);
 const seam=5.892,edgeX=W-.018;
 for(const sign of [-1,1]){
  for(const y of [.163,height-.137])box(p.edge,sign*(W-.041),y,0,.08,.13,length-.142);
  // Side panels retain measured corrugation pitch at both distances.
  const n=39,lengthRib=2*seam/n;
  const span=close?[-.50,-.33,-.11,.20,.43,.50]:[-.50,-.20,.25,.50];
  const heightRib=close?[0,.018,.038,.038,.018,0]:[0,.031,.031,0];
  for(let j=0;j<n;j++){
   const mid=-seam+(j+.5)*lengthRib;
   const yTop=height-.196,yBottom=.214;
   const tone=j===6+i*2||j===31-i? [0x697772,0x995f4f,0x9a8d75,0x6f8277][i]:p.side;
   for(let k=1;k<span.length;k++){
    const xa=sign*(edgeX-.040+heightRib[k-1]),xb=sign*(edgeX-.040+heightRib[k]);
    const za=mid+span[k-1]*lengthRib,zb=mid+span[k]*lengthRib;
    const points=[[xa,yBottom,za],[xa,yTop,za],[xb,yTop,zb],[xb,yBottom,zb]];
    face(tone,sign>0?points:points.reverse());
   }
  }
  for(const end of [-1,1]){
   const z=end*(L-.097),x=sign*(W-.076);
   box(p.edge,x,height*.5,z,.156,height-.122,.187);
   const support=close?.078:.079;
   for(const y of [support,height-support])cornerCasting(root,p.primer,x,z,y,sign,end,close);
  }
 }
 box(p.roof,0,height-.085,0,width-.148,.086,length-.152);
 if(close)for(let j=0;j<22;j++){
  const z=-5.64+j*.535;
  box(j%5===0?p.edge:p.roof,0,height-.031,z,width-.175,.034,.061);
 }
 box(p.edge,0,.096,0,width-.118,.098,length-.118);
 for(const end of [-1,1])for(const y of [.147,height-.142])box(p.edge,0,y,end*(L-.055),width-.059,.105,.103);

 // One end has welded corrugation and a separate vent. The other has two
 // independent inset doors with lock rods, moving handles and hinge pins.
 const back=L-.058,door=-L+.074;
 for(let j=0;j<10;j++){
  const x=(j-4.5)*.208,color=j%4===0?p.edge:p.side;
  face(color,[[x-.104,.225,back-.034],[x+.104,.225,back-.034],
   [x+.104,height-.211,back-.034],[x-.104,height-.211,back-.034]]);
  if(close)box(p.side,x,height*.52,back-.023,.074,height-.443,.070);
 }
 box(seal,-.71,height-.418,back+.018,.261,.151,.035);
 if(close)for(let j=0;j<4;j++)box(satin,-.71,height-.474+.039*j,back+.041,.232,.014,.025);
 if(reefer){
  const z=back+.02;
  box(0xc6c0a8,0,1.33,z-.036,2.066,2.21,.101);
  box(0x575e56,0,1.71,z,1.739,1.142,.052);
  for(const x of [-.418,.417]){
   round(0x464d46,[x,1.718,z-.031],[x,1.718,z+.045],.341);
   round(0x76807a,[x,1.718,z+.046],[x,1.718,z+.058],.133);
   if(close)for(let j=0;j<6;j++)box(satin,x,1.408+.125*j,z+.047,.617,.024,.015);
  }
  box(0x6f7367,0,.709,z+.015,1.82,.447,.054);
  box(0x424a44,.687,.725,z+.046,.41,.26,.022);
 }

 for(const side of [-1,1]){
  const x=side*.54;
  box(seal,x,1.28,door+.024,1.08,2.17,.109);
  box(p.side,x,1.28,door-.013,1.021,2.08,.065);
  for(const y of [.276,1.452,2.292])box(p.edge,x,y,door-.043,.997,.082,.033);
  for(const z of [-.21,.187])box(p.edge,x+z,1.267,door-.041,.078,2.015,.031);
  for(const xx of [x-.263,x+.253]){
   if(close){
    round(satin,[xx,.229,door-.043],[xx,2.388,door-.043],.0135);
    for(const y of [.404,.83,1.567,2.072])box(p.edge,xx,y,door-.048,.07,.050,.032);
    box(satin,xx+.075,.809,door-.060,.169,.029,.021);
   }else box(satin,xx,1.299,door-.055,.016,2.034,.016);
   for(const y of [.225,2.383])box(black,xx,y,door-.046,.072,.074,.034);
  }
  for(const y of [.49,1.26,2.10]){
   box(p.edge,x+side*.487,y,door-.028,.156,.101,.043);
   if(close)round(satin,[x+side*.517,y-.062,door-.044],[x+side*.517,y+.072,door-.044],.035);
  }
 }
 box(seal,0,1.291,door-.023,.037,2.13,.050);

 // A small contrasting metal inspection plate and a weathered white serial.
 const glyphs=[
  0b111101101101111,0b010110010010111,0b111001111100111,0b111001111001111,
  0b101101111001001,0b111100111001111,0b111100111101111,0b111001010010010,
  0b111101111101111,0b111101111001111
 ];
 const serial=[5+i,3,i,7,4+i,2,6];
 for(const side of [-1,1]){
  const x=side*(W-.001),xb=x-side*.013;
  const total=close?serial.length:4;
  for(let j=0;j<total;j++){
   const z=-seam+.29+j*.136,y=2.14,glyph=glyphs[serial[j]];
   for(let n=0;n<15;n++)if(glyph&(1<<(14-n))){
    const yy=y-Math.floor(n/3)*.041,zz=z+(n%3)*.031;
    const points=[[x,yy,zz],[x,yy+.032,zz],[x,yy+.032,zz+.022],[x,yy,zz+.022]];
    face(n%7===0?0xb6aa8d:0xc8c4ae,side<0?points.reverse():points);
   }
  }
  box(0x9d7c55,xb,.520,-5.647,.034,.198,.31);
  box(0x9d9a8b,xb,.409,-5.26,.042,.142,.303);
 }
 const model=root.finish('Meridian / corrugated 40-foot ISO unit');
 const parts=model.children.map(({geometry:g,material:mat})=>({g,mat,part:'body',tri:g.attributes.position.count/3}));
 const aabb=new T.Box3().setFromObject(model);
 return {parts,pivots:{},images:0,source:'Coastline GT / metrical dry ISO unit',bounds:[aabb.min.toArray(),aabb.max.toArray()],
  tri:parts.reduce((n,p)=>n+p.tri,0)};
}

export function quayContainerVariants(T,close=false,refrigerated=false){
 let cache=assets.get(T);
 if(!cache){
  cache={materials:paint.map((_,i)=>metalwork(T,i)),levels:[]};
  assets.set(T,cache);
 }
 const key=Number(close)+2*Number(refrigerated);
 if(refrigerated){
  if(!cache.levels[key]){
   const chilled=makeBox(T,2,close,cache.materials[2],true);
   cache.levels[key]=paint.map(()=>chilled);
  }
  return cache.levels[key];
 }
 return cache.levels[key]??=(cache.materials.map((material,i)=>makeBox(T,i,close,material)));
}
