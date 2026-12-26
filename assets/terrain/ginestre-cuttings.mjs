import {canLoadCoastal} from './coastal-scans.mjs';

// World X,Z (metres), yaw, measured scale and minimum embedment. Keep
// different districts separate so a glimpse of one does not draw the rest.
const ponente=['Ponente / surveyed vineyard bluff',{
 headland:[[-138,484,-2.11,1.17,1.15,.87,2.1],[-130,528,-1.66,1.22,1.43,.87,4.3]],
 rib:[[-138,501,-1.56,1.5,1.21,1,2.3]],
 undercut:[[-135,516,-1.93,1.54,1.22,.93,2.4]],
},true];
export const coastalBeds=[
 ponente,
 ['Sella del Belvedere / surveyed',{
  headland:[[104,634,2.63,.94,.74,.89,2.32]],
  rib:[[247,553,-.48,.91,.78,.90,2.06],[82,653,2.22,.77,.66,.83,2.17]],
  undercut:[[25,642,2.22,1.05,.74,.91,1.92]],
 }],
 ['Vallone / exposed bed below the orchard',{
  rib:[[242,395,-.92,.81,.81,.81,2.84]],
 }],
 ['Fondovalle / surveyed',{
  headland:[[362,191,-1.14,1.59,1.20,1.06,4.2]],
  rib:[[315,140,-.59,1.03,.81,1.04,5.71],[414,176,-.72,1.35,1.,1.10,5.58],
   [357,181,-.71,1.48,1.23,1.06,3.0],[388,191,-.42,1.54,.94,.91,3.1]],
  undercut:[[352,150,-.65,1.10,.88,1.10,2.45],[372,192,-.52,1.09,1.34,1.1,3.1]],
 },true],
 ['Costa delle Lastre / exposed surveyed',{
  headland:[[499,394,-1.35,1.08,.79,.94,3.09],[511,405,-1.50,1.02,.81,.84,2.70]],
  rib:[[438,320,-1.34,.81,.72,.89,2.30],[501,403,-1.44,.69,.53,.85,2.07],
   [565,410,-.75,1.00,.78,.98,2.68],[694,527,2.18,.80,.72,.82,2.17]],
  undercut:[[430,303,-1.60,1.05,.64,.95,1.60],[533,410,-1.22,1.07,.62,.87,1.72]],
 }],
];

// Seat a rigid, photographed section along the local strike. Sample the
// rendered surface under both ends, then bury its lowest row, retaining the
// source normals and UVs. The same scan geometry is shared by every batch.
export function bedGinestreScan(T,geo,sites,material,ground,{low=false}={}){
 const batch=new T.InstancedMesh(geo,material,sites.length);
 const pose=new T.Object3D(),point=new T.Vector3(),p=geo.attributes.position;
 for(const [i,[x,z,yaw,sx,sy,sz,embed]] of sites.entries()){
  pose.position.set(x,ground(x,z)-embed,z);
  const r=(geo.boundingBox.max.x-geo.boundingBox.min.x)*.37*sx;
  const dx=r*Math.cos(yaw),dz=-r*Math.sin(yaw);
  const dip=Math.atan2(ground(x+dx,z+dz)-ground(x-dx,z-dz),2*r);
  pose.rotation.set(0,yaw,Math.max(-.36,Math.min(.36,dip)),'YXZ');
  pose.scale.set(sx,sy,sz);pose.updateMatrix();
  // Check the original bottom row against the rendered terrain triangles
  // rather than assuming a level base at the centre of the projection.
  let sink=0;
  for(let j=0;j<p.count;j++){
   if(p.getY(j)>.17)continue;
   point.fromBufferAttribute(p,j).applyMatrix4(pose.matrix);
   sink=Math.max(sink,point.y-ground(point.x,point.z)+.16);
  }
  pose.position.y-=sink;pose.updateMatrix();
  batch.setMatrixAt(i,pose.matrix);
 }
 batch.castShadow=!low;batch.receiveShadow=true;
 batch.computeBoundingSphere();
 return batch;
}

