import {assembly} from './port-industrial/geometry.mjs';
import {bayinRiverFrame} from '../track/routes.mjs';
import {canLoadCoastal,coastalTexture} from './coastal-scans.mjs';

const TAU=Math.PI*2;
const tones=[0x695d48,0x746656,0x665c50,0x8a7860,0x50493a];
const seed=()=>{let state=87619;return()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/2**32);};

// Upper grazing sites retain an open stock enclosure and reused management
// equipment. Buildings sit at a surveyed terrace, clear of both nearby legs.
export function bayinPastureSite(track,datum,surface){
 const main=track.sample(1968),slopeYaw=main.yaw+.78;
 const river=bayinRiverFrame(track);
 const x=main.x-Math.cos(main.yaw)*53+4;
 const z=main.z+Math.sin(main.yaw)*53+13;
 const y=surface(x,z),c=Math.cos(slopeYaw),s=Math.sin(slopeYaw);
 const world=(u,v)=>[x+u*c+v*s,z-u*s+v*c];
 const foot=(u,v)=>surface(...world(u,v))-y;
 const pass=(u,v)=>{
  const [xx,zz]=world(u,v),r=river.at(xx,zz);
  return datum.near(xx,zz).d>track.width+11&&
    (Math.abs(r.u)>715||Math.abs(r.d)>r.width+5);
 };
 if([[-12,-10],[-12,10],[12,-10],[12,10],[0,0]].some(([u,v])=>!pass(u,v)))return null;
 return {x,y,z,yaw:slopeYaw,world,foot,pass};
}

function trail(T,site,weather,low){
 const p=[],tone=[],uv=[],ix=[];
 const color=new T.Color(weather==='rain'?0x695b41:0x9b835b);
 const tracks=[[-1.0,.32],[.98,.30]],steps=low?16:28;
 for(const [lane,width] of tracks){
  const start=p.length/3;
  for(let i=0;i<=steps;i++){
   const t=i/steps,a=t*TAU;
   const v=-7.8-35*t,u=-7.2-7.7*t*Math.sin(.53*a+.15)+9*t*t;
   const mask=(1-.73*t)*Math.min(1,Math.sin(Math.PI*t)*4.7);
   for(let j=-1;j<=1;j++){
    const x=u+lane+j*width*(.79+.36*Math.sin(a*1.77+lane));
    p.push(x,site.foot(x,v)+.046,v);
    uv.push(x*.46,v*.61);
    const shade=.79+.20*Math.cos(t*31.8+lane);
    tone.push(color.r*shade,color.g*shade,color.b*shade,mask*(j===0?.68:.025));
   }
   if(i)for(let offset=0;offset<2;offset++){
    const k=start+(i-1)*3+offset;ix.push(k,k+3,k+1,k+1,k+3,k+4);
   }
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(p,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(tone,4));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(ix);geometry.computeVertexNormals();
 const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
  polygonOffset:true,polygonOffsetFactor:-3,depthWrite:false,forceSinglePass:true,roughness:.92});
 const mesh=new T.Mesh(geometry,mat);mesh.name='Bayanbulak / uneven grazing track ruts';mesh.receiveShadow=true;
 return mesh;
}

