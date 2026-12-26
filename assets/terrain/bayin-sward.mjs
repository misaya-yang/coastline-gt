// Mixed pasture from the compacted edge to the first open terrace. Only
// the neighbourhood of the car owns instance data. The same surveyed roots
// supply the different optical levels, including after a reset or lap.
import {bayinRiverFrame} from '../track/routes.mjs';
import {bayinPools,bayinPoolSpan} from './bayin-alluvium.mjs';

const clamp=x=>Math.min(1,Math.max(0,x));
const random=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const chunk=26;
export function swardBlocks(track,low){
 const sectors=Math.ceil(track.length/chunk),blocks=[];
 const step=track.length/sectors;
 for(let k=0;k<sectors;k++)for(const side of [-1,1]){
  const s=(k+.5)*step,q=track.sample(s),offset=side*(track.width+(low?20:29));
  const x=q.x+Math.cos(q.yaw)*offset,z=q.z-Math.sin(q.yaw)*offset;
  const aspect=.55*Math.sin(x*.0137-z*.0182)+.45*Math.sin(z*.0371+x*.0161);
  const moisture=clamp(.68+.24*aspect-.0061*(q.y-19));
  const species=moisture>.58?'meadow':moisture<.29?'needle':'fescue';
  blocks.push({id:blocks.length,x,z,s,step,side,moisture,species,motif:(k+(side+1)/2)%2});
 }
 return blocks;
}

// The foundation and the batter are their own mesh, often a metre above
// renderedGroundY. Read the exact post-conformance triangles without a
// raycast, never the provisional fill under a loading screen.
export function bayinVergeSeat(track){
 const full=track.root?.children.find(o=>o.userData?.verge&&o.userData.auditMeshOnly);
 const rows=track.root?.children.findLast(o=>o.userData?.vergeSector)?.userData.vergeSector.end;
 if(!full||!rows||!track.vergeConformed)return null;
 const geo=full.geometry,xyz=geo.attributes.position.array,ix=geo.index.array;
 const bands=geo.attributes.position.count/(2*(rows+1)),stride=(bands-1)*6;
 return function seat(s,side,x,z,out){
  const row=Math.floor(s/track.length*rows),base=side<0?0:rows;
  const end=(base+Math.min(rows,row+2))*stride;
  for(let k=(base+Math.max(0,row-1))*stride;k<end;k+=3){
   const a=ix[k]*3,b=ix[k+1]*3,c=ix[k+2]*3;
   const ax=xyz[a],az=xyz[a+2],u=xyz[b]-ax,v=xyz[b+2]-az,t=xyz[c]-ax,w=xyz[c+2]-az;
   const det=u*w-v*t;
   if(Math.abs(det)<1e-7)continue;
   const p=((x-ax)*w-(z-az)*t)/det;
   if(p<0||p>1)continue;
   const q=((z-az)*u-(x-ax)*v)/det;
   if(q<0||p+q>1)continue;
   const y=xyz[a+1],h=xyz[b+1]-y,g=xyz[c+1]-y;
   out.y=y+p*h+q*g;out.dx=(h*w-g*v)/det;out.dz=(g*u-h*t)/det;
   return true;
  }
  return false;
 };
}

