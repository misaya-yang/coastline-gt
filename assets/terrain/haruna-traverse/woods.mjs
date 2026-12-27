import {registerTrunks} from '../../../src/world/solid-trunks.mjs';
import {loadHarunaWoods} from '../haruna-flora/models.mjs';
import {lightFoliage} from '../../../src/render/foliage-light.mjs';
import {noteCanopy} from '../../../src/render/ground-cover.mjs';
import {standTransitions} from '../../../src/world/stand-transition.mjs';
import {shadeHarunaCanopy} from '../haruna-cedar.mjs';
import {coastalTexture} from '../coastal-scans.mjs';
import {installHarunaWoods} from '../haruna-woods.mjs';
import {installHarunaRidgeWoods} from '../haruna-ridge-woods.mjs';

const cap=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const yaw=2*Math.PI;
function cover(x,z){
 return .49+.21*Math.sin(.019*x+.013*z)+.14*Math.cos(.021*z-.028*x)+.11*Math.sin(.084*x-.071*z);
}

// Both lanes and the widened junction are inside the spatial index. An
// exact segment test prevents a cedar on a branch from straddling the cut.
export function laneIndex(track){
 const cells=new Map(),key=(i,j)=>i+4096*j,step=42;
 for(const lane of [track,...track.branches]){
  const n=Math.ceil(lane.length/4);
  let a=lane.sample(0);
  for(let i=0;i<n;i++){
   const s=lane.length*i/n,b=lane.sample(lane.length*(i+1)/n);
   const entry={s,x:a.x,z:a.z,dx:b.x-a.x,dz:b.z-a.z,h:a.y,dh:b.y-a.y,
    width:lane.halfWidthAt?.(s)??track.width,main:lane===track};
   entry.r=1/(entry.dx**2+entry.dz**2||1);
   const ix=Math.floor(a.x/step),iz=Math.floor(a.z/step);
   for(let u=ix-4;u<=ix+4;u++)for(let v=iz-4;v<=iz+4;v++){
    const k=key(u,v);let bucket=cells.get(k);
    if(!bucket)cells.set(k,bucket=[]);
    bucket.push(entry);
   }
   a=b;
  }
 }
 const query=(x,z,r={})=>{
  const list=cells.get(key(Math.floor(x/step),Math.floor(z/step)));
  let best=156;
  r.s=-1;r.y=0;r.main=false;
  if(list)for(const a of list){
   const u=x-a.x,v=z-a.z;
   if(u*u+v*v>(best+14)**2)continue;
   const t=cap((u*a.dx+v*a.dz)*a.r);
   const margin=Math.hypot(u-t*a.dx,v-t*a.dz)-a.width;
   if(margin>=best)continue;
   best=margin;r.s=a.s;r.y=a.h+t*a.dh;r.main=a.main;
  }
  r.d=best;
  return r;
 };
 query.roads=[track,...track.branches];
 return query;
}

function clearing(x,z){
 // Sight lines towards the central col, the water, and the lower hairpins.
 return (x> -600&&x< -230&&z>182&&z<594)||
  (x> -490&&x< -270&&z>698&&z<960)||
  (x>312&&x<618&&z>420&&z<689)||
  (x> -214&&x<232&&z>806&&z<1048)||
  (x> -281&&x<331&&z> -1120&&z< -362);
}

