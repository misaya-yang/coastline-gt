// Expose a single joint system up the fall line, from the foot of the cut
// to its first stable bench. A horizontal DEM sample covers several metres
// of a near-vertical scarp, so place rock in slope metres instead.
import {decodeCoastalGeometry} from '../coastal-scans.mjs';
import {harunaDrainageOffset} from '../haruna-drainage.mjs';
import {clearHarunaPlanting} from '../haruna-flora/reserves.mjs';

const runs=[
 [213,506,-1],[565,632,1],[686,801,1],[903,1156,-1],
 [1228,1524,1],[1557,1813,-1],[2477,2580,1],[2730,2834,-1],
 [2914,3139,1],[3440,3690,-1],[3812,4078,1],
 // Lower flows at the tea-house road, forest park and east return.
 // Their shallower, more fractured crown lies below the long cliffs.
 [93,210,-1,true],[19,52,1,true],[520,634,-1,true],[670,742,-1,true],
 [925,1069,1,true],[1530,1632,1,true],[1645,1791,1,true],
 [2160,2226,-1,true],[2290,2399,-1,true],[2473,2538,-1,true],
 [2599,2721,1,true],[3055,3188,-1,true],[3142,3206,1,true],
 [3470,3625,1,true],[3707,3784,1,true],[3909,4048,-1,true],
];
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const smooth=x=>{const t=clamp(x,0,1);return t*t*(3-2*t);};

// Keep the original loose toes and gallery rocks below the mature forest.
// Only replace scattered faces where a tall, continuous road cut exists.
export function harunaCutSections(T,track,ground,datum){
 const sections=[];
 let seed=1094224;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(const [first,last,side,lower] of runs){
  const strike=rand()*6.28;
  for(let s=first;s<last;s+=(lower?10.8:7.8)+rand()*4.35){
   const road=track.sample(s),cx=side*Math.cos(road.yaw),cz=-side*Math.sin(road.yaw);
   const floor=d=>ground(road.x+cx*d,road.z+cz*d);
   const count=21,profile=[];
   let arc=0;
   for(let i=0;i<count;i++){
    const run=15.4+1.16*i;
    const rise=floor(run)-road.y;
    const last=profile.at(-1);
    const grade=(floor(run+1.2)-floor(run-1.2))/2.4;
    if(last)arc+=Math.hypot(1.16,rise-last.rise);
    profile.push({run,rise,grade,arc});
   }
   const base=profile.findIndex(q=>q.grade>(lower?.58:.80)&&q.rise>-.9);
   if(base<0)continue;
   const stop=profile.findIndex((q,i)=>i>base&&q.grade<(lower?.36:.51));
   const top=profile[stop<0?count-1:stop];
   const rise=top.rise-profile[base].rise;
   if(rise<(lower?5.1:7)||!profile.some(q=>q.grade>(lower?.82:1.29)&&q.arc<top.arc))continue;
   const span=top.arc-profile[base].arc;
   const n=Math.max(1,Math.round(span/(lower?14.6:10.3)));
   const tilt=.39*Math.sin(.069*s+strike)+.22*Math.cos(.107*s);
   for(let j=0;j<n;j++){
    const goal=profile[base].arc+(j+.38+.26*rand())*span/n;
    const i=profile.findIndex(q=>q.arc>=goal);
    const hi=profile[i],lo=profile[i-1];
    const run=lo.run+1.16*(goal-lo.arc)/(hi.arc-lo.arc);
    const center=s+Math.sin(j*3.41+s*.27)*1.9;
    const p=track.sample(center);
    const x=p.x+side*Math.cos(p.yaw)*run,z=p.z-side*Math.sin(p.yaw)*run;
    if(!clearHarunaPlanting(center,side*run,11)||datum.near(x,z).d<track.width+11)continue;
    const dx=ground(x+1.7,z)-ground(x-1.7,z),dz=ground(x,z+1.7)-ground(x,z-1.7);
    const grade=Math.hypot(dx,dz)/3.4;
    if(grade<.64)continue;
    const normal=new T.Vector3(-dx,3.4,-dz).normalize();
    const turn=tilt+(rand()-.5)*1.14+(rand()<.47?Math.PI:0.);
    const along=new T.Vector3(normal.z,0,-normal.x).normalize().applyAxisAngle(normal,turn);
    const up=new T.Vector3().crossVectors(normal,along);
    const width=15.7+6.8*rand(),height=clamp(span/n*1.86,12.2,23.2)*(.85+.23*rand());
    const phase=rand()*6.283,depth=(4.8+2.6*rand())*(lower?.83:1);
    // Project only the few rocks near concrete onto the actual folded
    // route. Elsewhere the road bench itself bounds the scan.
    const nearWorks=harunaDrainageOffset(center,side*run)<18;
    const y=ground(x,z);
    sections.push({s:center,d:side*run,x,z,y,width,height,along,normal,up,phase,depth,nearWorks,lower});
   }
  }
 }
 return sections;
}

export async function loadReducedCut(T){
 const response=await fetch(new URL('./cut-bed-low.geo.gz',import.meta.url),{signal:AbortSignal.timeout(12000)});
 if(!response.ok)throw Error('Haruna cut profile HTTP '+response.status);
 let raw=await response.arrayBuffer();
 const magic=new Uint8Array(raw,0,2);
 if(magic[0]===31&&magic[1]===139){
  raw=await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 }
 return decodeCoastalGeometry(T,raw);
}

