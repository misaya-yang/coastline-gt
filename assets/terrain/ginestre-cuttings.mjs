import {canLoadCoastal} from './coastal-scans.mjs';

// World X,Z (metres), yaw, measured scale and minimum embedment. Keep
// different districts separate so a glimpse of one does not draw the rest.
export const coastalBeds=[
 ['Sella del Belvedere / surveyed',{
  headland:[[104,634,2.63,.94,.74,.89,2.32]],
  rib:[[247,553,-.48,.91,.78,.90,2.06],[82,653,2.22,.77,.66,.83,2.17]],
  undercut:[[25,642,2.22,1.05,.74,.91,1.92]],
 }],
 ['Vallone / exposed bed below the orchard',{
  rib:[[242,395,-.92,.81,.81,.81,2.84]],
 }],
 ['Fondovalle / surveyed',{
  rib:[[315,140,-.59,1.03,.81,1.04,5.71],[414,176,-.72,1.35,1.,1.10,5.58]],
  undercut:[[352,150,-.65,1.10,.88,1.10,2.45]],
 }],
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

export async function mountGinestreCuttings(T,group,ground,distance,{low,grand,width}){
 if(!grand||!canLoadCoastal())return;
 const {loadScannedOutcrop}=await import('./scanned-outcrops/loader.mjs');
 const shapes=new Set(coastalBeds.flatMap(([,shapes])=>Object.keys(shapes)));
 await Promise.all([...shapes].map(async kind=>{
  const scan=await loadScannedOutcrop(T,kind,{low});
  const {geometry}=scan;
  for(const [label,clusters] of coastalBeds){
   const sites=clusters[kind]?.filter(([x,z])=>distance(x,z)>width+17);
   if(!sites?.length)continue;
   const batch=bedGinestreScan(T,geometry,sites,scan.material,ground,{low});
   batch.name=label+' '+kind;
   group.add(batch);
  }
 }));
}
