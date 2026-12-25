import {canLoadCoastal,decodeCoastalGeometry} from '../coastal-scans.mjs';

const near=new URL('./duff-bank-near.bin.gz',import.meta.url),far=new URL('./duff-bank-far.bin.gz',import.meta.url);

const bankSites=[
 // Route distance, side, setback, seam strike, length, width, exposed height and form.
 [3397,-1,14.5,-.21,12.8,5.8,.86,0],[3497,1,16.5,.17,15.8,6.8,.73,1],
 [3658,-1,14.6,.19,13.0,6.1,1.12,0],[3732,1,18.8,-.33,13.4,5.6,.66,1],
 [3854,1,14.8,.12,15.8,6.8,.92,0],[3910,-1,15.4,-.17,17.4,6.8,1.11,0],
 [4008,1,14.2,.16,15.2,5.6,.94,0],[4118,-1,16.1,.27,18.3,6.8,1.26,0],
 [4221,1,17.5,-.20,14.3,5.3,.71,1],[4486,-1,17.9,-.34,12.8,6.0,.89,0],
 [4544,1,14.1,.25,17.3,6.4,.93,0],[4636,-1,18.6,.14,16.7,6.9,.75,1],
 [511,1,16.3,.37,16.6,5.8,1.06,0],[656,-1,18.2,-.31,15.1,6.4,.95,0],
 [743,1,15.0,.23,16.7,5.8,1.20,0],[918,-1,17.6,.29,15.7,6.9,.82,0],
 [1022,1,16.7,-.26,17.0,6.7,1.06,0],[1214,1,18.2,.22,18.8,6.9,.81,1],
 [1328,-1,15.6,-.15,16.0,6.4,.99,0],[1539,1,17.0,-.19,16.4,6.5,1.03,0],
 [1644,1,15.2,.11,16.2,6.2,1.12,0],[1774,-1,17.8,-.25,17.1,5.8,.89,1],
 [1841,1,17.1,-.21,15.5,5.8,.94,0],
 // Four gullies at the head of the bridge-exit forest, followed by an
 // offset pair where the toe slope closes around the 4.8 km bend.
 [4509,-1,18.7,-.27,18.5,8.4,1.16,0],[4530,-1,21.4,.23,21.9,8.7,.88,1],
 [4582,-1,18.7,-.16,16.2,8.2,1.52,0],[4710,1,21.8,.33,20.2,7.7,.83,1],
 [4797,-1,18.8,-.11,15.7,8.4,1.02,0],[4839,1,16.9,.14,19.4,8.6,1.16,1],
 [4883,1,21.0,.23,23.4,8.9,.92,0],[4994,1,18.4,.29,19.3,8.3,.76,1]
];

const classicBanks=[
 [1517,-1,16.8,-.21,18.0,7.7,.75,0],[1564,-1,17.9,.31,20.7,8.3,.92,1],
 [1635,-1,16.3,-.18,17.8,7.4,.88,0],[1716,1,20.0,.26,19.7,8.8,.71,1],
 [1766,1,17.1,.21,19.8,8.2,1.04,0],[1847,-1,18.4,-.32,16.5,7.7,.84,1],
 [1927,-1,18.8,.21,17.2,7.9,1.18,0]
];

export function decodeAlderDuffBanks(T,buffer){
 const view=new DataView(buffer);
 if(view.byteLength<20||view.getUint32(0,false)!==0x414c424b)throw Error('Invalid Alder duff bank pack');
 let offset=20;
 return [0,1].map(form=>[0,1].map(part=>{
  const size=view.getUint32(4+(form*2+part)*4,true);
  if(size<12||offset+size>buffer.byteLength)throw Error('Invalid Alder duff bank fragment');
  const geometry=decodeCoastalGeometry(T,buffer.slice(offset,offset+size));
  offset+=size;
  return geometry;
 }));
}

