import {loadOutcrops} from '../mesa-outcrops/loader.mjs';
import {loadScannedOutcrop} from '../scanned-outcrops/loader.mjs';
import {decodeBayinGraminoids} from '../bayin-graminoids.mjs';

const rng=seed=>()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
const tau=Math.PI*2;
const clamp=x=>Math.max(0,Math.min(1,x));

// Fold an open scan over the cut. Both side slices, the upper edge and
// the toe enter the same terrain triangles. The original UVs stay attached
// to their physical rock and no camera-facing skirts hide open edges.
function beddedScan(T,asset,seat,ground){
 const {x,z,size,angle,id,roll}=seat;
 const [width,height]=asset.size,source=asset.geometry;
 const g=new T.BufferGeometry();
 const position=source.attributes.position.clone();
 const occlusion=new Float32Array(position.count*3);
 const cs=Math.cos(angle),sn=Math.sin(angle);
 const ease=u=>{const t=clamp(u);return t*t*(3-2*t);};
 for(let i=0;i<position.count;i++){
  const u=position.getX(i),v=position.getY(i)/height,h=position.getZ(i);
  const side=ease((.465-Math.abs(u)/width)/.213);
  const top=ease((.956-v)/.27),toe=ease((v-.08)/.25);
  const rim=side*top*toe;
  const along=size*u,down=size*(.59*h+(.5-v)*height*1.19+u*roll);
  const wx=x+cs*along+sn*down,wz=z-sn*along+cs*down;
  const centre=[1.83,-.07,1.67][id];
  const column=(h-centre)*.71+(v-.5)*.073*height;
  const rise=size*((2.15+column)*rim-.84);
  const shade=.67+.31*rim;
  occlusion.set([shade,.94*shade,.85*shade],i*3);
  position.setXYZ(i,wx,ground(wx,wz)+rise,wz);
 }
 g.setAttribute('position',position);
 g.setAttribute('color',new T.BufferAttribute(occlusion,3));
 g.setAttribute('uv',source.attributes.uv);g.setIndex(source.index);
 g.computeVertexNormals();g.computeBoundingSphere();
 return g;
}

export function rockShelves(track,basin,clearance,water){
 const rng0=rng(7182),p={},out=[];
 const floor=basin.groundY;
 for(const lane of [track,...track.branches]){
  for(let s=4;s<lane.length;s+=6+rng0()*13){
   const q=lane.sample(s),dx=Math.cos(q.yaw),dz=-Math.sin(q.yaw);
   const w=lane.halfWidthAt?.(s)??track.width;
   for(const sign of [-1,1]){
    const distance=sign*(w+10+24*rng0());
    const x=q.x+distance*dx,z=q.z+distance*dz;
    basin.vertexAt(x,z,p);
    const slope=Math.hypot(p.dx,p.dz);
    if(p.y<q.y+1.28||slope<.30||slope>1.24||water.flooded(x,p.y,z))continue;
    const size=Math.min(.76+1.1*rng0(),(clearance(x,z)-4.1)/10.96);
    if(size<.53)continue;
    const angle=Math.atan2(-p.dx,-p.dz)+(rng0()-.5)*.46;
    const id=Math.floor(rng0()*3),ht=[9.82,6.32,9.82][id];
    // A survey cut has an open back. Sink both sawn sides into the actual
    // slope, following its toe, and reject shelves above convex spurs.
    const radius=[8.35,6.57,6.26][id]*size;
    const hx=radius*Math.cos(angle),hz=-radius*Math.sin(angle);
    const low=Math.min(p.y,floor(x-hx,z-hz),floor(x+hx,z+hz));
    if(p.y-low>.61*size*ht)continue;
    // A second slope bound rejects convex toes whose centre alone looked
    // fairly flat. A ten metre scan cannot drape over a vertical drop.
    const ax=radius*.56*Math.sin(angle),az=radius*.56*Math.cos(angle);
    if(Math.abs(floor(x+ax,z+az)-floor(x-ax,z-az))>radius*1.28)continue;
    out.push({x,z,id,size,angle,roll:(rng0()-.5)*.27});
   }
  }
 }
 return out;
}

