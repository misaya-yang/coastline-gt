// Capped glacial cobbles, multi-age sword ferns and decay patches belonging
// to Alder Mill. All contact geometry uses the ground visible to the tyres.
import {canLoadCoastal,coastalTexture,decodeCoastalGeometry} from './coastal-scans.mjs';
import {alderCreek,alderWater} from './alder-ridge.mjs';
import {forestHabitat} from './forest-habitat.mjs';
import {alderSkirtMesh,alderSedgeMesh} from './woodland-v98/forest-skirts.mjs';
import {lightFoliage} from '../../src/render/foliage-light.mjs';
import {alderWithin} from './woodland-v98/alder-spacing.mjs';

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
// Shelves below retaining stands and draws exposed by the wider forest
// bend. Alternate continuous fern colonies with short, broken sedges in
// the sun gaps. Distances are along the original forest service road.
const moistShelves=[
 [276,1,21,18],[408,1,25,19],[538,-1,26,24],[642,-1,27,19],
 [803,-1,31,15],[912,1,25,19],[1052,1,30,19],[1169,1,18,17],
 [1397,-1,30,20],[1640,1,25,17],[1842,-1,26,18]
];
const divideShelves=[
 [738,1,30,18],[1005,-1,27,18],[1273,-1,32,17],[1420,1,32,16],
 [1482,-1,36,16],[1610,1,37,15],[1915,1,27,17],[2152,-1,25,17],
 [2360,1,31,16],[2554,-1,33,18],[2870,1,32,18],[3019,1,29,17],
 [3312,-1,24,16],[3699,-1,26,17],[3940,1,35,19],[4092,-1,26,17],
 [4205,1,30,17],[4247,-1,31,18],[4468,1,30,16],[4752,-1,35,17],
 [5120,1,26,18],[5435,-1,35,19],[5710,1,34,17],[6020,-1,28,16],[6615,1,30,18]
];
// Gravel kicked out of cuts and puddles in the ditch has short, sorted
// tails. Leave those openings between the larger forest-floor colonies.
const classicAprons=[[634,1,31],[1031,-1,25],[1204,1,19],[1392,1,20],[1661,-1,22]];
const divideAprons=[[1469,-1,39],[1908,1,42],[1947,-1,37],[2388,1,27],[4206,-1,32],
 [5108,1,39],[5151,-1,34],[5605,1,42],[5653,-1,33],[6035,1,31]];
const divideMeadows=[
 [2340,1,69,26],[2748,1,61,24],[3580,-1,57,27],
 [5310,1,82,32],[5515,-1,54,24],[6610,1,63,25]
];
const rand=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const mix=(lo,hi,t)=>lo+(hi-lo)*t;

