// Collision follows the local member transforms, including nested parcels and
// instancing. A merged draw, roof outline or LOD envelope is never a solid.
const walls=/^(?:Headwall concrete|Avalanche gallery \/ road maintenance cabinet|Pass drains \/ headwalls and anchorage|Quay \/ concrete seawall)$/;
const buildingBoxes=[
 /^(?:Lime plaster wall panels|Plaster \/ fieldstone dwellings|Cut limestone plinths and arch voussoirs)$/,
 /^(?:Haruna soba shop|Service buildings|Red Mesa pump shed|Alpine lodges|Refuge \/ stone and timber)/,
 /^(?:Alder \/ stickered seasoning shed|Alder Mill \/ working timber landing|Alder yard \/ )/,
 /^(?:timberLookout|meteorologicalStation|railSignalBox|mesaRelay) \/ box$/,
 /^(?:Dock \/ profiled shipping containers|Meridian \/ |city \/ (?:Open hydraulic|Dispatch|Refrigerated|Cold storage|South Exchange|Straddle yard))/
];
const cargo=/\/ (?:Meridian steel container \/ fleet |container-stack-set_body)/;
const facades=/^(?:Alder \/ (?:mill keeper|lone ranger|wheelwright mill \/ (?:stone|wood|dressed))|Ginestre \/ .*(?:stepped house fronts|contour farm|shared dry wall|stone bell tower)|Wayside · )|\/ (?:limewash PBR|mortar and slate)$/;
const portWalls=/^(?:Port Meridian \/ fabricated|Meridian \/ (?:North|South|Basin|Waterfront) )[^/]+\/ (?:concrete|brick|sheet|steel)$/;