// Grouping is continuous in metres across sector boundaries. Short turf
// recovers on the fill outside the wheel strip. Broken windrows follow the
// moister depressions and give way to straw and exposed gravel on the pass.
export function visitSward(block,{track,surface,datum,river,habitat,low,verge},emit){
 const {id,s,step,side}=block;
 const rng=random(Math.imul(id+7301,0x9e3779b1)),profile={},soil=[0,0],bank={},seat={};
 const lanes=low?19:29;
 for(let i=0;i<lanes;i++){
  const along=s+step*((i+.5)/lanes-.5);
  const q=track.sample(along),dx=Math.sin(q.yaw),dz=Math.cos(q.yaw);
  const shelter=.5+.29*Math.cos(q.x*.126+q.z*.079+side)+.21*Math.sin(q.x*.047-q.z*.042);
  const depth=(low?29:39)+(low?14:19)*shelter;
  const vergeEdge=verge?2.03+.29*(1-shelter):3.05;
  // Exposed scallops interrupt the thin line of grass rooted on top of
  // the fill. All stems start beyond the 1.95 m compacted foundation.
  if(verge&&Math.abs(along-river.station)>23){
   const moisture=.52+.29*Math.sin(q.z*.32+q.x*.46)+.24*Math.sin(q.x*.12-q.z*.23);
   const count=Math.floor((low?2.8:4.6)*clamp(moisture+.28*shelter-.12));
   for(let j=0;j<count;j++){
    const across=side*(track.width+2.055+.27*rng());
    const t=(rng()-.5)*step/lanes;
    const x=q.x+dz*across+dx*t,z=q.z-dx*across+dz*t;
    if(!verge(along+t,side,x,z,seat)||Math.hypot(seat.dx,seat.dz)>.85)continue;
    const r=river.at(x,z);
    if(Math.abs(r.u)<712&&Math.abs(r.d)<r.width+1.66)continue;
    const h=(.11+.19*rng())*(.78+.42*moisture);
    emit(x,seat.y-.028,z,h,.31+.26*rng(),seat.dx,seat.dz,clamp(.76*moisture-.19),
     q.yaw+1.2*(rng()-.5),.73+.19*rng());
   }
  }
  let erosion=0,seep=0,next=0;
  for(let start=vergeEdge;start<depth;){
   const stride=(low?.76:.44)+start*(low?.107:.077);
   const offset=side*(track.width+start+stride*rng());
   start+=stride;
   const margin=Math.abs(offset)-track.width;
   // Widen the sampling cells as well as their roots on the outer benches.
   if(margin>14&&rng()>.79||margin>30&&rng()>.64)continue;
   const jitter=(rng()-.5)*step/lanes;
   const x=q.x+dz*offset+dx*jitter,z=q.z-dx*offset+dz*jitter;
   let y=surface(x,z);
   if(!Number.isFinite(y))continue;
   if(margin>=next){
    const site=margin>8?habitat?.(x,z,y,Math.abs(offset),profile):null;
    habitat?.soil?.(x,z,soil);
    erosion=clamp(.81*(site?.incision||0)+.54*(site?.sediment||0)+soil[1]/300);
    seep=Math.max(site?.damp||0,soil[0]/255,.74*(site?.meadowCover||0));
    next=margin+(margin<10?7.8:10.5);
   }
   const rib=.51*Math.sin(.112*x-.207*z+.89*Math.cos(.16*z))+
    .31*Math.cos(.23*x+.38*z)+.18*Math.sin(.73*x+.94*z);
   const exposure=.52*Math.sin(x*.0137-z*.0182)+.48*Math.sin(z*.0371+x*.0161);
   const bare=clamp((margin-11)/32)*(1-.62*seep);
   const moisture=clamp(.63+.27*exposure+.16*rib-.0064*(y-19)+.74*seep-.62*erosion);
   const growth=clamp(.25+.52*moisture+.28*shelter+.52*rib-.67*erosion-.26*bare);
   const fringe=clamp((margin-1.98)/2.32);
   if(rng()>(.48+.44*growth+.17*rib-.25*bare)*(.76+.24*fringe))continue;
   const distance=datum.near(x,z).d-track.width;
   if(distance<(verge?2.04:2.53)||distance<margin*.76)continue;
   const a=river.at(x,z);
   if(Math.abs(a.u)<712&&Math.abs(a.d)<a.width+1.66)continue;
   if(Math.abs(along-river.station)<22&&margin<6)continue;
   if(y<30&&bayinPools.some(p=>y<p.y+.16&&Math.abs(x-p.x)<85&&Math.abs(z-p.z)<85&&bayinPoolSpan(p,x,z)<1.06))continue;
   let marsh=0;
   if(habitat?.belt&&distance>17&&y<29){
    const rim=habitat(x,z,y,distance+track.width,profile);
    if(rim.inundation>.04)continue;
    marsh=.86*rim.meadowReeds;
   }
   if(habitat?.shoreline&&margin>9&&y<44){
    const shore=habitat.shoreline(x,z,bank);
    if(y<shore.stage+.05)continue;
    marsh=Math.max(marsh,clamp(.84*shore.seep+.39*shore.turf)*clamp(1-(y-shore.stage)/2.4));
   }
   let gx,gz;
   const fill=margin<4.54&&verge?.(along+jitter,side,x,z,seat)&&seat.y>y;
   if(fill){
    y=seat.y;gx=seat.dx;gz=seat.dz;
   }else{
    gx=(surface(x+.4,z)-surface(x-.4,z))*1.25;
    gz=(surface(x,z+.4)-surface(x,z-.4))*1.25;
   }
   const grade=Math.hypot(gx,gz);
   if(grade>(fill?.96:.57))continue;
   const density=clamp(growth+.73*marsh);
   const spread=(.82+.39*rng()+.27*density+Math.min(1.28,.034*margin))*
    (low?1.26:1)*(1-.40*grade)*(.52+.48*fringe);
   const h=(.23+.24*density+.15*rib+.14*shelter+.53*marsh)*
    (.72+.57*rng())*(.66+.34*fringe);
   const tone=.74+.19*rng()+.05*rib+.07*shelter;
   const green=clamp(moisture+.30*marsh+.18*rib-.29*(1-fringe));
   const sink=fill?.014+.041*grade:.023+.108*grade;
   emit(x,y-sink,z,Math.max(.11,h),spread,gx,gz,green,
    -.31+.44*rib+4.49*(rng()-.5),tone);
  }
 }
}

