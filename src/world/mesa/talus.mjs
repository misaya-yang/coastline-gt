// Follow the rendered 3DEP surface below the escarpments. The angular debris
// uses the existing CC0 Poly Haven scans listed in mesa-outcrops/CREDITS.md.
import {rockEnvelope,rockSeater,talusTrace} from './rock-seating.mjs';
import {placeCutbank} from './cutbank.mjs';
import {placeSlopeAprons} from './slope-aprons.mjs';

const belts=[
 {x0:-770,x1:12,z0:510,z1:1148,high:31,low:22},
 {x0:-286,x1:-64,z0:63,z1:485,high:14,low:9}
];
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const mix=(a,b,t)=>a+(b-a)*t;

function gradient(ground,x,z,step=4){
 const dx=(ground(x+step,z)-ground(x-step,z))/(2*step);
 const dz=(ground(x,z+step)-ground(x,z-step))/(2*step);
 return {dx,dz,slope:Math.hypot(dx,dz)};
}

function sources(field,belt,low,random){
 const {ground}=field,step=low?15:12,candidates=[];
 for(let z=belt.z0;z<belt.z1;z+=step)for(let x=belt.x0;x<belt.x1;x+=step){
  const px=x+step*random(),pz=z+step*random();
  const {dx,dz,slope}=gradient(ground,px,pz);
  if(slope<.28||slope>1.00)continue;
  const y=ground(px,pz);
  if(y<17||(field.near?.(px,pz)?.d??122)<31)continue;
  const ux=dx/slope,uz=dz/slope;
  let rise=0;
  // Find an actual steep source upslope of a walkable apron. Local relief
  // alone would mistake the long alluvium slope and road cuts for rockfall.
  for(const run of [11,23,39]){
   const a=px+ux*run,b=pz+uz*run;
   const pitch=(ground(a+ux*4,b+uz*4)-ground(a-ux*4,b-uz*4))/8;
   const relief=ground(a,b)-y;
   if(pitch>1.28&&relief>8)rise=Math.max(rise,Math.min(2.4,pitch));
  }
  if(rise) candidates.push({x:px,z:pz,score:rise*(.78+random()*.44)});
 }
 candidates.sort((a,b)=>b.score-a.score);
 const selected=[],separation=low?38:31;
 for(const c of candidates){
  if(selected.some(p=>(c.x-p.x)**2+(c.z-p.z)**2<separation**2))continue;
  selected.push(c);
  if(selected.length>=(low?belt.low:belt.high))break;
 }
 return selected;
}

// Cluster scan vertices in normalised metre cells. Retain each source UV
// corner at chart seams, while dropping collapsed and duplicate faces. The
// extended underside keeps a foundation below the coarser distant DEM tiles.
function compactScan(T,scan,cell,foot){
 const source=scan.farGeometry??scan.geometry;
 const p=source.attributes.position,uv=source.attributes.uv,ind=source.index;
 const clusters=new Map(),vertices=[],remap=new Uint16Array(p.count);
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
  const key=((Math.round(x/cell)+32)*64+Math.round(y/cell))*64+Math.round(z/cell)+32;
  let v=clusters.get(key);
  if(!v){v={i:vertices.length,x:0,y:0,z:0,n:0};vertices.push(v);clusters.set(key,v);}
  v.x+=x;v.y+=y;v.z+=z;v.n++;remap[i]=v.i;
 }
 for(const v of vertices){
  v.x/=v.n;v.y/=v.n;v.z/=v.n;
  v.shade=mix(.62,1,clamp(v.y/.28,0,1));
  v.y-=foot*clamp(1-v.y/.16,0,1)**1.7;
 }
 const seen=new Set(),positions=[],coords=[],colours=[];
 for(let k=0;k<ind.count;k+=3){
  const ia=ind.getX(k),ib=ind.getX(k+1),ic=ind.getX(k+2);
  const a=remap[ia],b=remap[ib],c=remap[ic];
  if(a===b||b===c||c===a)continue;
  const first=Math.min(a,b,c),last=Math.max(a,b,c);
  const key=(first*1024+a+b+c-first-last)*1024+last;
  if(seen.has(key))continue;
  seen.add(key);
  for(const i of [ia,ib,ic]){
   const v=vertices[remap[i]];
   positions.push(v.x,v.y,v.z);coords.push(uv.getX(i),uv.getY(i));
   colours.push(v.shade,v.shade*.99,v.shade*.97);
  }
 }
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2));
 geometry.setAttribute('color',new T.Float32BufferAttribute(colours,3));
 geometry.computeVertexNormals();
 geometry.computeBoundingBox();
 return geometry;
}

