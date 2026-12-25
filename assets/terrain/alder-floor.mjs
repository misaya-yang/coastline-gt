// Capped glacial cobbles, multi-age sword ferns and decay patches belonging
// to Alder Mill. All contact geometry uses the ground visible to the tyres.
import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from './coastal-scans.mjs';
import {alderCreek,alderWater} from './alder-ridge.mjs';
import {forestHabitat} from './forest-habitat.mjs';

const colors={
 fern:[0x9bb192,0x8d9c74,0xa5af8e,0x919e79,0xb3ba90],
 stone:[0x909683,0x8b8f87,0xa1a296,0x8e988a,0xa2a295],
 grass:[0xa0a785,0xb2a781,0xa5aa8a,0xb1a38b,0x939d72]
};
const erraticGroups=[
 [275,1,22,45],[533,-1,25,48],[666,1,23,50],
 [814,-1,21,44],[1032,1,25,53],[1201,-1,23,44],
 [1444,-1,30,62],[1625,1,24,54],[1894,-1,28,58],[1939,-1,20,32],
 [1967,-1,24,38],[1990,1,24,56]
];
const rand=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const mix=(lo,hi,t)=>lo+(hi-lo)*t;

export function alderFloorSites(track,ground,datum,landmarks,trees,dead,low=false){
 const root=rand(2550433),out={fern:[],stone:[],grass:[]},patches=[];
 const stations=Array.from({length:62},(_,i)=>track.sample(track.length*i/62));
 const left=Math.min(...stations.map(p=>p.x))-73,right=Math.max(...stations.map(p=>p.x))+73;
 const front=Math.min(...stations.map(p=>p.z))-73,back=Math.max(...stations.map(p=>p.z))+73;
 const tiles=new Map(),key=(x,z)=>Math.floor(x/20)+4096*Math.floor(z/20);
 for(const tree of trees){
  const k=key(tree.x,tree.z),tile=tiles.get(k)??[];
  tile.push(tree);tiles.set(k,tile);
 }
 function canopy(x,z){
  let cover=0;
  const i=Math.floor(x/20),j=Math.floor(z/20);
  for(let z0=j-1;z0<=j+1;z0++)for(let x0=i-1;x0<=i+1;x0++){
   for(const tree of tiles.get(x0+4096*z0)??[]){
    const radius=1.8+(tree.width??tree.height*.60)*.33;
    const d=((x-tree.x)**2+(z-tree.z)**2)/(radius**2);
    cover=Math.max(cover,1-d);
   }
  }
  return cover;
 }
 function inspect(x,z,waterAllowed){
  const hit=datum.near(x,z);
  if(!hit||hit.d<track.width+3.3||hit.d>72)return null;
  if(landmarks?.sawmill&&Math.hypot(x-landmarks.sawmill.x,z-landmarks.sawmill.z)<24)return null;
  const y=ground(x,z),dx=(ground(x+.56,z)-ground(x-.56,z))/1.12,dz=(ground(x,z+.56)-ground(x,z-.56))/1.12;
  const grade=Math.hypot(dx,dz),inlet=Math.abs(z-alderCreek(x)),level=alderWater(x);
  if(!Number.isFinite(y)||grade>1.08||y<level+(waterAllowed?-.29:.17)&&inlet<8.4)return null;
  return {x,y,z,dx,dz,grade,d:hit.d,s:hit.s,inlet,level,shade:canopy(x,z)};
 }
 for(let z=front;z<back;z+=8.7)for(let x=left;x<right;x+=8.7){
  const q=inspect(x+7.2*root(),z+7.2*root(),true);
  if(!q||q.grade>.77)continue;
  const {x:u,y,z:v}=q,p=track.project(u,v),side=Math.sign(p.lateral);
  const stand=forestHabitat(p.s,track.length,side,u,v);
  const channel=Math.min(Math.max(0,1-Math.abs(q.inlet-8.3)/16),Math.max(0,1-(y-q.level)/4.7));
  const drain=(ground(u-3,v)+ground(u+3,v)+ground(u,v-3)+ground(u,v+3))*.25-y;
  const fallen=dead.some(d=>Math.hypot(d.x-u,d.z-v)<7.5);
  const wet=channel>.31||drain>.23&&q.shade>.1;
  const clear=stand.density<.45;
  const tissue=.55+.45*Math.cos(.095*u+.31*Math.sin(.07*v)) * Math.sin(.097*v-.03*u);
  const chance=.06+.31*(wet?1:0)+.40*q.shade+.19*(fallen?1:0)+.15*tissue;
  if(root()>chance||patches.some(p=>(p.x-u)**2+(p.z-v)**2<(wet?7.8:9.8)**2))continue;
  patches.push(q);
  const axis=q.grade>.08?Math.atan2(q.dz,q.dx)+Math.PI*.5:root()*2*Math.PI;
  const along=Math.cos(axis),across=Math.sin(axis),length=mix(1.67,5.3,root()),width=mix(.86,2.5,root());
  const n=wet?12:fallen?9:clear?6:8;
  for(let j=0;j<n;j++){
   const a=j*2.399963+.62*root(),r=Math.sqrt(root());
   const t=Math.cos(a)*r*length,k=Math.sin(a)*r*width;
   const stone=j===0||channel>.36&&j%3===0;
   const g=inspect(u+along*t-across*k,v+across*t+along*k,stone);
   if(!g||g.grade>(stone?1.03:.78)||Math.abs(g.y-y)>2.1)continue;
   const scale=stone?mix(.41,wet?1.42:1.23,root()**1.44):mix(.26,wet?.97:.82,root()**.93);
   const kind=stone?'stone':'fern';
   const list=out[kind];
   if(list.some(p=>(p.x-g.x)**2+(p.z-g.z)**2<(stone?1.18:.48)**2))continue;
   const tint=colors[kind][(root()*colors[kind].length)|0],yaw=root()*Math.PI*2;
   list.push({...g,y:g.y-(stone?.13:.064)*scale,scale,yaw,tint,type:(root()*3)|0,low:j%2===0});
  }
 }
 // Meltwater sorted the fine soil between bigger, more widely spaced
 // erratics. These pockets interrupt the plain slope below openings.
 for(const [s,side,lo,hi] of erraticGroups){
  let seat;
  for(let i=0;i<29;i++){
   const p=track.sample(s+(root()-.5)*35),d=side*mix(lo,hi,root());
   const q=inspect(p.x+Math.cos(p.yaw)*d,p.z-Math.sin(p.yaw)*d,true);
   if(!q||q.grade>.88||q.grade<.11||q.inlet<9)continue;
   const pocket=ground(q.x-3,q.z)+ground(q.x+3,q.z)+ground(q.x,q.z-3)+ground(q.x,q.z+3)-4*q.y;
   const score=pocket*.16+root()*.36-(q.shade*.3)-q.grade*.25;
   if(!seat||score>seat.score)seat={...q,score};
  }
  if(!seat)continue;
  for(let i=0;i<10;i++){
   const a=root()*Math.PI*2,r=i?mix(2.9,8.5,root()):0;
   const q=inspect(seat.x+Math.cos(a)*r,seat.z+Math.sin(a)*r,true);
   const scale=i===0?mix(1.95,3.20,root()):mix(.42,1.31,root()**2);
   if(!q||q.grade>1.01||out.stone.some(p=>Math.hypot(q.x-p.x,q.z-p.z)<(scale+p.scale)*.72))continue;
   if((tiles.get(key(q.x,q.z))??[]).some(t=>Math.hypot(q.x-t.x,q.z-t.z)<scale*.66+.50))continue;
   const color=colors.stone[(root()*colors.stone.length)|0];
   out.stone.push({...q,y:q.y-.29*scale,scale,yaw:root()*Math.PI*2,tint:color,type:(root()*3)|0,low:i%3===0});
  }
 }
 // Windthrow gaps and cutovers carry taller tufts. The lower wooded
 // shelves favour ferns, leaving quieter patches of duff around trunks.
 if(!low){
  const next=rand(1601001);
  for(let z=front;z<back;z+=5.8)for(let x=left;x<right;x+=5.8){
   const q=inspect(x+5.4*next(),z+5.4*next(),false);
   if(!q||q.shade>.62||q.grade>.91||q.d<track.width+5.2)continue;
   const p=track.project(q.x,q.z),stand=forestHabitat(p.s,track.length,Math.sign(p.lateral),q.x,q.z);
   const opening=.5+.5*Math.sin(q.x*.058+1.8*Math.sin(q.z*.04))*Math.cos(q.z*.086-.5*Math.sin(q.x*.09));
   const draw=(ground(q.x-2,q.z)+ground(q.x+2,q.z)+ground(q.x,q.z-2)+ground(q.x,q.z+2))*.25-q.y;
   const damp=draw>.24||q.inlet<20&&q.y<q.level+3.3;
   const meadow=opening*opening*(1-stand.density);
   if(next()>.09+meadow*.82+opening*.31+(damp?.22:0)-q.shade*.37)continue;
   const angle=q.grade>.17?Math.atan2(q.dz,q.dx)+Math.PI*.5:next()*Math.PI*2;
   const u=Math.cos(angle),v=Math.sin(angle),length=mix(2.5,5.3,next()),count=damp?13:8;
   for(let i=0;i<count;i++){
    const along=(next()-.5)*length,across=(next()-.5)*1.35;
    const h=inspect(q.x+u*along-v*across,q.z+v*along+u*across,false);
    if(!h||h.grade>1.01||h.d<track.width+4.9)continue;
    const scale=mix(.23,damp?.69:.53,next()**1.5);
    const tint=colors.grass[(next()*colors.grass.length)|0];
    out.grass.push({...h,y:h.y-.033,scale,tint,yaw:next()*Math.PI*2});
   }
  }
 }
 return low?{fern:out.fern.filter(row=>row.low),stone:out.stone.filter(row=>row.low),grass:[]}:out;
}