// Retain a small sliding cache of matrices. Partition by actual root distance,
// not tile centre, so promoting a roadside clump doesn't submit hundreds of
// high-detail panicles behind it. Only occupied GPU buffer ranges are uploaded.
export function mountSward(T,parent,meshes,material,options){
 const {track,low}=options,blocks=swardBlocks(track,low);
 const site={...options,river:bayinRiverFrame(track),verge:bayinVergeSeat(track)};
 const turf=meshes.has('tussock-0-mid'),reach=low?75:123;
 const pool=[],active=new Map(),batches=new Map(),groups=[];
 const p=new T.Object3D(),up=new T.Vector3(0,1,0),axis=new T.Vector3(),rot=new T.Quaternion();
 const sizes={needle:.48,meadow:.27,fescue:.31};
 function batch(kind,motif,detail){
  const key=kind+'-'+motif+'-'+detail;
  if(batches.has(key))return batches.get(key);
  const geometry=meshes.get(key).clone();
  geometry.setAttribute('grassReach',new T.BufferAttribute(
   new Float32Array(geometry.attributes.position.count).fill(reach),1));
  const size=detail==='near'?384:detail==='mid'?(low?768:2048):(low?3072:8192);
  const mesh=new T.InstancedMesh(geometry,material,size);
  mesh.name='Bayanbulak / grazed turf / '+key;
  mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(size*3),3);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.instanceColor.setUsage(T.DynamicDrawUsage);
  mesh.receiveShadow=true;
  mesh.castShadow=!!options.depth&&detail==='near';
  if(mesh.castShadow)mesh.customDepthMaterial=options.depth;
  mesh.boundingSphere=new T.Sphere();
  mesh.visible=false;
  mesh.count=0;
  parent.add(mesh);batches.set(key,mesh);groups.push(mesh);
  return mesh;
 }
 // Maximum row count is the geometric series of lateral samples plus
 // four scalloped toe clumps per lane (low uses at most two).
 const capacity=low?448:1024;
 function plant(block){
  const cell=pool.pop()||{m:new Float32Array(capacity*16),c:new Float32Array(capacity*3)};
  const kind=turf?'tussock':block.species;
  cell.count=0;
  cell.lods=[];
  for(const motif of [0,1]){
   const mid=batch(kind,motif,'mid'),far=batch(kind,motif,'far');
   const near=!low&&meshes.has(kind+'-'+motif+'-near')?batch(kind,motif,'near'):mid;
   cell.lods.push({near,mid,far});
  }
  visitSward(block,site,(x,y,z,h,width,gx,gz,lush,yaw,tone)=>{
   const i=cell.count++;
   p.position.set(x,y,z);
   p.quaternion.setFromAxisAngle(up,yaw);
   axis.set(-gx*.96,1,-gz*.96).normalize();
   p.quaternion.premultiply(rot.setFromUnitVectors(up,axis));
   p.scale.set(width,h/(turf?.52:sizes[block.species]),width*(.88+.10*lush));
   p.updateMatrix();
   p.matrix.toArray(cell.m,16*i);
   cell.c[3*i]=tone*(1.15-.46*lush);
   cell.c[3*i+1]=tone*(.90+.15*lush);
   cell.c[3*i+2]=tone*(.76+.08*lush);
  });
  active.set(block,cell);
 }
 let oldX=Infinity,oldZ=Infinity;
 return {
  update(camera){
   const {x,y,z}=camera.position;
   if(!site.verge&&track.vergeConformed){
    site.verge=bayinVergeSeat(track);
    if(site.verge){
     for(const cell of active.values())pool.push(cell);
     active.clear();oldX=Infinity;
    }
   }
   if((x-oldX)**2+(z-oldZ)**2<3.24)return;
   oldX=x;oldZ=z;
   for(const [row,cell] of active){
    if((x-row.x)**2+(z-row.z)**2<(reach+49)**2)continue;
    pool.push(cell);active.delete(row);
   }
   for(const mesh of groups)mesh.count=0;
   const mid=low?30:39;
   for(const block of blocks){
    if((x-block.x)**2+(z-block.z)**2>(reach+40)**2)continue;
    if(!active.has(block))plant(block);
    const {count,m,c,lods}=active.get(block);
    for(let i=0;i<count;i++){
     const j=16*i,d2=(x-m[j+12])**2+(z-m[j+14])**2;
     if(d2>reach*reach)continue;
     const form=lods[(i+block.motif)%2];
     const mesh=d2<14*14?form.near:d2<mid*mid?form.mid:form.far;
     if(mesh.count>=mesh.instanceMatrix.count)continue;
     const k=mesh.count++,matrices=mesh.instanceMatrix.array,colors=mesh.instanceColor.array;
     for(let a=0;a<16;a++)matrices[k*16+a]=m[j+a];
     colors[k*3]=c[i*3];colors[k*3+1]=c[i*3+1];colors[k*3+2]=c[i*3+2];
    }
   }
   for(const mesh of groups){
    mesh.visible=mesh.count>0;
    if(!mesh.visible)continue;
    mesh.boundingSphere.center.set(x,y,z);
    mesh.boundingSphere.radius=reach*1.30;
    for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
     attr.clearUpdateRanges();
     attr.addUpdateRange(0,attr.itemSize*mesh.count);
     attr.needsUpdate=true;
    }
   }
  },
  dispose(){
   for(const mesh of groups){mesh.removeFromParent();mesh.geometry.dispose();mesh.dispose();}
   active.clear();batches.clear();pool.length=0;groups.length=0;
  }
 };
}
