import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from '../coastal-scans.mjs';
import {alderCreek,alderWater} from '../alder-ridge.mjs';
import {alderTimberClearings} from '../alder-timber.mjs';
import {forestStemAllowed} from '../forest-habitat.mjs';

// Planting beds follow the cuts of the service road. Timber yards, meadow
// interiors and the river crossings retain uninterrupted sight lines.
const classicBeds=[
 [224,1,'shade'],[358,1,'draw'],[496,-1,'shade'],[641,1,'draw'],[807,-1,'shade'],
 [1043,1,'sun'],[1195,1,'draw'],[1396,-1,'shade'],[1636,1,'draw'],[1802,1,'shade'],[1953,-1,'sun']
];
const grandBeds=[
 [592,-1,'shade'],[722,1,'draw'],[1046,-1,'shade'],[1424,1,'draw'],[1512,-1,'shade'],
 [1629,1,'draw'],[1934,-1,'shade'],[2155,-1,'draw'],[2405,-1,'draw',4.2,19],
 [2540,-1,'shade'],[2802,1,'sun'],[3014,1,'shade'],[3279,1,'sun',2.1,15],
 [3314,-1,'draw'],[3700,-1,'draw'],[3980,1,'shade'],[4705,-1,'shade'],
 [4916,1,'draw'],[5422,-1,'shade'],[5691,1,'sun'],[6025,-1,'draw'],
 [6085,-1,'shade',3.4,11],[6284,-1,'shade'],[6632,1,'sun'],[6734,-1,'draw',2.4,16]
];
const tones={
 shade:[0x9daf91,0xa1af8b,0x91a386],draw:[0xa0b198,0xb1bc99,0xa6b690],sun:[0xc1c39a,0xb4ba85,0xc4bf92],
 fern:[0xa6b492,0x8fa986],grass:[0xadad80,0xc0b58d]
};
const mix=(a,b,t)=>a+(b-a)*t;
const randomFrom=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const sizeKey=(x,z)=>Math.floor(x/10)+4096*Math.floor(z/10);
const variants=['a','c'];
const ranges={low:42,high:60,near:19};
const budgets={low:9,near:4,mid:10};

export function planAlderUnderstory(track,surface,datum,landmarks,stems,floor,low=false){
 const grand=track.layout==='grand',beds=grand?grandBeds:classicBeds;
 const clearings=alderTimberClearings(track),occupied=new Map(),shrubs=[],fern=[],grass=[];
 for(const site of [...stems,...floor.stone]){
  const id=sizeKey(site.x,site.z),list=occupied.get(id)??[];
  list.push(site);occupied.set(id,list);
 }
 function blocking(x,z,radius){
  const i=Math.floor(x/10),j=Math.floor(z/10);
  for(let v=j-1;v<=j+1;v++)for(let u=i-1;u<=i+1;u++)for(const site of occupied.get(u+4096*v)??[]){
   const root=site.height ? .14*Math.sqrt(site.height) : .32+site.scale*.59;
   if(Math.hypot(site.x-x,site.z-z)<radius+root)return true;
  }
  return false;
 }
 function rootAt(s,d,radius){
  const p=track.sample(s),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
  const road=datum.near(x,z);
  if(!road||road.d<track.width+4.1+radius||blocking(x,z,radius))return null;
  if(clearings.some(([cs,cd,w,l])=>((s-cs)/(l+radius))**2+((d-cd)/(w+radius))**2<1))return null;
  const y=surface(x,z),dx=(surface(x+.55,z)-surface(x-.55,z))/1.10,dz=(surface(x,z+.55)-surface(x,z-.55))/1.10;
  if(!Number.isFinite(y)||Math.hypot(dx,dz)>.84||!forestStemAllowed(x,z,landmarks,surface,s,d))return null;
  if(Math.abs(z-alderCreek(x))<13&&y<alderWater(x)+.34)return null;
  return {x,y,z,dx,dz,d:road.d,s:road.s??s,cut:y-p.y};
 }
 for(const [station,side,kind,setback=0,along=9.4] of beds){
  const random=randomFrom(station*2857+773),count=low?3:kind==='sun'?4:6;
  // Three staggered, irregular lobes. Damp draws have smaller fronds under
  // taller broadleaves, and clearings have an exposed strip of sedges.
  for(const lobe of [-1,0,1]){
   const center=station+lobe*along+(random()-.5)*4;
   const edge=track.width+6.4+setback+random()*1.7+(lobe===0?0:1.0);
   for(let i=0,placed=0;i<count*4&&placed<count;i++){
    const mature=i<12&&(placed===0||placed===1&&lobe===0&&kind==='shade');
    const s=center+(random()-.5)*11,d=side*(edge+random()**1.3*(mature?1.9:6.1));
    const height=mature?mix(kind==='sun'?1.32:1.75,kind==='sun'?1.68:2.38,random()):
     mix(.49,kind==='shade'?1.64:kind==='draw'?1.37:1.08,random()**1.55);
    const variant=kind==='shade'||mature?Number(random()>.73):Number(random()>.24);
    const spread=height*(variant===1?1.02:.58),q=rootAt(s,d,spread);
    if(mature&&q&&q.cut+height<.58)continue;
    if(!q||shrubs.some(r=>Math.hypot(r.x-q.x,r.z-q.z)<.56+.40*(r.height+height)))continue;
    const tint=tones[kind][Math.floor(random()*3)];
    shrubs.push({...q,y:q.y-Math.min(.085,.045*height),height,variant,yaw:random()*Math.PI*2,tint,kind});
    placed++;
   }
   if(kind==='shade')continue;
   const type=kind==='draw'?'fern':'grass';
   if(low&&type==='grass')continue;
   const layer=type==='fern'?fern:grass;
   for(let i=0;i<(low?8:15);i++){
    const s=center+(random()-.5)*9.5,d=side*(edge-1.8+random()**1.2*3.8);
    const scale=mix(.25,type==='fern'?.82:.62,random()**1.7),q=rootAt(s,d,scale*.8);
    if(!q||layer.some(r=>Math.hypot(r.x-q.x,r.z-q.z)<.54)||
       floor[type].some(r=>Math.hypot(r.x-q.x,r.z-q.z)<.61))continue;
    layer.push({...q,y:q.y-.043*scale,scale,yaw:random()*Math.PI*2,
     tint:tones[type][i%2],shade:type==='fern'?.47:.11,low});
   }
  }
 }
 return {shrubs,fern,grass};
}

