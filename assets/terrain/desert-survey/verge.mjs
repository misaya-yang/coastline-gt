import {redMesaApronMouths} from './aprons.mjs';
import {plantWashGroves,washGroves} from './groves.mjs';
import {loadPlants,mountPlantBatches} from '../mesa-flora/index.mjs';
import {ephedraModels} from '../mesa-flora/ephedra.mjs';
import {loadJunipers} from '../mesa-flora/juniper.mjs';
import {redMesaPiedmont,piedmontBatches,piedmontCommunities,piedmontRocks,exposedBenchSurface} from './alluvial-fans.mjs';
import {redMesaSurfaceReady} from './banks.mjs';
import {noteCanopy} from '../../../src/render/ground-cover.mjs';
import {loadOutcrops} from '../mesa-outcrops/loader.mjs';
import {visitGrandShoulderPlants} from './grand-shoulders.mjs';

const turn=Math.PI*2;
const RNG=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const mix=(a,b,t)=>a+(b-a)*t;
// Small communities from the rim to the caliche fans. The exposed interval
// beyond the water tower remains open, with no continuous landscaped hedge.
const sectors=[
 {start:0,end:145,pace:17,offset:18,loose:.91},
 {start:155,end:355,pace:21,offset:28,loose:.61},
 {start:363,end:671,pace:16,offset:35,loose:.85},
 {start:685,end:1030,pace:26,offset:32,loose:.48},
 {start:1048,end:1460,pace:23,offset:29,loose:.61},
 {start:1477,end:1770,pace:19,offset:41,loose:.73},
 {start:1786,end:2120,pace:16,offset:35,loose:.87},
 {start:2135,end:2431,pace:20,offset:30,loose:.66}
];
const hues={
 scrub:[0xa4ad8c,0xbeb99a,0xacb183,0xc9bb92,0xafae88],
 grass:[0xd9cfad,0xbcb596,0xccc19b,0xe1cda0],
 wood:[0x9c8a71,0xb8a992,0xa58f6d]
};
function locate(track,s,d){
 const road=track.sample(s);
 const u=Math.cos(road.yaw),v=Math.sin(road.yaw);
 return {x:road.x+u*d,z:road.z-v*d,road};
}
function siteMeasurements(ground,x,z,size){
 const y=ground(x,z);
 const e=ground(x+size,z),w=ground(x-size,z),n=ground(x,z-size),s=ground(x,z+size);
 const dx=(e-w)/(2*size),dz=(s-n)/(2*size);
 const grade=Math.hypot(dx,dz);
 const pocket=((e+w+s+n)/4-y)/size;
 return {y,dx,dz,grade,pocket};
}
const key=(x,z)=>Math.floor(x/2)+65536*Math.floor(z/2);

