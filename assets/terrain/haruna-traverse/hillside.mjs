// The long route crosses the same volcanic formation as the classic.
// Reuse only the fitted Blender meshes, never its old outcrop stations.
import {coastalTexture,decodeCoastalGeometry} from '../coastal-scans.mjs';
import {harunaStonePhoto,harunaTalusMaterial} from '../haruna-geology/andesite.mjs';
import {vehicleStream} from '../../cars/geometry-stream.mjs';

export function cutSites(field,index,reservations=[]){
 let seed=3587;
 const rng=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const rows=[],p={},q={};
 for(const route of index.roads)for(const side of [-1,1]){
  for(let s=0;s<route.length;s+=4.5+5*rng()){
   const a=route.sample(s),width=route.halfWidthAt?.(s)??route.width;
   const c=side*Math.cos(a.yaw),u=-side*Math.sin(a.yaw);
   const seam=.55+.23*Math.sin(.048*s+.54*side)+.21*Math.sin(.012*s);
   for(let level=0;level<3;level++){
    const dist=width+[7.4+6*rng(),14+12*rng(),24+25*rng()][level];
    const x=a.x+c*dist,z=a.z+u*dist;
    const {y,dx,dz}=field.vertexAt(x,z,p),grade=Math.hypot(dx,dz);
    if(y<28||grade<.19||grade>2.48)continue;
    if(y<a.y-1.52&&(grade<.54||level===2))continue;
    if(rng()>.28*grade+seam-.16)continue;
    const size=(.41+.92*rng())*[1.92,3.8,6.3][level]*Math.min(1,.43+.82*grade);
    // Radius of any CLDG form <1.55 m about its origin. The longest
    // stretched axis is 1.26. Reject whole spheres near any branch.
    if(index(x,z,q).d<4.15+2*size)continue;
    if(reservations.some(r=>Math.hypot(r.x-x,r.z-z)<r.radius+size*1.6))continue;
    rows.push({x,z,size,grade,strike:Math.atan2(-dx,-dz)+.66*(rng()-.5),
     form:Math.floor(rng()*3),hue:rng()});
   }
  }
 }
 return rows;
}

export async function installCuts(T,group,{field,index,reservations,wet,low}){
 const sites=cutSites(field,index,reservations);
 const forms=['split','brow','broken'];
 const read=(name,tier)=>vehicleStream(new URL('../haruna-geology/'+name+'-'+tier+'.geo.gz',import.meta.url),60000)
  .then(bytes=>decodeCoastalGeometry(T,bytes.buffer));
 const [geos,map,normalMap,photo]=await Promise.all([
  Promise.all(forms.map(name=>Promise.all([read(name,'low'),low?null:read(name,'high')]))),
  coastalTexture(T,'regions/akina-moss-color.webp'),coastalTexture(T,'regions/akina-moss-normal.webp',false),
  harunaStonePhoto(T,group)
 ]);
 const material=new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.68,.68),envMapIntensity:.34});
 harunaTalusMaterial(material,photo,wet);
 const rock=new T.Object3D(),point=new T.Vector3(),buckets=new Map();
 for(const {x,z,grade,size,strike,form,hue} of sites){
  rock.position.set(x,0,z);
  rock.rotation.set(-Math.atan(grade)*.48,strike,.024,'YXZ');
  rock.scale.set(size*1.26,size*(.94+.13*grade),size*.85);
  rock.updateMatrix();
  const pos=geos[form][0].attributes.position,levels=[];
  // Use the identical low mesh for the contact in either quality tier.
  for(let k=0;k<pos.count;k+=15){
   point.fromBufferAttribute(pos,k).applyMatrix4(rock.matrix);
   levels.push(field.ground(point.x,point.z)-point.y);
  }
  levels.sort((a,b)=>a-b);
  rock.position.y=levels[Math.floor(levels.length*.36)]-.13;
  rock.updateMatrix();
  const key=Math.floor(x/112)+'/'+Math.floor(z/112)+'/'+form;
  if(!buckets.has(key))buckets.set(key,{form,poses:[]});
  buckets.get(key).poses.push([rock.matrix.clone(),hue]);
 }
 const tiles=[],color=new T.Color();
 for(const {form,poses} of buckets.values()){
  const variants=geos[form].map((g,lod)=>{
   if(!g)return null;
   const mesh=new T.InstancedMesh(g,material,poses.length);
   mesh.name='Twin Ridges / rooted andesite joints';
   if(!lod&&!low)mesh.userData.farRock=true;
   mesh.receiveShadow=true;mesh.castShadow=!!lod;mesh.visible=false;
   mesh.userData.groundOccluder=!lod;
   for(const [k,[pose,tint]] of poses.entries()){
    mesh.setMatrixAt(k,pose);
    mesh.setColorAt(k,color.setRGB(.51+.41*tint,.53+.3*tint,.44+.29*tint));
   }
   mesh.computeBoundingSphere();
   group.add(mesh);return mesh;
  });
  tiles.push(variants);
 }
 group.userData.talusBeds=sites.length;
 return camera=>{
  for(const [far,near] of tiles){
   const span=far.boundingSphere.distanceToPoint(camera.position);
   if(near)near.visible=span<39;
   far.visible=!near?.visible&&span<(low?134:246);
  }
 };
}
