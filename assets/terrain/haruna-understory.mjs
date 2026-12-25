// Hillside drainage fans, reusing CC0 packed fern and rock scans from Poly Haven.
// See SOURCES.md and regions/V95-ROCK-SOURCES.json for provenance.
import {coastalTexture,decodeCoastalGeometry,canLoadCoastal} from './coastal-scans.mjs';
import {harunaFootRows} from './haruna-cut.mjs';
import {clearHarunaPlanting} from './haruna-flora/reserves.mjs';

export function installHarunaUnderstory(T,parent,{track,groundY,datum,low=false}){
 const root=new T.Group(),tiles=[];
 root.name='Haruna east descent / wet scree and bracken';parent.add(root);
 const last=new T.Vector2(Infinity,Infinity);
 let cameraPosition=null;
 function update(camera){
  cameraPosition=camera?.position;
  if(!cameraPosition||last.distanceToSquared({x:cameraPosition.x,y:cameraPosition.z})<4)return;
  last.set(cameraPosition.x,cameraPosition.z);
  for(const mesh of tiles){
   const {center,radius}=mesh.boundingSphere;
   mesh.visible=(center.x-cameraPosition.x)**2+(center.z-cameraPosition.z)**2<(82+radius)**2;
  }
 }
 const ready=canLoadCoastal()?(async()=>{
  const meshFiles=['akina-moss-a','akina-moss-c','akina-fern'];
  const [geo,rock,norm,fern]=await Promise.all([
   Promise.all(meshFiles.map(async name=>{
    const response=await fetch(new URL('./regions/'+name+'.geo',import.meta.url),{signal:AbortSignal.timeout(18000)});
    if(!response.ok)throw Error('Haruna undergrowth HTTP '+response.status);
    const g=decodeCoastalGeometry(T,await response.arrayBuffer()),bounds=g.boundingBox;
    const center=bounds.getCenter(new T.Vector3()),span=bounds.getSize(new T.Vector3()),scale=1/(name==='akina-fern'?span.y:Math.max(span.x,span.z));
    g.translate(-center.x,-bounds.min.y,-center.z);
    return g.scale(scale,scale,scale);
   })),
   coastalTexture(T,'regions/akina-moss-color.webp'),coastalTexture(T,'regions/akina-moss-normal.webp',false),coastalTexture(T,'regions/akina-fern-color.webp')
  ]);
  const stone=new T.MeshStandardMaterial({map:rock,normalMap:norm,normalScale:new T.Vector2(.73,.73),roughness:.94,envMapIntensity:.37});
  const leaves=new T.MeshLambertMaterial({map:fern,side:T.DoubleSide,alphaTest:.31,alphaToCoverage:true,emissive:0x2d4932,emissiveIntensity:.13});
  const groups=new Map(),p=new T.Object3D(),y=new T.Vector3(0,1,0),normal=new T.Vector3(),yaw=new T.Quaternion(),c=new T.Color();
  const palette=[[0x7e897d,0x9c9f8e,0x879689],[0x89887b,0x8e9b8e,0x969f8d],[0x7c936f,0x8d9d79,0x819c75]];
  for(const r of harunaFootRows(track,groundY.rendered||groundY,datum,low)){
   const {s,lateral}=track.project(r.x,r.z);
   if(!clearHarunaPlanting(s,lateral,r.size))continue;
   const key=Math.floor(r.station/38)*3+r.form;
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(r);
  }
  for(const [key,rows] of groups){
   const form=key%3,mesh=new T.InstancedMesh(geo[form],form===2?leaves:stone,rows.length);
   mesh.name=root.name+' / '+key;
   mesh.receiveShadow=true;
   for(const [i,{x,y:height,z,size,dx,dz,bearing}] of rows.entries()){
    p.position.set(x,height,z);
    normal.set(-.66*dx,1.2,-.66*dz).normalize();
    p.quaternion.setFromUnitVectors(y,normal).multiply(yaw.setFromAxisAngle(y,bearing));
    p.scale.set(size,form===2?size:.87*size,size);
    p.updateMatrix();
    mesh.setMatrixAt(i,p.matrix);
    mesh.setColorAt(i,c.setHex(palette[form][i%3]));
   }
   mesh.computeBoundingSphere();
   mesh.visible=false;
   tiles.push(mesh);
   root.add(mesh);
  }
  last.set(Infinity,Infinity);
  if(cameraPosition)update({position:cameraPosition});
 })().catch(e=>console.warn('Optional east descent samples unavailable',e)):Promise.resolve();
 return {update,ready};
}