// On a convex bluff the edge of a scan can hang outside the slope even with
// its entire bottom row buried. Taper the cut perimeter into the receiving
// terrain. Keep the photographed core, metre UVs and source meshes intact.
export function blendGinestreCuttings(T,planted,ground,{groundMat,groundVertexAt}={}){
 const source=planted.geometry,p=source.attributes.position,uv=source.attributes.uv;
 const count=p.count,idx=source.index.array,box=source.boundingBox;
 const vertices=new Float32Array(count*planted.count*3);
 const coordinates=new Uint16Array(count*planted.count*2);
 const indices=new Uint32Array(idx.length*planted.count);
 const colour=groundMat?new Float32Array(vertices.length):null;
 const facies=groundMat?new Float32Array(count*planted.count*2):null;
 const sample={};
 const pose=new T.Matrix4(),v=new T.Vector3();
 const halfWidth=(box.max.x-box.min.x)/2,height=box.max.y-box.min.y,depth=box.max.z-box.min.z;
 // The deepest recess is not the same datum in all three scans.
 // Reference the median captured face to the bank. In particular the
 // undercut's front lies almost at its AABB centre, behind the others.
 const offsets=new Float32Array(count);
 for(let i=0;i<count;i++)offsets[i]=p.getZ(i);
 const seat=Math.max(.015*depth,.28*depth-offsets.sort()[count>>1]);
 for(let n=0;n<planted.count;n++){
  planted.getMatrixAt(n,pose);
  const m=pose.elements,upScale=Math.hypot(m[4],m[5],m[6]);
  const outward=Math.hypot(m[8],m[10]),dx=m[8]/outward,dz=m[10]/outward;
  const spanScale=Math.hypot(m[0],m[1],m[2]);
  // The scan lies against a sloping receiving plane. Its vertical axis
  // follows the local rise, so one metre of scan stays close to one
  // metre of exposed rock on steep sections as well as gentle slopes.
  const r=Math.max(2.5,.29*height*upScale),x0=m[12],z0=m[14];
  const gradient=(ground(x0-r*dx,z0-r*dz)-ground(x0+r*dx,z0+r*dz))/(2*r);
  const sine=Math.sin(Math.atan(Math.max(0,Math.min(2.25,gradient))));
  const cosine=Math.sqrt(1-sine*sine);
  for(let i=0;i<count;i++){
   v.fromBufferAttribute(p,i);
   const cross=v.x/halfWidth,up=(v.y-box.min.y)/height,back=(v.z-box.min.z)/depth;
   const dip=(.50-up)*height*upScale*cosine;
   const footX=x0+v.x*spanScale*dz+dx*dip,footZ=z0-v.x*spanScale*dx+dz*dip;
   const edge=1-Math.hypot(cross,2*up-1);
   const t=Math.min(1,Math.max(0,(Math.min(edge,back)-.018)*2.67));
   const cover=t*t*(3-2*t);
   const rise=(v.z+seat)*outward;
   const x=footX+dx*sine*rise*cover,z=footZ+dz*sine*rise*cover;
   const rock=ground(footX,footZ)+rise*cosine;
   const soil=ground(x,z)-.52;
   const y=soil+(rock-soil)*cover,k=n*count+i;
   v.set(x,y,z).toArray(vertices,k*3);
   if(groundMat){
    // Deformation changes the face aspect. Carry the underlying metre
    // projection across the contact instead of stretching a photographed
    // patch over the buried perimeter of the scan.
    groundVertexAt(x,z,sample);
    const open=Math.min(1,Math.max(0,(y-sample.y)*.60));
    const stone=.155+.08*back;
    colour[3*k]=sample.r+(stone-sample.r)*open;
    colour[3*k+1]=sample.g+(.88*stone-sample.g)*open;
    colour[3*k+2]=sample.b+(.71*stone-sample.b)*open;
    facies[2*k]=Math.min(1,.55+.48*open);
    facies[2*k+1]=sample.hab;
   }
  }
  coordinates.set(uv.array,n*count*2);
  for(let i=0;i<idx.length;i++)indices[n*idx.length+i]=idx[i]+n*count;
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(vertices,3));
 g.setAttribute('uv',new T.BufferAttribute(coordinates,2,true));
 if(groundMat){
  g.setAttribute('color',new T.BufferAttribute(colour,3));
  g.setAttribute('coastalHabitat',new T.BufferAttribute(facies,2));
 }
 g.setIndex(new T.BufferAttribute(indices,1));
 g.computeVertexNormals();g.computeBoundingSphere();
 const fitted=new T.Mesh(g,groundMat??planted.material);
 fitted.receiveShadow=true;fitted.castShadow=planted.castShadow;
 return fitted;
}

