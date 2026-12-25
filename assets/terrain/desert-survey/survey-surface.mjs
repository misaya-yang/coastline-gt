const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));

export function surveySurface(group){
 const surface=group.children.find(o=>o.name==='Sedimentary benches / varnished caprock');
 const image=surface?.geometry?.attributes;
 if(!image?.color)return null;
 const side=Math.round(Math.sqrt(image.position.count));
 if(side*side!==image.position.count)return null;
 function range(coordinate,axis){
  let a=0,b=side-1;
  const get=i=>axis?image.position.getZ(i*side):image.position.getX(i);
  while(a+1<b){
   const mid=(a+b)>>1;
   if(get(mid)<=coordinate)a=mid;
   else b=mid;
  }
  return [a,clamp((coordinate-get(a))/(get(b)-get(a)),0,1)];
 }
 return (x,z)=>{
  const [i,u]=range(x,0),[j,v]=range(z,1),base=i+j*side;
  const first=u+v<=1;
  const row=first?[base,base+1,base+side]:[base+side+1,base+side,base+1];
  const weight=first?[1-u-v,u,v]:[u+v-1,1-u,1-v];
  const at=(attr,k)=>attr?row.reduce((sum,source,j)=>sum+attr.getComponent(source,k)*weight[j],0):0;
  return {
   r:at(image.color,0),g:at(image.color,1),b:at(image.color,2),
   channel:at(image.arroyos,0),deposit:at(image.arroyos,1),curvature:at(image.landformCurvature,0)
  };
 };
}