export function shapeHarunaCut(T,track,source,ground,site){
 const {x,z,y,width,height,normal,along,up,phase,depth,nearWorks}=site;
 const p=source.attributes.position;
 const position=new Float32Array(3*p.count),seam=new Float32Array(p.count);
 const a=new T.Vector3();
 const slant=.21*Math.sin(phase);
 for(let i=0;i<p.count;i++){
  const u=p.getX(i),v=p.getY(i)-.507;
  const axis=u+slant*v;
  const fold=.053*Math.sin(v*8.1+phase)+.032*Math.cos(13*u+1.72*phase);
  const edge=Math.max(Math.abs(u+.8*fold),Math.abs(.965*v+.036*Math.cos(u*11-phase)))+
    (.24+.12*Math.sin(phase))*(u*u+v*v);
  // Lower benches break into three connected slabs, with a notch catching
  // the colluvium. Both detail levels retain the same irregular outline.
  const split=Math.abs(axis-.12*Math.sin(phase)-.057*Math.cos(phase+6.2*v));
  const notch=site.lower?.21*smooth((v+.30)/.64)*(1-smooth(split/.16)):0;
  const mask=smooth((.497-edge-notch)/.119)*smooth((.492-Math.max(Math.abs(u),Math.abs(v)))/.07);
  const face=p.getZ(i);
  // Remove the diagonal backing plane of the original scan. The knots and
  // crevices remain at physical scale as the enclosing flow changes dip.
  const exposure=depth*(face+.17*u+.094*v+.53*u*u-.066);
  const joint=.68*Math.exp(-((split/.041)**2));
  const shoulder=.24*Math.tanh(17*(v-.31*axis+.12*Math.cos(phase)+fold));
  const relief=clamp(exposure+.52+shoulder-joint,-.43,2.04);
  a.set(x,y,z).addScaledVector(along,(axis+fold*.41)*width).addScaledVector(up,(v+.47*fold)*height);
  const bank=ground(a.x,a.z);
  const shelf=clamp(a.y-bank,-1.08,1.08)*.42;
  let exposed=mask;
  const span=Math.abs(site.d)-track.width-7.9;
  if(mask>0&&(nearWorks||(a.x-x)**2+(a.z-z)**2>span*span)){
   const q=track.project(a.x,a.z);
   const drain=nearWorks?harunaDrainageOffset(q.s,q.lateral):Infinity;
   // Fade the lateral displacement too. Otherwise a displaced row can
   // fold back over a stationary rim and expose its dark underside.
   exposed*=smooth(Math.min(Math.abs(q.lateral)-track.width-5.9,drain-.04)/2.55);
  }
  a.addScaledVector(normal,exposed*relief);
  const substrate=ground(a.x,a.z);
  const lift=clamp(bank-substrate+exposed*(shelf+normal.y*relief),-.66,4.24)-.29*(1-exposed);
  a.y=substrate+lift;
  a.toArray(position,3*i);
  seam[i]=lift;
 }
 const mesh=new T.BufferGeometry();
 mesh.setAttribute('position',new T.BufferAttribute(position,3));
 mesh.setAttribute('seam',new T.BufferAttribute(seam,1));
 mesh.setAttribute('uv',source.attributes.uv);
 mesh.setIndex(source.index);
 mesh.computeVertexNormals();
 const indices=source.index.array,visible=[];
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2];
  if(Math.max(seam[a],seam[b],seam[c])>-.10)visible.push(a,b,c);
 }
 mesh.setIndex(visible);
 mesh.computeBoundingSphere();
 return mesh;
}

// Combine each short bank into one draw. Compact away vertices under the
// terrain after deriving the normals at their visible neighbours. Do not
// merge across bends or promote a reduced mesh in the moving camera loop.
export function cutSectors(T,track,source,ground,sections){
 const sectors=new Map();
 for(const site of sections){
  const key=Math.floor(site.s/26);
  if(!sectors.has(key))sectors.set(key,[]);
  sectors.get(key).push(site);
 }
 const tiles=[];
 const remap=new Int32Array(source.attributes.position.count);
 for(const [key,sites] of sectors){
  const position=[],normal=[],seam=[],uv=[],index=[];
  for(const site of sites){
   const geo=shapeHarunaCut(T,track,source,ground,site);
   const fields=geo.attributes;
   remap.fill(-1);
   for(const i of geo.index.array){
    if(remap[i]===-1){
     remap[i]=seam.length;
     position.push(fields.position.getX(i),fields.position.getY(i),fields.position.getZ(i));
     normal.push(fields.normal.getX(i),fields.normal.getY(i),fields.normal.getZ(i));
     uv.push(fields.uv.getX(i),fields.uv.getY(i));
     seam.push(fields.seam.getX(i));
    }
    index.push(remap[i]);
   }
   geo.dispose();
  }
  if(!index.length)continue;
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(position,3));
  mesh.setAttribute('seam',new T.Float32BufferAttribute(seam,1));
  mesh.setAttribute('normal',new T.Float32BufferAttribute(normal,3));
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  mesh.setIndex(index);
  mesh.computeBoundingSphere();
  tiles.push({s:key*26,geometry:mesh});
 }
 return tiles;
}
