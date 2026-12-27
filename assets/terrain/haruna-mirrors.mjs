// Eighty-centimetre convex road mirrors with an adjustable bracket, a
// capped galvanised pole and a separate steel skin inside the rubber seal.
import {hinge} from '../../src/world/roadside-posts.mjs';

export function mountHarunaMirrors(T, parent, track, installations, low){
 const root=new T.Group();
 root.name='Haruna / convex road safety mirrors';
 parent.add(root);
 const sides=low?18:32;
 const paint=new T.MeshStandardMaterial({color:0xb86026,roughness:.67,metalness:.16,envMapIntensity:.43});
 const seal=new T.MeshStandardMaterial({color:0x252824,roughness:.93});
 const mirror=new T.MeshStandardMaterial({color:0xbac1bc,roughness:.19,metalness:.91,envMapIntensity:.55});
 const foundation=new T.MeshStandardMaterial({color:0x64665c,roughness:.94});
 const boltMat=new T.MeshStandardMaterial({color:0x666d67,roughness:.49,metalness:.64});
 const reflector=new T.MeshStandardMaterial({color:0xb99b57,roughness:.53,metalness:.31,emissive:0x726328,emissiveIntensity:.12});
 const tube=new T.CylinderGeometry(1,1,1,low?8:12);
 const cap=new T.CylinderGeometry(.048,.048,.026,low?8:12);
 const concrete=new T.CylinderGeometry(.22,.24,.23,low?8:12);
 const rim=new T.TorusGeometry(.418,.014,low?5:8,sides);
 const gasket=new T.TorusGeometry(.402,.008,low?5:7,sides);
 const head=new T.LatheGeometry([
  new T.Vector2(0,-.16),new T.Vector2(.223,-.135),new T.Vector2(.376,-.075),
  new T.Vector2(.430,-.031),new T.Vector2(.431,.006),new T.Vector2(.414,.02)
 ],sides).rotateX(Math.PI*.5);
 const face=new T.SphereGeometry(.398,sides,low?7:12,0,Math.PI*2,0,Math.PI*.5)
  .scale(1,.255,1).rotateX(Math.PI*.5);
 const bolt=new T.CylinderGeometry(.014,.014,.025,6).rotateX(Math.PI*.5);
 const postLens=new T.BoxGeometry(.047,.088,.014);
 const up=new T.Vector3(0,1,0),dir=new T.Vector3();
 const a=new T.Vector3(),b=new T.Vector3();
 const groups=[];
 function link(group,from,to,r,mat){
  const mesh=new T.Mesh(tube,mat),size=dir.copy(to).sub(from).length();
  mesh.position.copy(from).lerp(to,.5);
  mesh.scale.set(r,size,r);
  mesh.quaternion.setFromUnitVectors(up,dir.multiplyScalar(1/size));
  group.add(mesh);
 }
 for(const {site,station} of installations){
  const group=new T.Group(),mount=new T.Group();
  group.name=site.key+' / pole and convex mirror';
  group.position.set(site.x,site.y,site.z);
  const incoming=track.sample(station-30),outgoing=track.sample(station+24);
  const road=track.sample(station);
  const height=Math.max(2.83,Math.min(3.66,road.y-site.y+2.91));
  const bearing=Math.atan2(.74*incoming.x+.26*outgoing.x-site.x,.74*incoming.z+.26*outgoing.z-site.z);
  const dx=Math.sin(bearing),dz=Math.cos(bearing);
  link(group,a.set(0,-.18,0),b.set(0,height+.08,0),.044,paint);
  const foot=new T.Mesh(concrete,foundation);
  foot.position.set(site.x,site.y-.03,site.z);
  root.add(foot);
  const top=new T.Mesh(cap,paint);
  top.position.y=height+.093;
  group.add(top);
  link(group,a.set(0,height-.29,0),b.set(.25*dx,height,.25*dz),.033,boltMat);
  mount.position.set(.26*dx,height,.26*dz);
  mount.rotation.set(.16,bearing,0,'YXZ');
  for(const [geometry,material,z] of [[head,paint,0],[rim,paint,.012],[gasket,seal,.02],[face,mirror,.022]]){
   const mesh=new T.Mesh(geometry,material);
   mesh.position.z=z;
   mount.add(mesh);
  }
  for(let k=0;k<4;k++){
   const mesh=new T.Mesh(bolt,boltMat),theta=(k+.5)*Math.PI*.5;
   mesh.position.set(.418*Math.cos(theta),.418*Math.sin(theta),.026);
   mount.add(mesh);
  }
  for(let k=0;k<2;k++){
   const mesh=new T.Mesh(postLens,reflector);
   mesh.position.set(.048*dx,1.28+.39*k,.048*dz);
   mesh.rotation.y=bearing;
   group.add(mesh);
  }
  group.add(mount);
  root.add(group);
  const joint=hinge(T,track,'haruna:mirror:'+site.key,[site.x,site.y,site.z],
   height+.106,[[site.x,site.z,.044]],'sign');
  joint.object(group);
  groups.push({group,foot,site});
 }
 return {update(camera){
  for(const {group,foot,site} of groups)
   group.visible=foot.visible=(site.x-camera.position.x)**2+(site.z-camera.position.z)**2<178**2;
 }};
}
