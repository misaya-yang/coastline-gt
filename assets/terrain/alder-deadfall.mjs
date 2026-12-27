// Alder Mill / large woody debris, kept in older stands, wet creek banks and
// cutover pockets. A bole is supported on the rendered terrain throughout
// its length, including both ends. The mill's working area remains open.
import {registerEntryTextures} from '../lighting/launch-frame.mjs';
import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from './coastal-scans.mjs';
import {alderCreek,alderWater} from './alder-ridge.mjs';
import {alderWithin} from './woodland-v98/alder-spacing.mjs';

const reaches=[
 [24,210,1,10,41,24,0],[198,399,-1,11,42,36,1],
 [380,574,1,14,51,33,0],[525,704,-1,12,55,30,1],
 [704,924,1,11,36,26,2],[830,1034,-1,10,38,28,2],
 [1040,1286,1,14,57,31,1],[1167,1368,-1,12,43,28,2],
 [1331,1547,1,13,37,35,1],[1456,1634,-1,12,41,32,0],
 [1570,1773,1,12,46,30,2],[1746,1988,-1,10,39,27,1],
 [1837,2078,1,13,39,31,1]
];
const interiorReaches=[
 [1472,1599,1,13,31,58,2],[1539,1665,-1,14,32,62,1],
 [3400,3545,-1,15,38,58,2],[3580,3715,1,16,33,62,2],
 [3840,3958,1,12,30,52,1],[3940,4078,-1,16,42,68,1],
 [4078,4262,1,14,39,55,2],[4456,4590,-1,14,29,61,1]
];
const names=['nurse-bole-a','nurse-bole-b'];
const spans=[3.051015,4.0513636];
const heights=[.2904316,1.0550734];
const diameters=[.2775275,1.056128];
const sizes=[.083,.687]; // lower underside radius for each photographed specimen
const rnd=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const mix=(lo,hi,t)=>lo+(hi-lo)*t;

export function alderDeadfallSites(track,surface,datum,landmarks,stems){
 const results=[],stemNear=alderWithin(stems);
 for(const [a,b,side,lo,hi,step,habitat] of track.layout==='grand'?[...reaches,...interiorReaches]:reaches){
  const random=rnd(a*15563+side*1123),stop=Math.min(b,track.length-2);
  for(let s=a+3;s<stop;s+=step*mix(.65,1.56,random())){
   let best;
   for(let j=0;j<28;j++){
    const p=track.sample(s+mix(-11,11,random())),lat=side*mix(lo,hi,random()**1.65);
    const x=p.x+Math.cos(p.yaw)*lat,z=p.z-Math.sin(p.yaw)*lat,y=surface(x,z);
    if(landmarks?.sawmill&&Math.hypot(x-landmarks.sawmill.x,z-landmarks.sawmill.z)<26)continue;
    if(results.some(q=>(q.x-x)**2+(q.z-z)**2<9**2))continue;
    const type=habitat===0||random()<.35?0:1;
    const scale=mix(.73,habitat===1?2.10:1.69,random()**.60);
    const length=spans[type]*scale,diameter=diameters[type]*scale;
    const footprint=datum.near(x,z);
    if(footprint.d<track.width+3.3+diameter||footprint.d>68)continue;
    const dx=surface(x+1,z)-surface(x-1,z),dz=surface(x,z+1)-surface(x,z-1);
    const grade=Math.hypot(dx,dz)*.5;
    const waterDistance=Math.abs(z-alderCreek(x));
    if(grade>.75||waterDistance<10&&y<alderWater(x)+.28)continue;
    const along=Math.atan2(-dz,dx);
    const yaw=grade>.16?along+mix(-1.78,1.78,random()):random()*2*Math.PI;
    const ux=Math.cos(yaw),uz=-Math.sin(yaw);
    let min=Infinity,max=-Infinity,contact=0,valid=true;
    for(let i=0;i<7;i++){
     const pos=(i/6-.5)*length;
     const X=x+pos*ux,Z=z+pos*uz;
     if(datum.near(X,Z).d<track.width+2.95+diameter*.52||
       stemNear(X,Z,.65+diameter*.55)){valid=false;break;}
     const h=surface(X,Z);
     if(Math.abs(Z-alderCreek(X))<6.6&&h<alderWater(X)+.08){valid=false;break;}
     if(i===0)min=h;
     if(i===6)max=h;
     contact+=h;
    }
    if(!valid)continue;
    const spread=max-min,pitch=Math.atan2(spread,length),deviation=Math.abs(contact/7-(min+max)*.5);
    if(Math.abs(pitch)>.66||deviation>.38+diameter*.41)continue;
    const downhill=Math.min(surface(x+.6*diameter*uz,z-.6*diameter*ux),surface(x-.6*diameter*uz,z+.6*diameter*ux));
    // Embed the pack's lower rounded belly in loose sunken litter. Small
    // hollows between bearing points remain open, as beneath a real bole.
    const bed=.64*(min+max)*.5+.36*downhill-sizes[type]*scale*.19;
    const score=.44*random()+.16*(1.-grade)-deviation*.64-
     Math.max(0,footprint.d-28)*.012+(habitat===2&&waterDistance<32?.20:0);
    if(!best||score>best.score)best={x,y:bed,z,pitch,yaw,scale,type,length,diameter,habitat,score,
     color:mix(.71,1.03,random()),s:footprint.s};
   }
   if(best)results.push(best);
  }
 }
 return results;
}

