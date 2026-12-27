// The render graph can be culled, rebatched or moved to another LOD at any
// time. Keep only metre-space footprints and heights, never mesh references.
// The front-most corner may still touch an object beyond the recovery limit.
const CELL=12,KEY=65536;
const cell=n=>Math.floor(n/CELL);
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);

// Per solid cross-section, never per batch. Accept either winding, repeated
// vertices and unordered samples from both sides of an extruded part.
function convex(xz){
 if(!xz||xz.length<6||xz.length%2)return null;
 const sorted=[];
 for(let i=0;i<xz.length;i+=2){
  if(!Number.isFinite(xz[i])||!Number.isFinite(xz[i+1]))return null;
  sorted.push([xz[i],xz[i+1]]);
 }
 sorted.sort((p,q)=>p[0]-q[0]||p[1]-q[1]);
 const chain=[];
 function append(p,base){
  while(chain.length>=base+2&&cross(chain.at(-2),chain.at(-1),p)<=1e-9)chain.pop();
  chain.push(p);
 }
 for(const p of sorted)append(p,0);
 const limit=chain.length-1;
 for(let i=sorted.length-2;i>=0;i--)append(sorted[i],limit);
 chain.pop();
 return chain.length>2?chain:null;
}

// Conservative road reservation for both the closed loop and every open
// spline. A remote district does not need a collision index. This mask
// never decides contact; a narrow-phase test still uses the actual hull.
function reservation(track){
 const cells=new Set(),radius=85;
 function mark(road){
  const stride=9,reach=radius+stride+CELL*.71,span=Math.ceil(reach/CELL);
  for(let s=0;s<=road.length+stride;s+=stride){
   const p=road.sample(Math.min(road.length,s)),i=cell(p.x),j=cell(p.z);
   for(let x=i-span;x<=i+span;x++)for(let z=j-span;z<=j+span;z++){
    if(((x+.5)*CELL-p.x)**2+((z+.5)*CELL-p.z)**2<=reach*reach)cells.add(x*KEY+z);
   }
  }
 }
 if(!track?.sample)return ()=>true;
 mark(track);
 for(const edge of track.branches??[])mark(edge);
 return (x,z,r=0)=>{
  if(!Number.isFinite(x)||!Number.isFinite(z)||!Number.isFinite(r))return false;
  if(cells.has(cell(x)*KEY+cell(z))||r>160)return true;
  if(r<=0)return false;
  for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++)
   if(cells.has(i*KEY+j))return true;
  return false;
 };
}

