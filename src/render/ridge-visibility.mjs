// Static height field lighting. Tiles share one row-major position buffer,
// including the narrower strips around surveyed mountain cuts. Sample in
// grid coordinates but compute the horizon angle in metres. No per-frame
// shadow cascade and no second surface for collision or grounding.
const bearings=[[1,0],[1,1],[0,1],[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1]];
const radii=[1,2,4,7,12,20,33];
export function terrainVisibility(position,light){
 const xyz=position.array,n=position.count;
 let width=1;
 while(width<n&&xyz[width*3+2]===xyz[2])width++;
 if(width===n||width<2||n%width!==0)return null;
 const rows=n/width,values=new Uint8Array(n*2);
 const horizontal=Math.max(.001,Math.hypot(light.x,light.z));
 const slope=light.y/horizontal;
 let total=0;
 const paths=bearings.map(([dx,dz])=>{
  const along=(dx*light.x+dz*light.z)/(horizontal*Math.hypot(dx,dz));
  const weight=Math.max(0,along)**14;
  total+=weight;
  return {dx,dz,stride:3*(dx+dz*width),weight};
 });
 for(let j=0;j<rows;j++)for(let i=0;i<width;i++){
  const index=j*width+i,k=index*3;
  const x=xyz[k],y=xyz[k+1],z=xyz[k+2];
  let blocked=0,shade=0;
  for(let b=0;b<8;b++){
   const {dx,dz,stride,weight}=paths[b];
   let peak=0;
   for(let t=0;t<radii.length;t++){
    const r=radii[t],u=i+dx*r,v=j+dz*r;
    if(u<0||v<0||u>=width||v>=rows)break;
    const p=k+r*stride,h=xyz[p+1]-y;
    if(h<=0)continue;
    const a=x-xyz[p],c=z-xyz[p+2];
    peak=Math.max(peak,h*h/(a*a+c*c));
   }
   // A diffuse horizontal receiver sees sin²(elevation) less skylight.
   blocked+=peak/(1+peak);
   if(weight>.001){
    const t=Math.min(1,Math.max(0,(Math.sqrt(peak)-slope+.07)/.23));
    shade+=weight*t*t*(3-2*t);
   }
  }
  values[index*2]=Math.round(255*(1-Math.min(.69,blocked*.14)));
  values[index*2+1]=Math.round(255*(1-.81*shade/Math.max(.001,total)));
 }
 return values;
}

export function bakeRidgeVisibility(T,group,material){
 const sun=group.children.find(item=>item.isDirectionalLight);
 const pieces=group.children.filter(item=>item.material===material&&item.isMesh&&!item.userData.overhang);
 const tiles=pieces.filter(item=>!item.userData.forkCut);
 const position=tiles[0]?.geometry.attributes.position;
 if(!sun||!position||!tiles.every(o=>o.geometry.attributes.position===position))return false;
 const direction=sun.position.clone().sub(sun.target.position);
 const values=terrainVisibility(position,direction);
 if(!values)return false;
 const horizon=new T.Uint8BufferAttribute(values,2,true);
 for(const tile of tiles)tile.geometry.setAttribute('ridgeLight',horizon);
 for(const inset of pieces)if(inset.userData.forkCut){
  const local=terrainVisibility(inset.geometry.attributes.position,direction);
  inset.userData.blendHorizon(values,local);
  inset.geometry.setAttribute('ridgeLight',new T.Uint8BufferAttribute(local,2,true));
 }
 return true;
}