export function collectStructures(T,track,terrain,api){
 const ground=terrain?.renderedGroundY??terrain?.groundY;
 const local=new T.Matrix4(),matrix=new T.Matrix4(),v=new T.Vector3();
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),d=new T.Vector3();
 const bounds=new T.Box3(),seen=new Set();
 // Discard parts clear of the car's vertical corridor as well as buried
 // footings. On slopes the downhill corners of a plinth can still be exposed.
 function inReach(x,z,lo,hi,r,limit=1.68){
  if(!api.near(x,z,r))return false;
  if(!ground)return true;
  const y=ground(x,z);
  return lo<y+limit && hi>y+.22;
 }
 function upright(kind,source,x,z,lo,hi,ux,uz,vx,vz){
  const e=matrix.elements;
  const X=e[0]*x+e[8]*z+e[12],Z=e[2]*x+e[10]*z+e[14];
  const minY=e[13]+lo*e[5],maxY=e[13]+hi*e[5];
  const U=e[0]*ux+e[8]*uz,V=e[2]*ux+e[10]*uz;
  const W=e[0]*vx+e[8]*vz,Q=e[2]*vx+e[10]*vz;
  const r=Math.hypot(U,V,W,Q);
  // The bonded lane and its bearing pads stand above the surrounding fill.
  // Keep the elevated uprights; the vehicle sweep checks the exact height.
  const limit=source.startsWith('Bonded scale / ')?4.2:1.68;
  if(!inReach(X,Z,minY,maxY,r,limit)){
   if(r<.8 || !api.near(X,Z,r))return;
   if(!inReach(X-U-W,Z-V-Q,minY,maxY,0)&&!inReach(X-U+W,Z-V+Q,minY,maxY,0)&&
      !inReach(X+U+W,Z+V+Q,minY,maxY,0)&&!inReach(X+U-W,Z+V-Q,minY,maxY,0))return;
  }
  if(!vx&&!vz)api.circle(kind,X,Z,r,minY,maxY,source);
  else api.hull(kind,[X-U-W,Z-V-Q,X-U+W,Z-V+Q,X+U+W,Z+V+Q,X+U-W,Z+V-Q],minY,maxY,source);
 }
 function panels(g,name){
  const faces=g.userData.wallFaces,p=g.attributes.position;
  // Pairs of vertices on opposite edges, indexed before merging. The
  // thickness includes relief proud of the mortar, not the full backfill.
  const pad=g.userData.alpineRetaining ? .24 : name.startsWith('Haruna bank') ? .14 :
    g.userData.rubbleCells ? .065 : .035;
  for(let i=0;i<faces.length;i+=4){
   a.fromBufferAttribute(p,faces[i]).applyMatrix4(matrix);
   b.fromBufferAttribute(p,faces[i+1]).applyMatrix4(matrix);
   c.fromBufferAttribute(p,faces[i+2]).applyMatrix4(matrix);
   d.fromBufferAttribute(p,faces[i+3]).applyMatrix4(matrix);
   const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz);
   const lo=Math.min(a.y,b.y,c.y,d.y),hi=Math.max(a.y,b.y,c.y,d.y);
   if(l<.01||Math.max(Math.abs(a.y-c.y),Math.abs(b.y-d.y))<.33||
      !inReach((a.x+b.x)*.5,(a.z+b.z)*.5,lo,hi,l*.5+1))continue;
   const nx=pad*dz/l,nz=-pad*dx/l;
   const xz=[];
   for(const pt of [a,b,c,d])xz.push(pt.x+nx,pt.z+nz,pt.x-nx,pt.z-nz);
   api.hull('wall',xz,lo,hi,name);
  }
 }
 function box(g,kind,name,project){
  if(!g.boundingBox)g.computeBoundingBox();
  const {min,max}=g.boundingBox,e=matrix.elements;
  const w=max.x-min.x,h=max.y-min.y,t=max.z-min.z;
  if(project){
   // Standalone scan aligned to the bank, or a single inclined return
   // casting in the avalanche gallery. Neither is a merged model.
   const points=[];
   let lo=Infinity,hi=-Infinity;
   for(const x of [min.x,max.x])for(const y of [min.y,max.y])for(const z of [min.z,max.z]){
    v.set(x,y,z).applyMatrix4(matrix);
    points.push(v.x,v.z);lo=Math.min(lo,v.y);hi=Math.max(hi,v.y);
   }
   api.hull(kind,points,lo,hi,name);
   return;
  }
  const width=w*Math.hypot(e[0],e[2]),depth=t*Math.hypot(e[8],e[10]);
  // Raked legs and hardware have their own height slices in solid-poles.
  if(width<1.1&&depth<1.1&&/^(timberLookout|meteorologicalStation|mesaRelay) \/ box$/.test(name))return;
  // Reject tilted eaves, hardware, kerbs and zero-scale instances hidden
  // by a successfully loaded replacement.
  if(h*e[5]<.36 || Math.min(width,depth)<.055 || Math.max(width,depth)<.13 ||
     Math.hypot(e[4],e[6])>.09*e[5])return;
  upright(kind,name,(max.x+min.x)*.5,(max.z+min.z)*.5,min.y,max.y,w*.5,0,0,t*.5);
 }
 // In imported village/street batches, buildings have no common pivot or
 // footprint. Extract only upright, metre-scale faces. Paired triangles share
 // one narrow section. Holes, roof overhangs and alleys stay traversable.
 function facade(g,name,partition){
  const p=g.attributes.position,idx=g.index?.array;
  // A coastal village may span several hundred metres in a single mesh.
  // Group only eligible faces, postponing the terrain samples and the hulls
  // until a car approaches that block. Keep the transform from installation.
  const cells=partition?new Map():null;
  seen.clear();
  for(let j=0,n=idx?.length??p.count;j<n;j+=3){
   const i0=idx?idx[j]:j,i1=idx?idx[j+1]:j+1,i2=idx?idx[j+2]:j+2;
   const y0=p.getY(i0),y1=p.getY(i1),y2=p.getY(i2);
   if(Math.max(y0,y1,y2)-Math.min(y0,y1,y2)<.35)continue;
   a.fromBufferAttribute(p,i0).applyMatrix4(matrix);
   b.fromBufferAttribute(p,i1).applyMatrix4(matrix);
   c.fromBufferAttribute(p,i2).applyMatrix4(matrix);
   let left=a,right=b,other=c;
   if(Math.abs(a.y-c.y)<.03){right=c;other=b;}
   else if(Math.abs(b.y-c.y)<.03){left=b;right=c;other=a;}
   else if(Math.abs(a.y-b.y)>.03)continue;
   const lo=Math.min(left.y,other.y),hi=Math.max(left.y,other.y);
   if(hi-lo<.42)continue;
   const dx=right.x-left.x,dz=right.z-left.z,ll=dx*dx+dz*dz;
   if(ll<.12 || Math.abs(dx*(other.z-left.z)-dz*(other.x-left.x))>.04*Math.sqrt(ll))continue;
   const x=(left.x+right.x)*.5,z=(left.z+right.z)*.5;
   const length=Math.sqrt(ll);
   if(!api.near(x,z,length*.5))continue;
   const key=Math.round(x*100)+','+Math.round(z*100)+','+Math.round(lo*100)+','+Math.round(ll*100);
   if(seen.has(key))continue;
   seen.add(key);
   if(cells){
    const i=Math.floor(x/10),k=Math.floor(z/10),id=i*65536+k;
    let cell=cells.get(id);
    if(!cell)cells.set(id,cell={x:i*10+5,z:k*10+5,r:0,rows:[]});
    cell.r=Math.max(cell.r,5.05+length*.5);
    cell.rows.push(x,z,dx,dz,lo,hi);
   }else frontage(name,x,z,dx,dz,lo,hi);
  }
  if(cells)for(const {x,z,r,rows} of cells.values()){
   api.defer(x,z,r,()=>{
    for(let j=0;j<rows.length;j+=6)frontage(name,rows[j],rows[j+1],rows[j+2],rows[j+3],rows[j+4],rows[j+5]);
   },1.4);
  }
 }
 function frontage(name,x,z,dx,dz,lo,hi){
  const length=Math.hypot(dx,dz);
  if(!inReach(x,z,lo,hi,length*.5,1.24))return;
  const f=.035/length,nx=dz*f,nz=-dx*f;
  const x0=x-dx*.5,z0=z-dz*.5,x1=x+dx*.5,z1=z+dz*.5;
  api.hull('building',[x0+nx,z0+nz,x0-nx,z0-nz,x1-nx,z1-nz,x1+nx,z1+nz],lo,hi,name);
 }
 function batch(g,name,imported){
  const meta=g.userData,world=matrix.clone();
  if(!g.boundingBox)g.computeBoundingBox();
  bounds.copy(g.boundingBox).applyMatrix4(world);
  const {min,max}=bounds,r=Math.max(max.x-min.x,max.z-min.z)*.5+.28;
  function install(){
   matrix.copy(world);
   if(imported){facade(g,name,r>19&&api.defer);return;}
   const parts=meta.uprights;
   if(parts)for(let j=0;j<parts.length;j+=8){
    upright('building',name,parts[j],parts[j+1],parts[j+2],parts[j+3],
     parts[j+4],parts[j+5],parts[j+6],parts[j+7]);
   }
   if(meta.wallFaces)panels(g,name);
  }
  if(api.defer)api.defer((min.x+max.x)*.5,(min.z+max.z)*.5,r,install,imported?3:1.5);
  else install();
 }
 function visit(node){
  if(node.name.startsWith('Meridian / door hardware '))return; // same ISO units as the yard row
  if(node.isLOD){
   // The nearest representation is the physical object even when the
   // camera streams a far tier or suppresses the whole parcel.
   const first=node.levels[0]?.object;
   if(first)visit(first);
   return;
  }
  for(const child of node.children)visit(child);
  if(!node.isMesh || !(node.layers.mask&1))return;
  const g=node.geometry,meta=g.userData,scan=node.parent?.name?.startsWith('CC0 / barrier at ');
  const name=scan?node.parent.name:node.name||node.parent?.name||'';
  if(name==='Red Mesa pump shed / dock guard posts'||name==='Meridian / exchange bollard and loading buffer')return;
  const container=cargo.test(name)||name==='Meridian / landed dry boxes';
  const project=scan||name==='Avalanche gallery / uphill wing return';
  const wall=project||walls.test(name);
  const solidBox=scan||container||g.type==='BoxGeometry'&&(wall||buildingBoxes.some(pattern=>pattern.test(name)));
  const yurt=name==='Bayin / terrain-seated felt and stitched roof panels';
  const lighthouse=name==='Ashlar retaining plinth'||name==='Lighthouse foundation';
  const imported=facades.test(name)||portWalls.test(name)||meta.warehouseOpenings;
  if(!solidBox&&!imported&&!yurt&&!lighthouse&&!meta.uprights&&!meta.wallFaces)return;
  node.updateWorldMatrix(true,false);
  const count=node.isInstancedMesh?node.count:1;
  for(let i=0;i<count;i++){
   if(node.isInstancedMesh){
    node.getMatrixAt(i,local);matrix.multiplyMatrices(node.matrixWorld,local);
   }else matrix.copy(node.matrixWorld);
   if(solidBox){
    box(g,wall?'wall':'building',name,project);
   }else if(yurt||lighthouse){
    if(!g.boundingBox)g.computeBoundingBox();
    const {min,max}=g.boundingBox;
    // Felt overhangs the frame. A battered lighthouse foot narrows at
    // the coping and is driven up to at its top radius.
    const radius=lighthouse?g.parameters.radiusTop:(max.x-min.x)*.5-.10;
    upright('building',name,0,0,min.y,max.y,radius,0,0,0);
   }else batch(g,name,imported);
  }
 }
 if(terrain?.group)visit(terrain.group);
 if(track.root)visit(track.root);
}