export function shapeAlderDuffBank(T,prototype,track,ground,site,type,root){
 const [s,side,d,strike,length,width,height]=site,p=track.sample(s),c0=Math.cos(p.yaw),s0=Math.sin(p.yaw);
 const cx=p.x+c0*side*d,cz=p.z-s0*side*d;
 const c=Math.cos(p.yaw+strike),sn=Math.sin(p.yaw+strike);
 const p0=prototype.attributes.position,pos=[],uv=[],colors=[];
 for(let i=0;i<p0.count;i++){
  const u=p0.getX(i)*length,v=-p0.getZ(i)*width,y0=p0.getY(i);
  const x=cx+sn*u+c*side*v,z=cz+c*u-sn*side*v;
  if(Math.abs(track.project(x,z).lateral)<track.width+5.3)return null;
  const floor=ground(x,z);
  pos.push(x,floor+height*y0-.11,z);
  uv.push((x*sn+z*c)*.385,(floor*.52+v)*.43);
  const crest=Math.min(.85,Math.max(.06,y0));
  const tone=(root?.67:type===0?.57:.71)+.19*crest+.064*Math.sin(x*1.67+z*.92);
  colors.push(tone*(type===0?.88:1),tone*.93,tone*.83);
 }
 const index=prototype.index.array.slice();
 if(side<0)for(let j=0;j<index.length;j+=3){
  const b=index[j+1];index[j+1]=index[j+2];index[j+2]=b;
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
 geometry.setIndex(new T.BufferAttribute(index,1));geometry.computeVertexNormals();geometry.computeBoundingSphere();
 return geometry;
}

export function buildAlderDuffBanks(T,forms,track,surface,low){
 const sites=track.layout==='classic'?classicBanks:bankSites;
 return sites.flatMap((site,ordinal)=>{
  if(low&&ordinal%3===2)return [];
  const [s,side,setback,strike,length,width,height,kind]=site;
  // Reserve space for the complete fan, including an oblique end, so the
  // safe placement test never leaves roots without their soil bank.
  const d=Math.max(setback,track.width+6.4+.62*width+.5*length*Math.abs(Math.sin(strike)));
  const pose=[s,side,d,strike,length,width,height];
  const soil=shapeAlderDuffBank(T,forms[kind][0],track,surface,pose,kind,false);
  if(!soil)return [];
  const roots=shapeAlderDuffBank(T,forms[kind][1],track,surface,pose,kind,true);
  if(!roots){soil.dispose();return [];}
  return [{geometry:soil,root:false,ordinal,kind},{geometry:roots,root:true,ordinal,kind}];
 });
}

export function mountAlderDuffBanks(T,parent,track,surface,litter,low){
 const objects=[],materials=[];
 let disposed=false;
 const ready=canLoadCoastal()?Promise.all([litter.ready,
  fetch(low?far:near,{signal:AbortSignal.timeout(4000)}).then(response=>{
   if(!response.ok||!response.body)throw Error('Alder duff geometry '+response.status);
   return new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  })
 ]).then(([,bytes])=>{
  if(disposed)return;
  const forms=decodeAlderDuffBanks(T,bytes);
  const photo=litter.maps.alderLitterColor.value;
  materials.push(new T.MeshStandardMaterial({map:photo,color:0x908e7c,vertexColors:true,roughness:.77,envMapIntensity:.23}),
   new T.MeshStandardMaterial({map:photo,color:0x999889,vertexColors:true,roughness:.96,envMapIntensity:.23}),
   new T.MeshStandardMaterial({color:0x554238,vertexColors:true,roughness:.94,envMapIntensity:.23}));
  const pose=new T.Matrix4();
  for(const {geometry,root,ordinal,kind} of buildAlderDuffBanks(T,forms,track,surface,low)){
   const mesh=new T.InstancedMesh(geometry,materials[root?2:kind],1);
   // These banks are local contact detail. Like the existing understorey,
   // they receive live shadows and skip the course-wide sky depth bake.
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   mesh.setMatrixAt(0,pose);
   mesh.instanceMatrix.needsUpdate=true;
   mesh.name='Alder forest floor / '+(root?'exposed fine roots':'broken duff ledge')+' '+ordinal;
   mesh.receiveShadow=true;mesh.visible=false;
   parent.add(mesh);objects.push(mesh);
  }
  for(const geometry of forms.flat())geometry.dispose();
 }).catch(error=>console.warn('Alder duff bank geometry unavailable',error)):Promise.resolve();
 return {ready,update(camera){
  for(const mesh of objects)mesh.visible=mesh.geometry.boundingSphere.center.distanceToSquared(camera.position)<(low?89:128)**2;
 },dispose(){
  disposed=true;
  for(const mesh of objects){parent.remove(mesh);mesh.geometry.dispose();mesh.dispose();}
  for(const material of materials)material.dispose();
 }};
}
