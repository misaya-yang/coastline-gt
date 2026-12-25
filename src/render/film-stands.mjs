// In the wet-road pass only, clip instanced stands individually. The live
// foliage batches span a whole valley. Their renderer-visible count can be
// far larger than the subset that can reach a wet pixel.
export function filmStands(T,scene,layer){
 const batches=[],frustum=new T.Frustum(),clip=new T.Matrix4();
 const transform=new T.Matrix4(),bound=new T.Sphere();
 const viewCenter=new T.Vector3();

 function register(source){
  if(!source.geometry.boundingSphere)source.geometry.computeBoundingSphere();
  const capacity=source.instanceMatrix.count;
  const pass=new T.InstancedMesh(source.geometry,source.material,capacity);
  pass.instanceMatrix.setUsage(T.DynamicDrawUsage);
  if(source.instanceColor)pass.instanceColor=new T.InstancedBufferAttribute(
   new Float32Array(capacity*3),3).setUsage(T.DynamicDrawUsage);
  pass.layers.set(layer);
  pass.name='Wet road / '+source.name;
  pass.matrixAutoUpdate=pass.matrixWorldAutoUpdate=pass.frustumCulled=false;
  pass.receiveShadow=source.receiveShadow;
  pass.visible=false;
  batches.push({source,pass});
 }
 // Mount once, after the traversal that discovers the instanced stands.
 function mount(){
  for(const {pass} of batches)scene.add(pass);
 }
 function update(camera){
  frustum.setFromProjectionMatrix(clip.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
  for(const {source,pass} of batches){
   pass.visible=false;
   if(!source.visible||source.count===0)continue;
   let ancestor=source.parent;
   while(ancestor?.visible)ancestor=ancestor.parent;
   if(ancestor)continue;
   pass.matrixWorld.copy(source.matrixWorld);
   let count=0;
   const matrix=source.instanceMatrix.array,colors=source.instanceColor?.array;
   for(let i=0;i<source.count;i++){
    transform.fromArray(matrix,16*i);
    bound.copy(source.geometry.boundingSphere).applyMatrix4(transform).applyMatrix4(source.matrixWorld);
    bound.radius+=.35; // wind and the needle tips
    viewCenter.copy(bound.center).applyMatrix4(camera.matrixWorldInverse);
    // vehicleFilm stops at 28 m + 110 m. Keep another 18 m for filtered edges.
    if(viewCenter.z+bound.radius < -156||!frustum.intersectsSphere(bound))continue;
    transform.toArray(pass.instanceMatrix.array,16*count);
    if(colors)pass.instanceColor.setXYZ(count,colors[i*3],colors[i*3+1],colors[i*3+2]);
    count++;
   }
   pass.count=count;
   if(!count)continue;
   for(const a of [pass.instanceMatrix,pass.instanceColor]){
    if(!a)continue;
    a.clearUpdateRanges();
    a.addUpdateRange(0,count*a.itemSize);
    a.needsUpdate=true;
   }
   pass.visible=true;
  }
 }
 function hide(){for(const {pass} of batches)pass.visible=false;}
 function dispose(){
  for(const {pass} of batches){pass.removeFromParent();pass.dispose();}
  batches.length=0;
 }
 return {register,mount,update,hide,dispose};
}
