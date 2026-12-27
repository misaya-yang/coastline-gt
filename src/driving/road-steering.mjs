import {roadAhead} from '../world/road-network.mjs';

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const angle=r=>Math.atan2(Math.sin(r),Math.cos(r));
const ease=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

// A lap seam can inherit the tangent of the final corner. If the grid
// actually opens onto a long straight, face down the drivable lane at
// rest. Do not look through an opening bend, a fork or a recovery point.
export function gridBearing(track,s,p){
 const length=170, width=track.width;
 if(!(width>0&&track.length>length*2)||track.branches?.some(b=>b.start>=s&&b.start<=s+length))return p.yaw;
 const end=track.sample(s+length),dx=end.x-p.x,dz=end.z-p.z;
 const bearing=Math.atan2(dx,dz),delta=angle(bearing-p.yaw);
 if(Math.abs(delta)>.21||Math.abs(Math.sin(delta))*length<width)return p.yaw;
 const nx=Math.cos(bearing),nz=-Math.sin(bearing);
 for(let d=5;d<length;d+=5){
  const q=track.sample(s+d);
  if(Math.abs((q.x-p.x)*nx+(q.z-p.z)*nz)>width*.52)return p.yaw;
 }
 return p.yaw+delta;
}

// Digital inputs have no partial lock. On a bend let the driver hold the
// requested side without requesting all available tyre force on every tick.
// This is a rack stop, never a steering command. It cannot add force, turn
// the other way, brake or follow a route after the key is released.
export function keyboardRack(track){
 let lastDir=0,tail=0;
 function reset(){lastDir=tail=0;}
 function limit(s,request,speed,bearing,yawRate,wheelbase,h){
  const dir=-Math.sign(request);
  if(!dir||speed<4||s.airborne||!s.onCourse||s.impact>.08||Math.abs(s.driftAngle)>.13||
     Math.abs(angle(s.roadYaw-bearing))>.58){
   reset();return request;
  }
  if(dir!==lastDir)tail=0;
  lastDir=dir;
  const reach=clamp(speed*.74,7,28);
  const ahead=roadAhead(track,s,reach);
  const near=roadAhead(track,s,reach*.43);
  const sweep=dir*angle(ahead.yaw-s.roadYaw);
  const arc=Math.max(sweep,dir*angle(near.yaw-s.roadYaw)*1.7);
  // Don't restore parking lock in one beat when the bend opens out.
  // The remaining pressure decays only for this same held gesture.
  if(arc>.035)tail=1.45;
  else tail=Math.max(0,tail-h);
  if(!tail)return request;

  // Look through the front axle response. The heading error is measured
  // from velocity, not body yaw. No lateral target or ideal racing line.
  const travel=reach-speed*.10;
  const angleLeft=dir*angle(ahead.yaw-bearing-yawRate*.10);
  const curvature=(angleLeft+.016)/travel;
  const cap=Math.atan(wheelbase*Math.max(.002,curvature));
  const target=Math.max(.10,Math.min(1,cap/Math.abs(request)));
  const assist=ease(4,9,speed)*ease(0,.92,tail)*(1-ease(.055,.13,Math.abs(s.driftAngle)));
  return request*(1-assist*(1-target));
 }
 return {reset,limit};
}
