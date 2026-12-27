// A local, bounded planar camera for the polished concrete. Its clipped
// render stays scene-linear and is mip-filtered by the floor's roughness.
export function createStudioFloorReflection(T,renderer,{small=false,level=0}={}) {
 const width=small?320:640,height=small?180:360;
 const useHdr=renderer.extensions.has('EXT_color_buffer_float');
 const target=new T.WebGLRenderTarget(width,height,{
  type:useHdr?T.HalfFloatType:T.UnsignedByteType,
  minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true,
 });
 const virtual=new T.PerspectiveCamera();
 const matrix=new T.Matrix4();
 const project=new T.Matrix4().set(.5,0,0,.5,0,.5,0,.5,0,0,.5,.5,0,0,0,1);
 const clipPlane=new T.Plane(new T.Vector3(0,1,0),-level+.011);
 const viewPlane=new T.Plane(),clip=new T.Vector4(),corner=new T.Vector4();
 const orientation=new T.Matrix4(),forward=new T.Vector3(),up=new T.Vector3();
 const previousView=new T.Matrix4(),previousProjection=new T.Matrix4();
 let dirty=true,occupied=false,disposed=false;

 function cameraMoved(camera) {
  if(!camera.projectionMatrix.equals(previousProjection))return true;
  const a=camera.matrixWorld.elements,b=previousView.elements;
  const distance=Math.hypot(a[12]-b[12],a[13]-b[13],a[14]-b[14]);
  return distance>(small?.034:.017)||Math.hypot(a[8]-b[8],a[9]-b[9],a[10]-b[10])>(small?.005:.003);
 }

 function projectCamera(camera) {
  orientation.extractRotation(camera.matrixWorld);
  virtual.position.setFromMatrixPosition(camera.matrixWorld);
  virtual.position.y=2*level-virtual.position.y;
  forward.set(0,0,-1).applyMatrix4(orientation);forward.y*=-1;
  up.set(0,1,0).applyMatrix4(orientation);up.y*=-1;
  virtual.up.copy(up);virtual.lookAt(forward.add(virtual.position));
  virtual.updateMatrixWorld();
  virtual.projectionMatrix.copy(camera.projectionMatrix);
  // Reflecting both forward and up reverses the camera's right vector.
  // Reflect the optical centre as well. Otherwise an off-axis workshop
  // crop can remove the very part of the floor underneath the near wheels.
  virtual.projectionMatrix.elements[8]*=-1;
  matrix.copy(project).multiply(virtual.projectionMatrix).multiply(virtual.matrixWorldInverse);

  viewPlane.copy(clipPlane).applyMatrix4(virtual.matrixWorldInverse);
  const normal=viewPlane.normal;
  clip.set(normal.x,normal.y,normal.z,viewPlane.constant);
  const p=virtual.projectionMatrix.elements;
  corner.set((Math.sign(clip.x)+p[8])/p[0],(Math.sign(clip.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
  clip.multiplyScalar(2/clip.dot(corner));
  p[2]=clip.x;p[6]=clip.y;p[10]=clip.z+1-.001;p[14]=clip.w;
  virtual.projectionMatrixInverse.copy(virtual.projectionMatrix).invert();
 }

 function compile(camera,prepare) {
  if(disposed||camera.position.y<level)return;
  projectCamera(camera);
  const previous=renderer.getRenderTarget();
  try {
   renderer.setRenderTarget(target);
   prepare(virtual);
  } finally {
   renderer.setRenderTarget(previous);
  }
 }

 function update(scene,camera,floor) {
  if(disposed||!occupied||camera.position.y<level||!dirty&&!cameraMoved(camera))return;
  dirty=false;
  previousView.copy(camera.matrixWorld);previousProjection.copy(camera.projectionMatrix);
  projectCamera(camera);
  const previousTarget=renderer.getRenderTarget();
  const previousXR=renderer.xr.enabled,previousShadows=renderer.shadowMap.autoUpdate;
  floor.visible=false;
  try {
   renderer.xr.enabled=false;renderer.shadowMap.autoUpdate=false;
   renderer.setRenderTarget(target);
   renderer.state.buffers.depth.setMask(true);
   if(!renderer.autoClear)renderer.clear();
   renderer.render(scene,virtual);
  } finally {
   floor.visible=true;
   renderer.xr.enabled=previousXR;renderer.shadowMap.autoUpdate=previousShadows;
   renderer.setRenderTarget(previousTarget);
   if(camera.viewport)renderer.state.viewport(camera.viewport);
  }
 }
 function invalidate(active=occupied){occupied=active;dirty=true;}
 function dispose(){if(!disposed){disposed=true;target.dispose();}}
 return {matrix,texture:target.texture,invalidate,compile,update,dispose};
}