// Use the same triangles the player sees on raised service streets. At the
// lower yard the original estuary grade is up to 1.8 m below the concrete.
// Skip suspended structures and other horizontal panels by construction.
// On the race road itself roadSupport remains authoritative.
export function portApronSurface(T,group,ground,index){
 if(!ground||!group)return ground;
 const bins=new Map(),cell=x=>Math.floor(x/8),margin=.035;
 const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
 function visit(o){
  if(o.isLOD){
   const near=o.levels[0]?.object;if(near)visit(near);
   return;
  }
  for(const child of o.children)visit(child);
  const g=o.geometry;
  if(!g?.userData.paving||!(o.layers.mask&1))return;
  for(const j of g.userData.paving){
   const attr=g.attributes.position;
   a.fromBufferAttribute(attr,j).applyMatrix4(o.matrixWorld);
   b.fromBufferAttribute(attr,j+1).applyMatrix4(o.matrixWorld);
   c.fromBufferAttribute(attr,j+2).applyMatrix4(o.matrixWorld);
   const x0=Math.min(a.x,b.x,c.x),x1=Math.max(a.x,b.x,c.x);
   const z0=Math.min(a.z,b.z,c.z),z1=Math.max(a.z,b.z,c.z);
   if(!index.near((x0+x1)/2,(z0+z1)/2,Math.max(x1-x0,z1-z0)/2))continue;
   const u=b.x-a.x,v=b.z-a.z,p=c.x-a.x,q=c.z-a.z;
   const det=u*q-v*p;
   if(Math.abs(det)<1e-6)continue;
   // Accept the physical expansion joint between slabs, including at
   // parcel boundaries. A tyre cannot fall through a 26 mm saw cut.
   const eps=margin/Math.abs(det);
   const t={x:a.x,y:a.y,z:a.z,ux:q/det,uz:-p/det,vx:-v/det,vz:u/det,
    dy:b.y-a.y,ey:c.y-a.y,du:eps*Math.hypot(p,q),dv:eps*Math.hypot(u,v),dw:eps*Math.hypot(u-p,v-q)};
   for(let i=cell(x0-margin);i<=cell(x1+margin);i++)for(let k=cell(z0-margin);k<=cell(z1+margin);k++){
    const key=i*65536+k;
    if(!bins.has(key))bins.set(key,[]);
    bins.get(key).push(t);
   }
  }
 }
 visit(group);
 if(!bins.size)return ground;
 return (x,z)=>{
  let y=ground(x,z);
  const list=bins.get(cell(x)*65536+cell(z));
  if(list)for(const t of list){
   const dx=x-t.x,dz=z-t.z;
   const u=dx*t.ux+dz*t.uz,v=dx*t.vx+dz*t.vz;
   if(u>=-t.du&&v>=-t.dv&&u+v<=1+t.dw)y=Math.max(y,t.y+u*t.dy+v*t.ey);
  }
  return y;
 };
}
