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
export function blendGinestreCuttings(T,planted,ground){
 const source=planted.geometry,p=source.attributes.position,uv=source.attributes.uv;
 const count=p.count,idx=source.index.array,box=source.boundingBox;
 const vertices=new Float32Array(count*planted.count*3);
 const coordinates=new Uint16Array(count*planted.count*2);
 const indices=new Uint32Array(idx.length*planted.count);
 const pose=new T.Matrix4(),v=new T.Vector3();
 const halfWidth=(box.max.x-box.min.x)/2,height=box.max.y-box.min.y,depth=box.max.z-box.min.z;
 for(let n=0;n<planted.count;n++){
  planted.getMatrixAt(n,pose);
  const m=pose.elements,upScale=Math.hypot(m[4],m[5],m[6]);
  const outward=Math.hypot(m[8],m[10]),dx=m[8]/outward,dz=m[10]/outward;
  for(let i=0;i<count;i++){
   v.fromBufferAttribute(p,i);
   const cross=v.x/halfWidth,up=(v.y-box.min.y)/height,back=(v.z-box.min.z)/depth;
   // Use the scan's up axis along the dip of the receiver. This keeps the
   // stone ledges continuous on steep slopes without presenting a flat,
   // rectangular rear cut to a car turning around the opposite flank.
   const dip=(.52-up)*height*upScale+.61*Math.sin(.61*v.x)+.26*v.z;
   const x=m[12]+v.x*m[0]+dx*dip,z=m[14]+v.x*m[2]+dz*dip;
   const toe=ground(x,z);
   const edge=Math.max(0,1-Math.hypot(cross,1.96*(up-.49)));
   const t=Math.min(1,Math.max(0,(Math.min(edge,back)-.047)*3.7));
   const cover=t*t*(3-2*t);
   // Preserve actual recesses, projecting beds and their photographic UVs.
   // The outer perimeter and the back of the mesh meet below the soil.
   const rise=(v.z+.58*depth*(up-.27))*outward;
   v.set(x,toe-.48+(.48+rise)*cover,z).toArray(vertices,(n*count+i)*3);
  }
  coordinates.set(uv.array,n*count*2);
  for(let i=0;i<idx.length;i++)indices[n*idx.length+i]=idx[i]+n*count;
 }
 const g=new T.BufferGeometry();
 g.setAttribute('position',new T.BufferAttribute(vertices,3));
 g.setAttribute('uv',new T.BufferAttribute(coordinates,2,true));
 g.setIndex(new T.BufferAttribute(indices,1));
 g.computeVertexNormals();g.computeBoundingSphere();
 const fitted=new T.Mesh(g,planted.material);
 fitted.receiveShadow=true;fitted.castShadow=planted.castShadow;
 return fitted;
}

export async function mountGinestreCuttings(T,group,ground,distance,{low,grand,width}){
 if(!canLoadCoastal())return;
 const districts=grand?coastalBeds:[ponente];
 const {loadScannedOutcrop}=await import('./scanned-outcrops/loader.mjs');
 const shapes=new Set(districts.flatMap(([,shapes])=>Object.keys(shapes)));
 await Promise.all([...shapes].map(async kind=>{
  const scan=await loadScannedOutcrop(T,kind,{low});
  const {geometry}=scan;
  for(const [label,clusters,projectOntoSlope] of districts){
   const sites=clusters[kind]?.filter(([x,z])=>distance(x,z)>width+17);
   if(!sites?.length)continue;
   const rigid=bedGinestreScan(T,geometry,sites,scan.material,ground,{low});
   const batch=projectOntoSlope?
     blendGinestreCuttings(T,rigid,ground):rigid;
   batch.name=label+' '+kind;
   group.add(batch);
  }
 }));
}
