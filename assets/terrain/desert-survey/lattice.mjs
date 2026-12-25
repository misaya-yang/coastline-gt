// The fast-start apron has twelve-metre triangles. Subdivide those planes
// without sampling a new procedural height anywhere below the existing road.
// The real DEM is installed onto these additional vertices once it arrives.
export function refineFormation(axis,sample,datum){
 const base=axis.slice(),size=axis.length,coarse=new Float32Array(size*size);
 for(let j=0;j<size;j++)for(let i=0;i<size;i++){
  const x=base[i],z=base[j];
  coarse[i+j*size]=sample(x,z,datum.near(x,z));
 }
 const spans=new Map();
 axis.length=0;
 for(let i=0;i<size-1;i++){
  const a=base[i],b=base[i+1],middle=Math.abs((a+b)*.5);
  const steps=middle<540?3:middle<860?4:middle<1180?2:1;
  for(let k=0;k<steps;k++){
   const x=a+(b-a)*(k/steps);
   axis.push(x);spans.set(x,[i,k/steps]);
  }
 }
 axis.push(base.at(-1));spans.set(base.at(-1),[size-2,1]);
 return (x,z)=>{
  const [i,a]=spans.get(x),[j,b]=spans.get(z),k=i+j*size;
  const y=coarse[k],x1=coarse[k+1],z1=coarse[k+size],y11=coarse[k+1+size];
  return a+b<=1?y+a*(x1-y)+b*(z1-y):y11+(1-a)*(z1-y11)+(1-b)*(x1-y11);
 };
}