function compactStyle(T,scan,cell,foot,range,tint,envelopeCells=4){
 const geometry=compactScan(T,scan,cell,foot);
 const material=scan.material.clone();
 material.name='Fruita / sandstone fall '+scan.id;
 material.vertexColors=true;
 material.onBeforeCompile=scan.material.onBeforeCompile;
 material.customProgramCacheKey=scan.material.customProgramCacheKey;
 return {id:scan.id,geometry,material,range,tint,envelope:rockEnvelope(geometry,envelopeCells),
  triangles:geometry.attributes.position.count/3};
}

export function placeTalus(T,group,field,track,rocks,{low=false,contacts}={}){
 const byID=new Map(rocks.map(scan=>[scan.id,scan])),styles=[];
 for(const [id,cell,foot,range,tint] of [
  ['boulder-02',low?.158:.115,.39,1040,[1.12,.88,.75]],
  ['rocks-01-a',low?.224:.190,.44,855,[1.15,.98,.83]],
  ['rocks-01-d',low?.250:.215,.48,680,[1.21,1.01,.85]]
 ]){
  const scan=byID.get(id);
  if(!scan)continue;
  styles.push(compactStyle(T,scan,cell,foot,range,tint));
 }
 if(styles.length!==3||!byID.has('boulder-05')||!byID.has('rocks-01-c'))return {update(){},stats:{batches:0,triangles:0,blocks:0,aprons:0},dispose(){
  for(const style of styles){style.geometry.dispose();style.material.dispose();}
 }};
 // Inside the bend the observer is close enough to resolve the scan's
 // intact chart boundaries. Retain the measured normal and roughness maps
 // here. The coarser clusters are only suitable on the opposite canyon wall.
 const nearby=['boulder-05','boulder-02','rocks-01-c'].map((id,i)=>{
  const scan=byID.get(id);
  const geometry=scan.farGeometry??scan.geometry;
  return {id,geometry,material:scan.material,range:205,tint:styles[i].tint,envelope:rockEnvelope(geometry),
   triangles:geometry.index.count/3};
 });
 const alluvium=styles.map(style=>({...style,range:176}));
 const block=byID.get('boulder-05');
 const slab=compactStyle(T,block,low?.152:.106,.19,172,[1.24,1.09,.97],5);
 slab.material.name='Fruita / fractured sandstone laminations';
 slab.castShadow=false;
 const southCut=[slab,...alluvium.slice(1).map(style=>({...style,range:103,castShadow:false}))];
 const fallHeads=[
  ['cliff-01',.080,.32,[1.14,.99,.91]],
  ['sandstone-face',.087,.39,[1.11,.98,.91]],
  ['cliff-02',.087,.27,[1.13,.98,.90]]
 ].map(([id,cell,foot,tint])=>{
  const scan=byID.get(id);
  return scan?compactStyle(T,scan,cell*(low?1.44:1),foot,low?1010:1260,tint):null;
 });
 const fall=[
  ...fallHeads,{...styles[0],range:low?845:1040},
  {...slab,range:low?790:995,tint:[1.10,.99,.91]},
  {...styles[1],range:low?645:815},{...styles[2],range:low?630:790}
 ];
 // Preserve the source UV seams on small foreground breakaways.
 const bevels=['cliff-01','sandstone-face','cliff-02'].map((id,i)=>{
  const scan=byID.get(id);
  if(!scan)return null;
  const geometry=scan.farGeometry??scan.geometry;
  return {id,geometry,material:scan.material,range:234,tint:[1.11,.98,.88],envelope:rockEnvelope(geometry,8),
   triangles:geometry.index.count/3,castShadow:true};
 });
 const exposed=[...bevels,...nearby.slice(0,1),...southCut];
 const {ground}=field,hero=[];
 for(let station=0;station<=650;station+=25)hero.push(track.sample(station));
 const chunks=new Map(),pose=new T.Object3D(),tilt=new T.Quaternion(),spin=new T.Quaternion();
 const UP=new T.Vector3(0,1,0),normal=new T.Vector3(),colour=new T.Color();
 const seat=rockSeater(T,field);
 const maxTriangles=low?66000:143000;
 let seed=378799,triangles=0,triangleLimit=0,blocks=0,aprons=0;
 function random(){return (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;}

 function place(x,z,size,kind,belt,strike=0){
  const hit=field.near(x,z),clearance=hit?.d??122;
  const westSlope=belt===5,cut=belt===6,head=(westSlope||cut)&&kind<3;
  const thinBeds=belt===4||cut,plate=belt===4&&kind===0||cut&&kind===4;
  if(clearance<(thinBeds?13.8:16)+size*.88)return;
  const style=(cut?exposed:westSlope?fall:thinBeds?southCut:belt===3?alluvium:belt===2?nearby:styles)[kind];
  if(!style||(!cut&&triangles+style.triangles>triangleLimit))return;
  const {dx,dz,slope}=gradient(ground,x,z,head?Math.max(4.1,size*.32):2.6);
  const minSlope=(thinBeds||westSlope)?.052:.16,maxSlope=(thinBeds||head||belt===2)?1.75:1.3;
  if(slope<minSlope||slope>maxSlope)return;
  const y=ground(x,z);
  if(westSlope&&(x<-770||x>-307||z<532||z>906||y<32||y>103))return;
  pose.position.set(x,y-size*(belt===2?.16:belt===3?.14:.058),z);
  const azimuth=cut?strike:plate?strike+(random()-.5)*.69:westSlope?strike:random()*Math.PI*2;
  const slopeShare=cut?.77:head?.49:plate?.72:.60;
  normal.set(-dx*slopeShare,1,-dz*slopeShare).normalize();
  tilt.setFromUnitVectors(UP,normal);
  spin.setFromAxisAngle(UP,azimuth);
  pose.quaternion.multiplyQuaternions(tilt,spin);
  pose.scale.set(size,size*(cut&&head?.49+.21*random():head?.52+.34*random():plate?.34+.20*random():.69+.46*random()),
   size*(head?.70+.31*random():.73+.49*random()));
  pose.updateMatrix();
  if(!seat(pose,style.envelope,{clearance:12.4,buried:.65,limitUp:.065,
   limitDown:.45,minVisible:.054,minimumSupport:.47,maxFrontGap:head?.094:Infinity}))return;
  const cell=westSlope?146:thinBeds?64:belt>=2?117:low?375:300;
  const key=style.id+' / '+belt+' / '+Math.floor(z/cell)+' '+Math.floor(x/cell);
  if(!chunks.has(key))chunks.set(key,{style,rows:[]});
  const mineral=westSlope?.92+.14*random():.88+.25*random();
  colour.setRGB(...style.tint).multiplyScalar(mineral);
  chunks.get(key).rows.push({matrix:pose.matrix.clone(),colour:colour.clone()});
  triangles+=style.triangles;blocks++;
  if(contacts){
   contacts.stamp(x,z,size*.53+.08,size*.38+.08,azimuth,.73);
   const direct=field.lightBoundary?.(x,z)??y;
   if(direct-y<.45){
    contacts.stamp(x-size*.21,z-size*.24,size*.58,size*.29,Math.PI*.25,.57);
   }
  }
  return true;
 }

 for(const [beltId,belt] of belts.entries()){
  triangleLimit=beltId===0?Math.floor(maxTriangles*.58):Math.min(maxTriangles,triangles+Math.ceil(maxTriangles*.17));
  for(const source of sources(field,belt,low,random)){
   let {x,z}=source;
   const range=8+Math.floor(random()*6),width=9+random()*13,begin=blocks;
   for(let n=0;n<range;n++){
    if(triangles>=triangleLimit-160)break;
    const {dx,dz,slope}=gradient(ground,x,z);
    if(slope<.18||slope>1.32)break;
    const ux=dx/slope,uz=dz/slope,t=n/(range-1);
    const gap=hero.reduce((d,p)=>Math.min(d,Math.hypot(p.x-x,p.z-z)),Infinity);
    const detail=clamp((gap-70)/680,0,1);
    // A concentrated surge core spreads farther downslope. Leave gaps
    // between adjacent aprons and keep the block size distribution skewed.
    const spread=2.4+width*t**.8,pieces=low?4:7;
    for(let j=0;j<pieces;j++){
     const bank=(random()<.5?-1:1)*spread*random()**1.86;
     const fore=(random()-.52)*(4.1+3.8*t);
     const sharp=random(),sizeBias=.88+1.19*detail;
     const boulder=j===0&&(n===0||n===4||random()<.16);
     const size=boulder?Math.min(8.2,(1.9+random()*random()*3.3)*sizeBias):
       (.51+1.97*sharp**2.7)*sizeBias*(1.12-.30*t);
     const kind=boulder?0:sharp>.47?1:2;
     place(x+uz*bank+ux*fore,z-ux*bank+uz*fore,size,kind,beltId);
    }
    const advance=4.7+random()*4.9;
    x-=ux*advance;z-=uz*advance;
   }
   if(blocks>begin)aprons++;
  }
 }
 // A fan also forms where cutting into the toe exposed rock above the
 // bend. Arrange it along the direction of drainage through the excavation.
 triangleLimit=maxTriangles+(low?24000:67000);
 for(const [station,sign,scale] of [[561,1,1.2],[526,1,.79],[574,1,1.3],[547,1,.6],[613,1,.91],[132,-1,.57],[489,1,.73],[597,1,1.1]]){
  const drift=(random()-.5)*22;
  for(let i=0;i<(low?5:12);i++){
   const t=random(),centre=track.sample(station+(random()-.5)*(10+25*t)+drift*t);
   const off=sign*(20+31*(1-t)+random()*5);
   const x=centre.x+Math.cos(centre.yaw)*off,z=centre.z-Math.sin(centre.yaw)*off;
   const chunk=i%9===0;
   const size=scale*(chunk?2.2+random()*2.93:.46+random()**2*2.15);
   place(x,z,size,chunk?0:random()>.48?1:2,2);
  }
 }
 // After the road cut, retained rind blocks grade down to rounded gravel.
 // At each exposed bank find the actual side slope and follow its downhill
 // course. Preserve bare dry intervals between concentrated debris fans.
 triangleLimit+=low?9000:15800;
 for(const [station,side,offset,width] of [
  [749,-1,40,9.2],[875,1,33,10.2],[927,1,36,13.4],[1037,-1,51,9.4],
  [1178,1,37,14.5],[1588,1,39,13.1],[1794,1,41,12],
  [1967,-1,48,11],[2034,1,48,14],[2054,-1,30,11.8],[2162,1,40,9.0]]){
  const anchor=track.sample(station);
  const x=anchor.x+side*offset*Math.cos(anchor.yaw),z=anchor.z-side*offset*Math.sin(anchor.yaw);
  for(const {x:a,z:b,ux,uz,t:stage} of talusTrace(field,x,z,{steps:8,stride:3,minClearance:18})){
   for(let k=0;k<(low?2:4);k++){
    const lateral=(k===0?-.3:random()-.5)*width*(.44+1.31*stage);
    const along=(random()-.5)*2.8;
    const dimension=k===0&&stage<.22?1.22+random()*.70:.24+(.62+.37*(1-stage))*random()**2.2;
    place(a+uz*lateral+ux*along,b-ux*lateral+uz*along,dimension,k%3,3);
   }
  }
 }
 // The Chinle cut south of the pass is mostly red mudstone. Only short
 // sandstone lenses shed coherent plates into several separate washes.
 // Use irregular source shoulders and the new field's downhill path, with
 // the sorted coarse fraction stranded upstream of the lower gravel fans.
 for(const [x,z,spread,grain,stride] of [
  [-43,-398,8.7,1.09,3.6],[-93,-407,8.1,1.12,3.7],
  [-124,-390,10.7,1.16,3.6],[-162,-366,7.5,.87,3.3]]){
  let trace=[],rating=-Infinity;
  const clearance=field.near(x,z)?.d??0;
  for(const sample of [-7,0,5]){
   const points=talusTrace(field,x+sample,z+sample*.17,{steps:10,stride,minClearance:14.8});
   if(points.length<4)continue;
   const p=points[points.length-1],run=clearance-(field.near(p.x,p.z)?.d??clearance);
   const score=.66*run+.22*(points[0].y-p.y)+points.length*.33;
   if(run>4&&score>rating){trace=points;rating=score;}
  }
  if(!trace.length)continue;
  const before=blocks,base=triangles,fanBudget=low?1225:3200;
  const strike=Math.atan2(-trace[0].uz,trace[0].ux)+.31*Math.sin(x*.38);
  for(const [i,{x:a,z:b,ux,uz}] of trace.entries()){
   const stage=i/(trace.length-1);
   // Reserve part of each batch for the runout beside the road.
   triangleLimit=base+Math.floor(fanBudget*(.27+.73*(i+1)/trace.length));
   const width=spread*(.27+.71*stage);
   for(let j=0;j<(low?3:5);j++){
    const plate=j===0&&stage<.77&&(i===0||random()>.34);
    const later=(random()+random()-1)*width;
    const down=(random()-.45)*stride*1.48;
    const size=grain*(plate?(.94+1.35*random()**1.45)*(1.06-.38*stage):
     (.18+.65*random()**2)*(1.07-.42*stage));
    place(a+uz*later+ux*down,b-ux*later+uz*down,size,plate?0:1+(j%2),4,strike);
   }
  }
  if(blocks>before)aprons++;
 }
 triangleLimit=triangles+(low?56500:105000);
 aprons+=placeSlopeAprons(field,low,random,(x,z,size,kind,strike)=>place(x,z,size,kind,5,strike));
 aprons+=placeCutbank(field,low,random,(x,z,size,kind,strike)=>place(x,z,size,kind,6,strike));
 if(contacts?.map)contacts.map.needsUpdate=true;

 const batches=[];
 for(const [name,{style,rows}] of chunks){
  const mesh=new T.InstancedMesh(style.geometry,style.material,rows.length);
  mesh.name='Fruita / talus '+name;
  rows.forEach((r,i)=>{mesh.setMatrixAt(i,r.matrix);mesh.setColorAt(i,r.colour);});
  mesh.computeBoundingSphere();
  mesh.userData.mesaDetail=style.range>250;
  mesh.receiveShadow=true;mesh.castShadow=style.castShadow??(style.range<250);
  group.add(mesh);batches.push({mesh,style});
 }
 function update(camera){
  for(const {mesh,style} of batches){
   const sphere=mesh.boundingSphere;
   mesh.visible=sphere.center.distanceTo(camera.position)-sphere.radius<style.range;
  }
 }
 function dispose(){
  for(const {mesh} of batches){group.remove(mesh);mesh.dispose();}
  for(const style of styles){style.geometry.dispose();style.material.dispose();}
  slab.geometry.dispose();slab.material.dispose();
  for(const style of fallHeads)if(style){
   style.geometry.dispose();style.material.dispose();
  }
 }
 return {update,dispose,stats:{batches:batches.length,triangles,blocks,aprons}};
}