export function redMesaVergeSites({track,datum,ground,profile,low}){
 const random=RNG(195522),rows=[],roots=new Map();
 const spacing=(x,z,r)=>{
  const id=key(x,z);
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++){
   if(roots.get(id+i+j*65536)?.some(q=>((q.x-x)**2+(q.z-z)**2)<Math.max(r,q.space)**2))return false;
  }
  const p=roots.get(id)??[];
  p.push({x,z,space:r});
  roots.set(id,p);
  return true;
 };
 function plant(x,z,species,loose,outer=false,foot){
  const hit=datum.near(x,z),g=siteMeasurements(ground,x,z,1.8);
  if(hit.d<track.width+5.4||hit.d>(outer?163:99)||g.grade>1.09||g.y>hit.y+(outer?85:23))return;
  const sc=species==='scrub'?mix(.42,1.61,random()**1.53):species==='grass'?
   mix(.18,.64,random()**1.31):mix(.106,.23,random());
  const height=sc*mix(.77,1.07,loose+.24*Math.max(0,g.pocket));
  if(!spacing(x,z,species==='scrub'?.66+height*.46:species==='grass'?.39:.81))return;
  const settle=species==='scrub'?Math.min(.18,g.grade*.13):species==='grass'?.036:.092;
  const {y,dx,dz}=g,aspect=mix(.78,1.23,random()),yaw=random()*turn;
  const shades=hues[species],color=shades[Math.floor(random()*shades.length)];
  rows.push({x,z,species,height,y:(foot??y)-settle,variant:species==='wood'?0:Math.floor(3*random()),dx,dz,aspect,yaw,color});
 }
 for(const zone of sectors)for(const side of [-1,1]){
  const end=Math.min(zone.end,track.length-9);
  for(let s=zone.start+9;s<end;s+=zone.pace*mix(.73,1.58,random())){
   let best;
   // Sample the actual stony bank. Prefer safe deposits where the wash
   // slows and deposits fine sediment. Avoid crests and dry escarpments.
   for(let i=0;i<9;i++){
    const a=locate(track,s+(random()-.5)*13,side*(track.width+mix(6,zone.offset,random()**1.42)));
    const g=siteMeasurements(ground,a.x,a.z,3);
    const hit=datum.near(a.x,a.z);
    if(hit.d<track.width+5.8||g.grade>.96||g.y>a.road.y+13)continue;
    const score=.58*random()+Math.min(.59,g.pocket*2.5)-g.grade*.34;
    if(!best||score>best.score)best={...a,...g,score};
   }
   if(!best||best.score<.22||random()>.27+.66*zone.loose)continue;
   const band=mix(2.5,7.2,random())*(.63+.63*zone.loose);
   const slopeAngle=Math.atan2(best.dz,best.dx)+Math.PI;
   const neighbors=1+Math.floor(mix(3,10,zone.loose)*mix(.78,1.28,random()));
   for(let k=0;k<neighbors;k++){
    const a=slopeAngle+k*2.399963+mix(-.4,.4,random());
    const r=band*Math.sqrt(random());
    const species=k%4===0&&random()<.84?'scrub':k===0&&random()<.23?'wood':'grass';
    if(low&&species==='grass'&&k%3===2)continue;
    plant(best.x+Math.cos(a)*r,best.z+Math.sin(a)*r,species,zone.loose);
   }
   if(best.pocket>.07&&random()>.44)plant(best.x,best.z,'scrub',zone.loose);
  }
 }
 // Wider shelter patches form below embankments and around the alluvial
 // shoulders. Scatter the largest scrub inside the first pocket and keep
 // the ground exposed between its outliers.
 for(const [station,offset,length,depth] of [
  [57,-17,14,5.5],[95,17,18,7.1],[165,29,22,13],[224,-24,16,11],[396,18,16,6],
  [520,25,25,15],[837,-25,19,9],[1061,31,21,14],[1692,-22,15,10],
  [1810,-17,21,9],[1850,17,15,9],[2070,-25,24,13],[2392,19,12,7]]){
  const n=low?13:21;
  for(let j=0;j<n;j++){
   const t=random()*2-1,s=station+t*length;
   const {x,z}=locate(track,s,offset+(random()-.4)*depth*(1-.68*Math.abs(t)));
   plant(x,z,j%4===0?'grass':'scrub',1.06);
  }
 }
 // Turn broad NIR canopy patches into individual scrub where the camera
 // still resolves their form. The bare red-rock faces remain open.
 if(profile){
  const read={},candidates=[],gap=low?12:9;
  for(let z=-449;z<495;z+=gap)for(let x=-402;x<431;x+=gap){
   const px=x+gap*random(),pz=z+gap*random();
   const measured=profile(px,pz,read);
   if(measured.weight<.72||measured.canopy<.23||measured.grade>1.05)continue;
   const hit=datum.near(px,pz);
   if(hit.d<27||hit.d>(low?98:151)||hit.y<=0)continue;
   candidates.push({x:px,z:pz,cover:measured.canopy,rank:random()*(.34+measured.canopy)});
  }
  candidates.sort((a,b)=>b.rank-a.rank);
  for(const {x,z,cover} of candidates.slice(0,low?160:440)){
   plant(x,z,'scrub',.89+cover*.32,true);
   if(!low&&cover>.45)plant(x+(random()-.5)*8,z+(random()-.5)*8,'scrub',.91,true);
  }
 }
 visitGrandShoulderPlants(track,ground,datum,low,plant);
 return rows;
}
const fans=[
 [60,1,30,28,5],[143,-1,37,27,4],[295,1,39,24,7],[405,1,52,34,8],
 [587,-1,32,37,10],[720,1,28,27,6],[875,-1,31,51,6],[1204,-1,32,37,6],
 [1394,1,28,23,9],[1536,1,41,36,8],[1765,-1,29,38,11],[1874,1,32,33,7],
 [2082,-1,36,29,9],[2318,1,41,44,10]
];