export function createSolidGrid(track,{cacheLimit=24000}={}){
 const near=reservation(track),grid=new Map(),counts=Object.create(null);
 let serial=0,stamp=0,pending=0,resident=0,cached=0,building=null;
 const regions=new Map();
 let oldest=null,newest=null;
 // Intrusive queue: all colliders from a tile advance together, at most
 // once per query. Avoid set churn and scanning a fleet's pinned tiles.
 function unlink(batch){
  if(batch.prev)batch.prev.next=batch.next;else oldest=batch.next;
  if(batch.next)batch.next.prev=batch.prev;else newest=batch.prev;
  batch.prev=batch.next=null;
 }
 function append(batch){
  batch.prev=newest;batch.next=null;
  if(newest)newest.next=batch;else oldest=batch;
  newest=batch;batch.stamp=stamp;
 }
 // Build the leaves of an outcrop or district only on approach, using the
 // entire swept box. A partition can enqueue smaller leaves synchronously.
 function defer(x,z,radius,install,advance=10){
  if(radius<0||!near(x,z,radius))return;
  if(building)building.parent=true;
  const lead=radius+Math.max(0,advance);
  enqueue({install,lo:x-lead,hi:x+lead,back:z-lead,front:z+lead});
 }
 function enqueue(job){
  for(let i=cell(job.lo);i<=cell(job.hi);i++)for(let j=cell(job.back);j<=cell(job.front);j++){
   const k=i*KEY+j;
   let bin=regions.get(k);
   if(!bin)regions.set(k,bin=[]);
   bin.push(job);
  }
  pending++;
 }
 function activate(minX,minZ,maxX,maxZ){
  for(let i=cell(minX);i<=cell(maxX);i++)for(let j=cell(minZ);j<=cell(maxZ);j++){
   const key=i*KEY+j,list=regions.get(key);
   if(!list)continue;
   let keep=0;
   for(let k=0;k<list.length;k++){
    const job=list[k];
    if(!job.install)continue;
    if(job.lo>maxX||job.hi<minX||job.back>maxZ||job.front<minZ){list[keep++]=job;continue;}
    const run=job.install;
    job.install=null;pending--;
    building={job,run,count:0,bins:null,stamp,parent:false};
    try{
     run();
     // Only leaves can be replayed. Never re-partition a large mesh.
     if(building.count&&!building.parent){
      append(building);cached+=building.count;
     }
    }finally{building=null;}
   }
   if(keep)list.length=keep;else regions.delete(key);
  }
 }
 // A bank can open many leaves at once. Amortize eviction over substeps,
 // keeping the recent working set pinned for the player and rivals.
 function prune(){
  let budget=24;
  while(cached>cacheLimit&&oldest&&stamp-oldest.stamp>=128&&budget--){
   const batch=oldest;
   unlink(batch);
   for(const key of batch.bins){
    const bin=grid.get(key);
    let keep=0;
    for(const obj of bin)if(obj.batch!==batch)bin[keep++]=obj;
    else if(obj.stamp!==-1){counts[obj.kind]--;obj.stamp=-1;}
    if(keep)bin.length=keep;else grid.delete(key);
   }
   resident-=batch.count;cached-=batch.count;
   enqueue({...batch.job,install:batch.run});
  }
 }
 function add(obj){
  if(!Number.isFinite(obj.minY)||!Number.isFinite(obj.maxY)||obj.maxY<=obj.minY)return null;
  obj.id=++serial;obj.stamp=0;resident++;
  obj.batch=building;
  if(building){building.count++;building.bins??=new Set();}
  counts[obj.kind]=(counts[obj.kind]??0)+1;
  for(let i=cell(obj.minX);i<=cell(obj.maxX);i++)for(let j=cell(obj.minZ);j<=cell(obj.maxZ);j++){
   const k=i*KEY+j;
   let bin=grid.get(k);
   if(!bin)grid.set(k,bin=[]);
   if(building)building.bins.add(k);
   bin.push(obj);
  }
  return obj;
 }
 function circle(kind,x,z,radius,minY,maxY,source){
  if(!(radius>0)||!near(x,z,radius))return null;
  return add({kind,x,z,radius,minY,maxY,source,minX:x-radius,maxX:x+radius,minZ:z-radius,maxZ:z+radius});
 }
 function hull(kind,xz,minY,maxY,source){
  const shape=convex(xz);if(!shape)return null;
  let minX=Infinity,minZ=Infinity,maxX=-Infinity,maxZ=-Infinity;
  const points=new Float64Array(shape.length*2);
  for(let i=0;i<shape.length;i++){
   const [a,b]=shape[i];
   minX=Math.min(minX,a);maxX=Math.max(maxX,a);minZ=Math.min(minZ,b);maxZ=Math.max(maxZ,b);
   points[i*2]=a;points[i*2+1]=b;
  }
  const x=(minX+maxX)*.5,z=(minZ+maxZ)*.5;
  if(!near(x,z,Math.max(maxX-minX,maxZ-minZ)*.5))return null;
  // Outward plane normals, with the signed projection of each support.
  const planes=new Float64Array(shape.length*3);
  for(let i=0;i<shape.length;i++){
   const [a,b]=shape[i],[c,d]=shape[(i+1)%shape.length];
   const dx=c-a,dz=d-b,inv=1/Math.hypot(dx,dz);
   planes[i*3]=dz*inv;planes[i*3+1]=-dx*inv;planes[i*3+2]=(dz*a-dx*b)*inv;
  }
  return add({kind,x,z,points,planes,minX,maxX,minY,maxY,minZ,maxZ,source});
 }
 function query({minX,minZ,maxX,maxZ},out=[]){
  stamp++;out.length=0;
  if(pending)activate(minX,minZ,maxX,maxZ);
  for(let i=cell(minX);i<=cell(maxX);i++)for(let j=cell(minZ);j<=cell(maxZ);j++){
   const list=grid.get(i*KEY+j);if(!list)continue;
   for(let k=0;k<list.length;k++){
    const q=list[k];
    if(q.stamp===stamp)continue;
    q.stamp=stamp;
    const batch=q.batch;
    if(batch&&!batch.parent&&batch.stamp!==stamp){
     if(batch!==newest){unlink(batch);append(batch);}else batch.stamp=stamp;
    }
    if(q.minX<=maxX&&q.maxX>=minX&&q.minZ<=maxZ&&q.maxZ>=minZ)out.push(q);
   }
  }
  prune();
  return out;
 }
 return {near,circle,hull,defer,query,counts,get pending(){return pending;},get size(){return resident;}};
}