// Plans follow geological contacts in map coordinates, well outside
// cultivated sites. Pick only the exposed portions of each contact.
// Each control edge has a different step and scale as the formation
// thins. Neighbouring cuts overlap in strike but split across gullies.
const escarpments=[
 ['Sorgenti',[[552,-812],[586,-746],[636,-691],[648,-624],[669,-555],[692,-499]]],
 ['Rio',[[321,72],[385,103],[435,135],[496,155],[524,182],[526,235],[549,272]]],
 ['Tramontana',[[192,597],[246,627],[321,684],[398,701],[480,663],[543,632]]],
 ['Croce Alta',[[758,-439],[816,-391],[857,-334],[870,-263],[919,-196]]],
];

export function divideSections(ground,distance,{grand,low}){
 const plans=[];
 for(const [ridge,line] of escarpments){
  if(!grand&&ridge!=='Tramontana'&&ridge!=='Rio')continue;
  const shapes={};
  for(let j=1;j<line.length;j++){
   const [a,b]=line[j-1],[c,d]=line[j],span=Math.hypot(c-a,d-b);
   const n=Math.round(span/(low?31:23));
   for(let i=0;i<n;i++){
    const t=(i+.5)/n,u=a+t*(c-a),v=b+t*(d-b);
    // Find the rock face rather than the broad shelf above or below it.
    let grade=.54,site;
    for(const h of [-19,-11,-4,3,11,19]){
     const x=u+h*(d-b)/span,z=v-h*(c-a)/span;
     if(distance(x,z)<75||ground(x,z)<61)continue;
     const dx=(ground(x-6,z)-ground(x+6,z))/12;
     const dz=(ground(x,z-6)-ground(x,z+6))/12;
     const slope=Math.hypot(dx,dz);
     if(slope<=grade||slope>2.4)continue;
     grade=slope;
     const az=Math.atan2(dx,dz);
     const scale=1.36+.53*Math.sin(.12*u+.17*v)**2;
     site=[x,z,az,scale*1.32,scale*(.94+.34*Math.cos(.16*v)**2),.49+scale*.19,1.4];
    }
    if(!site)continue;
    const cut=grade>1.2?'headland':(i+j)%3===0?'undercut':'rib';
    (shapes[cut]??=[]).push(site);
   }
  }
  if(Object.keys(shapes).length)plans.push([ridge+' / exposed divide',shapes,true]);
 }
 return plans;
}

// Every divide is at least 75 m from the road. The compact mesh carries
// its surveyed dimensions and uses the ground material, so a high-tier
// driver never downloads the low-tier albedo, roughness or normal maps.
async function divideSource(T,kind){
 const [{coastalSections},{decodeOutcrop}]=await Promise.all([
  import('./scanned-outcrops/catalog.mjs'),import('./mesa-outcrops/loader.mjs')
 ]);
 const part=coastalSections.find(o=>o.id===kind);
 const response=await fetch(new URL('scanned-outcrops/'+part.far,import.meta.url),{signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Ligurian divide '+response.status);
 const decoded=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 const size=Math.max(part.sourceSize[0],part.sourceSize[2]);
 return decodeOutcrop(T,decoded).scale(size,size,size);
}

export async function mountGinestreCuttings(T,group,ground,distance,{low,grand,width,groundMat,groundVertexAt}){
 if(!canLoadCoastal())return;
 const districts=grand?coastalBeds:[ponente],ridges=divideSections(ground,distance,{grand,low});
 const {loadScannedOutcrop}=await import('./scanned-outcrops/loader.mjs');
 const shapes=new Set(districts.flatMap(([,shapes])=>Object.keys(shapes)));
 await Promise.all([...shapes].map(async kind=>{
  const scan=await loadScannedOutcrop(T,kind,{low});
  function mount(plans,geometry,remote){
   for(const [label,clusters,projectOntoSlope] of plans){
    const sites=clusters[kind]?.filter(([x,z])=>distance(x,z)>width+17);
    if(!sites?.length)continue;
    const rigid=bedGinestreScan(T,geometry,sites,scan.material,ground,{low:remote||low});
    const batch=projectOntoSlope?
      blendGinestreCuttings(T,rigid,ground,{groundMat,groundVertexAt}):rigid;
    batch.name=label+' '+kind;
    group.add(batch);
   }
  }
  mount(districts,scan.geometry,false);
  if(!ridges.some(([,clusters])=>clusters[kind]))return;
  const source=low?scan.geometry:await divideSource(T,kind);
  mount(ridges,source,true);
  if(!low)source.dispose();
 }));
}