export function alderFloorSites(track,ground,datum,landmarks,trees,dead,low=false){
 const root=rand(2550433),out={fern:[],stone:[],grass:[]},patches=[];
 const patchNear=alderWithin(patches,16),logNear=alderWithin(dead,12);
 const planted={fern:alderWithin(out.fern),stone:alderWithin(out.stone),grass:alderWithin(out.grass)};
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
  const fallen=logNear(u,v,7.5);
  const wet=channel>.31||drain>.23&&q.shade>.1;
  const clear=stand.density<.45;
  const tissue=.55+.45*Math.cos(.095*u+.31*Math.sin(.07*v)) * Math.sin(.097*v-.03*u);
  const chance=.06+.31*(wet?1:0)+.40*q.shade+.19*(fallen?1:0)+.15*tissue;
  if(root()>chance||patchNear(u,v,wet?7.8:9.8))continue;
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
   if(planted[kind](g.x,g.z,stone?1.18:.48))continue;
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
 for(const [station,side,length] of track.layout==='grand'?divideAprons:classicAprons){
  const seed=rand(station*5939+17653),p=track.sample(station);
  const rx=Math.cos(p.yaw),rz=-Math.sin(p.yaw),sx=Math.sin(p.yaw),sz=Math.cos(p.yaw);
  const count=low?15:27;
  for(let i=0;i<count;i++){
   const u=seed(),v=seed(),d=side*(track.width+4.7+u*3.2+v*v*9.8);
   const n=(seed()-.50)*length*(.51+.50*v);
   const pos=inspect(p.x+d*rx+n*sx,p.z+d*rz+n*sz,true);
   if(!pos||pos.grade>.81)continue;
   const size=mix(.18,1.05,seed()**2.9)*(.60+.43*v);
   if(planted.stone(pos.x,pos.z,.29+.52*size))continue;
   out.stone.push({...pos,y:pos.y-.23*size,scale:size,yaw:p.yaw+(seed()-.5)*2.55,
    tint:colors.stone[Math.floor(seed()*colors.stone.length)],type:Math.floor(seed()*3),low:i%3===0});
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
 // Several wet benches have established clonal colonies, unlike the
 // isolated recent seedlings across the cut. Follow the actual contour
 // and leave the engineered shoulder open all the way through the bend.
 for(const [station,side,span,distance] of track.layout==='grand'?divideShelves:moistShelves){
  const seed=rand(station*3089+3277);
  for(let i=0;i<(low?18:42);i++){
   const q=track.sample(station+(seed()-.5)*span*2);
   const pocket=Math.sin(i*2.399963);
   const d=side*(distance+(seed()-.5)*10+pocket*1.25);
   const h=inspect(q.x+Math.cos(q.yaw)*d,q.z-Math.sin(q.yaw)*d,false);
   if(!h||h.grade>.95||h.d<track.width+5.35)continue;
   const y=ground(h.x,h.z);
   const hollow=(ground(h.x+2.9,h.z)+ground(h.x-2.9,h.z)+ground(h.x,h.z+2.9)+ground(h.x,h.z-2.9))*.25-y;
   const kind=!low&&h.shade<.20&&hollow<.26&&i%3===0?'grass':'fern';
   const interval=kind==='fern'?.83:.59;
   if(planted[kind](h.x,h.z,interval))continue;
   const scale=kind==='fern'?mix(.39,1.16,seed()**.80):mix(.30,.67,seed());
   const tint=colors[kind][Math.floor(seed()*colors[kind].length)];
   out[kind].push({...h,y:y-.063*scale,scale,tint,yaw:seed()*Math.PI*2,low:true});
  }
 }
 if(!low&&track.layout==='grand')for(const [station,side,span,distance] of divideMeadows){
  const seed=rand(station*9241);
  for(let i=0;i<105;i++){
   const along=(seed()-.5)*span*2,d=side*(distance+mix(-11,23,seed()));
   const p=track.sample(station+along),x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
   const h=inspect(x,z,false);
   if(!h||h.grade>.74||h.shade>.30||h.d<track.width+5.2)continue;
   const weave=Math.sin(x*.12+.46*Math.sin(z*.17))*Math.cos(z*.091+x*.043);
   if(weave<-.38||planted.grass(x,z,Math.sqrt(.68)))continue;
   const scale=mix(.32,.83,seed()**1.28);
   out.grass.push({...h,y:h.y-.07*scale,scale,yaw:seed()*Math.PI*2,
    tint:colors.grass[Math.floor(seed()*colors.grass.length)]});
  }
 }
 return low?{fern:out.fern.filter(row=>row.low),stone:out.stone.filter(row=>row.low),grass:[]}:out;
}

const pool=new WeakMap();
export function loadAlderFloorScans(T){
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
export function mountAlderFloor(T,group,sites,low,leafAtlas=null){
 const p=new T.Object3D(),tint=new T.Color(),up=new T.Vector3(0,1,0),axis=new T.Vector3(),rotation=new T.Quaternion();
 const tileSize=36,tileKey=(i,j)=>i+4096*j;
 const bins=[],last=new T.Vector3(Infinity,Infinity,Infinity),sphere=new T.Sphere(),view=new T.Quaternion(),
  cameraMatrix=new T.Matrix4(),frustum=new T.Frustum();
 let lastCamera=null,dead=false,material=[];
 const skirtMeshes=[];
 const grass=low||!canLoadCoastal()?Promise.resolve(null):loadGrass(T).catch(e=>{
  console.warn('Alder clearing grasses unavailable',e);return null;
 });
 const ready=canLoadCoastal()?Promise.all([loadAlderFloorScans(T),grass,leafAtlas]).then(([[leaf,leafMap,...stones],swards,branches])=>{
  if(dead)return;
  const edge=new T.MeshStandardMaterial({map:leafMap,roughness:.88,envMapIntensity:.50,
   alphaTest:.285,alphaToCoverage:!low,side:T.DoubleSide,forceSinglePass:true});
  const stone=new T.MeshStandardMaterial({map:stones[3],normalMap:stones[4],
   roughness:.94,envMapIntensity:.30,normalScale:new T.Vector2(.69,.69)});
  material=[edge,stone];
  const plants=[['fern',leaf,edge],...stones.slice(0,3).map(g=>['stone',g,stone])];
  if(swards){
   const meadow=new T.MeshStandardMaterial({map:swards[1],roughness:.95,envMapIntensity:.27,
    alphaTest:.30,alphaToCoverage:true,side:T.DoubleSide,forceSinglePass:true});
   plants.push(['grass',swards[0],meadow]);material.push(meadow);
   if(sites.sedge){
    const tuft=alderSedgeMesh(T);
    const sedge=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.91,envMapIntensity:.49});
    skirtMeshes.push(tuft);
    material.push(sedge);
    plants.push(['sedge',tuft,sedge]);
   }
  }
  if(sites.sword&&sites.brush){
   const mat=edge.clone();
   mat.vertexColors=true;
   mat.alphaTest=.23;
   const sword=alderSkirtMesh(T,false,low),brush=alderSkirtMesh(T,true,low);
   const broadleaf=mat.clone();
   broadleaf.map=branches;
   material.push(mat,broadleaf);
   skirtMeshes.push(sword,brush);
   plants.push(['sword',sword,mat]);
   if(branches)plants.push(['brush',brush,broadleaf]);
  }
  // Ground-level rosettes receive sky on both sides. Bias towards a
  // hemisphere about the root rather than the normal of a flat tip.
  for(const m of material)if(m!==stone){
   lightFoliage(T,m,{center:.019,spread:.78,transmission:.28});
  }
  for(const [kind,geo,m] of plants){
   if(!geo.boundingBox)geo.computeBoundingBox();
   const bottom=geo.boundingBox.min.y;
   const desired=kind!=='stone'?geo.boundingBox.max.y-bottom:
    geo.boundingBox.getSize(new T.Vector3()).length()*.70;
   const type=bins.length-1,source=sites[kind].filter(s=>kind!=='stone'||s.type===type);
   const tiles=new Map(),poses=new Float32Array(source.length*19);
   const mesh=new T.InstancedMesh(geo,m,source.length);
   mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(source.length*3),3).setUsage(T.DynamicDrawUsage);
   let cursor=0;
   mesh.name='Alder understory / '+(kind==='sword'?'sword fern bank':kind==='brush'?'understory brush':kind==='sedge'?'ditch sedge':kind==='grass'?'photographed clearing grasses':kind==='fern'?'scanned sword fern':'scanned mossy stone '+type);
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   mesh.frustumCulled=false;mesh.visible=false;mesh.receiveShadow=true;mesh.count=0;
   mesh.castShadow=!low&&(kind==='sword'||kind==='brush');
   for(const s of source){
    const factor=s.scale/Math.max(.12,desired);
    const slope=kind==='stone'?.83:kind==='sedge'?.78:.45;
    axis.set(-slope*s.dx,1,-slope*s.dz).normalize();
    p.quaternion.setFromUnitVectors(up,axis).multiply(rotation.setFromAxisAngle(up,s.yaw));
    p.position.set(s.x,s.y-bottom*factor,s.z);
    const spread=kind==='grass'?factor*1.29:kind==='fern'?factor*.91:factor*1.07;
    p.scale.set(spread,factor,spread*1.09);p.updateMatrix();
    const key=tileKey(Math.floor(s.x/tileSize),Math.floor(s.z/tileSize));
    if(!tiles.has(key))tiles.set(key,[]);
    p.matrix.toArray(poses,cursor);
    tint.setHex(s.tint).multiplyScalar(.88+.16*(1.-(s.shade??0))).toArray(poses,cursor+16);
    tiles.get(key).push({at:cursor,center:new T.Vector3(s.x,s.y+s.scale*.40,s.z),scale:s.scale});
    cursor+=19;
   }
   if(kind==='stone')mesh.userData.rockTransforms=visit=>{
    const matrix=new T.Matrix4();
    for(let i=0;i<poses.length;i+=19)visit(matrix.fromArray(poses,i));
   };
   group.add(mesh);bins.push({kind,mesh,tiles,poses,slots:[]});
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
  for(const {kind,mesh,tiles,poses,slots} of bins){
   let n=0,dirty=false;
   const reach=kind==='sedge'?57:kind==='grass'?79:kind==='stone'?low?53:98:kind==='brush'||kind==='sword'?low?49:76:low?52:87;
   const x0=Math.floor((last.x-reach)/tileSize),x1=Math.floor((last.x+reach)/tileSize);
   const z0=Math.floor((last.z-reach)/tileSize),z1=Math.floor((last.z+reach)/tileSize);
   for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    for(const s of tiles.get(tileKey(x,z))??[]){
     const d=last.distanceToSquared(s.center);
     if(d>reach**2||d>18**2&&camera.isCamera&&!frustum.intersectsSphere(sphere.set(s.center,s.scale*1.4)))continue;
     const i=n++;
     if(slots[i]===s.at)continue;
     slots[i]=s.at;dirty=true;
     for(let k=0;k<16;k++)mesh.instanceMatrix.array[i*16+k]=poses[s.at+k];
     for(let k=0;k<3;k++)mesh.instanceColor.array[i*3+k]=poses[s.at+16+k];
    }
   }
   mesh.visible=n>0;mesh.count=n;
   // An inventory spans the whole road. Only upload the changing visible prefix.
   if(n&&dirty)for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
    attr.clearUpdateRanges();
    attr.addUpdateRange(0,n*attr.itemSize);
    attr.needsUpdate=true;
   }
  }
 }
 return {ready,update,dispose(){
  dead=true;
  for(const {mesh} of bins){group.remove(mesh);mesh.dispose();}
  for(const m of material)m.dispose();
  for(const geo of skirtMeshes)geo.dispose();
 }};
}
