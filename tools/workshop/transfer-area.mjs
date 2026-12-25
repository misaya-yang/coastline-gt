import {Vector3} from '../../vendor/three/build/three.module.js';

export function triangleAreaCheck(){
  const a=new Vector3(),b=new Vector3();
  return (first,second,third)=>{
    a.subVectors(second,first);
    b.subVectors(third,first);
    const maxEdgeSquared=Math.max(a.lengthSq(),b.lengthSq(),second.distanceToSquared(third));
    // The exchange cleanup resolves edges narrower than half a micron.
    // Measure this in the source mesh frame, before applying its fitted pose.
    return a.cross(b).lengthSq()>Math.max(4e-24,maxEdgeSquared*2.5e-13);
  };
}