const banks=new WeakMap();
function load(T,low){
 if(!banks.has(T))banks.set(T,new Map());
 const cache=banks.get(T);
 if(cache.has(low))return cache.get(low);
 const checked=(file)=>fetch(new URL('./woodland-v98/'+file,import.meta.url),{signal:AbortSignal.timeout(18000)})
  .then(r=>{
   if(!r.ok)throw Error(file+' HTTP '+r.status);
   return new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  }).then(raw=>decodeCoastalGeometry(T,raw));
 const job=Promise.all(names.map(async(name,type)=>{
  const [near,far,map,normalMap,arm]=await Promise.all([
   low?null:checked(name+'-0.geo.gz'),checked(name+'-1.geo.gz'),
   coastalTexture(T,'woodland-v98/'+name+'-color.webp'),
   low?null:coastalTexture(T,'woodland-v98/'+name+'-normal.webp',false),
   coastalTexture(T,'woodland-v98/'+name+'-ao-rough.webp',false)
  ]);
  const material=new T.MeshStandardMaterial({
   map,normalMap,roughnessMap:arm,aoMap:arm,aoMapIntensity:.68,
   roughness:.98,envMapIntensity:.22,normalScale:new T.Vector2(.84,.84)
  });
  return {type,modelHeight:heights[type],tiers:low?[far]:[near,far],material};
 }));
 cache.set(low,job);
 job.catch(()=>cache.delete(low));
 return job;
}

export function mountAlderDeadfall(T,group,rows,surface,low,track){
 const bins=[],at=new T.Vector3(Infinity,Infinity,Infinity),orientation=new T.Quaternion();
 const temp=new T.Object3D(),c=new T.Color(),p=new T.Vector3(),angle=new T.Euler(0,0,0,'YXZ');
 const vp=new T.Matrix4(),frustum=new T.Frustum(),bounds=new T.Sphere();
 let lastCamera=null,gone=false;
 const ready=canLoadCoastal()?load(T,low).then(forms=>{
  if(gone)return;
  for(const form of forms){
   const sites=rows.filter(r=>r.type===form.type),geo=form.tiers[0],slices=[];
   // The first bends may expose the reverse side of either nurse log.
   // Finish its decoded photo uploads while the shaders are linking.
   if(track&&sites.length)registerEntryTextures(track,[form.material.map,
     form.material.normalMap,form.material.roughnessMap]);
   // Use the actual scan's bearing points. Ignore accidental stray vertices
   // at the margins. Six supports catch compound grades along a fallen stem.
   for(let i=0;i<6;i++){
    const u=-.5+(i+.5)/6,pos=geo.attributes.position;
    let foot=null;
    for(let v=0;v<pos.count;v++){
     if(Math.abs(pos.getX(v)/spans[form.type]-u)>.068)continue;
     if(!foot||pos.getY(v)<foot.y)foot=new T.Vector3().fromBufferAttribute(pos,v);
    }
    if(foot)slices.push(foot);
   }
   const baked=sites.map(r=>{
    temp.position.set(r.x,r.y,r.z);
    angle.set(0,r.yaw,r.pitch,'YXZ');
    temp.quaternion.setFromEuler(angle);
    temp.scale.setScalar(r.scale);
    temp.updateMatrix();
    let excess=0;
    for(const foot of slices){
     p.copy(foot).applyMatrix4(temp.matrix);
     excess=Math.max(excess,p.y-surface(p.x,p.z));
    }
    temp.position.y-=Math.min(excess+.02,r.scale*form.modelHeight*.46);
    temp.updateMatrix();
    return {...r,center:new T.Vector3(r.x,temp.position.y+r.scale*form.modelHeight*.43,r.z),
     matrix:temp.matrix.clone(),tint:c.setRGB(r.color*.94,r.color*.99,r.color*.90).clone()};
   });
   const tiers=form.tiers.map((geometry,tier)=>{
    const mesh=new T.InstancedMesh(geometry,form.material,baked.length);
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    mesh.name='Alder Creek / photographed decomposing bole '+form.type+' tier '+tier;
    if(!tier)mesh.userData.logTransforms=visit=>{for(const row of baked)visit(row.matrix);};
    mesh.frustumCulled=false;mesh.castShadow=!low&&tier===0;mesh.receiveShadow=true;mesh.visible=false;mesh.count=0;
    mesh.userData.mesaDetail=!!tier;
    group.add(mesh);
    return mesh;
   });
   bins.push({baked,tiers});
  }
  at.set(Infinity,Infinity,Infinity);
  if(lastCamera)update(lastCamera);
 }).catch(e=>console.warn('Alder Creek deadfall not available',e)):Promise.resolve();
 function update(camera){
  if(!camera?.position||gone)return;
  lastCamera=camera;
  if(at.distanceToSquared(camera.position)<5&&(!camera.quaternion||1-Math.abs(orientation.dot(camera.quaternion))<.0015))return;
  at.copy(camera.position);
  if(camera.quaternion)orientation.copy(camera.quaternion);
  if(camera.isCamera){
   camera.updateMatrixWorld();
   frustum.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  }
  for(const {baked,tiers} of bins){
   const count=[0,0];
   for(const row of baked){
    const d=at.distanceToSquared(row.center);
    if(d>(low?91:140)**2||d>35**2&&camera.isCamera&&!frustum.intersectsSphere(bounds.set(row.center,row.length*.65)))continue;
    const tier=low||d<45**2?0:1,mesh=tiers[tier],i=count[tier]++;
    mesh.setMatrixAt(i,row.matrix);mesh.setColorAt(i,row.tint);
   }
   for(const [i,mesh] of tiers.entries()){
    mesh.visible=count[i]>0;mesh.count=count[i];
    if(mesh.visible){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
   }
  }
 }
 return {ready,update,dispose(){gone=true;for(const {tiers} of bins)for(const mesh of tiers){group.remove(mesh);mesh.dispose();}}};
}