export function planTraverseWoods(field,index,low,reservations=[]){
 const rng=random(442368),sites=[],glade=[],far=[],point={},q={};
 const grid=new Map(),cell=(i,j)=>i+j*4096;
 function separate(x,z,r){
  const i=Math.floor(x/8),j=Math.floor(z/8);
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++){
   const local=grid.get(cell(a,b));if(!local)continue;
   for(const site of local)if((site.x-x)**2+(site.z-z)**2<((site.r+r)*.5)**2)return false;
  }
  const k=cell(i,j);if(!grid.has(k))grid.set(k,[]);
  grid.get(k).push({x,z,r});return true;
 }
 function safe(x,z){
  return reservations.every(v=>(x-v.x)**2+(z-v.z)**2>v.radius**2);
 }
 const step=low?9.9:8.4;
 for(let j=-1420;j<1430;j+=step)for(let i=-1250;i<1250;i+=step){
  const x=i+rng()*step,z=j+rng()*step;
  if(index(x,z,q).d<6.9||!safe(x,z))continue;
  const {y,dx,dz,hab}=field.vertexAt(x,z,point);
  const slope=Math.hypot(dx,dz);
  if(y<27.47||slope>1.42)continue;
  const valley=clearing(x,z);
  const opening=valley&&((q.main&&y<q.y+.15*q.d)||q.d<42);
  const sow=cover(x,z),tall=cover(x+113,z-61);
  if(opening&&q.d<90&&rng()<(x< -169&&z< -243?.48:.90))continue;
  const density=cap(.53+.87*sow-.39*slope+.32*hab-(y>570?.33:0));
  if(rng()>density)continue;
  const species=cap(tall+.09*hab-.2*slope-.08+(.23*rng()-.11));
  const kind=species>.51?(rng()>.31?3:4):species<.13?1:rng()>.54?0:2;
  const height=(kind>=3?12+13*rng():6.8+10*rng())*(1-.43*cap((slope-.61)*1.6))*(opening?.77:1);
  const width=height*(kind>=3?.59+.22*rng():.82+.23*rng());
  if(q.d<Math.max(7.3,.58*width+1.6))continue;
  const a=Math.min(y,field.ground(x+.45,z),field.ground(x-.45,z),field.ground(x,z-.45),field.ground(x,z+.45))-.075;
  const gold=.61*cover(x-40,z+9)+.18*hab+.21*rng();
  const tint=rng();
  if(q.d>142){
   if(rng()<(low?.36:.19))continue;
   far.push({x,y:a,z,h:height,width:width*1.27,kind:kind>=3?kind-3:2+kind%2,
    yaw:rng()*yaw,tint,density});
  }else if(separate(x,z,height*.23+1.1)){
   sites.push({x,y:a,z,kind,height,width,angle:rng()*yaw,tint,gold,gap:q.d});
  }
 }
 // Add an asymmetric inner row and fern / bamboo groups below mature stands.
 // Openings are on the drop side. The uphill wall carries the broken canopy.
 for(const lane of index.roads){
  for(const side of [-1,1])for(let s=4;s<lane.length-2;s+=3.7+rng()*4.5){
   const p=lane.sample(s),c=Math.cos(p.yaw),u=-Math.sin(p.yaw);
   const width=lane.halfWidthAt?.(s)??6.2;
   const spacing=width+8.3+9*rng();
   const x=p.x+side*c*spacing,z=p.z+side*u*spacing;
   const {y,dx,dz,hab}=field.vertexAt(x,z,point);
   const slope=Math.hypot(dx,dz),seed=cover(x,z);
   if(!safe(x,z)||y<27.5||index(x,z,q).d<7.4)continue;
   const down=y<p.y-.22;
   const open=down&&clearing(x,z);
   if(!open&&rng()<.35+seed*.56&&slope<1.12&&separate(x,z,4.5)){
    const cedar=rng()<.43+.24*seed;
    const h=cedar?12+12*rng():7+9*rng();
    sites.push({x,y:y-.13-.38*slope,z,kind:cedar?(rng()<.72?3:4):Math.floor(rng()*3),
     height:h,width:Math.min((q.d-1.3)*1.46,h*(cedar?.68:.88)),angle:rng()*yaw,
     gold:.75*cover(x-40,z+9)+.25*rng(),tint:rng(),gap:q.d});
   }
   const saplings=low?2:4;
   for(let a=0;a<saplings;a++){
    const d=width+4.92+rng()*(a>1?13:4.7),v=(rng()-.5)*10.1;
    const px=p.x+side*c*d-u*v,pz=p.z+side*u*d+c*v;
    if(!safe(px,pz)||index(px,pz,q).d<4.37)continue;
    const t=field.vertexAt(px,pz,point);
    if(t.y<27.21||Math.hypot(t.dx,t.dz)>1.33)continue;
    const bamboo=rng()<.58||open;
    glade.push({x:px,y:t.y-.072,z:pz,height:(bamboo?.49+.84*rng():1.18+1.84*rng())*(.72+.55*seed),
     aspect:.88+.66*rng(),variant:Math.floor(3*rng()),bamboo,yaw:yaw*rng(),dx:t.dx,dz:t.dz});
   }
  }
 }
 // Riparian colonies follow the actual 26.8-m water contour on both
 // sides of the embankment. Keep the pool visible through the clearings.
 const reeds=random(384176);
 for(let z=-1090;z< -326;z+=4.8)for(let x=-250;x<268;x+=4.8){
  if(cover(x,z)<.39||field.ground(x,z)>29)continue;
  for(let n=0;n<(low?2:5);n++){
   const a=x+reeds()*6,b=z+reeds()*6,t=field.vertexAt(a,b,point);
   if(t.y<26.76||t.y>28.98||index(a,b,q).d<4.5)continue;
   glade.push({x:a,y:t.y-.06,z:b,height:.59+1.05*reeds(),aspect:1.09+.86*reeds(),
    variant:Math.floor(reeds()*3),bamboo:true,yaw:reeds()*yaw,dx:t.dx,dz:t.dz});
  }
 }
 return {sites,glade,far};
}

