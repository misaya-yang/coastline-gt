// Exposed lateral roots round into the soil. Each ring follows the actual
// cross-section beneath it so the roots cannot form a sheet over a hollow.
export function harunaGroveRoots(T, ground, material, low){
 const points=[],colors=[],indices=[];
 const sides=low?5:7;
 function add(x,z,h,w,yaw){
  const count=low?4:6;
  const collar=.032*w;
  for(let i=0;i<count;i++){
   const angle=yaw+i*Math.PI*2/count+.22*Math.sin(i*3.8+yaw);
   const run=.59+collar*(1.38+.77*Math.sin(i*5.1+yaw)**2);
   const base=.058+collar*(.16+.12*Math.cos(i*2.18));
   const d=[Math.cos(angle),Math.sin(angle)];
   const side=[-d[1],d[0]];
   const first=points.length/3,foot=ground(x,z);
   for(let j=0;j<=4;j++){
    const t=j/4,bend=.11*Math.sin(Math.PI*t)*Math.sin(angle*3.2+x*.19);
    const u=collar*.51+run*t;
    const radius=base*(1-t)**.78+.008;
    const rx=x+u*d[0]+bend*side[0],rz=z+u*d[1]+bend*side[1];
    const trunkLift=Math.min(h*.024,.24)*(1-t)**3;
    for(let k=0;k<sides;k++){
     const turn=k*Math.PI*2/sides;
     const v=Math.cos(turn)*radius;
     const ox=rx+side[0]*v,oz=rz+side[1]*v;
     const bed=ground(ox,oz);
     const y=bed+(trunkLift+radius*Math.sin(turn)*.64)-.025-.039*t;
     points.push(ox,t===0?Math.min(foot+.35,bed+.36,y):y,oz);
     const light=(.35+.19*Math.sin(turn)+.09*Math.sin(Math.PI*t))*(1-.31*t);
     colors.push(light*.62,light*.49,light*.38);
     if(j){
      const next=(k+1)%sides,p=first+(j-1)*sides;
      indices.push(p+k,p+sides+k,p+next,p+next,p+sides+k,p+sides+next);
     }
    }
   }
  }
 }
 function mesh(name){
  if(!points.length)return null;
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingSphere();
  const object=new T.Mesh(geometry,material);
  object.name=name;
  object.receiveShadow=true;
  return object;
 }
 return {add,mesh};
}
