import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from './coastal-scans.mjs';
import {alderCreek,alderWater} from './alder-ridge.mjs';

const harvests=[
 [7,96,-1,10,35],[247,358,1,17,41],[518,614,-1,15,59],
 [806,937,1,22,72],[1030,1121,-1,14,41],[1528,1680,1,13,56],
 [1843,1989,-1,17,57],
];

export function alderStumpSites(track,ground,datum,landmarks,stems){
 let seed=118279;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const rows=[];
 for(const [start,end,side,near,far] of harvests){
  for(let sample=start;sample<end;sample+=11+9*random()){
   const s=sample+(random()-.5)*8,p=track.sample(s);
   const lat=side*(near+(far-near)*random()**1.55);
   const x=p.x+Math.cos(p.yaw)*lat,z=p.z-Math.sin(p.yaw)*lat;
   const d=datum?.near?.(x,z)?.d??Math.abs(track.project(x,z).lateral);
   const scale=.55+random()**1.25*.72;
   const width=.82+random()*.37;
   const yaw=random()*2*Math.PI;
   if(d<track.width+4.5+scale || landmarks?.sawmill&&Math.hypot(x-landmarks.sawmill.x,z-landmarks.sawmill.z)<21)continue;
   if(stems.some(stem=>Math.hypot(x-stem.x,z-stem.z)<1.55+scale*.74))continue;
   const y=ground(x,z),r=.78*scale;
   const lo=Math.min(y,ground(x-r,z),ground(x+r,z),ground(x,z-r),ground(x,z+r));
   if(lo<alderWater(x)+1&&Math.abs(z-alderCreek(x))<43||y-lo>.215*scale)continue;
   // Roots follow the lower of the support samples. Avoid suspended edges
   // on the same tilted grade that was used for the tree feet.
   rows.push({x,z,y:lo+.045*scale,scale,width,yaw,gray:.74+.26*random()});
  }
 }
 return rows;
}

export function mountAlderStumps(T,group,sites,low){
 const last=new T.Vector3(Infinity,0,Infinity),pose=new T.Object3D(),shade=new T.Color();
 let mesh=null,disposed=false;
 function footing({x,y,z,scale,width,yaw}){
  pose.position.set(x,y,z);pose.rotation.y=yaw;
  pose.scale.set(scale*width,scale,scale/width);pose.updateMatrix();
  return pose.matrix;
 }
 const ready=canLoadCoastal()&&sites.length?Promise.all([
  fetch(new URL('./woodland-v98/stump.geo',import.meta.url),{signal:AbortSignal.timeout(18000)})
   .then(r=>r.ok?r.arrayBuffer():Promise.reject(Error('Stump geometry HTTP '+r.status))),
  coastalTexture(T,'woodland-v98/stump-color.webp'),
  low?Promise.resolve(null):coastalTexture(T,'woodland-v98/stump-normal.webp',false)
 ]).then(([raw,map,normalMap])=>{
  if(disposed){map.dispose();normalMap?.dispose();return;}
  const geometry=decodeCoastalGeometry(T,raw);
  const material=new T.MeshStandardMaterial({
   map,normalMap,roughness:.97,envMapIntensity:.20,
   normalScale:new T.Vector2(.74,.74)
  });
  mesh=new T.InstancedMesh(geometry,material,sites.length);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.receiveShadow=true;mesh.frustumCulled=false;mesh.count=0;
  mesh.name='Alder cutover / scanned old stumps';
  mesh.userData.logTransforms=visit=>{for(const site of sites)visit(footing(site));};
  group.add(mesh);
 }).catch(error=>console.warn('Alder cutover scan unavailable',error)):Promise.resolve();
 function update(camera){
  if(!mesh||last.distanceToSquared(camera.position)<14)return;
  last.copy(camera.position);
  let count=0;
  for(const site of sites){
   const {x,z,gray}=site;
   if(Math.hypot(x-last.x,z-last.z)>(low?52:82))continue;
   mesh.setMatrixAt(count,footing(site));
   mesh.setColorAt(count,shade.setScalar(gray));
   count++;
  }
  mesh.count=count;mesh.visible=count>0;
  if(count){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
 }
 return {ready,update,dispose(){
  disposed=true;
  if(!mesh)return;
  group.remove(mesh);
  mesh.material.map.dispose();mesh.material.normalMap?.dispose();
  mesh.material.dispose();mesh.geometry.dispose();mesh.dispose();mesh=null;
 }};
}
