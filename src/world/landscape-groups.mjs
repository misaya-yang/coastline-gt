import {standTransitions} from './stand-transition.mjs';

// Ordinary THREE.LOD switches a whole parcel on the distance to its pivot.
// A 100 m orchard can therefore lose the trees nearest the road before the
// first tree in the neighbouring parcel appears. Keep the authored levels,
// but stream their root bounds, and resolve the overlap per instance.
export function landscapeGroups(T,root){
 const regions=[],stands=standTransitions(T);
 const point=new T.Vector3(),matrix=new T.Matrix4();
 root.traverse(lod=>{
  if(!lod.isLOD||!lod.autoUpdate||lod.levels.length<2||!lod.visible)return;
  const layers=[];
  for(const {object,distance} of lod.levels){
   const meshes=[];
   let valid=true;
   object.traverse(mesh=>{
    if(mesh.isLOD){valid=false;return;}
    if(!mesh.isMesh)return;
    // Animated, transparent and custom passes own their own transitions.
    const m=mesh.material;
    if(!(m?.isMeshStandardMaterial||m?.isMeshLambertMaterial)||m.transparent||
      mesh.isSkinnedMesh||mesh.userData.standBand||mesh.geometry.morphAttributes.position||
      mesh.instanceMatrix?.usage===T.DynamicDrawUsage){valid=false;return;}
    meshes.push(mesh);
   });
   if(!valid)return;
   // A final empty level marks the end of the visibility budget.
   if(!meshes.length&&object!==lod.levels.at(-1).object)return;
   layers.push({object,distance,meshes});
  }
  for(let i=0;i<layers.length;i++){
   const {meshes,distance,object}=layers[i];
   if(!meshes.length){object.visible=false;continue;}
   const next=layers[i+1];
   const a=distance*.86,b=distance;
   const c=next?next.distance*(next.meshes.length?.86:.84):1e6;
   const d=next?.distance??1e6+1;
   let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
   for(const mesh of meshes){
    for(let j=0;j<(mesh.isInstancedMesh?mesh.count:1);j++){
     if(mesh.isInstancedMesh){
      mesh.getMatrixAt(j,matrix);
      point.setFromMatrixPosition(matrix).applyMatrix4(mesh.matrixWorld);
     }else point.setFromMatrixPosition(mesh.matrixWorld);
     left=Math.min(left,point.x);right=Math.max(right,point.x);
     top=Math.min(top,point.z);bottom=Math.max(bottom,point.z);
    }
   }
   // A private draw view keeps the unwindowed reference geometry available
   // for buildings or groves outside these tiles. Vertex storage is shared.
   stands.fixed(meshes,a,b,c,d,true);
   regions.push({object,left,right,top,bottom,a,d});
  }
  // No secondary probe or wet reflection can now replace the driver's tier.
  lod.autoUpdate=false;
 });
 if(!regions.length)return null;
 return (camera,pose)=>{
  stands.prepare(camera,pose);
  const {x,z}=camera.position;
  for(const {object,left,right,top,bottom,a,d} of regions){
   const dx=Math.max(left-x,x-right,0),dz=Math.max(top-z,z-bottom,0);
   const farX=Math.max(Math.abs(x-left),Math.abs(x-right));
   const farZ=Math.max(Math.abs(z-top),Math.abs(z-bottom));
   const lead=stands.ahead((left+right)*.5,(top+bottom)*.5);
   object.visible=dx*dx+dz*dz<(d+lead)**2&&farX*farX+farZ*farZ>=a*a;
  }
 };
}
