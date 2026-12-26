import * as T from '../../../vendor/three/build/three.module.js';

export function fragments(mesh){
 const {attributes:{position},index}=mesh.geometry;
 const parent=Int32Array.from({length:position.count},(_,i)=>i);
 function root(k){
  while(parent[k]!==k){parent[k]=parent[parent[k]];k=parent[k];}
  return k;
 }
 for(let k=0;k<index.count;k+=3){
  const a=root(index.array[k]);
  parent[root(index.array[k+1])]=parent[root(index.array[k+2])]=a;
 }
 const groups=new Map();
 for(let i=0;i<position.count;i++){
  const a=root(i);
  if(!groups.has(a))groups.set(a,[]);
  groups.get(a).push(i);
 }
 return [...groups.values()];
}

// Bucket the actual drawn triangles in 2-metre squares. Cast only to the
// matching section of bank, not to other clasts that might mask a gap.
export function surface(mesh,indexLimit=mesh.geometry.index.count){
 const {attributes:{position:p},index}=mesh.geometry;
 const cells=new Map(),key=(x,z)=>x*4096+z,vertices=Array.from(
  {length:p.count},(_,k)=>new T.Vector3().fromBufferAttribute(p,k));
 for(let k=0;k<indexLimit;k+=3){
  const tri=new T.Triangle(...[0,1,2].map(offset=>vertices[index.array[k+offset]]));
  const box=new T.Box3().setFromPoints([tri.a,tri.b,tri.c]);
  for(let x=Math.floor(box.min.x/2);x<=Math.floor(box.max.x/2);x++){
   for(let z=Math.floor(box.min.z/2);z<=Math.floor(box.max.z/2);z++){
    const id=key(x,z);
    if(!cells.has(id))cells.set(id,[]);
    cells.get(id).push(tri);
   }
  }
 }
 const ray=new T.Ray(new T.Vector3(),new T.Vector3(0,-1,0)),hit=new T.Vector3();
 return (x,z)=>{
  ray.origin.set(x,300,z);
  let h=-Infinity;
  for(const tri of cells.get(key(Math.floor(x/2),Math.floor(z/2)))??[]){
   if(ray.intersectTriangle(tri.a,tri.b,tri.c,true,hit))h=Math.max(h,hit.y);
  }
  return h;
 };
}