function trampledGround(T,site,low,wet,gravel){
 const pos=[],colors=[],uv=[],indices=[],rand=seed();
 const patches=[[1.0,1.8,4.8,3.7],[-6.1,-4.4,2.5,2.8],[4.1,2.0,3.4,2.7]];
 const edges=low?15:23;
 const soil=new T.Color(wet?0x574b36:0x8d7855);
 for(const [cx,cz,rx,rz] of patches){
  const base=pos.length/3;
  for(let i=0;i<=edges;i++){
   const angle=i%edges*TAU/edges,spread=.92+.086*Math.sin(5*angle+cx)+.13*Math.cos(3*angle);
   for(let row=0;row<4;row++){
    const t=row/3,dx=Math.cos(angle)*rx*spread*t,dz=Math.sin(angle)*rz*spread*t;
    const x=cx+dx,z=cz+dz,y=site.foot(x,z),shade=.87+.23*rand();
    pos.push(x,y+.038,z);
    uv.push(x*.73,z*.73);
    colors.push(soil.r*shade,soil.g*shade,soil.b*shade,[.57,.67,.46,0][row]);
    if(i&&row){
     const a=base+i*4+row,c=a-4;
     indices.push(c,a,c-1,c-1,a,a-1);
    }
   }
  }
 }
 const geo=new T.BufferGeometry();
 geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geo.setAttribute('color',new T.Float32BufferAttribute(colors,4));
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geo.setIndex(indices);geo.computeVertexNormals();
 const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,transparent:true,
  depthWrite:false,forceSinglePass:true,polygonOffset:true,polygonOffsetFactor:-2,
  roughness:wet?.81:.95,map:gravel});
 const mesh=new T.Mesh(geo,mat);mesh.name='Bayanbulak / trampled soil by the feeder and gate';
 mesh.receiveShadow=true;
 return mesh;
}

async function finishTimber(T,mat,low){
 if(!canLoadCoastal())return;
 const [wood,surface]=await Promise.all([
  coastalTexture(T,'bayin/shelter-timber.webp',true,true),
  low?null:coastalTexture(T,'bayin/shelter-timber-surface.webp',false,true).catch(()=>null),
 ]);
 mat.customProgramCacheKey=()=>surface?'bayin-photo-timber-relief':'bayin-photo-timber';
 mat.onBeforeCompile=shader=>{
  shader.uniforms.stockWood={value:wood};
  if(surface)shader.uniforms.stockWoodRelief={value:surface};
  shader.vertexShader=shader.vertexShader
    .replace('#include <common>',`#include <common>
     varying vec3 vStockP,vStockN;
     ${surface?'varying vec3 vStockU,vStockW;':''}`)
    .replace('#include <begin_vertex>',`#include <begin_vertex>
     vStockP=position;vStockN=normal;
     ${surface?'vStockU=modelMatrix[0].xyz;vStockW=modelMatrix[2].xyz;':''}`);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
    varying vec3 vStockP,vStockN;uniform sampler2D stockWood;
    ${surface?'uniform sampler2D stockWoodRelief;varying vec3 vStockU,vStockW;':''}`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec3 woodW=pow(abs(normalize(vStockN)),vec3(4.));
    woodW/=max(.001,dot(woodW,vec3(1.)));
    vec3 rootUV=vStockP*2.;
    vec3 timber=woodW.x*texture2D(stockWood,rootUV.zy+vec2(.38,.71)).rgb+
     woodW.y*texture2D(stockWood,rootUV.xz+vec2(.14,.51)).rgb+
     woodW.z*texture2D(stockWood,rootUV.xy+vec2(.65,.37)).rgb;
    float grainLuma=dot(timber,vec3(.213,.715,.072));
    diffuseColor.rgb*=mix(.65,1.41,smoothstep(.032,.23,grainLuma))*
     mix(vec3(1.),clamp(timber/max(.025,grainLuma),.71,1.24),.29);
    diffuseColor.rgb*=mix(.79,1.,smoothstep(.04,.73,vStockP.y));
    ${surface?`
    vec3 rx=texture2D(stockWoodRelief,rootUV.zy+vec2(.38,.71)).rgb;
    vec3 ry=texture2D(stockWoodRelief,rootUV.xz+vec2(.14,.51)).rgb;
    vec3 rz=texture2D(stockWoodRelief,rootUV.xy+vec2(.65,.37)).rgb;
    vec3 grainR=mat3(rx,ry,rz)*woodW;
    `:''}`);
   if(surface)shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
    #include <roughnessmap_fragment>
    roughnessFactor=mix(roughnessFactor,grainR.b,.62);`)
    .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
     vec3 woodRelief=vec3(0.,rx.g-.5,rx.r-.5)*woodW.x+
      vec3(ry.r-.5,0.,ry.g-.5)*woodW.y+vec3(rz.r-.5,rz.g-.5,0.)*woodW.z;
     vec3 slope=vStockU*woodRelief.x+vec3(0.,woodRelief.y,0.)+vStockW*woodRelief.z;
     vec3 grainDelta=mat3(viewMatrix)*slope;
     normal=normalize(normal+.48*(grainDelta-normal*dot(normal,grainDelta)));`);
 };
 mat.needsUpdate=true;
}

