import {bayinRiverFrame} from '../track/routes.mjs';
import {canLoadCoastal,decodeCoastalGeometry} from './coastal-scans.mjs';
import {bayinPools,bayinPoolSpan} from './bayin-alluvium.mjs';

const hooves=[[-.161,.378],[.155,.423],[-.168,-.448],[.172,-.462]];
const pastures=[
 // Two denser groups graze near the lower bank. Smaller groups occupy the
 // outer turn and the meadow past the ford.
 [2458,17,7,4,8],[2485,25,10,7,13],[2521,19,10,6,9],
 [2561,-42,14,9,8],[2615,41,15,10,9],
];
const coats=[0xe1d3b6,0xf3ebd7,0xdecdb2,0xe6e0d1,0xc6b79d,0xeee5ce,0xe5d8c2];
const tau=2*Math.PI;

export function planBayinFlock(T,track,datum,ground,{low=false,stockyard}={}){
 if(track.layout!=='grand')return [];
 const river=bayinRiverFrame(track);
 const rows=[],transform=new T.Object3D(),up=new T.Vector3(0,1,0),normal=new T.Vector3(),yawQ=new T.Quaternion();
 const point=new T.Vector3();
 let seed=0x312944a;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 for(const [station,setback,length,width,density] of pastures){
  let accepted=0;
  for(let attempt=0;attempt<density*9&&accepted<density;attempt++){
   const a=attempt*2.39996323,spread=Math.sqrt(random());
   const s=station+Math.cos(a)*length*spread;
   const offset=setback+Math.sin(a)*width*spread;
   const p=track.sample(s),x=p.x+Math.cos(p.yaw)*offset,z=p.z-Math.sin(p.yaw)*offset;
   const base=ground(x,z),bank=river.at(x,z);
   const clearance=datum.near(x,z).d;
   const pool=bayinPools.some(pool=>bayinPoolSpan(pool,x,z)<1.14&&base<pool.y+.43);
   if(clearance<track.width+7.7||Math.abs(bank.u)<713&&Math.abs(bank.d)<bank.width+4.6||
      pool||stockyard&&Math.hypot(x-stockyard.x,z-stockyard.z)<19||
      rows.some(row=>Math.hypot(x-row.x,z-row.z)<1.15))continue;
   const dx=(ground(x+.7,z)-ground(x-.7,z))/1.4;
   const dz=(ground(x,z+.7)-ground(x,z-.7))/1.4;
   if(Math.hypot(dx,dz)>.34)continue;
   const young=random()<.16;
   const size=young?.63+.13*random():.88+.24*random();
   const yaw=tau*random(),pose=random()>.68||accepted===0?'watch':'graze';
   transform.position.set(x,base,z);
   transform.scale.set(size*(.90+.16*random()),size,size*(.90+.14*random()));
   normal.set(-dx,1,-dz).normalize();
   transform.quaternion.setFromUnitVectors(up,normal).multiply(yawQ.setFromAxisAngle(up,yaw));
   transform.updateMatrix();
   // Sample the actual four hoof roots and correct the fit using their own
   // positions. If a local diagonal still rolls over a crest, choose another
   // plantable spot inside the same group.
   const contact=hooves.map(([u,v])=>{
    point.set(u,.002,v).applyMatrix4(transform.matrix);
    return ground(point.x,point.z)-point.y;
   });
   if(Math.max(...contact)-Math.min(...contact)>.052)continue;
   transform.position.y+=Math.max(...contact)-.043;
   transform.updateMatrix();
   const tint=coats[Math.floor(random()*coats.length)];
   const marked=accepted%3!==2||pose==='watch'&&accepted%4===2;
   rows.push({x,z,y:transform.position.y,station,s,offset,pose,tint,size,marked,matrix:transform.matrix.clone()});
   accepted++;
  }
 }
 return low?rows.filter(row=>row.marked):rows;
}

async function modelGeometry(T,pose,low){
 const file=`./bayin/sheep-${pose}${low?'-lo':''}.geo.gz`;
 const response=await fetch(new URL(file,import.meta.url),{signal:AbortSignal.timeout(5000)});
 if(!response.ok)throw new Error('Bayin sheep mesh HTTP '+response.status);
 const stream=response.body.pipeThrough(new DecompressionStream('gzip'));
 const geometry=decodeCoastalGeometry(T,await new Response(stream).arrayBuffer());
 const {uv}=geometry.attributes,colors=[];
 const wool=new T.Color(0xf5eee2),face=new T.Color(0x383334),made=new T.Color();
 for(let i=0;i<uv.count;i++){
  const fleece=uv.getX(i),shade=uv.getY(i);
  made.copy(face).lerp(wool,fleece**2).multiplyScalar(.63+.54*shade);
  colors.push(made.r,made.g,made.b);
 }
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 return geometry;
}

