/** Keep the directional light's projected texel grid stationary as the car moves.
 * Snap in the light's right/up plane. Snapping world X/Z shears on graded roads.
 * The small forward lead covers the next bend without dropping the player's tail. */
export function followSun(T,sun,direction){
 const key=direction.clone().normalize();
 const right=new T.Vector3(0,1,0).cross(key).normalize();
 const up=new T.Vector3().crossVectors(key,right).normalize();
 const focus=new T.Vector3(),last=new T.Vector3(Infinity,Infinity,Infinity);
 return camera=>{
  const {camera:ortho,mapSize}=sun.shadow;
  const dx=(ortho.right-ortho.left)/mapSize.x,dy=(ortho.top-ortho.bottom)/mapSize.y;
  if(camera.getWorldDirection)camera.getWorldDirection(focus).multiplyScalar(13);
  else focus.set(0,0,0);
  focus.add(camera.position);
  const x=Math.round(focus.dot(right)/dx)*dx,y=Math.round(focus.dot(up)/dy)*dy;
  const z=Math.round(focus.dot(key)/4)*4;
  if(last.x===x&&last.y===y&&last.z===z)return;
  last.set(x,y,z);
  sun.target.position.copy(right).multiplyScalar(x).addScaledVector(up,y).addScaledVector(key,z);
  sun.position.copy(sun.target.position).addScaledVector(key,124);
  sun.target.updateMatrixWorld();
  sun.updateMatrixWorld();
 };
}

// The site survey covers distant structures. Reserve the moving depth pass
// for the wheel arches, posts and individual branches nearest the observer.
export function focusSun(terrain,track,weather,ultra=false){
 const shadow=terrain.sun.shadow;
 const clear=weather==='clear',night=track.circuitId==='akina'&&!track.day;
 const size=ultra?(clear&&!night?4096:3072):clear&&!night?2048:1536,extent=clear?38:44;
 shadow.mapSize.set(size,size);
 Object.assign(shadow.camera,{left:-extent,right:extent,bottom:-extent,top:extent});
 shadow.camera.updateProjectionMatrix();
 shadow.normalBias=1.05*(2*extent/size);
 shadow.bias=-.000152;
 shadow.intensity=clear?1:.49;
 shadow.needsUpdate=true;
}

// The production cars have single-skin fenders, grilles and roofs. Back-face
// only depth rendering opens holes in their silhouettes when viewed from above.
export function closeCoachwork(T,car){
 car.root.traverse(part=>{
  if(!part.isMesh||!part.castShadow)return;
  for(const material of Array.isArray(part.material)?part.material:[part.material]){
   if(material&&!material.transparent)material.shadowSide=T.DoubleSide;
  }
 });
}