export function buildBayinPasture(T,track,datum,surface,{low=false,weather='clear'}={}){
 const site=bayinPastureSite(track,datum,surface);
 if(!site)return null;
 const rand=seed();
 const root=new T.Group(),wet=weather==='rain';
 root.name='Bayanbulak / upper grazing enclosure';
 root.position.set(site.x,site.y,site.z);root.rotation.y=site.yaw;
 const materials={
  stone:new T.MeshStandardMaterial({vertexColors:true,roughness:wet?.79:.95}),
  pine:new T.MeshStandardMaterial({vertexColors:true,roughness:wet?.72:.91}),
  zinc:new T.MeshStandardMaterial({vertexColors:true,roughness:wet?.57:.72,metalness:.31}),
 };
 const k=assembly(T,materials,{segments:low?5:8});
 const {foot}=site;
 const link=(kind,color,a,b,w,h=w)=>k.beam(kind,color,a,b,w,h);
 const brace=(a,b,w)=>link('pine',0x776c59,a,b,w,w);
 const rock=new T.IcosahedronGeometry(.60,1);
 const vertices=rock.attributes.position;
 for(let i=0;i<vertices.count;i++){
  const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i);
  const roundness=1+.11*Math.sin(24*x+7*z-5*y)+.07*Math.cos(27*z+18*y);
  vertices.setXYZ(i,x*roundness,Math.max(-.45,Math.min(.42,y*roundness)),z*roundness);
 }
 rock.computeVertexNormals();
 const fence=[[-8.3,-4.8],[-9.5,.55],[-8.1,5.2],[-4.0,7.5],[.3,8.1],[5.7,6.3],
  [8.6,2.3],[9.0,-2.1],[6.7,-5.3],[1.2,-6.2],[-4.5,-5.45]];
 const color=()=>tones[(rand()*tones.length)|0];
 for(const [i,[u,v]] of fence.entries()){
  const y=foot(u,v),top=y+1.11+.23*rand();
  const slant=.14*(rand()-.5);
  k.round('pine',color(),[u,y-.14,v],[u+slant,top,v-.09],.082+.038*rand());
  if(i===0)continue;
  const [a,b]=fence[i-1],base=foot(a,b);
  for(const [height,n] of [[.46,.8],[.91,1.0]]){
   const variation=.22*(rand()-.5);
   link('pine',color(),[a,base+height,b-.14],[u,y+height+variation,v-.14],.089*n,.112*n);
  }
  if(i===3||i===5||i===8){
   const length=Math.hypot(u-a,v-b),rocks=Math.floor(length/(low?.73:.51));
   for(let j=0;j<rocks;j++){
    const f=(j+.41)/rocks,x=a+(u-a)*f,z=b+(v-b)*f,size=.51+.38*rand();
    k.add(rock,'stone',color(),[x,foot(x,z)+.09,z-.05],[size,.45+.25*rand(),.43+.16*rand()],[0,rand()*TAU,0]);
    if(rand()<.41)k.add(rock,'stone',color(),[x+.13,foot(x,z)+.27,z],[size*.61,.39,.40],[0,rand()*TAU,.14]);
   }
  }
 }
 const gate=fence[0],open=[-8.12,-7.19],gateY=foot(...gate),openY=foot(...open);
 for(const height of [.32,.65,.97]){
  link('pine',0x7c6d57,[gate[0],gateY+height,gate[1]],[open[0],openY+height,open[1]],.079,.104);
 }
 brace([gate[0],gateY+.35,gate[1]],[open[0],openY+1.03,open[1]],.073);
 link('pine',0x655947,[open[0],openY+.24,open[1]],[open[0],openY+1.08,open[1]],.09,.12);
 const shed=[5.40,4.20],base=foot(...shed),postTint=0x655846,wallTint=0x8b7b61;
 const left=shed[0]-2.21,right=shed[0]+2.21,back=shed[1]+1.77,front=shed[1]-1.68;
 const roofHeight=z=>base+2.01+(back-z)*.19;
 for(const x of [left,right])for(const z of [front,back]){
  k.beam('pine',postTint,[x,foot(x,z)-.13,z],[x,roofHeight(z),z],.153,.164);
 }
 for(let x=left+.12;x<right-.09;x+=.26){
  const y=foot(x,back),top=roofHeight(back)-.04;
  k.slab('pine',rand()>.26?wallTint:color(),[x,(y+top)*.5,back],
   [.23+.033*rand(),Math.max(.45,top-y),.084],[0,.016*(rand()-.5),.024*(rand()-.5)]);
 }
 for(let z=front+.47;z<back-.08;z+=.20){
  const y=foot(right,z),top=roofHeight(z)-.03;
  k.slab('pine',color(),[right,(y+top)*.5,z],[.092,Math.max(.3,top-y),.187]);
 }
 for(const z of [front,back])link('pine',postTint,[left-.13,roofHeight(z)-.14,z],[right+.13,roofHeight(z)-.14,z],.11,.16);
 const lead=front-.31,tail=back+.23,span=Math.hypot(tail-lead,roofHeight(lead)-roofHeight(tail));
 const center=(lead+tail)*.5,roll=Math.atan(.19);
 for(let x=left-.24;x<right+.44;x+=.45){
  const patch=rand()<.24?0x80786a:0x6b6d64;
  k.slab('zinc',patch,[x,roofHeight(center),center],[.457,.034,span],[roll,0,0]);
  link('zinc',patch,[x-.18,roofHeight(lead)+.038,lead],[x-.18,roofHeight(tail)+.038,tail],.034,.052);
 }
 const troughY=foot(1.5,1.1);
 k.slab('pine',0x605b49,[1.5,troughY+.27,1.1],[2.22,.12,.54]);
 for(const x of [.64,2.34])k.slab('pine',0x615240,[x,foot(x,1.1)+.17,1.1],[.135,.27,.61]);
 for(const side of [-1,1])k.slab('pine',0x82755a,[1.5,troughY+.41,1.1+side*.27],[2.32,.22,.081],[side*.22,0,0]);
 rock.dispose();
 const paddock=k.finish(root.name);
 for(const mesh of paddock.children)mesh.castShadow=!low;
 root.add(paddock);
 const scanned=track.root?.getObjectByName('Sealed road shoulder / camber to limestone gravel')?.material.map;
 const gravel=scanned?.name==='shoulder-gravel.webp'?scanned:null;
 root.add(trampledGround(T,site,low,wet,gravel));
 root.userData.ready=finishTimber(T,materials.pine,low).catch(error=>{
  console.warn('Optional pasture timber texture unavailable',error);
 });
 // The service track remains behind the racing verge throughout its length.
 const path=trail(T,site,weather,low);
 const p=path.geometry.attributes.position;
 let safe=true;
 for(let i=0;i<p.count;i++){
  if(!site.pass(p.getX(i),p.getZ(i))){safe=false;break;}
 }
 if(safe){
  path.material.map=gravel;
  root.add(path);
 }else{
  path.geometry.dispose();
  path.material.dispose();
 }
 return root;
}
