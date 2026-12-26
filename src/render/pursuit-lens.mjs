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
