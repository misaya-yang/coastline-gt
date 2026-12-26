// Seeded placement writes append-only lists. Index the new suffix on
// demand. Test the original circle, including points across a cell edge.
// This index lives only during the planting pass, never in the frame loop.
export function alderWithin(rows,cell=8){
 const grid=new Map();
 let indexed=0;
 return (x,z,radius)=>{
  for(;indexed<rows.length;indexed++){
   const p=rows[indexed],key=Math.floor(p.x/cell)+65536*Math.floor(p.z/cell);
   const bucket=grid.get(key);
   if(bucket)bucket.push(p);
   else grid.set(key,[p]);
  }
  const x0=Math.floor((x-radius)/cell),x1=Math.floor((x+radius)/cell);
  const z0=Math.floor((z-radius)/cell),z1=Math.floor((z+radius)/cell);
  for(let j=z0;j<=z1;j++)for(let i=x0;i<=x1;i++){
   const bucket=grid.get(i+65536*j);
   if(!bucket)continue;
   for(const p of bucket){
    if((x-p.x)**2+(z-p.z)**2<radius*radius)return true;
   }
  }
  return false;
 };
}
