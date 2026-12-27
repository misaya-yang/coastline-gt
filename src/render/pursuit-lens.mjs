/** Focal response is intentionally stronger in the on-board view. On the low
 * rig, increasing the setback and FOV simultaneously used to shrink the tail
 * by a third during a short boost. Limit the change in angular size instead. */
export function chaseDistance(view,speed,boost){
 return view===1?5.30+Math.min(.17,speed*.004)-boost*.10:
     7.38+Math.min(.65,speed*.012)+boost*.06;
}
export function drivingFov(view,speed,boost,small,reduced){
 const base=(small?62:51)+(view===1?4:0);
 const rate=view===1?.104:view===2?.19:.145;
 return base+Math.min(reduced?5:view===1?7:11,speed*rate)+boost*(view===1?3.25:view===2?6:4.5);
}

// Eye height and forward offset are in each loaded coachwork's metres.
// The lens sits just above the windscreen base. Positive Z points towards
// the front axle on all eight calibrated models. Pitch is a downward slope.
export const bonnetMounts=Object.freeze({
 '930':{height:1.056,forward:.732,pitch:.060},
 f40:{height:1.037,forward:.919,pitch:.068},
 svj:{height:.991,forward:1.335,pitch:.108},
 gt3:{height:1.102,forward:.994,pitch:.068},
 gtr:{height:1.147,forward:1.001,pitch:.070},
 chiron:{height:1.128,forward:1.139,pitch:.078},
 r8:{height:1.097,forward:1.118,pitch:.075},
 amggt:{height:1.159,forward:.638,pitch:.057}
});
const coachworkFrames=new WeakMap();
function coachworkFrame(car){
 if(!Object.hasOwn(bonnetMounts,car.model)||car.fallback)return null;
 if(!coachworkFrames.has(car))
  coachworkFrames.set(car,car.root?.getObjectByName(car.model+' | coachwork')??null);
 return coachworkFrames.get(car);
}

export function hasBonnetView(car,hardware){
 return !!hardware&&!!coachworkFrame(car);
}

// Use the same articulated body transform as the painted panels so road
// pitch, bank and chassis heave do not push the camera through the car.
export function bonnetPose(want,target,car,yawBias,floor){
 const frame=coachworkFrame(car);
 if(!frame)return false;
 const mount=bonnetMounts[car.model],distance=21;
 const glance=Math.max(-.056,Math.min(.056,yawBias||0));
 frame.updateWorldMatrix(true,false);
 want.set(0,mount.height,mount.forward).applyMatrix4(frame.matrixWorld);
 target.set(Math.sin(glance)*distance,mount.height-mount.pitch*distance,
  mount.forward+Math.cos(glance)*distance).applyMatrix4(frame.matrixWorld);
 // A crest can rise faster than the interpolated chassis pose. Follow the
 // safe side of the road and carry that same correction to the aim point.
 const lift=Math.max(0,floor(want.x,want.z)+.10-want.y);
 want.y+=lift;
 target.y+=lift;
 return true;
}

// Momentary rear-quarter view. Pick a shoulder once on entry, so the rig
// doesn't jump from one flank to the other when passing the centre line.
export function quarterPose(want,target,pose,forward,side,floor){
 const setback=4.32,arm=side*3.55;
 const {x,y,z}=pose,grade=Math.tan(pose.roadPitch||0);
 want.set(x-forward.x*setback-forward.z*arm,y+1.03-setback*grade,z-forward.z*setback+forward.x*arm);
 want.y=Math.max(want.y,floor(want.x,want.z)+.43);
 target.set(x+forward.x*.68,y+.78+grade*.68,z+forward.z*.68);
}

// The boom and its point of aim share the same road frame. Moving only the
// aim (29% of one sample ahead) used to lose most of the grade and sometimes
// hide the descent behind the tail. Project both offsets onto the tyre plane,
// including any yaw lag on corner entry. Leave a little horizon stabilization
// and keep the parked grid's higher, level view while the car pulls away.
export function alignPursuit(want,target,state,speed){
 const pitch=Math.tan(Math.max(-.32,Math.min(.32,state.roadPitch||0)));
 const bank=Math.tan(Math.max(-.20,Math.min(.20,state.roadBank||0)));
 const x=Math.sin(state.yaw),z=Math.cos(state.yaw);
 const sx=pitch*x+bank*z,sz=pitch*z-bank*x;
 const t=Math.min(1,Math.max(0,speed/10)),running=t*t*(3-2*t);
 want.y+=((want.x-state.x)*sx+(want.z-state.z)*sz)*.82*running;
 target.y+=((target.x-state.x)*sx+(target.z-state.z)*sz)*.82*running;
}