async function installSchist(T,group,options){
 const {track,basin,clearance,water,low}=options;
 const forms=['headland','undercut','rib'];
 const assets=await Promise.all(forms.map(id=>loadScannedOutcrop(T,id,{low})));
 const shared=assets[0].material.clone();
 shared.vertexColors=true;
 shared.color.setRGB(2.52,2.85,3.18);shared.envMapIntensity=.51;
 shared.aoMapIntensity=.61;
 shared.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
   float ylLuma=dot(diffuseColor.rgb,vec3(.2126,.7152,.0722));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.97,.90)*ylLuma,.68);
   diffuseColor.rgb=vec3(.044,.041,.038)+min(diffuseColor.rgb,vec3(.28));`);
 };
 shared.name='Yunling / fractured gorge and exposed slate';
 shared.normalScale.setScalar(.91);
 const out=[];
 for(const seat of rockShelves(track,basin,clearance,water)){
  const o=new T.Mesh(beddedScan(T,assets[seat.id],seat,basin.groundY),shared);
  o.name='Yunling / embedded '+forms[seat.id];
  o.matrixAutoUpdate=false;
  o.receiveShadow=true;
  group.add(o);out.push(o);
 }
 return camera=>{
  for(const o of out){
   const d=camera.position.distanceToSquared(o.geometry.boundingSphere.center);
   o.visible=d<(low?300:510)**2;o.castShadow=!low&&d<78*78;
  }
 };
}

async function installFans(T,group,options){
 const {track,basin,clearance,water,low}=options;
 const assets=await loadOutcrops(T,{ids:['rocks-01'],low:true});
 const shared=assets[0].material.clone();
 shared.name='Yunling / river cobbles and rockfall';
 shared.color.setHex(0xaebbc8);
 const r=rng(26894),p={},sites=[];
 for(const lane of [track,...track.branches])for(let s=0;s<lane.length;s+=8+r()*21){
  const q=lane.sample(s),side=r()<.5?1:-1,across=(lane.halfWidthAt?.(s)??track.width)+4.9+12*r()**2;
  const count=2+Math.round(r()*6);
  for(let j=0;j<count;j++){
   const along=(r()-.5)*14,offset=side*(across+4.7*(r()-.5));
   const x=q.x+Math.cos(q.yaw)*offset+Math.sin(q.yaw)*along;
   const z=q.z-Math.sin(q.yaw)*offset+Math.cos(q.yaw)*along;
   if(clearance(x,z)<4.36)continue;
   basin.vertexAt(x,z,p);
   if(water.flooded(x,p.y,z))continue;
   const pitch=Math.hypot(p.dx,p.dz),high=clamp(pitch*1.8+q.y*.0028);
   const width=.24+(.55+high*2.72)*r()**2.7;
   if(pitch>.79||clearance(x,z)<4.25+width*.7)continue;
   sites.push({x,y:p.y-width*(.15+.10*pitch),z,width,angle:tau*r(),id:Math.floor(4*r()),color:.76+.38*r()});
  }
 }
 const meshes=assets.map((a,id)=>{
  const mesh=new T.InstancedMesh(a.geometry,shared,72);
  mesh.name='Yunling / glacial cobbles';
  // The draw buffer only contains the camera's current prefix. Supply the
  // settled population (including the branch roads) to the contact grid.
  mesh.userData.rockTransforms=visit=>{
   for(const s of sites)if(id===s.id)visit(place(s));
  };
  mesh.receiveShadow=true;mesh.castShadow=!low;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.frustumCulled=false;
  mesh.count=0;mesh.visible=false;mesh.userData.skyOccluder=false;group.add(mesh);
  return mesh;
 });
 const pose=new T.Object3D(),tone=new T.Color();
 function place(s){
  pose.position.set(s.x,s.y,s.z);pose.rotation.y=s.angle;pose.scale.setScalar(s.width);pose.updateMatrix();
  return pose.matrix;
 }
 let px=Infinity,pz=Infinity;
 return camera=>{
  const {x,z}=camera.position;
  if((x-px)**2+(z-pz)**2<6)return;
  px=x;pz=z;
  for(const o of meshes)o.count=0;
  for(const s of sites){
   const d=(x-s.x)**2+(z-s.z)**2;
   if(d>(Math.min(125,45+s.width*43)*(low?.68:1))**2)continue;
   const m=meshes[s.id];if(m.count>=72)continue;
   m.setMatrixAt(m.count,place(s));m.setColorAt(m.count++,tone.setScalar(s.color));
  }
  for(const o of meshes){
   o.visible=o.count>0;
   if(o.visible){o.instanceMatrix.needsUpdate=true;o.instanceColor.needsUpdate=true;}
  }
 };
}

// Replant only strips entering the neighbourhood. Each root is fitted to
// the rendered triangle normal and kept outside all driveable shoulders.
async function installMeadow(T,group,options){
 const {track,basin,clearance,water,low}=options;
 const url=low?new URL('../bayin/vegetation/graminoids-low.glb',import.meta.url):
  new URL('../bayin/vegetation/graminoids-high.glb',import.meta.url);
 const file=await fetch(url,{signal:AbortSignal.timeout(15000)});
 if(!file.ok)throw Error('Yunling pasture HTTP '+file.status);
 const g=decodeBayinGraminoids(T,await file.arrayBuffer(),low);
 const mat=new T.MeshStandardMaterial({name:'Yunling / sedge, fescue and upland needle grass',vertexColors:true,
   color:0xd6dda4,side:T.DoubleSide,forceSinglePass:true,roughness:.95,envMapIntensity:.41});
 const blocks=[],active=new Map();
 for(const lane of [track,...track.branches])for(let s=0;s<lane.length;s+=28){
  const {x,z}=lane.sample(s+14);
  blocks.push({id:blocks.length,lane,s,x,z});
 }
 const models=new Map();
 const families=['fescue','needle','meadow','sedge'];
 for(const f of families)for(const level of low?['mid','far']:['near','mid','far']){
  const size=level==='near'?768:level==='mid'?1408:2560;
  const m=new T.InstancedMesh(g.get(f+'-0-'+level),mat,size);
  m.name='Yunling / '+f+' '+level;m.frustumCulled=false;m.receiveShadow=true;
  m.userData.skyOccluder=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);
  m.count=0;m.visible=false;group.add(m);
  models.set(f+level,m);
 }
 const pose=new T.Object3D(),p={},up=new T.Vector3(0,1,0),n=new T.Vector3(),tilt=new T.Quaternion();
 function plant(block){
  const {lane,s}=block,r=rng(31799+block.id),out=[];
  for(let i=0;i<(low?127:295);i++){
   const d=s+28*r();if(d>lane.length)continue;
   const q=lane.sample(d);
   const across=(r()<.5?1:-1)*((lane.halfWidthAt?.(d)??track.width)+4.12+21*r()**2.76);
   const x=q.x+Math.cos(q.yaw)*across,z=q.z-Math.sin(q.yaw)*across;
   if(clearance(x,z)<3.6)continue;
   basin.vertexAt(x,z,p);
   const grade=Math.hypot(p.dx,p.dz);
   const drift=.61+.17*Math.sin(z*.27+x*.13)+.14*Math.sin(.49*x-.33*z)+.13*Math.cos(z*.075);
   if(grade>.72||water.flooded(x,p.y,z)||r()>drift+.15-.39*grade)continue;
   const family=p.y<39&&p.hab<.51?'sedge':p.hab>.58?'needle':p.y>136?'fescue':'meadow';
   const ht=.75+.82*r()+.45*drift;
   const breadth=.96+1.4*r();
   pose.position.set(x,p.y-.048-.045*grade,z);
   pose.quaternion.setFromAxisAngle(up,tau*r());
   pose.quaternion.premultiply(tilt.setFromUnitVectors(up,n.set(-p.dx,1,-p.dz).normalize()));
   pose.scale.set(breadth,ht,breadth);pose.updateMatrix();
   out.push({x,z,mat:pose.matrix.clone(),family});
  }
  return out;
 }
 let lastX=Infinity,lastZ=Infinity;
 return camera=>{
  const {x,z}=camera.position;
  if((x-lastX)**2+(z-lastZ)**2<3.61)return;
  lastX=x;lastZ=z;
  const radius=low?62:96;
  for(const b of blocks){
   const d=(x-b.x)**2+(z-b.z)**2;
   if(d>(radius+45)**2)active.delete(b);
   else if(!active.has(b))active.set(b,plant(b));
  }
  for(const mesh of models.values())mesh.count=0;
  for(const row of active.values())for(const site of row){
   const d=(x-site.x)**2+(z-site.z)**2;
   if(d>radius*radius)continue;
   const level=!low&&d<18*18?'near':d<(low?25:38)**2?'mid':'far';
   const mesh=models.get(site.family+level);
   if(mesh.count<mesh.instanceMatrix.count)mesh.setMatrixAt(mesh.count++,site.mat);
  }
  for(const mesh of models.values()){
   mesh.visible=mesh.count>0;
   if(mesh.visible){
    mesh.instanceMatrix.clearUpdateRanges();
    mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);mesh.instanceMatrix.needsUpdate=true;
   }
  }
 };
}

export async function installVerge(T,group,options){
 const updates=await Promise.all([installSchist(T,group,options),installFans(T,group,options),installMeadow(T,group,options)]);
 return camera=>{for(const update of updates)update(camera);};
}