// A few mouths below the resistant beds, including the elevated return bend.
// Follow the drawn surface downhill. Stones spread laterally where a chute
// reaches the shallower apron and stop at the engineered cut.
const mouths=[
 [-373,-10],[-369,18],[-352,167],
 [-238,393],[-190,436],[-147,429],[53,-269],[63,-221],[68,-195],
 [42,-185],[-218,67],[-190,120]
];
export function clastTrains(ground,datum,track,low){
 const rand=RNG(943141),sites=[];
 for(const [headX,headZ] of [...mouths,...redMesaApronMouths()]){
  let x=headX,z=headZ;
  const bearing=rand()-.5;
  for(let j=0;j<9;j++){
   const {dx,dz,grade}=siteMeasurements(ground,x,z,3.6);
   if(grade<.068||datum.near(x,z).d<track.width+11)break;
   const u=-dx/grade,v=-dz/grade;
   const reach=1.68+2.44*rand(),slip=(.42+rand())*bearing;
   x+=u*reach-v*slip;z+=v*reach+u*slip;
   const scatter=(rand()-.5)*(4+j*1.3),px=x-v*scatter,pz=z+u*scatter;
   const s=siteMeasurements(ground,px,pz,1.45);
   // Matching sediment is split into a few coherent caprock blocks and
   // progressively smaller fragments on the wider, gentler lower fan.
   const width=(.72+rand()**2*3.6)*(1-.058*j)*(.76+.24*Math.min(1,grade));
   const turn=Math.atan2(u,v)+1.1*(rand()-.5);
   const variant=Math.floor(rand()*4);
   if(s.grade>1.32||datum.near(px,pz).d<track.width+6+width||low&&width<2.47)continue;
   sites.push({...s,x:px,z:pz,width,turn,variant});
  }
 }
 return sites;
}