async function readGeometry(T,file){
 const response=await fetch(new URL(file,import.meta.url),{signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error(file+' HTTP '+response.status);
 const bytes=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 return decodeCoastalGeometry(T,bytes);
}

export function mountAlderUnderstory(T,parent,sites,low){
 const group=new T.Group(),models=[],resources=[],active=[];
 group.name='Alder Mill / layered shrub beds';
 parent.add(group);
 const p=new T.Object3D(),shade=new T.Color(),bounds=new T.Sphere(),frustum=new T.Frustum(),projection=new T.Matrix4();
 const last=new T.Vector3(Infinity,Infinity,Infinity),heading=new T.Quaternion();
 const tiers=low?['mid']:['near','mid'],range=low?ranges.low:ranges.high;
 let disposed=false,lastCamera=null;
 const jobs=variants.flatMap((variant,index)=>tiers.map(tier=>({variant,index,tier})));
 const ready=sites.length&&canLoadCoastal()?Promise.allSettled([
  coastalTexture(T,'woodland-v98/salal-color.webp'),
  ...jobs.map(({variant,tier})=>readGeometry(T,`salal-${variant}-${tier}.geo.gz`))
 ]).then(results=>{
  for(const result of results)if(result.status==='fulfilled')resources.push(result.value);
  if(disposed||results.some(result=>result.status==='rejected')){
   for(const resource of resources.splice(0))resource.dispose();
   if(!disposed)console.warn('Alder shrub assets unavailable');
   return;
  }
  const material=new T.MeshStandardMaterial({map:results[0].value,side:T.DoubleSide,roughness:.79,
   envMapIntensity:.26,alphaTest:.37,alphaToCoverage:!low});
  resources.push(material);
  for(const [i,{variant,index,tier}] of jobs.entries()){
   const geometry=results[i+1].value,capacity=budgets[low?'low':tier];
   const mesh=new T.InstancedMesh(geometry,material,capacity);
   mesh.name='Alder shrub / '+variant+' '+tier;
   mesh.receiveShadow=!low;
   mesh.frustumCulled=false;
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
   mesh.count=0;mesh.visible=false;
   group.add(mesh);models.push({mesh,index,tier,height:geometry.boundingBox.max.y,previous:[]});
  }
  last.set(Infinity,Infinity,Infinity);
  if(lastCamera)update(lastCamera);
 }):Promise.resolve();
 function update(camera){
  if(!camera?.position||disposed)return;
  lastCamera=camera;
  if(!models.length)return;
  const point=camera.position;
  if(last.distanceToSquared(point)<4&&1-Math.abs(heading.dot(camera.quaternion))<.0018)return;
  last.copy(point);heading.copy(camera.quaternion);
  camera.updateMatrixWorld();
  frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  active.length=0;
  for(const site of sites){
   bounds.center.set(site.x,site.y+.5*site.height,site.z);
   bounds.radius=site.height*1.35;
   const distance=point.distanceToSquared(bounds.center);
   if(distance>range**2||!frustum.intersectsSphere(bounds))continue;
   active.push({site,distance});
  }
  active.sort((a,b)=>a.distance-b.distance);
  const selected={near:[],mid:[]};
  for(const row of active){
   if(!low&&row.distance<ranges.near**2&&selected.near.length<budgets.near)selected.near.push(row.site);
   else if(selected.mid.length<budgets[low?'low':'mid'])selected.mid.push(row.site);
  }
  for(const batch of models){
   let count=0,dirty=false;
   for(const site of selected[batch.tier]){
    if(batch.index!==site.variant)continue;
    const i=count++;
    if(batch.previous[i]===site)continue;
    batch.previous[i]=site;
    const scale=site.height/batch.height;
    p.position.set(site.x,site.y,site.z);
    p.rotation.set(-site.dz*.13,site.yaw,site.dx*.13,'YXZ');
    p.scale.set(scale*.96,scale,scale);
    p.updateMatrix();batch.mesh.setMatrixAt(i,p.matrix);
    batch.mesh.setColorAt(i,shade.setHex(site.tint));
    dirty=true;
   }
   batch.mesh.visible=count>0;batch.mesh.count=count;
   if(dirty){batch.mesh.instanceMatrix.needsUpdate=true;batch.mesh.instanceColor.needsUpdate=true;}
  }
 }
 return {ready,update,dispose(){
  disposed=true;parent.remove(group);
  for(const {mesh} of models)mesh.dispose();
  for(const resource of resources.splice(0))resource.dispose();
 }};
}