function seatShadows(T,rows,ground,low){
 const positions=[],index=[],alpha=[];
 const vertices=low?8:12;
 const point=new T.Vector3();
 for(const row of rows){
  const root=positions.length/3;
  for(let ring=0;ring<3;ring++)for(let i=0;i<vertices;i++){
   const angle=tau*i/vertices;
   const reach=[.07,.61,1][ring];
   point.set(.35*Math.cos(angle)*reach,0,.61*Math.sin(angle)*reach).applyMatrix4(row.matrix);
   positions.push(point.x,ground(point.x,point.z)+.018,point.z);
   alpha.push(.036,.032,.021,[.42,.30,0][ring]);
   if(ring){
    const a=root+(ring-1)*vertices+i,b=root+(ring-1)*vertices+(i+1)%vertices;
    index.push(a,a+vertices,b,b,a+vertices,b+vertices);
   }
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('color',new T.Float32BufferAttribute(alpha,4));
 geometry.setIndex(index);
 const material=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,
  polygonOffset:true,polygonOffsetFactor:-1,side:T.DoubleSide,forceSinglePass:true});
 const mesh=new T.Mesh(geometry,material);
 mesh.name='Bayin flock / shadows grounded at the four hooves';
 return mesh;
}

export function installBayinFlock(T,parent,{track,datum,ground,low,stockyard}){
 if(track.layout!=='grand'||!canLoadCoastal())return null;
 const rows=planBayinFlock(T,track,datum,ground,{low,stockyard});
 const groups=[],geometries=[];
 const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.92,envMapIntensity:.37,alphaHash:true});
 const near=low?83:122,far=low?133:178;
 material.customProgramCacheKey=()=>`bayin-sheep-${near}-${far}`;
 material.onBeforeCompile=shader=>{
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying float vSheepRange;')
   .replace('#include <begin_vertex>',`#include <begin_vertex>
    vSheepRange=length(instanceMatrix[3].xz-cameraPosition.xz);`);
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>','#include <common>\nvarying float vSheepRange;')
   .replace('#include <color_fragment>',`#include <color_fragment>
    diffuseColor.a*=1.-smoothstep(${near}.,${far}.,vSheepRange);`);
 };
 let disposed=false;
 const ready=Promise.all(['graze','watch'].map(pose=>modelGeometry(T,pose,low))).then(draw=>{
  if(disposed){for(const geometry of draw)geometry.dispose();return;}
  geometries.push(...draw);
  for(const shore of [0,1]){
   const shared=rows.filter(row=>Number(row.station>2540)===shore);
   if(!shared.length)continue;
   const sheep=new T.Group();
   sheep.name='Bayin / black-headed sheep on the east meadow';
   sheep.visible=false;
   const shade=seatShadows(T,shared,ground,low);
   sheep.add(shade);
   const center=new T.Vector2(shared.reduce((a,b)=>a+b.x,0)/shared.length,
    shared.reduce((a,b)=>a+b.z,0)/shared.length);
   const radius=Math.max(...shared.map(row=>Math.hypot(row.x-center.x,row.z-center.y)));
   for(const [i,pose] of ['graze','watch'].entries()){
    const members=shared.filter(row=>row.pose===pose);
    if(!members.length)continue;
    const mesh=new T.InstancedMesh(draw[i],material,members.length),color=new T.Color();
    mesh.name=`Bayin flock / ${pose==='graze'?'grazing':'heads raised'}`;
    mesh.castShadow=!low;
    mesh.receiveShadow=true;
    for(const [j,row] of members.entries()){
     mesh.setMatrixAt(j,row.matrix);
     mesh.setColorAt(j,color.setHex(row.tint));
    }
    mesh.computeBoundingSphere();
    sheep.add(mesh);
   }
   parent.add(sheep);
   groups.push({sheep,center,radius,shade});
  }
 });
 return {
  ready,rows,
  update(camera){
   for(const {sheep,center,radius,shade} of groups){
    const d=Math.hypot(camera.position.x-center.x,camera.position.z-center.y)-radius;
    sheep.visible=d<far;
    shade.visible=d<near;
   }
  },
  dispose(){
   disposed=true;
   for(const {sheep,shade} of groups){
    sheep.removeFromParent();
    for(const mesh of sheep.children)if(mesh.isInstancedMesh)mesh.dispose();
    shade.geometry.dispose();
    shade.material.dispose();
   }
   for(const geometry of geometries)geometry.dispose();
   material.dispose();
  },
 };
}
