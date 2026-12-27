// Only the authored rock draws. Their materials also go on buildings,
// vegetation and drivable gravel, and many of those share the same batch
// parent. Streamed or mixed sets provide their rock population explicitly.
const exposures=[
 /^Verge (?:boulders \/ weathered joints|\/ embedded (?:scree|boulder))/,
 /\/ Surveyed road-edge shelves |\/ moss stone /,
 // Ligurian shelves, road cuts and foreshore.
 /^(?:Weathered limestone outcrops|Detailed scanned rock shelves)/,
 /^Ginestre \/ (?:talus \/ |carved Levante|weathered limestone shelf|recessed shale|bedded intertidal|Levante talus)/,
 /\/ (?:tilted tidal ledges|bedrock)$/,
 /\/ (?:weathered lower contact|exposed divide|(?:exposed )?surveyed(?: vineyard bluff)?|vineyard escarpment) (?:headland|rib|undercut)$/,
 // Pass, snowmelt toe and the old road forks.
 /^(?:Broken slabs \/|Moraine runout \/|Galibier \/ (?:brecciated|tilted)|Fork \/ (?:scanned cleavage|frost-shattered toe|glacial till))/,
 /^(?:Mountainside \/ embedded|Refuge \/ buried limestone|Old pass \/ fractured|Meltwater shelf \/ split limestone)/,
 /^(?:Snowmelt cut \/ plucked|alpine \/ glacial bed|Road cut \/ lobed)|\/ (?:fractured stone apron|folded strata and melt gullies)$/,
 // Arid road, South Rim haul road and separate Fruita survey scene.
 /^Red Mesa \/ (?:bedding-plane|fallen caprock|scanned (?:arroyo|sandstone|wash)|bedded sandstone|embedded scan|branching debris)/,
 /^Red Canyon \/ (?:jointed|plucked|strike|outwash)|^Painted Shelf \/|\/ Dry wash deposits \d+ \/ talus /,
 /^Fruita \/ (?:talus |rocks-|boulder-|cliff-|sandstone-face|Blender bed|EPT |exposed southern)/,
 // Harbour armour, forest moraine and the river and mountain roads.
 /\/ weathered riprap$|\briprap .* \/ concrete$|^Scanned moraine cobbles|\/ moss slab /,
 /^Alder (?:south reach \/ exposed till|south bend \/ fractured till|Mill \/ Skagit faulted)/,
 /^(?:gorgeBedding\d+ \/|Bayin \/ (?:attached photogrammetric|fallen limestone|limestone (?:beds|windows)))/,
 /^Bayin verge \/ (?:water-rounded|angular edge)|^Yunling \/ embedded /,
 /^Haruna \/ (?:andesite (?:seam|toe)|rooted andesite|embedded fractured|fractured bed|cooling fractures)/,
 /^Haruna (?:east descent \/ wet scree|slopes \/ rooted moss|bank \/ rooted andesite|saddle \/ welded ledge)/,
 /^mossyCut\d+ \/ akinaStone|^Twin Ridges \/ rooted andesite/
];
function staticRock({name,userData,material}){
 if(userData.rock96||userData.lavaFace)return true;
 // The floodplain kit gives paired shrub and stone draws the same name.
 if(name.startsWith('Painted Rim / '))return !material.name.endsWith('shrubs');
 return exposures.some(re=>re.test(name));
}
const foot=.14,step=.24,roof=1.48;

// Project only the triangles in the body-height band above the *rendered*
// floor. A scan may be an open cliff, a pile of separated fragments or a
// buried slab. A single convex hull of any such batch fills in empty air.
// Bound support storage per patch even on the dense photogrammetry assets.
function patch(){
 return {minY:Infinity,maxY:-Infinity,rise:0,limits:new Float64Array(12).fill(-Infinity),points:new Float64Array(24)};
}
const directions=Array.from({length:12},(_,i)=>[Math.cos(Math.PI*i/6),Math.sin(Math.PI*i/6)]);
function support(p,x,y,z,h){
 p.minY=Math.min(p.minY,y);p.maxY=Math.max(p.maxY,y);p.rise=Math.max(p.rise,h);
 for(let k=0;k<12;k++){
  const d=x*directions[k][0]+z*directions[k][1];
  if(d>p.limits[k]){
   p.limits[k]=d;p.points[2*k]=x;p.points[2*k+1]=z;
  }
 }
}
function emit(api,p,source){
 if(p.rise<step||p.maxY<=p.minY)return;
 const dx=p.limits[0]+p.limits[6],dz=p.limits[3]+p.limits[9];
 if(Math.max(dx,dz)<.095)return;
 // The horizontal projection of a perfectly vertical face is a line.
 // Keep a thin skin instead of letting the convex builder discard it.
 let points=p.points;
 const j=dx>=dz?0:6,k=j+12;
 const a=points[k]-points[j],b=points[k+1]-points[j+1];
 const width=Math.hypot(a,b);
 let flat=true;
 for(let i=0;i<24;i+=2)if(Math.abs(a*(points[i+1]-points[j+1])-b*(points[i]-points[j]))>.012*width){flat=false;break;}
 if(flat){
  const u=.012*b/width,v=-.012*a/width;
  points=[points[j]-u,points[j+1]-v,points[j]+u,points[j+1]+v,points[k]+u,points[k+1]+v,points[k]-u,points[k+1]-v];
 }
 api.hull(source.kind,points,p.minY,p.maxY,source.name);
}

