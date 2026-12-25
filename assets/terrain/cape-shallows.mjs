// Extract actual land / water intersections from the five surveyed cape meshes.
// Project the narrow wet shelf outward at 3.5 m per texel. Unrelated open sea
// and the main coast have no contribution. Built once for Ginestre only.
export function capeShallows(T,capes,level){
 const width=448,height=1024,step=3.5,west=-1450,south=-1700;
 const pixels=new Uint8Array(width*height);
 function shoal(x,z){
  const u=(x-west)/step,v=(z-south)/step;
  for(let j=Math.max(1,Math.floor(v-8));j<=Math.min(height-2,v+8);j++)
   for(let i=Math.max(1,Math.floor(u-8));i<=Math.min(width-2,u+8);i++){
    const dist=(i+.5-u)**2+(j+.5-v)**2;
    if(dist<64)pixels[j*width+i]=Math.max(pixels[j*width+i],Math.round(255*(1-Math.sqrt(dist)/8)));
   }
 }
 for(const {geometry} of capes){
  const p=geometry.attributes.position,index=geometry.index.array;
  for(let i=0;i<index.length;i+=3)for(let j=0;j<3;j++){
   const a=index[i+j],b=index[i+(j+1)%3];
   const y0=p.getY(a),y1=p.getY(b);
   if(y0>level||y1<=level)continue;
   const t=(level-y0)/(y1-y0);
   shoal(p.getX(a)+(p.getX(b)-p.getX(a))*t,p.getZ(a)+(p.getZ(b)-p.getZ(a))*t);
  }
 }
 const tex=new T.DataTexture(pixels,width,height,T.RedFormat);
 tex.name='Ginestre / exposed tidal shelf';
 tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter;
 tex.generateMipmaps=true;tex.needsUpdate=true;
 return {capeShelf:{value:tex},shelfRect:{value:new T.Vector4(west,south,1/(width*step),1/(height*step))}};
}
