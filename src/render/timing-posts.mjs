// Timing transponders stand on the apron outside the white line. Their
// reflective sleeves pick up sun and headlights, and stay readable in mist.
import {hinge,postRegistry} from '../world/roadside-posts.mjs';

export function makeTimingPosts(T,track){
 const gate=new T.Group();
 gate.name='Timing checkpoint';
 gate.visible=false;
 const black=new T.MeshStandardMaterial({color:0x302f2b,roughness:.70});
 const white=new T.MeshStandardMaterial({color:0xe1ded2,roughness:.51});
 const amber=new T.MeshStandardMaterial({color:0xff8726,roughness:.51,emissive:0x6a2805});
 const frame=new T.BoxGeometry(.13,2.28,.13);
 const foot=new T.BoxGeometry(.31,.22,.34);
 const band=new T.BoxGeometry(.146,.29,.145);
 const legs=[];
 for(const side of [-1,1]){
   const x=side*(track.width+.34),parts=[];
   legs.push({side,lateral:x,parts});
   for(const [geo,material,y] of [[frame,black,1.05],[foot,black,.005],[band,white,1.39],[band,amber,1.68],[band,white,1.97]]){
     const part=new T.Mesh(geo,material);
     part.position.set(x,y,0);
     part.castShadow=geo===frame;
     part.receiveShadow=true;
     gate.add(part);
     parts.push({part,y});
   }
 }
 // Only the displayed timing pair is physical. Reuse the ten meshes but
 // give each station and side its own release, including the finish line.
 const ahead=(mark,s)=>((mark-s)%track.length+track.length)%track.length;
 const rack=postRegistry(track);
 let station=null,generation=rack.generation;
 gate.setTarget=(mark,driving,s)=>{
  // A fresh start is eight metres beyond the finish. Do not carry the
  // previous finish pair into that race or into a different car's run.
  if(generation!==rack.generation){generation=rack.generation;station=null;}
  // The clock advances at the car centre. A struck leg must keep folding
  // behind the front axle and the other leg can still meet the rear wing.
  if(station!==null&&ahead(s,station)<14)mark=station;
  const visible=driving&&(ahead(mark,s)<120||ahead(s,mark)<14);
  if(visible&&station!==mark){
   const p=track.sample(mark);
   station=mark;
   for(const leg of legs){
    leg.joint?.dispose();
    const d=leg.lateral,x=p.x+Math.cos(p.yaw)*d,z=p.z-Math.sin(p.yaw)*d;
    const bed=track.surfaceY(mark,d);
    leg.joint=hinge(T,track,'timing:'+mark+':'+leg.side,[x,bed,z],2.19,[[x,z,.065]],'timing');
    for(const {part,y} of leg.parts){
     part.position.set(x,bed+y,z);
     part.rotation.set(0,p.yaw,0);
     leg.joint.object(part);
    }
   }
  }
  if(visible!==gate.visible){
   for(const leg of legs)leg.joint?.enable(visible);
   gate.visible=visible;
  }
 };
 return gate;
}