// A shared vertex cache bounds transient storage by the largest individual
// scan, not by the sum of all the scans. A tile visits only its own faces.
function slice(api,ground,geometry,world,compact,source,cache,head=-1,next=null){
 const attr=geometry.attributes.position,index=geometry.index?.array;
 if(attr.count>cache.seen.length){
  cache.seen=new Uint32Array(attr.count);
  cache.v=new Float32Array(attr.count*4);
 }
 const {seen,v}=cache,stamp=++cache.id,e=world.elements;
 function point(i){
  if(seen[i]===stamp)return i*4;
  seen[i]=stamp;
  const j=i*4;
  const a=attr.getX(i),b=attr.getY(i),c=attr.getZ(i);
  const x=e[0]*a+e[4]*b+e[8]*c+e[12],y=e[1]*a+e[5]*b+e[9]*c+e[13],z=e[2]*a+e[6]*b+e[10]*c+e[14];
  v[j]=x;v[j+1]=y;v[j+2]=z;v[j+3]=y-ground(x,z);return j;
 }
 const patches=new Map(),one=compact?patch():null;
 function edge(p,i,j,h){
  const t=(h-v[i+3])/(v[j+3]-v[i+3]);
  support(p,v[i]+(v[j]-v[i])*t,v[i+1]+(v[j+1]-v[i+1])*t,v[i+2]+(v[j+2]-v[i+2])*t,h);
 }
 function clip(p,i,j){
  const a=v[i+3],b=v[j+3];
  if(a>=foot&&a<=roof)support(p,v[i],v[i+1],v[i+2],a);
  if((a<foot)!==(b<foot))edge(p,i,j,foot);
  if((a>roof)!==(b>roof))edge(p,i,j,roof);
 }
 const draw=geometry.drawRange,last=Math.min(index?.length??attr.count,draw.start+draw.count);
 for(let i=next?head:draw.start;i>=0&&i+2<last;i=next?next[i/3]:i+3){
  const a=point(index?index[i]:i),b=point(index?index[i+1]:i+1),c=point(index?index[i+2]:i+2);
  if(Math.max(v[a+3],v[b+3],v[c+3])<foot||Math.min(v[a+3],v[b+3],v[c+3])>roof)continue;
  let p=one,wide=false;
  if(!compact){
   // Keep long triangles independent. Joining one large triangular apron
   // to its neighbours could close a drainage cut or bridge a road.
   const x0=Math.min(v[a],v[b],v[c]),x1=Math.max(v[a],v[b],v[c]);
   const z0=Math.min(v[a+2],v[b+2],v[c+2]),z1=Math.max(v[a+2],v[b+2],v[c+2]);
   wide=x1-x0>1.1||z1-z0>1.1;
   if(wide)p=patch();
   else{
    const key=Math.floor((x0+x1)*.5)*65536+Math.floor((z0+z1)*.5);
    p=patches.get(key);
    if(!p)patches.set(key,p=patch());
   }
  }
  clip(p,a,b);clip(p,b,c);clip(p,c,a);
  if(wide)emit(api,p,source);
 }
 if(one)emit(api,one,source);
 for(const p of patches.values())emit(api,p,source);
}