// Fallen sheets sorted at the rim of the same channels as the large blocks.
// Share the survey's small-rock tier and texture set. Orient the longest
// exposed side across the slope, bedding each sheet in the actual terrain.
export function spreadScree(T,group,geometry,material,ground,datum,track,low){
 const sectors=new Map(),rand=RNG(221309);
 const temp=new T.Object3D(),up=new T.Vector3(0,1,0),n=new T.Vector3(),q=new T.Quaternion();
 const colors=[0x97694e,0x7e5240,0xb7815f,0x965d44,0x6b4736].map(c=>new T.Color(c));
 for(const src of clastTrains(ground,datum,track,low)){
  const count=low?3:8;
  for(let i=0;i<count;i++){
   const u=rand()*2-1,v=rand(),d=src.width*(.41+2.3*v);
   const x=src.x+d*Math.sin(src.turn+u),z=src.z+d*Math.cos(src.turn+u);
   const w=(.29+rand()**2*1.48)*(.95-.52*v);
   if(datum.near(x,z).d<track.width+6+w)continue;
   const g=siteMeasurements(ground,x,z,.38*w);
   if(g.grade>1.19||g.pocket<-.16)continue;
   n.set(-g.dx,1,-g.dz).normalize();
   temp.quaternion.setFromUnitVectors(up,n).multiply(q.setFromAxisAngle(up,src.turn+1.57+u*.74));
   temp.scale.set(w*(.42+.39*rand()),w*(.43+.36*rand()),w);
   temp.position.set(x,g.y-.065*w,z);
   temp.updateMatrix();
   const k=Math.floor(x/135)+':'+Math.floor(z/135);
   if(!sectors.has(k))sectors.set(k,[]);
   sectors.get(k).push([temp.matrix.clone(),colors[(i+src.variant)%colors.length]]);
  }
 }
 for(const items of sectors.values()){
  const mesh=new T.InstancedMesh(geometry,material,items.length);
  mesh.name='Red Mesa / bedding-plane scree';
  mesh.receiveShadow=true;
  items.forEach(([m,c],i)=>{mesh.setMatrixAt(i,m);mesh.setColorAt(i,c);});
  mesh.computeBoundingSphere();group.add(mesh);
 }
}
async function washFragments(T,group,{track,ground,low,datum,wet}){
 const scans=await loadOutcrops(T,{ids:['rocks-01'],low:true,far:false});
 const tint=new T.Color(),rot=new T.Quaternion(),temp=new T.Object3D();
 const axis=new T.Vector3(0,1,0),normal=new T.Vector3();
 const rand=RNG(181473);
 const colors=wet?[0xa78970,0xbda28a,0x95826f,0xb99573]:[0xb9a18a,0xdec6aa,0xb5a091,0xd6bca1];
 const selected=scans.map(scan=>({...scan,mat:scan.material.clone()}));
 for(const scan of selected){
  scan.mat.name='Red Mesa / calibrated arroyo fragments';
  scan.mat.normalScale.multiplyScalar(.77);
  scan.mat.envMapIntensity=wet?.34:.52;
  scan.mat.roughness=wet?.86:.95;
  scan.mat.side=T.FrontSide;
 }
 const clusters=new Map();
 // The same scanned stones and material are shared with the smaller deposits.
 // Partition the long slopes separately so rearward trains are frustum culled.
 for(const site of clastTrains(ground,datum,track,low)){
  // The fragmented bed already supplies the fine gravel. Reserve the
  // multi-thousand-triangle stone scans for individually legible blocks.
  if(site.width<1.56)continue;
  const {x,z,y,turn,width,dx,dz,variant}=site,scan=selected[variant];
  normal.set(-dx,1,-dz).normalize();
  temp.quaternion.setFromUnitVectors(axis,normal).multiply(rot.setFromAxisAngle(axis,turn));
  temp.position.set(x,y-.27*width*scan.geometry.boundingBox.max.y,z);
  temp.scale.set(width,width*.93,width*1.19);
  temp.updateMatrix();
  const k=variant+'/slope/'+Math.floor(x/190)+'/'+Math.floor(z/190);
  if(!clusters.has(k))clusters.set(k,{scan,items:[],slope:true});
  const pigment=tint.setHex(colors[variant]).clone().multiply(new T.Color(.72,.64,.54));
  clusters.get(k).items.push([temp.matrix.clone(),pigment]);
 }
 for(const [s,side,offset,length,count] of fans){
  for(let i=0;i<(low?count-2:count);i++){
   const phase=rand()*2-1;
   const width=mix(2,11,Math.abs(phase));
   const {x,z,road}=locate(track,s+phase*length,side*(offset+(rand()-.61)*width));
   const near=datum.near(x,z);
   const g=siteMeasurements(ground,x,z,1.1);
   if(g.grade>.95||near.d<track.width+5.3||g.y>road.y+19)continue;
   const n=Math.floor(rand()*selected.length),scan=selected[n];
   const size=mix(.19,1.27,rand()**2.51);
   const yaw=road.yaw+(rand()-.5)*2.7;
   const rise=scan.geometry.boundingBox.max.y*size;
   temp.position.set(x,g.y-Math.min(.54*rise,.05+.16*g.grade*size),z);
   normal.set(-g.dx*.69,1,-g.dz*.69).normalize();
   temp.quaternion.setFromUnitVectors(axis,normal).multiply(rot.setFromAxisAngle(axis,yaw));
   temp.scale.set(size*mix(.82,1.19,rand()),size,size*mix(.85,1.24,rand()));
   temp.updateMatrix();
   const k=n+':'+Math.floor(s/142);
   if(!clusters.has(k))clusters.set(k,{scan,items:[]});
   clusters.get(k).items.push([temp.matrix.clone(),tint.setHex(colors[(i+n)%4]).clone()]);
  }
 }
 for(const {scan,items,slope} of clusters.values()){
  const mesh=new T.InstancedMesh(scan.geometry,scan.mat,items.length);
  mesh.name=slope?'Red Mesa / fallen caprock':'Red Mesa / scanned arroyo clasts';
  mesh.receiveShadow=true;mesh.castShadow=Boolean(slope&&!low);
  items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,color);});
  mesh.computeBoundingSphere();
  group.add(mesh);
 }
}

// The higher-shelter plateau juniper has denser laterals below the exposed
// woody tips. Preserve each fork, UV island and handedness in both LODs.
function riparianCrowns(T,forms,low){
 const copies=new Map(),center=new T.Vector3(),q=new T.Vector3();
 for(const form of forms)for(const [tier,parts] of form.lod.entries()){
  for(const [part,mesh] of parts.entries()){
   const src=mesh.material;
   if(!copies.has(src)){
    const m=src.clone();
    m.onBeforeCompile=src.onBeforeCompile;
    m.customProgramCacheKey=src.customProgramCacheKey;
    if(part){m.color.setRGB(1.15,1.09,.90);m.alphaTest=.19;}
    else m.color.setRGB(.50,.40,.32);
    copies.set(src,m);
   }
   mesh.material=copies.get(src);
  }
  const g=parts[1].geo,p=g.attributes.position,stride=low||tier?6:9;
  for(let k=0;k<p.count;k+=stride){
   center.set(0,0,0);
   for(let j=k;j<k+stride;j++)center.add(q.fromBufferAttribute(p,j));
   center.multiplyScalar(1/stride);
   const width=1.49+.22*Math.sin(k*.581),sag=.046+.023*Math.cos(k*.218);
   for(let j=k;j<k+stride;j++){
    q.fromBufferAttribute(p,j).sub(center);
    p.setXYZ(j,center.x+width*q.x,center.y+1.45*q.y-sag,center.z+width*q.z);
   }
  }
  g.computeBoundingBox();g.computeBoundingSphere();
 }
 return forms;
}