const pool=new WeakMap();
function load(T){
 if(pool.has(T))return pool.get(T);
 const make=filename=>fetch(new URL('./regions/'+filename,import.meta.url),{signal:AbortSignal.timeout(17000)})
  .then(r=>r.ok?r.arrayBuffer():Promise.reject(Error(filename+' HTTP '+r.status)))
  .then(raw=>decodeCoastalGeometry(T,raw));
 const ready=Promise.all([
  make('akina-fern.geo'),coastalTexture(T,'regions/akina-fern-color.webp'),
  make('akina-moss-a.geo'),make('akina-moss-b.geo'),make('akina-moss-c.geo'),
  coastalTexture(T,'regions/akina-moss-color.webp'),coastalTexture(T,'regions/akina-moss-normal.webp',false)
 ]);
 pool.set(T,ready);ready.catch(()=>pool.delete(T));return ready;
}
const grassPool=new WeakMap();
function loadGrass(T){
 if(grassPool.has(T))return grassPool.get(T);
 const load=Promise.all([
  fetch(new URL('./grass-small.geo',import.meta.url),{signal:AbortSignal.timeout(17000)})
   .then(r=>r.ok?r.arrayBuffer():Promise.reject(Error('grass-small.geo HTTP '+r.status)))
   .then(raw=>decodeCoastalGeometry(T,raw)),
  coastalTexture(T,'verge-grass.webp')
 ]);
 grassPool.set(T,load);load.catch(()=>grassPool.delete(T));return load;
}
export function mountAlderFloor(T,group,sites,low){
 const p=new T.Object3D(),tint=new T.Color(),up=new T.Vector3(0,1,0),axis=new T.Vector3(),rotation=new T.Quaternion();
 const bins=[],last=new T.Vector3(Infinity,Infinity,Infinity),sphere=new T.Sphere(),view=new T.Quaternion(),
  cameraMatrix=new T.Matrix4(),frustum=new T.Frustum();
 let lastCamera=null,dead=false,material=[];
 const grass=low||!canLoadCoastal()?Promise.resolve(null):loadGrass(T).catch(e=>{
  console.warn('Alder clearing grasses unavailable',e);return null;
 });
 const ready=canLoadCoastal()?Promise.all([load(T),grass]).then(([[leaf,leafMap,...stones],swards])=>{
  if(dead)return;
  const edge=new T.MeshStandardMaterial({map:leafMap,roughness:.88,envMapIntensity:.33,
   alphaTest:.285,alphaToCoverage:!low,side:T.DoubleSide,forceSinglePass:true});
  const stone=new T.MeshStandardMaterial({map:stones[3],normalMap:stones[4],
   roughness:.94,envMapIntensity:.30,normalScale:new T.Vector2(.69,.69)});
  material=[edge,stone];
  const plants=[['fern',leaf,edge],...stones.slice(0,3).map(g=>['stone',g,stone])];
  if(swards){
   const meadow=new T.MeshStandardMaterial({map:swards[1],roughness:.95,envMapIntensity:.27,
    alphaTest:.30,alphaToCoverage:true,side:T.DoubleSide,forceSinglePass:true});
   plants.push(['grass',swards[0],meadow]);material.push(meadow);
  }
  for(const [kind,geo,m] of plants){
   if(!geo.boundingBox)geo.computeBoundingBox();
   const bottom=geo.boundingBox.min.y;
   const desired=kind!=='stone'?geo.boundingBox.max.y-bottom:
    geo.boundingBox.getSize(new T.Vector3()).length()*.70;
   const type=bins.length-1,source=sites[kind].filter(s=>kind!=='stone'||s.type===type);
   const mesh=new T.InstancedMesh(geo,m,source.length),rows=[];
   mesh.name='Alder understory / '+(kind==='grass'?'photographed clearing grasses':kind==='fern'?'scanned sword fern':'scanned mossy stone '+type);
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   mesh.frustumCulled=false;mesh.visible=false;mesh.receiveShadow=true;mesh.count=0;
   mesh.castShadow=false;
   for(const s of source){
    const factor=s.scale/Math.max(.12,desired);
    const slope=kind==='stone'?.83:.45;
    axis.set(-slope*s.dx,1,-slope*s.dz).normalize();
    p.quaternion.setFromUnitVectors(up,axis).multiply(rotation.setFromAxisAngle(up,s.yaw));
    p.position.set(s.x,s.y-bottom*factor,s.z);
    const spread=kind==='grass'?factor*1.29:kind==='fern'?factor*.91:factor*1.07;
    p.scale.set(spread,factor,spread*1.09);p.updateMatrix();
    rows.push({...s,center:new T.Vector3(s.x,s.y+s.scale*.40,s.z),matrix:p.matrix.clone(),
     shade:tint.setHex(s.tint).multiplyScalar(.88+.16*(1.-s.shade)).clone()});
   }
   group.add(mesh);bins.push({kind,mesh,rows});
  }
  last.set(Infinity,Infinity,Infinity);
  if(lastCamera)update(lastCamera);
 }).catch(e=>console.warn('Alder bank plants unavailable',e)):Promise.resolve();
 function update(camera){
  if(!camera?.position||dead)return;
  lastCamera=camera;
  if(last.distanceToSquared(camera.position)<6&&(!camera.quaternion||1-Math.abs(view.dot(camera.quaternion))<.002))return;
  last.copy(camera.position);if(camera.quaternion)view.copy(camera.quaternion);
  if(camera.isCamera){camera.updateMatrixWorld();frustum.setFromProjectionMatrix(cameraMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));}
  for(const {kind,mesh,rows} of bins){
   let n=0;
   const reach=kind==='grass'?79:kind==='stone'?low?53:98:low?52:87;
   for(const s of rows){
    const d=last.distanceToSquared(s.center);
    if(d>reach**2||d>18**2&&camera.isCamera&&!frustum.intersectsSphere(sphere.set(s.center,s.scale*1.4)))continue;
    mesh.setMatrixAt(n,s.matrix);mesh.setColorAt(n,s.shade);n++;
   }
   mesh.visible=n>0;mesh.count=n;
   if(n){mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;}
  }
 }
 return {ready,update,dispose(){
  dead=true;
  for(const {mesh} of bins){group.remove(mesh);mesh.dispose();}
  for(const m of material)m.dispose();
 }};
}