// A 100 m bank needs only the few metres beside the car. Partition its
// draw on first approach using triangle bounds, delaying all ground samples
// and hull generation until the car can actually reach the individual tile.
// The linked index points into the original mesh. No vertex data is copied.
function partition(api,ground,geometry,world,source,cache){
 const p=geometry.attributes.position,index=geometry.index?.array,d=geometry.drawRange;
 const last=Math.min(index?.length??p.count,d.start+d.count);
 const next=new Int32Array(Math.ceil(last/3)),e=world.elements;
 const cells=new Map();
 const identity=!p.normalized&&p.itemSize===3&&p.array&&!p.isInterleavedBufferAttribute&&e[0]===1&&e[10]===1&&e[4]===0&&e[8]===0&&e[1]===0&&e[6]===0&&e[2]===0&&e[12]===0&&e[14]===0;
 const xyz=p.array;
 for(let i=d.start;i+2<last;i+=3){
  let x0=Infinity,z0=Infinity,x1=-Infinity,z1=-Infinity;
  if(identity&&index){
   const a=3*index[i],b=3*index[i+1],c=3*index[i+2];
   x0=Math.min(xyz[a],xyz[b],xyz[c]);x1=Math.max(xyz[a],xyz[b],xyz[c]);
   z0=Math.min(xyz[a+2],xyz[b+2],xyz[c+2]);z1=Math.max(xyz[a+2],xyz[b+2],xyz[c+2]);
  }else for(let j=i;j<i+3;j++){
   const k=index?index[j]:j;
   const u=p.getX(k),v=p.getZ(k);
   const x=e[0]*u+e[4]*p.getY(k)+e[8]*v+e[12];
   const z=e[2]*u+e[6]*p.getY(k)+e[10]*v+e[14];
   x0=Math.min(x,x0);x1=Math.max(x,x1);z0=Math.min(z,z0);z1=Math.max(z,z1);
  }
  const key=Math.floor((x0+x1)/12)*65536+Math.floor((z0+z1)/12);
  let cell=cells.get(key);
  if(!cell)cells.set(key,cell={l:x0,r:x1,b:z0,f:z1,head:-1});
  else{
   cell.l=Math.min(cell.l,x0);cell.r=Math.max(cell.r,x1);
   cell.b=Math.min(cell.b,z0);cell.f=Math.max(cell.f,z1);
  }
  next[i/3]=cell.head;cell.head=i;
 }
 for(const {l,r,b,f,head} of cells.values()){
  api.defer((l+r)*.5,(b+f)*.5,Math.max(r-l,f-b)*.5,()=>slice(api,ground,geometry,world,false,source,cache,head,next),.85);
 }
}

export function collectRocks(T,track,terrain,api){
 const root=terrain.group,ground=terrain.renderedGroundY??terrain.groundY;
 if(!root||!ground)return;
 const instance=new T.Matrix4(),matrix=new T.Matrix4(),box=new T.Box3();
 const cache={seen:new Uint32Array(),id:0};
 function collect(mesh){
  if(!mesh.isMesh||!mesh.layers.isEnabled(0))return;
  const {name,material,userData}=mesh;
  const geometry=userData.contactScan?.()??mesh.geometry;
  const all=userData.rockTransforms??userData.logTransforms;
  if(!all&&!staticRock(mesh))return;
  const source={kind:userData.logTransforms?'trunk':'rock',name};
  if(material.alphaTest>0||material.transparent||userData.farRock)return;
  if(geometry.attributes.standBand?.getY(0)>0)return;
  mesh.updateWorldMatrix(true,false);
  // Large static scans already carry a sphere. Use it only for scheduling,
  // without another synchronous sweep of every photogrammetry vertex.
  const sphere=!mesh.isInstancedMesh&&!geometry.boundingBox&&geometry.boundingSphere;
  if(!sphere&&!geometry.boundingBox)geometry.computeBoundingBox();
  function queue(local){
   if(local)matrix.multiplyMatrices(mesh.matrixWorld,local);else matrix.copy(mesh.matrixWorld);
   if(sphere)sphere.getBoundingBox(box).applyMatrix4(matrix);
   else box.copy(geometry.boundingBox).applyMatrix4(matrix);
   const {min,max}=box,d=Math.max(max.x-min.x,max.z-min.z);
   // A raised gravel apron can be nearly a metre above the terrain
   // immediately below it. A loose chip cannot present a taller step
   // than the entire chip, regardless of the drop under that apron.
   const minHeight=source.kind==='rock'&&d<2.1?step:foot;
   if(max.y-min.y<minHeight||d<.21)return;
   const x=.5*(min.x+max.x),z=.5*(min.z+max.z);
   if(!api.near(x,z,d*.5))return;
   const world=matrix.clone();
   const large=d>16&&geometry.attributes.position.count>50&&api.defer;
   const install=large?()=>partition(api,ground,geometry,world,source,cache):
    ()=>slice(api,ground,geometry,world,d<2.1,source,cache);
   // Resolve the few map-sized slabs at load, before a timed lap can
   // hit their bounds. Their individual tiles are still just-in-time.
   if(!api.defer||large&&(d>260||geometry.attributes.position.count>38000))install();
   else api.defer(x,z,d*.5,install,large?4:1.3);
  }
  if(all)all(queue);
  else if(mesh.isInstancedMesh)for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,instance);queue(instance);
  }
  else queue();
 }
 root.traverse(collect);
 // Haruna loads the large lava strips when the car reaches their basin.
 // They are direct children added once, after the normal scan promise.
 if(track.circuitId==='akina'&&track.layout!=='grand'){
  root.addEventListener('childadded',({child})=>{if(child.userData.lavaFace)collect(child);});
 }
}