export async function installRedMesaVerge(T,group,{track,datum,ground,profile,low,weather}){
 const env={track,datum,ground,profile,low},wet=weather==='rain';
 const modelJob=loadPlants(T,'geometry.json',low);
 const treeJob=loadJunipers(T,low).then(forms=>riparianCrowns(T,forms,low)).catch(()=>[]);
 const talusJob=loadOutcrops(T,{ids:['rocks-01'],low:true,far:false})
  .then(scans=>piedmontRocks(T,scans,low,wet)).catch(()=>[]);
 const field=redMesaPiedmont(env);
 const toes=piedmontBatches(T,group,env,field);
 if(!toes.length)field.surface=ground;
 const upland=washGroves(env);
 const [models,trees,stones]=await Promise.all([modelJob,treeJob,talusJob]);
 // The regional loader starts banks and vegetation together. Root fitting
 // must wait for the actual high/low bank mesh, even on a warm cache.
 await redMesaSurfaceReady(group)?.catch(()=>null);
 const edge=track.branchById?.get('painted-shelf');
 const shelf=edge?await import('../choices/desert.mjs'):null;
 // Root the haul-road deposits in the fitted faces before sampling the
 // colony heights. This consumes the survey once, including on cache hits.
 shelf?.install(T,group,env);
 field.surface=exposedBenchSurface(group,field.surface);
 const rows=redMesaVergeSites({...env,ground:field.surface});
 rows.push(...piedmontCommunities(env,field,rows));
 shelf?.shelfDeposits(rows,edge,field.surface,low);
 const distant=[];
 for(const tree of upland){
  const {x,z,h,w,yaw,tint,kind}=tree;
  if(!trees.length||datum.near(x,z).d>(low?86:126)){
   distant.push(tree);continue;
  }
  const dx=field.surface(x+.5,z)-field.surface(x-.5,z);
  const dz=field.surface(x,z+.5)-field.surface(x,z-.5);
  if(Math.hypot(dx,dz)>1.04||field.surface(x,z)>ground(x,z)+7.4)continue;
  const woody=kind<3||h>2.45;
  rows.push({x,z,y:field.surface(x,z)-.075-.12*Math.hypot(dx,dz),dx,dz,
   species:woody?'juniper':'scrub',height:woody?h*.81:h*.82,variant:kind%3,
   aspect:.65+.32*w/h,yaw,color:tint<.44?0xb1a877:0xcabe9c});
 }
 const plantJob=mountPlantBatches(T,group,rows,{low,label:'Red Mesa / arid roadside plant communities',
  ground:field.surface,models:[...models,...trees,...ephedraModels(T,low),...stones],
  ranges:{scrub:low?104:169,grass:low?49:72,wood:51,tea:low?71:107,juniper:low?148:226,
   talus:low?82:121,stone:low?111:151},
  tiers:{scrub:23,grass:14,wood:18,tea:26,juniper:41,talus:31,stone:28}});
 const [plants,rocks,groves]=await Promise.allSettled([
  plantJob,washFragments(T,group,{track,ground:field.surface,datum,low,wet}),
  plantWashGroves(T,group,{ground,profile,datum,low,sites:distant})
 ]);
 if(groves.status==='rejected')console.warn('Optional Red Mesa upland stands unavailable',groves.reason);
 if(rocks.status==='rejected')console.warn('Optional Red Mesa wash fragments unavailable',rocks.reason);
 if(plants.status==='rejected')throw plants.reason;
 // Plant polygons replace the original flat bright leaves at the same
 // road edges. The cactus landmarks and high mesa silhouettes are retained.
 for(const child of [...group.children])if(child.name.startsWith('Red Mesa dry wash /'))group.remove(child);
 for(const p of rows)if(p.species==='scrub'||p.species==='juniper')
  noteCanopy(group,p.x,p.z,'bush',1.73*p.height,p.height);
 return plants.value;
}
