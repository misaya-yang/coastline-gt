// Dolly around the photographed subject, preserving an upright horizon.
// The car stays in metres. The canvas fills the stage and the lens shifts
// off-axis into the area left by live controls, without scaling its pixels.
const clamp=(n,lo,hi)=>Math.min(hi,Math.max(lo,n));
const mix=(a,b,t)=>a+t*(b-a);
const directions={
 // Stay on the same flank when cutting between the two three-quarter
 // views. An almost 180-degree pan used to whip through a narrow end view.
 front:[1.04,.148,.98],rear:[.98,.18,-1.08],
 side:[1,.092,.009],sideRight:[-1,.092,.009],
 rim:[1,.134,.32],hood:[.06,1.22,.78]
};
export function composition(stage,editor){
 const style=getComputedStyle(stage);
 const n=(name,fallback)=>{
  const x=parseFloat(style.getPropertyValue('--photo-'+name));
  return Number.isFinite(x)?clamp(x,0,1):fallback;
 };
 const [x0,y0,x1,y1]=editor?[.055,.17,.945,.746]:[.046,.096,.954,.887];
 const left=n('left',x0),right=n('right',x1),top=n('top',y0),bottom=n('bottom',y1);
 return {width:Math.max(.30,right-left),height:Math.max(.25,bottom-top),x:(right+left)*.5,y:(top+bottom)*.5};
}
export function createStudioCamera(T,camera,orbit,{stage,canvas,subject,invalidate}){
 const centre=new T.Vector3(),size=new T.Vector3(),point=new T.Vector3();
 const back=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3();
 const near=new T.Vector3(),angles=new T.Spherical();
 const fallback=new T.Box3(new T.Vector3(-1,0,-2.35),new T.Vector3(1,1.3,2.35));
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let animation=null,shiftX=0,shiftY=0;
 function setLens(fov,x,y){
  const w=canvas.clientWidth||1,h=canvas.clientHeight||1;
  shiftX=x;shiftY=y;camera.fov=fov;
  camera.setViewOffset(w,h,w*x,h*y,w,h);
 }
 function interrupt(){animation=null;}
 // Clear the overhead soft boxes and the structural beams on all aspects.
 // Contract only along the viewing ray. While dollying, open the aperture
 // angle to keep the projected car at the same scale on the focal plane.
 function limitDistance(){
  near.subVectors(camera.position,orbit.target);
  const factor=Math.min(1,12.6/Math.max(.001,near.length()),
   (6.55-orbit.target.y)/Math.max(.001,near.y));
  if(factor<1)camera.position.copy(orbit.target).addScaledVector(near,factor);
  return factor;
 }
 function move(which,editor,immediate=false){
  animation=null;
  orbit.minDistance=editor?1.05:3.7;orbit.maxDistance=12.6;
  orbit.enableDamping=false;orbit.update();orbit.enableDamping=true;
  if(which==='orbit'){invalidate();return;}
  const item=subject();
  const bounds=item?.root?.userData.showroomBounds??fallback;
  const pos=directions[which]??directions.front;
  const rect=composition(stage,editor);
  bounds.getCenter(centre);bounds.getSize(size);
  centre.y=size.y*.46;
  const wide=camera.aspect>=2.04;
  back.set(pos[0],pos[1]*(wide?.83:1),pos[2]).normalize();
  right.crossVectors(camera.up,back).normalize();up.crossVectors(back,right).normalize();
  // A restrained telephoto front quarter keeps the wheels circular. Fit
  // both sides against the actual perspective depths, including the nose.
  const fov=clamp(2*Math.atan(.368/camera.aspect)*180/Math.PI,20,56);
  const fy=Math.tan(fov*Math.PI/360),fx=fy*camera.aspect;
  let distance=4.6,dx=0,dy=0;
  if(which==='rim'&&item){
   const axle=item.footprint.axles[0];centre.set(axle.halfTrack,axle.r,axle.z);
   distance=1.29*axle.r/Math.min(fy*rect.height,fx*rect.width);
  }else if(which==='hood'){
   centre.set(0,size.y*.49,size.z*.263);
   distance=Math.max(1.38/(fx*rect.width),1.2/(fy*rect.height));
  }else{
   const extents=[];
   for(let i=0;i<8;i++){
    point.set(i&1?bounds.min.x:bounds.max.x,i&2?bounds.min.y:bounds.max.y,i&4?bounds.min.z:bounds.max.z).sub(centre);
    extents.push([point.dot(right),point.dot(up),point.dot(back)]);
   }
   // The closest bumper and the opposite rear shoulder are at different
   // distances. Solve for the span first and centre the projection after.
   const extent=d=>extents.reduce((b,[x,y,z])=>{
    const u=x/((d-z)*fx),v=y/((d-z)*fy);
    return [Math.min(b[0],u),Math.max(b[1],u),Math.min(b[2],v),Math.max(b[3],v)];
   },[Infinity,-Infinity,Infinity,-Infinity]);
   let lo=4.6,hi=29;
   for(let j=0;j<13;j++){
    const d=(lo+hi)*.5,[left,right,bottom,top]=extent(d);
    if(right-left>rect.width*1.96||top-bottom>rect.height*1.96)lo=d;else hi=d;
   }
   distance=hi;
   const [l,r,b,t]=extent(distance);
   dx=(l+r)*.25;dy=-(b+t)*.25;
  }
  const target=new T.Spherical().setFromVector3(back);
  target.radius=distance;
  const from=new T.Spherical().setFromVector3(near.subVectors(camera.position,orbit.target));
  const delta=target.theta-from.theta;
  const travel=Math.atan2(Math.sin(delta),Math.cos(delta));
  target.theta=from.theta+travel;
  animation={from,target,aim:centre.clone(),start:orbit.target.clone(),time:performance.now(),
   duration:immediate||!item||reduced.matches?0:Math.min(860,350+Math.abs(travel)*160),
   fov0:camera.fov,fov,x:dx+.5-rect.x,y:dy+.5-rect.y,x0:shiftX,y0:shiftY};
  advance(performance.now());invalidate();
 }
 function advance(now){
  if(!animation)return false;
  const a=animation;
  const t=a.duration?clamp((now-a.time)/a.duration,0,1):1;
  const q=t*t*t*(10+t*(-15+t*6));
  const clear=Math.min(1,Math.abs(a.target.theta-a.from.theta)*.44);
  const arc=Math.sin(Math.PI*q)*clear;
  angles.set(mix(a.from.radius,a.target.radius,q)+arc*.55,
   mix(a.from.phi,a.target.phi,q)-.044*arc,mix(a.from.theta,a.target.theta,q));
  orbit.target.lerpVectors(a.start,a.aim,q);
  camera.position.setFromSpherical(angles).add(orbit.target);
  const d=limitDistance(),fov=mix(a.fov0,a.fov,q);
  setLens(2*Math.atan(Math.tan(fov*Math.PI/360)/d)*180/Math.PI,mix(a.x0,a.x,q),mix(a.y0,a.y,q));
  if(t>=1)animation=null;
  return true;
 }
 function joystick(x,y,zoom,dt){
  interrupt();
  angles.setFromVector3(near.subVectors(camera.position,orbit.target));
  angles.theta+=x*dt*2.05;
  angles.phi=clamp(angles.phi-y*dt*1.34,.095,orbit.maxPolarAngle);
  angles.radius=clamp(angles.radius*Math.exp(zoom*dt*1.65),orbit.minDistance,orbit.maxDistance);
  camera.position.setFromSpherical(angles).add(orbit.target);
  invalidate();
 }
 return {move,advance,interrupt,joystick,limitDistance,get moving(){return animation!==null;}};
}