export async function installStands(T,group,{track,field,index,low,wet,reservations}){
 const {sites,glade,far}=planTraverseWoods(field,index,low,reservations);
 const {high,far:models,leafMap,barkTexture,needleMap}=await loadHarunaWoods(T,{low});
 const bark=await coastalTexture(T,'pine-bark.webp',true,true);
 bark.repeat.set(1,4);
 const wood=[barkTexture,bark].map(map=>new T.MeshStandardMaterial({map,color:0xc5ae95,vertexColors:true,
  roughness:wet?.79:.93,envMapIntensity:.32}));
 const crown=[leafMap,needleMap].map((map,i)=>{
  const m=new T.MeshStandardMaterial({map,alphaTest:i?.23:.27,vertexColors:true,
   side:T.DoubleSide,forceSinglePass:true,alphaToCoverage:!low,roughness:wet?.81:.94,envMapIntensity:.28});
  lightFoliage(T,m,{center:.57,spread:1.88,transmission:i?.28:.44});
  shadeHarunaCanopy(T,m,false,track.day);
  return m;
 });
 const p=new T.Object3D();
 const layers=[],stands=standTransitions(T);
 // Keep all openings fixed in world space while compacting only the current
 // frustum into the two live mesh tiers. Wood and leaves share one transform.
 for(let kind=0;kind<5;kind++){
  const entries=sites.filter(t=>t.kind===kind),conifer=Number(kind>=3);
  for(const t of entries){
   p.position.set(t.x,t.y,t.z);p.rotation.y=t.angle;p.scale.set(t.width,t.height,t.width);p.updateMatrix();
   t.matrix=p.matrix.clone();
   const fall=cap((t.gold-.23)*2.12);
   const shade=.73+.49*t.tint;
   t.colour=conifer?new T.Color(.78+.24*t.tint,.92,.75).multiplyScalar(shade):
    new T.Color(.97+fall*3.84,.79+.33*t.tint-.43*fall,.80-.55*fall).multiplyScalar(shade);
   noteCanopy(group,t.x,t.z,conifer?'pine':'olive',t.width,t.height);
  }
  for(const tier of (low?[1]:[0,1])){
   const parts=(tier?models:high)[kind],n=entries.length;
   const stem=new T.InstancedMesh(parts[0],wood[conifer],n);
   if(tier===(low?1:0))registerTrunks(stem,entries);
   const leaf=new T.InstancedMesh(parts[1],crown[conifer],n);
   leaf.instanceMatrix=stem.instanceMatrix;leaf.instanceMatrix.setUsage(T.DynamicDrawUsage);
   leaf.instanceColor=new T.InstancedBufferAttribute(new Float32Array(3*n),3).setUsage(T.DynamicDrawUsage);
   for(const m of [stem,leaf]){
    m.name='Twin Ridges / '+['oak','maple','hornbeam','sugi','hinoki'][kind]+(m===stem?' / wood':' / sprays');
    m.frustumCulled=false;m.receiveShadow=true;m.castShadow=!tier;
    m.visible=false;m.count=0;group.add(m);
   }
   if(tier&&!low)stem.userData.skyOccluders=leaf.userData.skyOccluders=entries.filter(e=>e.gap<23).map(t=>t.matrix);
   const reach=low?229:354;
   if(tier)stands.fixed([stem,leaf],low?0:42,low?0:53,reach*.86,reach);
   else stands.fixed([stem,leaf],0,0,42,53);
   layers.push({entries,stem,leaf,tier});
  }
 }
 const scrub=installHarunaWoods(T,group,glade,{low});
 const ridge=installHarunaRidgeWoods(T,group,far,low);
 await Promise.all([scrub.ready,ridge.ready]);
 const prev=new T.Vector3(Infinity,0,Infinity),orientation=new T.Quaternion();
 const sphere=new T.Sphere(),view=new T.Frustum(),vp=new T.Matrix4();
 function update(camera,pose){
  const {position:at}=camera;
  if(!camera.isCamera)return;
  stands.prepare(camera,pose);
  if(prev.distanceToSquared(at)<4&&Math.abs(camera.quaternion.dot(orientation))>.99982)return;
  prev.copy(at);orientation.copy(camera.quaternion);
  camera.updateMatrixWorld();view.setFromProjectionMatrix(vp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  scrub.update(camera);ridge.update(camera);
  for(const {entries,stem,leaf,tier} of layers){
   let last=0;
   for(const t of entries){
    const d2=(at.x-t.x)**2+(at.z-t.z)**2;
    if(d2>(low?235:360)**2||(!low&&tier&&d2<40**2))continue;
    const guard=Math.max(2,stands.ahead(t.x,t.z));
    if(!tier&&d2>(53+guard)**2)continue;
    sphere.center.set(t.x,t.y+t.height*.48,t.z);
    sphere.radius=t.height*.81+7+guard;
    if(d2>45*45&&!view.intersectsSphere(sphere))continue;
    stem.setMatrixAt(last,t.matrix);leaf.setColorAt(last,t.colour);last++;
   }
   stem.count=leaf.count=last;stem.visible=leaf.visible=!!last;
   if(!last)continue;
   for(const a of [stem.instanceMatrix,leaf.instanceColor]){
    a.clearUpdateRanges();a.addUpdateRange(0,last*a.itemSize);a.needsUpdate=true;
   }
  }
 }
 return {update,counts:[sites.length,far.length,glade.length]};
}