function smooth(a,b,v){
 const t=Math.min(1,Math.max(0,(v-a)/(b-a)));
 return t*t*(3-2*t);
}

// A road preview is useful while the nose is following the occupied lane.
// Once the driver leaves it, the nearest spline can be tens of metres away,
// or even on another level. Release the whole bearing, including elevation.
export function roadPreview(state,width){
 const edge=state.roadWidth??width;
 const aligned=Math.cos(state.yaw-state.roadYaw);
 return .29*(1-smooth(.8*edge,edge+2.4,Math.abs(state.lateral)))*
  smooth(.36,.87,aligned)*smooth(-2,0,state.speed);
}

// Clip the sight line from the cabin to the boom tip against the same real
// cross sections as the body. A small radius keeps the lens out of bark and
// mortar. A plan overlap alone would retract it under bridges or above kerbs.
const clearance=.28;
function entry(o,x,y,z,dx,dy,dz,lengthSq){
 let a=0,b=1;
 if(Math.abs(dy)<1e-6){
  if(y<o.minY-clearance||y>o.maxY+clearance)return 1;
 }else{
  const lo=(o.minY-clearance-y)/dy,hi=(o.maxY+clearance-y)/dy;
  a=Math.max(a,Math.min(lo,hi));b=Math.min(b,Math.max(lo,hi));
  if(a>b)return 1;
 }
 if(o.radius){
  const u=o.x-x,v=o.z-z,along=u*dx+v*dz,cross=u*dz-v*dx;
  const disc=(o.radius+clearance)**2*lengthSq-cross*cross;
  if(disc<0)return 1;
  const span=Math.sqrt(disc);
  a=Math.max(a,(along-span)/lengthSq);b=Math.min(b,(along+span)/lengthSq);
 }else{
  const planes=o.planes;
  for(let i=0;i<planes.length;i+=3){
   const nx=planes[i],nz=planes[i+1],rate=nx*dx+nz*dz;
   const gap=planes[i+2]+clearance-nx*x-nz*z;
   if(Math.abs(rate)<1e-7){if(gap<0)return 1;}
   else if(rate<0)a=Math.max(a,gap/rate);
   else b=Math.min(b,gap/rate);
   if(a>b)return 1;
  }
 }
 return a<=b?a:1;
}

// Only the displayed pose is shortened. Keep the underlying orbit intact
// and let the tip return gradually when pulling out from under an obstacle.
export function createPursuitGuard(){
 const solids=[],bounds={};
 let reach=1;
 return (eye,aim,state,track,dt,cut)=>{
  const {x,y,z,roadYaw}=state,dx=eye.x-x,dz=eye.z-z;
  const span=dx*dx+dz*dz,anchor=y+.72;
  let free=1;
  const across=dx*Math.cos(roadYaw)-dz*Math.sin(roadYaw);
  const width=state.roadWidth??track.width;
  if(track.worldSolids&&span>.01&&Math.abs(state.lateral)+Math.abs(across)>width-1.4){
   bounds.minX=Math.min(x,eye.x)-clearance;bounds.maxX=Math.max(x,eye.x)+clearance;
   bounds.minZ=Math.min(z,eye.z)-clearance;bounds.maxZ=Math.max(z,eye.z)+clearance;
   track.worldSolids.query(bounds,solids);
   for(const o of solids)free=Math.min(free,entry(o,x,anchor,z,dx,eye.y-anchor,dz,span));
   solids.length=0;
  }
  reach=cut||free<=reach?free:free+(reach-free)*Math.exp(-5*dt);
  if(reach>.999){reach=1;return;}
  reach=Math.max(.08,reach);
  eye.x=x+reach*dx;eye.z=z+reach*dz;
  // Trade setback for elevation when the bumper is against a wall.
  // Looking at the former distant aim point here would lose the whole car.
  const rise=1-smooth(.28,1,reach),centre=1-smooth(.69,1,reach);
  eye.y+=Math.max(0,y+6.15-eye.y)*rise;
  aim.x+=(x-aim.x)*centre;aim.z+=(z-aim.z)*centre;
  aim.y+=(anchor-aim.y)*centre;
 };
}
